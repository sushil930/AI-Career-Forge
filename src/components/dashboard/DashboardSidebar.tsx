import { Link, useLocation } from "react-router-dom";
import {
  FileText,
  Home,
  BarChart,
  Upload,
  HelpCircle,
  FileEdit,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { BrandMark } from "@/components/Navbar";

export function DashboardSidebar() {
  const location = useLocation();

  const menuItems = [
    {
      title: "Overview",
      path: "/dashboard",
      icon: Home,
    },
    {
      title: "Resume analysis",
      path: "/dashboard/analyze",
      icon: Upload,
    },
    {
      title: "Resume builder",
      path: "/dashboard/builder",
      icon: FileText,
    },
    {
      title: "Job match",
      path: "/dashboard/job-match",
      icon: BarChart,
    },
    {
      title: "Cover letters",
      path: "/dashboard/cover-letter",
      icon: FileEdit,
    },
    {
      title: "Help & tips",
      path: "/dashboard/help",
      icon: HelpCircle,
    },
  ];

  const isActive = (path: string) => location.pathname === path;

  return (
    <Sidebar className="bg-white border-r border-black/[0.08]">
      <SidebarRail className="bg-white border-r border-black/[0.08]" />

      <SidebarHeader className="border-b border-black/[0.08] h-14 px-4 flex justify-center">
        <Link to="/" className="flex items-center gap-2.5 text-graphite-ink">
          <BrandMark />
          <span className="text-[16px] font-medium tracking-tight">
            AI Career Forge
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-3 py-4">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="text-xs font-medium text-graphite-muted px-2.5 mb-2 h-auto">
            Workspace
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {menuItems.map((item) => {
                const active = isActive(item.path);
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.title}
                      className={`h-9 px-2.5 rounded-lg transition-colors duration-150 ${
                        active
                          ? "bg-graphite-raised text-graphite-ink font-medium"
                          : "text-graphite-secondary hover:bg-graphite-raised/60 hover:text-graphite-ink"
                      }`}
                    >
                      <Link to={item.path} className="flex items-center gap-2.5">
                        <span className="w-4 flex items-center justify-center shrink-0">
                          <item.icon
                            size={16}
                            strokeWidth={1.5}
                            className={active ? "text-cobalt-ink" : "text-graphite-muted"}
                          />
                        </span>
                        <span className="text-sm truncate">{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-black/[0.08] py-3 px-4">
        <div className="font-mono text-[11px] text-graphite-muted">
          Application workspace
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
