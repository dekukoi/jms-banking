import "server-only";

import { Query, type Databases, type Models } from "node-appwrite";
import { createAdminClient } from "../appwrite";
import {
  appwriteCode,
  databaseId,
  findDocument,
  getSignedInProfile,
  listDocuments,
  referenceId,
  transactionsCollectionId,
  type Bank,
  type DocumentReference,
} from "../banking";

export type TransferRecord = {
  name: string;
  amount: string;
  senderId: string;
  senderBankId: string;
  receiverId: string;
  receiverBankId: string;
  email: string;
};

export type TransferDocument = Models.Document & TransferRecord & { channel: string; category: string };

type ReferenceKey = "senderId" | "senderBankId" | "receiverId" | "receiverBankId";
type StoredTransfer = Models.Document & Omit<TransferRecord, ReferenceKey> &
  Record<ReferenceKey, DocumentReference> & { channel: string; category: string };

function fromStoredTransfer(document: StoredTransfer): TransferDocument {
  return {
    ...document,
    senderId: referenceId(document.senderId) ?? "",
    senderBankId: referenceId(document.senderBankId) ?? "",
    receiverId: referenceId(document.receiverId) ?? "",
    receiverBankId: referenceId(document.receiverBankId) ?? "",
  };
}

const requestPrefix = "pay-";
const ledgerPrefix = "tx-";

export function ledgerId(requestId: string) {
  return ledgerPrefix + requestId.slice(requestPrefix.length);
}

export async function findTransfer(database: Databases, id: string) {
  const document = await findDocument<StoredTransfer>(database, transactionsCollectionId, id);
  return document ? fromStoredTransfer(document) : null;
}

export async function saveTransfer(database: Databases, id: string, data: TransferRecord) {
  try {
    const document = await database.createDocument<StoredTransfer>(
      databaseId,
      transactionsCollectionId,
      id,
      {
        name: data.name,
        amount: data.amount,
        senderId: data.senderId,
        senderBankId: data.senderBankId,
        receiverId: data.receiverId,
        receiverBankId: data.receiverBankId,
        email: data.email,
        channel: "online",
        category: "Transfer",
      },
      [],
    );
    return fromStoredTransfer(document);
  } catch (error) {
    if (!appwriteCode(error, 409)) throw error;
    const existing = await findTransfer(database, id);
    if (!existing) throw error;
    return existing;
  }
}

export async function getTransactionsByBank(database: Databases, bank: Bank) {
  const [sent, received] = await Promise.all([
    listDocuments<StoredTransfer>(database, transactionsCollectionId, [Query.equal("senderBankId", bank.$id)]),
    listDocuments<StoredTransfer>(database, transactionsCollectionId, [Query.equal("receiverBankId", bank.$id)]),
  ]);
  const documents = new Map<string, TransferDocument>();
  for (const document of [...sent, ...received]) {
    const entry = fromStoredTransfer(document);
    if (!entry.$id.startsWith(requestPrefix) &&
      (entry.senderBankId === bank.$id || entry.receiverBankId === bank.$id)) {
      documents.set(entry.$id, entry);
    }
  }
  return Array.from(documents.values());
}

export async function getPendingTransfers(): Promise<PendingTransfer[]> {
  const profile = await getSignedInProfile();
  if (!profile) return [];

  const { database } = createAdminClient();
  const documents = await listDocuments<StoredTransfer>(
    database,
    transactionsCollectionId,
    [Query.equal("senderId", profile.$id)],
  );
  const ownedDocuments = documents.filter(({ senderId }) => referenceId(senderId) === profile.$id);
  const ids = new Set(ownedDocuments.map(({ $id }) => $id));
  return ownedDocuments
    .filter(({ $id }) => $id.startsWith(requestPrefix) && !ids.has(ledgerId($id)))
    .map(({ $id, name, amount, $createdAt }) => ({ id: $id, name, amount, date: $createdAt }))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}
