const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRequire } = require("node:module");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

// Run the real server modules with in-memory dependencies and no Next.js request or provider credentials.
function loadServerModule(filename, dependencies = {}) {
  const file = path.resolve(__dirname, "../src/lib", filename);
  const requireFromFile = createRequire(file);
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const localRequire = (id) => {
    if (id === "server-only") return {};
    if (Object.hasOwn(dependencies, id)) return dependencies[id];
    return requireFromFile(id);
  };
  const exports = {};
  new Function("require", "exports", outputText)(localRequire, exports);
  return exports;
}

test("two linked accounts count toward the total, with paginated history scoped to the selected account", async () => {
  const bank = { $id: "bank-one", accountId: "checking", accessToken: "fixture" };
  const otherBank = { ...bank, $id: "bank-two", accountId: "savings" };
  const accounts = [bank, otherBank].map(({ accountId }, index) => ({
    account_id: accountId,
    name: accountId,
    balances: { current: index === 0 ? 70 : 110 },
  }));
  const row = (transaction_id, account_id, amount) => ({
    transaction_id, account_id, amount, date: "2026-01-01", name: transaction_id,
  });
  const cursors = [];
  const plaidClient = {
    accountsGet: async () => ({ data: { accounts } }),
    transactionsSync: async ({ cursor }) => {
      cursors.push(cursor);
      assert.ok(cursors.length <= 2, "the cursor must advance");
      const data = cursor === "page-2"
        ? { added: [row("new", "checking", 9)], modified: [row("purchase", "checking", 7)],
            removed: [{ transaction_id: "removed" }], has_more: false, next_cursor: "done" }
        : { added: [row("purchase", "checking", 3), row("removed", "checking", 4), row("deposit", "savings", 5)],
            modified: [], removed: [], has_more: true, next_cursor: "page-2" };
      return { data };
    },
  };
  const banking = loadServerModule("actions/bank.actions.ts", {
    "../appwrite": { createAdminClient: () => ({ database: {} }) },
    "../banking": {
      getSignedInProfile: async () => ({ $id: "owner" }),
      listOwnedBanks: async () => [bank, otherBank],
      findOwnedBank: async () => bank,
    },
    "../plaid": { plaidClient },
    "./transaction.actions": { getTransactionsByBank: async () => [] },
  });

  const summary = await banking.getAccounts();
  assert.equal(summary.totalBanks, 2);
  assert.equal(summary.totalCurrentBalance, 180);
  assert.ok(summary.data.every((account) => !("accessToken" in account)));
  const detail = await banking.getAccount({ appwriteItemId: bank.$id });
  assert.deepEqual(cursors, [undefined, "page-2"]);
  assert.deepEqual(Object.fromEntries(detail.transactions.map((entry) => [entry.id, entry.amount])), {
    purchase: 7, new: 9,
  });
});

test("resuming a payment after its ledger write failed records it exactly once", async () => {
  const documents = new Map();
  const source = { $id: "source", userId: "sender", fundingSourceUrl: "source-url" };
  const recipient = { $id: "recipient", email: "recipient@example.test" };
  const destination = { $id: "destination", userId: recipient.$id, fundingSourceUrl: "destination-url", shareableId: "recipient-id" };
  const database = { listDocuments: async () => ({ documents: [destination] }) };
  const id = "pay-" + "a".repeat(32);
  const ledgerId = (key) => "tx-" + key.slice(4);
  const sender = { $id: "sender", dwollaCustomerId: "customer" };
  let accepted = false;
  let submissions = 0;
  let interrupt = true;
  const { submitTransfer } = loadServerModule("actions/payment.actions.ts", {
    "next/cache": { revalidatePath() {} },
    "../appwrite": { createAdminClient: () => ({ database }) },
    "../banking": {
      getSignedInProfile: async () => sender,
      stableId: () => id,
      findOwnedBank: async () => source,
      bankOwnerId: (bank) => bank.userId,
      findDocument: async (_db, collection) => collection === "users" ? recipient : destination,
      usersCollectionId: "users",
    },
    "../transfer": loadServerModule("transfer.ts"),
    "./transaction.actions": {
      findTransfer: async (_db, key) => documents.get(key),
      ledgerId,
      saveTransfer: async (_db, key, values) => {
        if (accepted && interrupt) {
          interrupt = false;
          throw new Error("fixture ledger outage");
        }
        const document = { ...values, $id: key, $createdAt: new Date().toISOString() };
        documents.set(key, document);
        return document;
      },
    },
    "./dwolla.actions": {
      hasDwollaTransfer: async (_customer, key) => accepted && key === id,
      createTransfer: async (_source, _destination, _amount, key) => {
        assert.equal(key, id);
        submissions++;
        accepted = true;
      },
    },
  });

  const result = await submitTransfer({
    requestId: "f8c702ab-2792-4b41-ab63-f0bf88dd39d6",
    transfer: { email: recipient.email, name: "Lunch", amount: "10", senderBank: source.$id, sharableId: "recipient-id" },
  });
  assert.equal(result.status, "retry");
  assert.deepEqual([...documents.keys()], [id]);
  assert.equal((await submitTransfer({ requestId: id })).status, "success");
  assert.equal((await submitTransfer({ requestId: id })).status, "success");
  assert.equal(submissions, 1);
  assert.equal(documents.get(ledgerId(id)).amount, "10.00");
});
