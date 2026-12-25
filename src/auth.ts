import "server-only";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { db } from "@/db/client";
import { accounts, users } from "@/db/schema";
import { createDemo } from "@/demo/data";
import { env } from "@/env";

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: env.AUTH_SECRET,
  adapter: DrizzleAdapter(db, { usersTable: users, accountsTable: accounts }),
  session: { strategy: "jwt" },
  pages: { signIn: "/signin", error: "/signin" },
  providers: [
    Google({
      clientId: env.AUTH_GOOGLE_ID,
      clientSecret: env.AUTH_GOOGLE_SECRET,
      // Whatever this returns is saved with the account. We never call Google's APIs, so
      // there is no reason to keep its tokens.
      account: () => ({}),
    }),
    // "Try demo". It takes no input, and only ever signs someone in as a brand new demo user.
    Credentials({
      id: "demo",
      credentials: {},
      authorize: async () => {
        const id = await createDemo(db);
        return id ? { id } : null;
      },
    }),
  ],
  callbacks: {
    signIn: ({ account, profile }) =>
      account?.provider === "demo" || profile?.email_verified === true,
    session({ session, token }) {
      // With an adapter, `sub` is our users.id rather than Google's id.
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
