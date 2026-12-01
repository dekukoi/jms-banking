import "server-only";

import { createHash } from "node:crypto";
import { Query, type Databases, type Models } from "node-appwrite";
import { cookies } from "next/headers";
import { cache } from "react";
import { createAdminClient, createSessionClient } from "./appwrite";

export const databaseId = process.env.APPWRITE_DATABASE_ID!;
export const usersCollectionId = process.env.APPWRITE_USER_COLLECTION_ID!;
export const banksCollectionId = process.env.APPWRITE_BANK_COLLECTION_ID!;
export const transactionsCollectionId = process.env.APPWRITE_TRANSACTION_COLLECTION_ID!;

export type Profile = Models.Document & User & {
  userId: string;
  dwollaCustomerId: string;
};

export type DocumentReference = string | { $id: string } | null | undefined;

export type Bank = Models.Document & {
  userId: DocumentReference;
  bankId: string;
  accountId: string;
  accessToken: string;
  fundingSourceUrl: string;
  shareableId: string;
};

export function appwriteCode(error: unknown, code: number) {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

export function stableId(prefix: string, ...parts: string[]) {
  const hash = createHash("sha256").update(JSON.stringify(parts)).digest("hex");
  return `${prefix}-${hash.slice(0, 35 - prefix.length)}`;
}

export function referenceId(reference: DocumentReference) {
  return typeof reference === "string" ? reference : reference?.$id;
}

export function bankOwnerId(bank: Bank) {
  return referenceId(bank.userId);
}

export function publicProfile({ firstName, lastName, email }: Profile): User {
  return { firstName, lastName, email };
}

export async function findProfileByAuthId(database: Databases, userId: string) {
  const result = await database.listDocuments<Profile>(databaseId, usersCollectionId, [
    Query.equal("userId", userId),
    Query.limit(2),
  ]);
  if (result.documents.length > 1) throw new Error("Multiple Appwrite profiles for one account");
  return result.documents[0] ?? null;
}

export const getSignedInProfile = cache(async () => {
  if (!cookies().has("appwrite-session")) return null;

  try {
    const { account } = createSessionClient();
    const identity = await account.get();
    return await findProfileByAuthId(createAdminClient().database, identity.$id);
  } catch (error) {
    if (!appwriteCode(error, 401)) console.error("Could not read Appwrite session profile");
    return null;
  }
});

export async function listDocuments<Document extends Models.Document>(
  database: Databases,
  collectionId: string,
  queries: string[],
) {
  const documents: Document[] = [];
  const pageSize = 100;
  let cursor: string | undefined;

  while (true) {
    const filters = [...queries, Query.orderAsc("$id"), Query.limit(pageSize)];
    if (cursor) filters.push(Query.cursorAfter(cursor));
    const page = await database.listDocuments<Document>(databaseId, collectionId, filters);
    documents.push(...page.documents);
    if (page.documents.length < pageSize) return documents;
    cursor = page.documents[page.documents.length - 1].$id;
  }
}

export async function listOwnedBanks(database: Databases, profile: Profile) {
  const banks = await listDocuments<Bank>(database, banksCollectionId, [Query.equal("userId", profile.$id)]);
  return banks.filter((bank) => bankOwnerId(bank) === profile.$id);
}

export async function findDocument<Document extends Models.Document>(
  database: Databases,
  collectionId: string,
  documentId: string,
) {
  try {
    return await database.getDocument<Document>(databaseId, collectionId, documentId);
  } catch (error) {
    if (appwriteCode(error, 404)) return null;
    throw error;
  }
}

export async function findOwnedBank(database: Databases, profile: Profile, documentId: string) {
  const bank = await findDocument<Bank>(database, banksCollectionId, documentId);
  return bank && bankOwnerId(bank) === profile.$id ? bank : null;
}
