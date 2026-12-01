import "server-only";

import type { AccountBase, Transaction as PlaidTransaction } from "plaid";
import { createAdminClient } from "../appwrite";
import { findOwnedBank, getSignedInProfile, listOwnedBanks, type Bank } from "../banking";
import { plaidClient } from "../plaid";
import { getTransactionsByBank } from "./transaction.actions";

function displayAccount(bank: Bank, account: AccountBase): Account {
  const { available, current } = account.balances;
  return {
    appwriteItemId: bank.$id,
    shareableId: bank.shareableId,
    name: account.name,
    officialName: account.official_name ?? account.name,
    mask: account.mask ?? "",
    type: account.type,
    subtype: account.subtype ?? "",
    availableBalance: available,
    currentBalance: current,
  };
}

export async function getAccounts() {
  try {
    const profile = await getSignedInProfile();
    if (!profile) return null;

    const banks = await listOwnedBanks(createAdminClient().database, profile);
    const byItem = new Map<string, Bank[]>();
    for (const bank of banks) {
      const accounts = byItem.get(bank.accessToken);
      if (accounts) accounts.push(bank);
      else byItem.set(bank.accessToken, [bank]);
    }

    const items = await Promise.all(
      Array.from(byItem).map(async ([accessToken, itemBanks]) => {
        try {
          const { data } = await plaidClient.accountsGet({
            access_token: accessToken,
            options: { account_ids: itemBanks.map((bank) => bank.accountId) },
          });
          return itemBanks.flatMap((bank) => {
            const account = data.accounts.find(({ account_id }) => account_id === bank.accountId);
            return account ? [displayAccount(bank, account)] : [];
          });
        } catch {
          console.error("Could not read a Plaid item");
          return [];
        }
      }),
    );

    const data = items.flat();
    return {
      data,
      totalBanks: banks.length,
      totalCurrentBalance: data.length === banks.length && data.every(({ currentBalance }) => currentBalance !== null)
        ? data.reduce((total, account) => total + (account.currentBalance ?? 0), 0)
        : null,
    };
  } catch {
    console.error("Could not read bank accounts");
    return null;
  }
}

function plaidErrorCode(error: unknown) {
  if (!error || typeof error !== "object" || !("response" in error)) return undefined;
  return (error.response as { data?: { error_code?: string } } | undefined)?.data?.error_code;
}

async function syncTransactions(bank: Bank) {
  let cursor: string | undefined;
  const transactions = new Map<string, PlaidTransaction>();

  for (;;) {
    // account_id is supported by Plaid but is absent from this SDK's request type.
    const request = { access_token: bank.accessToken, account_id: bank.accountId, cursor, count: 500 };
    const { data } = await plaidClient.transactionsSync(request);

    for (const transaction of [...data.added, ...data.modified]) {
      if (transaction.account_id === bank.accountId) {
        transactions.set(transaction.transaction_id, transaction);
      }
    }
    for (const transaction of data.removed) {
      if (transaction.transaction_id) transactions.delete(transaction.transaction_id);
    }

    if (!data.has_more) return Array.from(transactions.values());
    if (!data.next_cursor || data.next_cursor === cursor) throw new Error("Plaid cursor did not advance");
    cursor = data.next_cursor;
  }
}

async function getPlaidTransactions(bank: Bank): Promise<Transaction[]> {
  try {
    let transactions: PlaidTransaction[];
    try {
      transactions = await syncTransactions(bank);
    } catch (error) {
      if (plaidErrorCode(error) !== "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION") throw error;
      transactions = await syncTransactions(bank);
    }

    return transactions.map((transaction) => ({
      id: transaction.transaction_id,
      name: transaction.name,
      paymentChannel: transaction.payment_channel,
      type: transaction.amount > 0 ? "debit" : "credit",
      amount: Math.abs(transaction.amount),
      pending: transaction.pending,
      category: transaction.category?.[0] ?? "",
      date: transaction.date,
    }));
  } catch {
    console.error("Could not read Plaid transactions");
    return [];
  }
}

export async function getAccount({ appwriteItemId }: { appwriteItemId: string }) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(appwriteItemId)) return null;

  try {
    const profile = await getSignedInProfile();
    if (!profile) return null;

    const { database } = createAdminClient();
    const bank = await findOwnedBank(database, profile, appwriteItemId);
    if (!bank) return null;

    const { data } = await plaidClient.accountsGet({
      access_token: bank.accessToken,
      options: { account_ids: [bank.accountId] },
    });
    const account = data.accounts.find(({ account_id }) => account_id === bank.accountId);
    if (!account) return null;

    const [plaid, ledger] = await Promise.all([
      getPlaidTransactions(bank),
      getTransactionsByBank(database, bank),
    ]);
    const transfers: Transaction[] = ledger.map((entry) => ({
      id: entry.$id,
      name: entry.name,
      amount: Number(entry.amount),
      date: entry.$createdAt,
      paymentChannel: entry.channel,
      category: entry.category,
      type: entry.senderBankId === bank.$id ? "debit" : "credit",
    }));

    return {
      data: displayAccount(bank, account),
      transactions: [...plaid, ...transfers].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
    };
  } catch {
    console.error("Could not read bank account");
    return null;
  }
}
