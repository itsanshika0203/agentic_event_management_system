"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BotMessageSquareIcon,
  CalendarDaysIcon,
  ClipboardListIcon,
  LayoutGridIcon,
  MapPinIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand";
import { useAuth } from "@/lib/auth";
import { LogoIcon } from "@/components/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const primaryItems = [
  { title: "Dashboard", path: "/dashboard", icon: LayoutGridIcon },
  { title: "Events", path: "/events", icon: CalendarDaysIcon },
  { title: "Venues", path: "/venues", icon: MapPinIcon },
  { title: "My Registrations", path: "/registrations", icon: ClipboardListIcon },
  { title: "AI Assistant", path: "/ai-assistant", icon: BotMessageSquareIcon },
];

const adminItems = [
  { title: "Users", path: "/admin/users", icon: UsersIcon },
  { title: "Agent Activity", path: "/admin/agent-activity", icon: ShieldCheckIcon },
];

export function AppSidebar() {
  const pathname = usePathname();
  const { role } = useAuth();

  return (
    <Sidebar
      className={cn(
        "*:data-[slot=sidebar-inner]:bg-background",
        "*:data-[slot=sidebar-inner]:dark:bg-[radial-gradient(60%_18%_at_10%_0%,--theme(--color-foreground/.08),transparent)]",
        "**:data-[slot=sidebar-menu-button]:[&>span]:text-foreground/75"
      )}
      collapsible="icon"
      variant="sidebar"
    >
      <SidebarHeader className="h-14 justify-center border-b px-2">
        <SidebarMenuButton render={<Link href="/" />}>
          <LogoIcon />
          <span className="font-semibold text-foreground!">{BRAND.name}</span>
        </SidebarMenuButton>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarMenu>
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.path ||
                (item.path !== "/dashboard" && pathname.startsWith(`${item.path}/`));
              return (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    isActive={active}
                    tooltip={item.title}
                    render={<Link href={item.path} />}
                  >
                    <Icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>

        {role === "ADMIN" && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarMenu>
              {adminItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.path || pathname.startsWith(`${item.path}/`);
                return (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton
                      isActive={active}
                      tooltip={item.title}
                      render={<Link href={item.path} />}
                    >
                      <Icon />
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="gap-0 border-t p-2">
        <div className="px-2 py-2 transition-opacity group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:opacity-0">
          <p className="text-nowrap text-[10px] text-muted-foreground">
            {BRAND.name} &middot; {BRAND.tagline}
          </p>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
