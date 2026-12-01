"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { type PlaidLinkOnSuccess, usePlaidLink } from "react-plaid-link";
import { createLinkToken, exchangePublicToken } from "@/lib/actions/user.actions";
import { Button } from "./ui/button";

const PlaidLink = ({ variant }: PlaidLinkProps) => {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState("");
  const [linking, setLinking] = useState(false);

  const loadToken = useCallback(async () => {
    try {
      const response = await createLinkToken();
      setToken(response?.linkToken ?? "");
      if (response) return;

      setNotice("Bank linking is currently unavailable.");
    } catch {
      setNotice("Bank linking is currently unavailable.");
    }
  }, []);

  useEffect(() => {
    void loadToken();
  }, [loadToken]);

  const onSuccess = useCallback<PlaidLinkOnSuccess>(async (publicToken, metadata) => {
    setLinking(true);
    setNotice("");
    try {
      const result = await exchangePublicToken({
        publicToken,
        accountIds: metadata.accounts.map(({ id }) => id),
      });
      if (result.status === "success") {
        router.push("/");
        router.refresh();
        return;
      }

      if (result.status === "incomplete" && result.linked > 0) {
        setNotice("Some accounts were connected. Open Link again to retry the remaining accounts.");
        router.refresh();
      } else {
        setNotice("We couldn't connect the selected accounts. Please try again.");
      }
      await loadToken();
    } catch {
      setNotice("We couldn't connect the selected accounts. Please try again.");
      await loadToken();
    } finally {
      setLinking(false);
    }
  }, [loadToken, router]);

  const { open, ready } = usePlaidLink({ token, onSuccess });
  const buttonClass = variant === "primary" ? "plaidlink-primary"
    : variant === "ghost" ? "plaidlink-ghost" : "plaidlink-default";

  return (
    <>
      <Button
        type="button"
        onClick={() => open()}
        disabled={!ready || linking}
        variant={variant === "ghost" ? "ghost" : "default"}
        className={buttonClass}
      >
        {variant !== "primary" &&
          <Image src="/icons/connect-bank.svg" alt="" width={24} height={24} />}
        <span className={variant === "ghost" ? "hidden xl:block" : undefined}>
          {linking ? "Connecting…" : "Connect bank"}
        </span>
      </Button>
      {notice && <p role="status" className="text-sm text-red-600">{notice}</p>}
    </>
  );
};

export default PlaidLink;
