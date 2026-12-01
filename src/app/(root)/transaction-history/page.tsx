import HeaderBox from "@/components/HeaderBox";
import { Pagination } from "@/components/Pagination";
import TransactionsTable from "@/components/TransactionsTable";
import { BankTabItem } from "@/components/BankTabItem";
import { getAccount, getAccounts } from "@/lib/actions/bank.actions";
import { formatAmount } from "@/lib/utils";
import { notFound } from "next/navigation";

const TransactionHistory = async ({
  searchParams: { id, page },
}: SearchParamProps) => {
  const accounts = await getAccounts();
  if (!accounts) return <p role="status">Bank accounts are currently unavailable.</p>;

  const appwriteItemId = typeof id === "string" ? id : accounts.data[0]?.appwriteItemId;
  const account = appwriteItemId ? await getAccount({ appwriteItemId }) : null;
  if (typeof id === "string" && !account) notFound();

  const rowsPerPage = 10;
  const transactions = account?.transactions ?? [];
  const totalPages = Math.ceil(transactions.length / rowsPerPage);
  const currentPage = Math.min(
    totalPages || 1,
    Math.max(1, Number.parseInt(typeof page === "string" ? page : "", 10) || 1),
  );
  const currentTransactions = transactions.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  return (
    <div className="transactions">
      <div className="transactions-header">
        <HeaderBox title="Transaction History" subtext="See your bank details and transactions." />
      </div>

      {accounts.data.length > 1 && (
        <nav aria-label="Bank accounts" className="recent-transactions-tablist">
          {accounts.data.map((item) => (
            <BankTabItem
              key={item.appwriteItemId}
              account={item}
              appwriteItemId={appwriteItemId}
              pathname="/transaction-history"
            />
          ))}
        </nav>
      )}

      {account ? (
        <div className="space-y-6">
          <div className="transactions-account">
            <div className="flex flex-col gap-2">
              <h2 className="text-18 font-bold text-white">{account.data.name}</h2>
              <p className="text-14 text-blue-25">{account.data.officialName}</p>
              <p className="text-14 font-semibold tracking-[1.1px] text-white">
                ●●●● ●●●● ●●●● {account.data.mask}
              </p>
            </div>
            <div className="transactions-account-balance">
              <p className="text-14">Current balance</p>
              <p className="text-24 text-center font-bold">{formatAmount(account.data.currentBalance)}</p>
            </div>
          </div>

          <section className="flex w-full flex-col gap-6">
            {currentTransactions.length > 0
              ? <TransactionsTable transactions={currentTransactions} />
              : <p>No transactions yet.</p>}
            {totalPages > 1 && <Pagination totalPages={totalPages} page={currentPage} />}
          </section>
        </div>
      ) : <p>Connect a bank account to see its transactions.</p>}
    </div>
  );
};

export default TransactionHistory;
