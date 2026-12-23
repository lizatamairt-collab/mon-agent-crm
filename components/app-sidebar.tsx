import Link from "next/link";
import {
  Brain,
  Briefcase,
  Home,
  ListOrdered,
  LogIn,
  LogOut,
  Plus,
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

const items = [
  { title: "Home", url: "/", icon: Home },
  { title: "Offers", url: "/offers", icon: Briefcase },
  { title: "Ranking", url: "/ranking", icon: ListOrdered },
  { title: "Memory", url: "/memory", icon: Brain },
  { title: "Profile", url: "/profile", icon: User },
  { title: "Counter", url: "/counter", icon: Plus },
  { title: "Register", url: "/register", icon: UserPlus },
  { title: "Login", url: "/login", icon: LogIn },
  { title: "Logout", url: "/logout", icon: LogOut },
];

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarMenu>
            {items.map((item) => (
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