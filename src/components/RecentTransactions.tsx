import Link from "next/link";
import { BankTabItem } from "./BankTabItem";
import BankInfo from "./BankInfo";
import TransactionsTable from "./TransactionsTable";
import { Pagination } from "./Pagination";

const RecentTransactions = ({
  accounts,
  transactions,
  appwriteItemId,
  page,
}: RecentTransactionsProps) => {
  const rowsPerPage = 5;
  const totalPages = Math.ceil(transactions.length / rowsPerPage);
  const currentPage = Math.min(page, totalPages || 1);
  const currentTransactions = transactions.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const account = accounts.find((item) => item.appwriteItemId === appwriteItemId);

  return (
    <section className="recent-transactions">
      <header className="flex items-center justify-between">
        <h2 className="recent-transactions-label">Recent Transactions</h2>
        {account && (
          <Link
            href={{ pathname: "/transaction-history", query: { id: account.appwriteItemId } }}
            className="view-all-btn"
          >
            View All
          </Link>
        )}
      </header>

      {account ? (
        <div className="space-y-4">
          <nav aria-label="Bank accounts" className="recent-transactions-tablist">
            {accounts.map((item) => (
              <BankTabItem key={item.appwriteItemId} account={item} appwriteItemId={appwriteItemId} pathname="/" />
            ))}
          </nav>
          <BankInfo account={account} appwriteItemId={appwriteItemId} type="full" />
          {currentTransactions.length > 0
            ? <TransactionsTable transactions={currentTransactions} />
            : <p>No transactions yet.</p>}
          {totalPages > 1 && <Pagination totalPages={totalPages} page={currentPage} />}
        </div>
      ) : <p>Connect a bank account to see recent transactions.</p>}
    </section>
  );
};

export default RecentTransactions;
