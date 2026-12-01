// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

const providerEndpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const isBankingProvider = (url: string) =>
  /:\/\/(?:[a-z0-9-]+\.)?(?:plaid|dwolla)\.com(?:[:/]|$)/i.test(url) ||
  (!!providerEndpoint && url.startsWith(providerEndpoint));

Sentry.init({
  dsn: "https://3d1ab33e2f62f2f4d934cf1b907d818a@o4511073418215424.ingest.de.sentry.io/4511073418674256",

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 1,

  // Enable logs to be sent to Sentry
  enableLogs: true,

  // Enable sending user PII (Personally Identifiable Information)
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false,
  integrations: [
    Sentry.httpIntegration({ ignoreOutgoingRequests: isBankingProvider, maxIncomingRequestBodySize: "none" }),
    Sentry.nativeNodeFetchIntegration({ ignoreOutgoingRequests: isBankingProvider }),
    Sentry.requestDataIntegration({ include: { data: false, headers: false, cookies: false, query_string: false } }),
  ],
});
