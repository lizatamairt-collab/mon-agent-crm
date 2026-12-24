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
  LogOut,
  Plus,
  Shield,
  User,
  UserPlus,
  Search,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "@/components/ui/sidebar";

type Who = "all" | "guest" | "user" | string[];

const items: { title: string; url: string; icon: typeof Home; who: Who }[] = [
  { title: "Accueil", url: "/", icon: Home, who: "all" },
  { title: "Offres", url: "/offers", icon: Briefcase, who: ["candidate", "recruiter", "admin"] },
  { title: "Classement", url: "/ranking", icon: ListOrdered, who: ["recruiter", "admin"] },
  { title: "Recherche", url: "/search", icon: Search, who: ["recruiter", "admin"] },
  { title: "Mémoire", url: "/memory", icon: Brain, who: ["recruiter", "admin"] },
  { title: "Administration", url: "/administration", icon: Shield, who: ["admin"] },
  { title: "Mon profil", url: "/profile", icon: User, who: ["candidate"] },
  { title: "Compteur", url: "/counter", icon: Plus, who: "all" },
  { title: "Créer un compte", url: "/register", icon: UserPlus, who: "guest" },
  { title: "Se connecter", url: "/login", icon: LogIn, who: "guest" },
  { title: "Se déconnecter", url: "/logout", icon: LogOut, who: "user" },
];

function visible(who: Who, role: string | null) {
  if (who === "all") return true;
  if (who === "guest") return role === null;
  if (who === "user") return role !== null;
  return role !== null && who.includes(role);
}

export function AppSidebar() {
  const pathname = usePathname();
  const [role, setRole] = useState<string | null>(null);

  // Relu à chaque changement de page : le menu suit les connexions et déconnexions
  useEffect(() => {
    (async () => {
      const res = await fetch("/api/django/me");
      setRole(res.ok ? (await res.json()).role : null);
    })();
  }, [pathname]);

  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center gap-3 px-2 py-3">
          <span
            aria-hidden
            className="relative h-8 w-8 shrink-0 rounded-[5px] border border-sidebar-border"
          >
            <span className="absolute inset-x-1.5 top-2 h-px bg-sidebar-foreground/50" />
            <span className="absolute inset-x-1.5 top-4 h-2 bg-[var(--mark)]" />
          </span>
          <div className="leading-tight">
            <p className="font-semibold text-sidebar-foreground">Mon Agent CRM</p>
            <p className="text-xs text-sidebar-foreground/70">Recrutement assisté par IA</p>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {items
              .filter((item) => visible(item.who, role))
              .map((item) => (
                <SidebarMenuButton
                  key={item.title}
                  isActive={pathname === item.url}
                  render={<Link href={item.url} />}
                >
                  <item.icon />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}