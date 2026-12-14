import { Outlet } from "react-router-dom";
import { TopNav } from "./TopNav";
import { DashboardSidebar } from "./DashboardSidebar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { useAuth } from "@/context/AuthContext";
import { Loader } from "@/components/ui/loader";

export function DashboardLayout() {
  const { isLoading: isAuthLoading } = useAuth();

  if (isAuthLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen w-full bg-graphite-bg">
        <Loader />
      </div>
    );
  }

  return (
    <SidebarProvider defaultOpen={true}>
      <div className="flex min-h-screen w-full bg-graphite-bg">
        <DashboardSidebar />
        <SidebarInset className="flex flex-col bg-graphite-bg">
          <TopNav />
          <main className="flex-grow p-4 sm:p-6 md:p-8 max-w-[1440px] w-full mx-auto">
            <Outlet />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
