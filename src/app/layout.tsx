import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { THEME_COOKIE } from "@/lib/theme";
import { mono, rupee, sans, serif } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Splits",
  description: "Record shared expenses, see who owes what, and settle up.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  return (
    <html
      lang="en-IN"
      data-theme={theme}
      className={`${serif.variable} ${rupee.variable} ${sans.variable} ${mono.variable}`}
    >
      <body>
        <div className="mx-auto flex min-h-dvh max-w-app flex-col">{children}</div>
      </body>
    </html>
  );
}
