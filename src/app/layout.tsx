import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { mono, sans, serif } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Splits",
  description: "Record shared expenses and settle up in the fewest payments.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <div className="mx-auto max-w-app">
          <header className="border-b border-line px-5 py-[18px]">
            <Link href="/" className="font-serif text-wordmark">
              Splits
            </Link>
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
