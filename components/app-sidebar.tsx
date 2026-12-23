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
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "@/components/ui/sidebar";

type Who = "all" | "guest" | "user" | string[];

const items: { title: string; url: string; icon: typeof Home; who: Who }[] = [
  { title: "Home", url: "/", icon: Home, who: "all" },
  { title: "Offers", url: "/offers", icon: Briefcase, who: ["candidate", "recruiter", "admin"] },
  { title: "Ranking", url: "/ranking", icon: ListOrdered, who: ["recruiter", "admin"] },
  { title: "Memory", url: "/memory", icon: Brain, who: ["recruiter", "admin"] },
  { title: "Administration", url: "/administration", icon: Shield, who: ["admin"] },
  { title: "Profile", url: "/profile", icon: User, who: ["candidate"] },
  { title: "Counter", url: "/counter", icon: Plus, who: "all" },
  { title: "Register", url: "/register", icon: UserPlus, who: "guest" },
  { title: "Login", url: "/login", icon: LogIn, who: "guest" },
  { title: "Logout", url: "/logout", icon: LogOut, who: "user" },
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
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarMenu>
            {items
              .filter((item) => visible(item.who, role))
              .map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton render={<Link href={item.url} />}>
                    <item.icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}