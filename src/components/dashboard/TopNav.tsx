import { Search, LogOut, HelpCircle, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/context/AuthContext";
import { useByok } from "@/context/ByokContext";
import { useNavigate } from "react-router-dom";

export function TopNav() {
  const { user, logout } = useAuth();
  const { isUsingByok, isVerified, openKeyModal } = useByok();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const getInitials = () => {
    if (user?.displayName) {
      return user.displayName
        .split(" ")
        .map((name) => name[0])
        .join("")
        .toUpperCase();
    }
    if (user?.email) {
      return user.email.substring(0, 2).toUpperCase();
    }
    return "U";
  };

  const getDisplayName = () => {
    if (user?.displayName) return user.displayName;
    if (user?.email) return user.email.split("@")[0];
    return "Account";
  };

  return (
    <header className="border-b border-black/[0.08] bg-white h-14 px-4 sm:px-6 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <SidebarTrigger className="h-8 w-8 rounded-lg hover:bg-graphite-raised text-graphite-secondary" />
        <div className="relative w-56 hidden sm:block">
          <Search
            size={15}
            strokeWidth={1.5}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-graphite-muted"
          />
          <Input
            type="search"
            placeholder="Search"
            className="h-9 pl-9 text-sm bg-graphite-bg border-black/[0.08] rounded-lg"
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => openKeyModal()}
          className="h-9 px-3 gap-1.5 border-black/[0.1] bg-white text-graphite-ink hover:bg-graphite-raised"
        >
          <KeyRound size={14} strokeWidth={1.5} className="text-graphite-secondary" />
          <span className="hidden sm:inline">API Key</span>
          {isUsingByok && (
            <span
              className={`h-1.5 w-1.5 rounded-full ${isVerified ? "bg-cobalt" : "bg-amber-600"}`}
              aria-label={isVerified ? "API key verified" : "API key needs verification"}
            />
          )}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("/dashboard/help")}
          className="hidden md:inline-flex gap-2 text-graphite-secondary hover:text-graphite-ink"
        >
          <HelpCircle size={16} strokeWidth={1.5} />
          <span>Help</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="gap-2 pl-1.5 pr-2.5 h-9 rounded-lg hover:bg-graphite-raised"
            >
              <Avatar className="h-7 w-7 border border-black/[0.08]">
                <AvatarImage src={user?.photoURL || ""} />
                <AvatarFallback className="bg-graphite-raised text-graphite-ink font-medium text-xs">
                  {getInitials()}
                </AvatarFallback>
              </Avatar>
              <span className="hidden md:block font-medium text-sm text-graphite-ink">
                {getDisplayName()}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-52" align="end" forceMount>
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium leading-none">{getDisplayName()}</p>
                <p className="text-xs leading-none text-muted-foreground">
                  {user?.email}
                </p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="flex items-center cursor-pointer text-sm text-destructive focus:text-destructive"
              onClick={handleLogout}
            >
              <LogOut size={15} strokeWidth={1.5} className="mr-2" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
