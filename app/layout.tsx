import type { Metadata } from "next";
import { Newsreader, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Topbar } from "@/components/topbar";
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
        <Chat>
          <SidebarProvider>
            <AppSidebar />
            <SidebarInset>
              <Topbar />
              <main className="mx-auto w-full max-w-6xl px-6 py-8">{children}</main>
            </SidebarInset>
          </SidebarProvider>
          <PendingActions />
        </Chat>
      </body>
    </html>
  );
}