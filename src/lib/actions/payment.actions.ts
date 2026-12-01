"use server";

import { revalidatePath } from "next/cache";
import { Query } from "node-appwrite";
import { z } from "zod";
import { createAdminClient } from "../appwrite";
import {
  bankOwnerId,
  banksCollectionId,
  databaseId,
  findDocument,
  findOwnedBank,
  getSignedInProfile,
  stableId,
  usersCollectionId,
  type Bank,
  type Profile,
} from "../banking";
import { transferSchema } from "../transfer";
import { createTransfer, hasDwollaTransfer } from "./dwolla.actions";
import { findTransfer, ledgerId, saveTransfer, type TransferRecord } from "./transaction.actions";

const submissionSchema = z.union([
  z.object({ requestId: z.string().uuid(), transfer: transferSchema }),
  z.object({ requestId: z.string().regex(/^pay-[0-9a-f]{32}$/), transfer: z.undefined().optional() }),
]);

// Dwolla's replay window is 24 hours. Leave time for network retries at its end.
const safeReplayWindow = 23 * 60 * 60 * 1000;

export async function submitTransfer(input: z.infer<typeof submissionSchema>) {
  const parsed = submissionSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" } as const;
  const { requestId, transfer } = parsed.data;

  try {
    const sender = await getSignedInProfile();
    if (!sender) return { status: "invalid" } as const;

    const id = transfer ? stableId("pay", sender.$id, requestId) : requestId;
    const { database } = createAdminClient();
    let request = await findTransfer(database, id);

    if (request && request.senderId !== sender.$id) return { status: "invalid" } as const;

    if (transfer) {
      const source = await findOwnedBank(database, sender, transfer.senderBank);
      const result = await database.listDocuments<Bank>(databaseId, banksCollectionId, [
        Query.equal("shareableId", transfer.sharableId),
        Query.limit(2),
      ]);
      const destination = result.documents.length === 1 ? result.documents[0] : null;
      const recipientId = destination && bankOwnerId(destination);
      const recipient = recipientId
        ? await findDocument<Profile>(database, usersCollectionId, recipientId)
        : null;

      if (!source || !destination || !recipient || destination.shareableId !== transfer.sharableId ||
        source.fundingSourceUrl === destination.fundingSourceUrl ||
        recipient.email.toLowerCase() !== transfer.email) {
        return { status: "invalid" } as const;
      }

      const data: TransferRecord = {
        name: transfer.name || "Transfer",
        amount: Number(transfer.amount).toFixed(2),
        senderId: sender.$id,
        senderBankId: source.$id,
        receiverId: recipient.$id,
        receiverBankId: destination.$id,
        email: transfer.email,
      };

      request ??= await saveTransfer(database, id, data);
      if (request.senderId !== data.senderId || request.senderBankId !== data.senderBankId ||
        request.receiverId !== data.receiverId || request.receiverBankId !== data.receiverBankId ||
        request.name !== data.name || request.amount !== data.amount || request.email !== data.email) {
        return { status: "invalid" } as const;
      }
    }

    if (!request) return { status: "invalid" } as const;

    const finalId = ledgerId(id);
    if (await findTransfer(database, finalId)) return { status: "success" } as const;

    // After the replay window only reconcile an existing transfer.
    if (!(await hasDwollaTransfer(sender.dwollaCustomerId, id))) {
      const age = Date.now() - Date.parse(request.$createdAt);
      if (!Number.isFinite(age) || age >= safeReplayWindow) {
        return { status: "unconfirmed" } as const;
      }

      const [source, destination] = await Promise.all([
        findOwnedBank(database, sender, request.senderBankId),
        findDocument<Bank>(database, banksCollectionId, request.receiverBankId),
      ]);
      if (!source || !destination || bankOwnerId(destination) !== request.receiverId ||
        source.fundingSourceUrl === destination.fundingSourceUrl) {
        return { status: "unconfirmed" } as const;
      }

      await createTransfer(source.fundingSourceUrl, destination.fundingSourceUrl, request.amount, id);
    }

    await saveTransfer(database, finalId, request);
    revalidatePath("/", "layout");
    return { status: "success" } as const;
  } catch {
    console.error("Payment could not be confirmed");
    return { status: "retry" } as const;
  }
}
