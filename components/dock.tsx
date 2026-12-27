"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Brain,
  Briefcase,
  Home,
  ListOrdered,
  LogIn,
  Search,
  Shield,
  User,
  UserPlus,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Who = "all" | "guest" | string[];

const items: { title: string; url: string; icon: LucideIcon; who: Who }[] = [
  { title: "Accueil", url: "/", icon: Home, who: "all" },
  { title: "Offres", url: "/offers", icon: Briefcase, who: ["candidate", "recruiter", "admin"] },
  { title: "Classement", url: "/ranking", icon: ListOrdered, who: ["recruiter", "admin"] },
  { title: "Recherche", url: "/search", icon: Search, who: ["recruiter", "admin"] },
  { title: "Mémoire", url: "/memory", icon: Brain, who: ["recruiter", "admin"] },
  { title: "Administration", url: "/administration", icon: Shield, who: ["admin"] },
  { title: "Mon profil", url: "/profile", icon: User, who: ["candidate"] },
  { title: "Se connecter", url: "/login", icon: LogIn, who: "guest" },
  { title: "Créer un compte", url: "/register", icon: UserPlus, who: "guest" },
];

function visible(who: Who, role: string | null) {
  if (who === "all") return true;
  if (who === "guest") return role === null;
  return role !== null && who.includes(role);
}

export function Dock() {
  const pathname = usePathname();
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/django/me");
      setRole(res.ok ? (await res.json()).role : null);
    })();
  }, [pathname]);

  return (
    <nav
      aria-label="Navigation principale"
      className="glass fixed bottom-4 left-1/2 z-40 max-w-[calc(100vw-8rem)] -translate-x-1/2 overflow-x-auto rounded-2xl p-1.5"
    >
      <ul className="flex items-center gap-1">
        {items
          .filter((item) => visible(item.who, role))
          .map((item) => {
            const active =
              item.url === "/"
                ? pathname === "/"
                : pathname.startsWith(item.url) ||
                  (item.url === "/ranking" && pathname.startsWith("/interview"));
            return (
              <li key={item.url}>
                <Link
                  href={item.url}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-w-20 flex-col items-center gap-1 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-medium ${
                    active
                      ? "glow-ring bg-[rgba(124,92,255,0.22)] text-white"
                      : "text-muted-foreground hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.title}
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}