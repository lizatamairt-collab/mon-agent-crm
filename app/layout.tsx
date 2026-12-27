import type { Metadata } from "next";
import { Newsreader, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

import { Topbar } from "@/components/topbar";
import { Dock } from "@/components/dock";
import { Chat } from "@/components/chat";
import { PendingActions } from "@/components/pending-actions";

const ui = Schibsted_Grotesk({ variable: "--font-ui", subsets: ["latin"] });
const quote = Newsreader({
  variable: "--font-quote",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Mon Agent CRM",
  description: "Application de recrutement assistée par un agent IA",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`${ui.variable} ${quote.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Topbar />
        <main className="mx-auto w-full max-w-6xl px-5 pb-32 pt-8 md:px-8">{children}</main>
        <Dock />
        <PendingActions />
        <Chat />
      </body>
    </html>
  );
}