import BankCard from "@/components/BankCard";
import HeaderBox from "@/components/HeaderBox";
import { getAccounts } from "@/lib/actions/bank.actions";
import { getSignedInProfile } from "@/lib/banking";
 
const MyBanks = async () => {
  const [profile, accounts] = await Promise.all([getSignedInProfile(), getAccounts()]);
  if (!profile) return null;
  return (
    <section className="flex">
      <div className="my-banks">
        <HeaderBox
          title="My Bank Accounts"
          subtext="Manage your bank accounts and transactions."
        />

        <div className="space-y-4">
          <h2 className="header-2">Your cards</h2>
          <div className="flex flex-wrap gap-6">
            {accounts && accounts.data.map((a: Account) => (
              <BankCard 
                key={a.appwriteItemId}
                account={a}
                userName={`${profile.firstName} ${profile.lastName}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default MyBanks;
