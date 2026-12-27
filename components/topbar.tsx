"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Sparkles } from "lucide-react";

const ROLE_LABEL: Record<string, string> = {
  candidate: "Candidat",
  recruiter: "Recruteur",
  admin: "Administrateur",
};

export function Topbar() {
  const pathname = usePathname();
  const [me, setMe] = useState<{ username: string; role: string | null } | null>(null);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/django/me");
      setMe(res.ok ? await res.json() : null);
    })();
  }, [pathname]);

  return (
    <header className="sticky top-0 z-30 border-b bg-[rgba(6,10,31,0.6)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5 md:px-8">
        <Link href="/" className="flex items-center gap-3">
          <span
            aria-hidden
            className="glow-ring grid h-9 w-9 place-items-center rounded-xl bg-[rgba(124,92,255,0.18)]"
          >
            <Sparkles className="h-4 w-4 text-[#b9adff]" />
          </span>
          <span className="leading-tight">
            <span className="block font-semibold">Mon Agent CRM</span>
            <span className="block text-xs text-muted-foreground">Recrutement assisté par IA</span>
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-3 text-sm">
          {me ? (
            <>
              <span className="glass rounded-full px-3 py-1.5">
                <span className="font-medium">{me.username}</span>{" "}
                <span className="text-[#a99bff]">{ROLE_LABEL[me.role ?? ""] ?? "Sans rôle"}</span>
              </span>
              <Link
                href="/logout"
                aria-label="Se déconnecter"
                className="flex items-center gap-2 text-muted-foreground hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Se déconnecter</span>
              </Link>
            </>
          ) : (
            <Link href="/login" className="underline underline-offset-4">
              Se connecter
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}