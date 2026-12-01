This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Render

The [Render Blueprint](render.yaml) creates one free Node.js Web Service for the Next.js UI and server actions. The app connects to your existing Appwrite project and uses Plaid and Dwolla in sandbox mode.

1. Push `render.yaml` to GitHub. In the Render dashboard, choose **New > Blueprint**, select this repository and branch, and deploy the Blueprint.
2. Open the service’s **Environment** tab and add the variables below. Choose **Save, rebuild, and deploy** so the build picks up the environment settings.
3. Open `/sign-in` on your Render URL and test sign-up, sign-in, and bank linking with sandbox data.

| Provider | Environment variables |
| --- | --- |
| Appwrite | `NEXT_PUBLIC_APPWRITE_ENDPOINT`, `NEXT_PUBLIC_APPWRITE_PROJECT_ID`, `NEXT_APPWRITE_KEY`, `APPWRITE_DATABASE_ID`, `APPWRITE_USER_COLLECTION_ID`, `APPWRITE_BANK_COLLECTION_ID`, `APPWRITE_TRANSACTION_COLLECTION_ID` |
| Plaid Sandbox | `PLAID_CLIENT_ID`, `PLAID_SECRET` |
| Dwolla Sandbox | `DWOLLA_KEY`, `DWOLLA_SECRET` |

The Blueprint sets `DWOLLA_ENV=sandbox`. If you have access to the Sentry project configured in `next.config.mjs`, you can also add `SENTRY_AUTH_TOKEN` for source map uploads. See [`.env.example`](.env.example) for the full example environment file.
