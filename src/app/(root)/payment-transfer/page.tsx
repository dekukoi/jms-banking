import HeaderBox from "@/components/HeaderBox";
import PaymentTransferForm from "@/components/PaymentTransferForm";
import { getAccounts } from "@/lib/actions/bank.actions";
import { getPendingTransfers } from "@/lib/actions/transaction.actions";

const Transfer = async () => {
  const [accounts, pendingTransfers] = await Promise.all([
    getAccounts(),
    getPendingTransfers().catch(() => {
      console.error("Could not read unconfirmed payments");
      return null;
    }),
  ]);
  if (!accounts || !pendingTransfers) return <p role="status">Payments are currently unavailable.</p>;

  return (
    <section className="payment-transfer">
      <HeaderBox
        title="Payment Transfer"
        subtext="Send money to another bank account."
      />
      <section className="size-full pt-5">
        <PaymentTransferForm accounts={accounts.data} pendingTransfers={pendingTransfers} />
      </section>
    </section>
  );
};

export default Transfer;
