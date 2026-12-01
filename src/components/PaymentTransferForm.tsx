"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";

import { submitTransfer } from "@/lib/actions/payment.actions";
import { transferSchema } from "@/lib/transfer";
import { formatAmount, formatDateTime } from "@/lib/utils";

import { BankDropdown } from "./BankDropdown";
import { Button } from "./ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./ui/form";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

type TransferFields = z.infer<typeof transferSchema>;
type Submission = Parameters<typeof submitTransfer>[0];

const PaymentTransferForm = ({ accounts, pendingTransfers }: PaymentTransferFormProps) => {
  const router = useRouter();
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState<string>();
  const [retry, setRetry] = useState<Submission>();
  const [notice, setNotice] = useState("");

  const form = useForm<TransferFields>({
    resolver: zodResolver(transferSchema),
    defaultValues: {
      name: "",
      email: "",
      amount: "",
      senderBank: accounts[0]?.appwriteItemId ?? "",
      sharableId: "",
    },
  });

  const send = async (submission: Submission) => {
    if (inFlight.current) return;

    inFlight.current = true;
    setSubmitting(submission.requestId);
    setNotice("");

    try {
      const result = await submitTransfer(submission);
      if (result.status === "success") {
        setRetry(undefined);
        form.reset();
        router.push("/");
        router.refresh();
      } else if (result.status === "invalid") {
        setRetry(undefined);
        setNotice("Check the source account, recipient email, and shareable ID.");
      } else if (result.status === "unconfirmed") {
        setRetry(submission);
        setNotice("We couldn't confirm this payment. Check its status before creating another payment.");
      } else {
        setRetry(submission);
        setNotice("We couldn't confirm this payment yet. Resume the saved request to check its status.");
      }
    } catch {
      setRetry(submission);
      setNotice("We couldn't confirm this payment yet. Resume the same request to check its status.");
    } finally {
      inFlight.current = false;
      setSubmitting(undefined);
    }
  };

  const submit = (transfer: TransferFields) => send(retry ?? { requestId: crypto.randomUUID(), transfer });

  return (
    <>
      {pendingTransfers.length > 0 && (
        <section className="mb-6 space-y-3" aria-label="Unconfirmed transfers">
          <h2 className="text-18 font-semibold text-gray-900">Unconfirmed transfers</h2>
          {pendingTransfers.map(({ id, name, amount, date }) => (
            <div key={id} className="flex flex-wrap items-center gap-3">
              <span>{name} · {formatAmount(Number(amount))} · {formatDateTime(new Date(date)).dateTime}</span>
              <Button
                type="button"
                variant="outline"
                disabled={!!submitting || !!retry}
                onClick={() => send({ requestId: id })}
              >
                {submitting === id ? "Checking…" : "Resume transfer"}
              </Button>
            </div>
          ))}
        </section>
      )}
      {notice && <p role="status" className="mb-4 text-sm text-red-600">{notice}</p>}
      {retry && (
        <Button className="mb-4" type="button" disabled={!!submitting} onClick={() => send(retry)}>
          {submitting ? "Checking…" : "Resume transfer"}
        </Button>
      )}
      {accounts.length === 0 && <p>Connect a bank account to send a payment.</p>}
      {accounts.length > 0 && !retry && (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="flex flex-col">
            <FormField
              control={form.control}
              name="senderBank"
              render={({ field }) => (
                <FormItem className="border-t border-gray-200">
                  <div className="payment-transfer_form-item pb-6 pt-5">
                    <div className="payment-transfer_form-content">
                      <FormLabel className="text-14 font-medium text-gray-700">
                        Select Source Bank
                      </FormLabel>
                      <FormDescription className="text-12 font-normal text-gray-600">
                        Select the bank account you want to transfer funds from
                      </FormDescription>
                    </div>
                    <div className="flex w-full flex-col">
                      <FormControl>
                        <BankDropdown
                          accounts={accounts}
                          value={field.value}
                          onChange={field.onChange}
                          otherStyles="!w-full"
                        />
                      </FormControl>
                      <FormMessage className="text-12 text-red-500" />
                    </div>
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="border-t border-gray-200">
                  <div className="payment-transfer_form-item pb-6 pt-5">
                    <div className="payment-transfer_form-content">
                      <FormLabel className="text-14 font-medium text-gray-700">
                        Transfer Note (Optional)
                      </FormLabel>
                      <FormDescription className="text-12 font-normal text-gray-600">
                        Please provide any additional information or instructions
                        related to the transfer
                      </FormDescription>
                    </div>
                    <div className="flex w-full flex-col">
                      <FormControl>
                        <Textarea
                          placeholder="Write a short note here"
                          className="input-class"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-12 text-red-500" />
                    </div>
                  </div>
                </FormItem>
              )}
            />

            <div className="payment-transfer_form-details">
              <h2 className="text-18 font-semibold text-gray-900">
                Bank account details
              </h2>
              <p className="text-16 font-normal text-gray-600">
                Enter the bank account details of the recipient
              </p>
            </div>

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className="border-t border-gray-200">
                  <div className="payment-transfer_form-item py-5">
                    <FormLabel className="text-14 w-full max-w-[280px] font-medium text-gray-700">
                      Recipient&apos;s Email Address
                    </FormLabel>
                    <div className="flex w-full flex-col">
                      <FormControl>
                        <Input
                          placeholder="ex: johndoe@gmail.com"
                          className="input-class"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-12 text-red-500" />
                    </div>
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="sharableId"
              render={({ field }) => (
                <FormItem className="border-t border-gray-200">
                  <div className="payment-transfer_form-item pb-5 pt-6">
                    <FormLabel className="text-14 w-full max-w-[280px] font-medium text-gray-700">
                      Recipient&apos;s Shareable ID
                    </FormLabel>
                    <div className="flex w-full flex-col">
                      <FormControl>
                        <Input
                          placeholder="Enter the ID shared by the recipient"
                          className="input-class"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-12 text-red-500" />
                    </div>
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem className="border-y border-gray-200">
                  <div className="payment-transfer_form-item py-5">
                    <FormLabel className="text-14 w-full max-w-[280px] font-medium text-gray-700">
                      Amount
                    </FormLabel>
                    <div className="flex w-full flex-col">
                      <FormControl>
                        <Input
                          placeholder="ex: 5.00"
                          className="input-class"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-12 text-red-500" />
                    </div>
                  </div>
                </FormItem>
              )}
            />

            <div className="payment-transfer_btn-box">
              <Button type="submit" className="payment-transfer_btn" disabled={!!submitting}>
                {submitting ? (
                  <>
                    <Loader2 size={20} className="animate-spin" /> &nbsp; Sending...
                  </>
                ) : (
                  "Transfer Funds"
                )}
              </Button>
            </div>
          </form>
        </Form>
      )}
    </>
  );
};

export default PaymentTransferForm;