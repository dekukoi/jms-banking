"use server";

import { randomUUID } from "node:crypto";
import { ID } from "node-appwrite";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { CountryCode, Products, ProcessorTokenCreateRequestProcessorEnum, DepositoryAccountSubtype } from "plaid";
import { z } from "zod";
import { createAdminClient, createSessionClient } from "../appwrite";
import {
  appwriteCode,
  banksCollectionId,
  databaseId,
  findProfileByAuthId,
  getSignedInProfile,
  listOwnedBanks,
  stableId,
  usersCollectionId,
  type Bank,
} from "../banking";
import { plaidClient } from "../plaid";
import { extractCustomerIdFromUrl, signInSchema, signUpSchema } from "../utils";
import { addFundingSource, createDwollaCustomer, findDwollaCustomer } from "./dwolla.actions";

function saveSession(secret: string) {
  cookies().set("appwrite-session", secret, {
    path: "/",
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
  });
}

async function discardSession(secret: string) {
  try {
    await createSessionClient(secret).account.deleteSession("current");
  } catch {
    console.error("Could not revoke Appwrite session");
  }
}

export async function signIn(input: LoginUser) {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" } as const;
  let secret: string | undefined;

  try {
    const { account, database } = createAdminClient();
    const session = await account.createEmailPasswordSession(parsed.data.email, parsed.data.password);
    secret = session.secret;
    const profile = await findProfileByAuthId(database, session.userId);
    if (!profile) return { status: "incomplete" } as const;

    saveSession(secret);
    secret = undefined;
    return { status: "success" } as const;
  } catch (error) {
    if (appwriteCode(error, 401)) return { status: "invalid" } as const;
    console.error("Sign-in failed");
    return { status: "error" } as const;
  } finally {
    if (secret) await discardSession(secret);
  }
}

export async function signUp(input: SignUpParams) {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" } as const;
  const { password, ...details } = parsed.data;
  let secret: string | undefined;

  try {
    const { account, database } = createAdminClient();
    try {
      await account.create(
        ID.unique(),
        details.email,
        password,
        `${details.firstName} ${details.lastName}`,
      );
    } catch (error) {
      if (!appwriteCode(error, 409)) throw error;
    }

    // Even after an Appwrite create conflict, only the owner of a valid session may resume signup.
    const session = await account.createEmailPasswordSession(details.email, password);
    secret = session.secret;
    const identity = await createSessionClient(secret).account.get();
    const profile = await findProfileByAuthId(database, identity.$id);

    if (!profile) {
      const email = identity.email.toLowerCase();
      const correlationId = stableId("customer", identity.$id);
      let existing = await findDwollaCustomer(email, correlationId);
      let dwollaCustomerUrl = existing?.url;

      if (!dwollaCustomerUrl) {
        try {
          dwollaCustomerUrl = await createDwollaCustomer({ ...details, email }, correlationId);
        } catch (error) {
          existing = await findDwollaCustomer(email, correlationId);
          if (!existing) throw error;
          dwollaCustomerUrl = existing.url;
        }
      }

      try {
        await database.createDocument(databaseId, usersCollectionId, identity.$id, {
          userId: identity.$id,
          email,
          firstName: existing?.firstName ?? details.firstName,
          lastName: existing?.lastName ?? details.lastName,
          dwollaCustomerId: extractCustomerIdFromUrl(dwollaCustomerUrl),
          dwollaCustomerUrl,
        }, []);
      } catch (error) {
        if (!appwriteCode(error, 409) || !(await findProfileByAuthId(database, identity.$id))) {
          throw error;
        }
      }
    }

    saveSession(secret);
    secret = undefined;
    return { status: "success" } as const;
  } catch (error) {
    if (appwriteCode(error, 401)) return { status: "invalid" } as const;
    console.error("Signup could not be completed");
    return { status: "error" } as const;
  } finally {
    if (secret) await discardSession(secret);
  }
}

export async function signOut() {
  const secret = cookies().get("appwrite-session")?.value;
  cookies().delete("appwrite-session");
  if (secret) await discardSession(secret);
  return true;
}

export async function createLinkToken() {
  try {
    const profile = await getSignedInProfile();
    if (!profile) return null;

    const response = await plaidClient.linkTokenCreate({
      user: { client_user_id: profile.userId },
      client_name: "Horizon",
      products: [Products.Auth, Products.Transactions],
      language: "en",
      country_codes: [CountryCode.Us],
      account_filters: {
        depository: { account_subtypes: [DepositoryAccountSubtype.Checking, DepositoryAccountSubtype.Savings] },
      },
    });

    return { linkToken: response.data.link_token };
  } catch {
    console.error("Could not create Plaid Link token");
    return null;
  }
}

const exchangeSchema = z.object({
  publicToken: z.string().min(1).max(256),
  accountIds: z.array(z.string().min(1).max(256)).min(1).max(100),
});

export async function exchangePublicToken(input: z.infer<typeof exchangeSchema>) {
  const parsed = exchangeSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" } as const;

  try {
    const profile = await getSignedInProfile();
    if (!profile) return { status: "invalid" } as const;

    const { publicToken, accountIds } = parsed.data;
    const { database } = createAdminClient();
    const existing = await listOwnedBanks(database, profile);
    const { data: { access_token: accessToken, item_id: bankId } } =
      await plaidClient.itemPublicTokenExchange({ public_token: publicToken });
    const { data } = await plaidClient.accountsGet({ access_token: accessToken });
    const selected = new Set(accountIds);
    const accounts = data.accounts.filter(
      (account) => selected.has(account.account_id) && account.type === "depository" &&
        (account.subtype === "checking" || account.subtype === "savings"),
    );
    if (accounts.length !== selected.size) return { status: "invalid" } as const;

    let linked = 0;
    for (const account of accounts) {
      try {
        const accountId = account.account_id;
        if (!existing.some((bank) => bank.bankId === bankId && bank.accountId === accountId)) {
          const processor = await plaidClient.processorTokenCreate({
            access_token: accessToken,
            account_id: accountId,
            processor: ProcessorTokenCreateRequestProcessorEnum.Dwolla,
          });
          const fundingSourceUrl = await addFundingSource(
            profile.dwollaCustomerId, processor.data.processor_token, account.name,
          );
          const current = existing.find((bank) => bank.fundingSourceUrl === fundingSourceUrl);
          if (current) {
            // Sandbox institutions can report the same account and routing numbers.
            // Preserve the saved account and only acknowledge duplicates at the same institution.
            const previous = await plaidClient.itemGet({ access_token: current.accessToken });
            if (current.bankId === bankId || !data.item.institution_id ||
              previous.data.item.institution_id !== data.item.institution_id) {
              continue;
            }
          } else {
            const documentId = stableId("bank", profile.$id, fundingSourceUrl);
            try {
              const bank = await database.createDocument<Bank>(databaseId, banksCollectionId, documentId, {
                userId: profile.$id,
                bankId,
                accountId,
                accessToken,
                fundingSourceUrl,
                shareableId: randomUUID(),
              }, []);
              existing.push(bank);
            } catch (error) {
              if (!appwriteCode(error, 409)) throw error;
            }
          }
        }
        linked += 1;
      } catch {
        console.error("Could not save a selected bank account");
      }
    }

    if (linked) revalidatePath("/", "layout");

    return {
      status: linked === accounts.length ? "success" : "incomplete",
      linked,
    } as const;
  } catch {
    console.error("Could not complete bank linking");
    return { status: "error" } as const;
  }
}
