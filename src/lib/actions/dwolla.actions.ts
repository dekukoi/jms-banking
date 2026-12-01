import "server-only";

import { Client } from "dwolla-v2";

const getEnvironment = (): "production" | "sandbox" => {
  const environment = process.env.DWOLLA_ENV;

  switch (environment) {
    case "sandbox":
      return "sandbox";
    case "production":
      return "production";
    default:
      throw new Error("Invalid Dwolla environment");
  }
};

let dwollaClient: Client | undefined;

const getDwollaClient = () => {
  dwollaClient ??= new Client({
    environment: getEnvironment(),
    key: process.env.DWOLLA_KEY!,
    secret: process.env.DWOLLA_SECRET!,
  });

  return dwollaClient;
};

type DwollaResource = {
  id: string;
  correlationId?: string;
  _links?: { self?: { href: string } };
};

type DwollaCustomer = DwollaResource & { firstName: string; lastName: string; email: string };

function validResourceUrl(value: string, kind: "customers" | "funding-sources") {
  const url = new URL(value);
  const host = getEnvironment() === "sandbox" ? "api-sandbox.dwolla.com" : "api.dwolla.com";
  const prefix = `/${kind}/`;
  if (
    url.origin !== `https://${host}` || !url.pathname.startsWith(prefix) ||
    !/^[0-9a-f-]{36}$/i.test(url.pathname.slice(prefix.length))
  ) {
    throw new Error("Invalid Dwolla resource");
  }
  return url.href;
}

export async function findDwollaCustomer(email: string, correlationId: string) {
  const limit = 100;
  let unboundCustomer = false;
  for (let offset = 0; ; offset += limit) {
    const response = await getDwollaClient().get("customers", {
      search: email,
      limit: String(limit),
      offset: String(offset),
    });
    const customers: DwollaCustomer[] = response.body._embedded?.customers ?? [];
    for (const customer of customers) {
      if (customer.email.toLowerCase() !== email) continue;
      if (customer.correlationId !== correlationId) {
        unboundCustomer = true;
        continue;
      }
      const href = customer._links?.self?.href;
      if (!href) throw new Error("Dwolla customer is missing its resource location");
      return { firstName: customer.firstName, lastName: customer.lastName, url: validResourceUrl(href, "customers") };
    }
    if (customers.length < limit || offset + customers.length >= response.body.total) break;
  }
  if (unboundCustomer) throw new Error("Existing Dwolla customer requires identity reconciliation");
  return null;
}

export async function createDwollaCustomer(
  customer: Omit<SignUpParams, "password">,
  correlationId: string,
) {
  const response = await getDwollaClient().post(
    "customers",
    { ...customer, type: "personal", correlationId },
    { "Idempotency-Key": correlationId },
  );
  const url = response.headers.get("location");
  if (!url) throw new Error("Dwolla customer is missing its resource location");
  return validResourceUrl(url, "customers");
}

function dwollaErrors(error: unknown): Array<{ code?: string; _links?: { about?: { href?: string } } }> {
  if (!error || typeof error !== "object" || !("body" in error)) return [];
  const body = error.body;
  if (!body || typeof body !== "object") return [];
  if ("_embedded" in body && body._embedded && typeof body._embedded === "object" &&
    "errors" in body._embedded && Array.isArray(body._embedded.errors)) {
    return body._embedded.errors;
  }
  return [body];
}

export async function addFundingSource(customerId: string, plaidToken: string, name: string) {
  try {
    const response = await getDwollaClient().post(
      `customers/${encodeURIComponent(customerId)}/funding-sources`,
      { name, plaidToken },
    );
    const url = response.headers.get("location");
    if (!url) throw new Error("Dwolla funding source is missing its resource location");
    return validResourceUrl(url, "funding-sources");
  } catch (error) {
    const duplicate = dwollaErrors(error).find((entry) => entry.code === "DuplicateResource");
    const url = duplicate?._links?.about?.href;
    if (!url) throw error;
    const verifiedUrl = validResourceUrl(url, "funding-sources");
    const sources = await getDwollaClient().get(
      `customers/${encodeURIComponent(customerId)}/funding-sources`,
      { removed: "false" },
    );
    const fundingSources: Array<DwollaResource & { removed?: boolean }> =
      sources.body._embedded?.["funding-sources"] ?? [];
    if (!fundingSources.some((source) =>
      source.id === new URL(verifiedUrl).pathname.split("/").pop() && !source.removed,
    )) throw error;

    return verifiedUrl;
  }
}

export async function hasDwollaTransfer(customerId: string, correlationId: string) {
  const response = await getDwollaClient().get(
    `customers/${encodeURIComponent(customerId)}/transfers`,
    { correlationId },
  );
  const transfers: DwollaResource[] = response.body._embedded?.transfers ?? [];
  return transfers.some((transfer) => transfer.correlationId === correlationId);
}

export async function createTransfer(
  sourceFundingSourceUrl: string,
  destinationFundingSourceUrl: string,
  amount: string,
  correlationId: string,
) {
  const response = await getDwollaClient().post(
    "transfers",
    {
      _links: {
        source: { href: validResourceUrl(sourceFundingSourceUrl, "funding-sources") },
        destination: { href: validResourceUrl(destinationFundingSourceUrl, "funding-sources") },
      },
      amount: { currency: "USD", value: amount },
      correlationId,
    },
    { "Idempotency-Key": correlationId },
  );
  if (!response.headers.get("location")) throw new Error("Dwolla transfer is missing its resource location");
}
