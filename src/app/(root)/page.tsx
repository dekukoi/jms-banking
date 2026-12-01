import HeaderBox from "@/components/HeaderBox";
import RecentTransactions from "@/components/RecentTransactions";
import RightSidebar from "@/components/RightSidebar";
import TotalBalanceBox from "@/components/TotalBalanceBox";
import { getAccount, getAccounts } from "@/lib/actions/bank.actions";
import { getSignedInProfile, publicProfile } from "@/lib/banking";
import { notFound } from "next/navigation";

const Home = async ({ searchParams: { id, page } }: SearchParamProps) => {
  const [profile, accounts] = await Promise.all([getSignedInProfile(), getAccounts()]);
  if (!profile) return null;
  if (!accounts) return <p role="status">Bank accounts are currently unavailable.</p>;

  const appwriteItemId = typeof id === "string" ? id : accounts.data[0]?.appwriteItemId;
  const account = appwriteItemId ? await getAccount({ appwriteItemId }) : null;
  if (typeof id === "string" && !account) notFound();

  const currentPage = Math.max(1, Number.parseInt(typeof page === "string" ? page : "", 10) || 1);
  const transactions = account?.transactions ?? [];

  return (
    <section className="home">
      <div className="home-content">
        <header className="home-header">
          <HeaderBox
            type="greeting"
            title="Welcome"
            user={profile.firstName}
            subtext="See your balances and recent transactions."
          />
          <TotalBalanceBox
            accounts={accounts.data}
            totalBanks={accounts.totalBanks}
            totalCurrentBalance={accounts.totalCurrentBalance}
          />
        </header>
        <RecentTransactions
          accounts={accounts.data}
          transactions={transactions}
          appwriteItemId={appwriteItemId}
          page={currentPage}
        />
      </div>
      <RightSidebar user={publicProfile(profile)} transactions={transactions} banks={accounts.data.slice(0, 2)} />
    </section>
  );
};

export default Home;
