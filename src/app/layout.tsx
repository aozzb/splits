import type { Metadata } from "next";
import type { ReactNode } from "react";
import { mono, rupee, sans, serif } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Splits",
  description: "Record shared expenses, see who owes what, and settle up.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en-IN"
      className={`${serif.variable} ${rupee.variable} ${sans.variable} ${mono.variable}`}
    >
      <body>
        <div className="mx-auto flex min-h-dvh max-w-app flex-col">{children}</div>
      </body>
    </html>
  );
}
