"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SidebarTrigger } from "@/components/ui/sidebar";

const ROLE_LABEL: Record<string, string> = {
  candidate: "Candidat",
  recruiter: "Recruteur",
  admin: "Administrateur",
};

const TITLES: Record<string, string> = {
  "/": "Accueil",
  "/offers": "Offres",
  "/ranking": "Classement",
  "/memory": "Mémoire de l'assistant",
  "/administration": "Administration",
  "/profile": "Mon profil",
  "/counter": "Compteur",
  "/login": "Connexion",
  "/register": "Création de compte",
  "/search": "Recherche dans les CV",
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

  const title = pathname.startsWith("/interview") ? "Questions d'entretien" : (TITLES[pathname] ?? "");

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur">
      <SidebarTrigger />
      <span className="text-sm text-muted-foreground">{title}</span>
      <div className="ml-auto flex items-center gap-4 text-sm">
        {me ? (
          <>
            <span>
              <span className="font-medium">{me.username}</span>{" "}
              <span className="text-muted-foreground">{ROLE_LABEL[me.role ?? ""] ?? "Sans rôle"}</span>
            </span>
            <Link href="/logout" className="underline underline-offset-4">Se déconnecter</Link>
          </>
        ) : (
          <Link href="/login" className="underline underline-offset-4">Se connecter</Link>
        )}
      </div>
    </header>
  );
}