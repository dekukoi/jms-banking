import "server-only";

import { Account, Client, Databases } from "node-appwrite";
import { cookies } from "next/headers";

function createClient() {
  return new Client()
    .setEndpoint(process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT!)
    .setProject(process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID!);
}

export function createSessionClient(secret = cookies().get("appwrite-session")?.value) {
  if (!secret) throw new Error("No Appwrite session");

  return { account: new Account(createClient().setSession(secret)) };
}

export function createAdminClient() {
  const client = createClient().setKey(process.env.NEXT_APPWRITE_KEY!);

  return { account: new Account(client), database: new Databases(client) };
}
