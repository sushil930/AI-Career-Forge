import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Menu, X, ArrowRight, Home, FileText, ClipboardList, Briefcase, KeyRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useByok } from "../context/ByokContext";
import { SignInPromptModal } from "./SignInPromptModal";

export function BrandMark() {
  return (
    <span
      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-black/15 bg-paper-card text-paper-ink"
      aria-hidden="true"
    >
      <span className="flex flex-col gap-[3px] w-3">
        <span className="h-[1.5px] w-full bg-cobalt" />
        <span className="h-[1.5px] w-2 bg-paper-ink" />
        <span className="h-[1.5px] w-2.5 bg-paper-ink/60" />
      </span>
    </span>
  );
}

export function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [showSignInModal, setShowSignInModal] = useState(false);
  const { user, logout, isLoading } = useAuth();
  const { isUsingByok, isVerified, openKeyModal } = useByok();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = isMenuOpen ? "hidden" : "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isMenuOpen]);

  const handleLogout = async () => {
    await logout();
    setIsMenuOpen(false);
    navigate("/");
  };

  const navLinks = [
    { to: "/", text: "Home", icon: <Home size={16} strokeWidth={1.5} />, requiresAuth: false },
    { to: "/analyze", text: "Analyze resume", icon: <FileText size={16} strokeWidth={1.5} />, requiresAuth: false },
    { to: "/builder", text: "Resume builder", icon: <ClipboardList size={16} strokeWidth={1.5} />, requiresAuth: true },
    { to: "/job-match", text: "Job match", icon: <Briefcase size={16} strokeWidth={1.5} />, requiresAuth: true },
  ];

  const isActive = (path: string) =>
    location.pathname === path
      ? "text-paper-ink font-medium"
      : "text-paper-secondary hover:text-paper-ink";

  const isHomePage = location.pathname === "/";

  const renderAuthActions = () => {
    if (isLoading) {
      return (
        <span className="text-sm text-paper-muted px-2">Loading</span>
      );
    }
    if (user) {
      return (
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handleLogout}
            className="text-sm font-medium text-paper-secondary hover:text-paper-ink transition-colors duration-150"
          >
            Log out
          </button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/dashboard")}
            className="h-9 border-black/15 bg-paper-card text-paper-ink hover:bg-paper-raised"
          >
            Dashboard
          </Button>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-5">
        <Link
          to="/login"
          className="text-sm font-medium text-paper-secondary hover:text-paper-ink transition-colors duration-150"
        >
          Log in
        </Link>
        <Button
          size="sm"
          onClick={() => navigate("/signup")}
          className="h-9 bg-paper-ink text-paper-card hover:bg-paper-ink/90 px-4"
        >
          Get started
          <ArrowRight size={15} strokeWidth={1.5} />
        </Button>
      </div>
    );
  };

  return (
    <>
      <header
        className={`sticky top-0 z-40 h-16 transition-colors duration-150 ease-out-expo border-b ${
          isScrolled || !isHomePage
            ? "bg-paper-card/95 border-black/[0.08]"
            : "bg-paper-bg border-black/[0.06]"
        }`}
      >
        <div className="container mx-auto h-full px-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 text-paper-ink">
            <BrandMark />
            <span className="text-[17px] font-medium tracking-tight">
              AI Career Forge
            </span>
          </Link>

          <div className="md:hidden">
            <Button
              variant="ghost"
              size="icon"
              className="text-paper-ink hover:bg-paper-raised"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label={isMenuOpen ? "Close menu" : "Open menu"}
            >
              {isMenuOpen ? <X size={20} strokeWidth={1.5} /> : <Menu size={20} strokeWidth={1.5} />}
            </Button>
          </div>

          <nav className="hidden md:flex items-center gap-7" aria-label="Primary">
            {navLinks.map((link) =>
              link.requiresAuth ? (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => {
                    if (!user) {
                      setShowSignInModal(true);
                    } else {
                      navigate(link.to);
                    }
                  }}
                  className={`${isActive(link.to)} text-sm transition-colors duration-150`}
                >
                  {link.text}
                </button>
              ) : (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`${isActive(link.to)} text-sm transition-colors duration-150`}
                >
                  {link.text}
                </Link>
              )
            )}
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openKeyModal()}
              className="h-9 px-3 gap-1.5 border-black/15 bg-paper-card text-paper-ink hover:bg-paper-raised"
            >
              <KeyRound size={14} strokeWidth={1.5} className="text-paper-secondary" />
              <span>API Key</span>
              {isUsingByok && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${isVerified ? "bg-cobalt" : "bg-amber-600"}`}
                  aria-label={isVerified ? "API key verified" : "API key needs verification"}
                />
              )}
            </Button>
            {renderAuthActions()}
          </div>
        </div>

        {/* Mobile Menu Overlay */}
        <div
          className={`md:hidden fixed inset-0 bg-black/30 z-40 transition-opacity duration-200 ease-out-expo ${
            isMenuOpen ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
          onClick={() => setIsMenuOpen(false)}
        />

        {/* Mobile Menu Drawer */}
        <div
          className={`md:hidden fixed top-0 right-0 h-full w-4/5 max-w-sm bg-paper-card border-l border-black/[0.08] z-50 transform transition-transform duration-200 ease-out-expo ${
            isMenuOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="p-6 flex flex-col h-full">
            <div className="flex justify-between items-center mb-8 pb-4 border-b border-black/[0.08]">
              <span className="font-medium text-base text-paper-ink">Menu</span>
              <Button
                variant="ghost"
                size="icon"
                className="text-paper-secondary hover:bg-paper-raised"
                onClick={() => setIsMenuOpen(false)}
                aria-label="Close menu"
              >
                <X size={20} strokeWidth={1.5} />
              </Button>
            </div>

            <nav className="flex flex-col gap-1">
              {navLinks.map((link) => (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    if (link.requiresAuth && !user) {
                      setShowSignInModal(true);
                    } else {
                      navigate(link.to);
                    }
                  }}
                  className={`${isActive(link.to)} flex items-center gap-3 px-3 h-10 rounded-lg transition-colors duration-150 hover:bg-paper-raised text-left`}
                >
                  <span className="w-4 flex items-center justify-center text-paper-muted">
                    {link.icon}
                  </span>
                  <span className="text-sm">{link.text}</span>
                </button>
              ))}
            </nav>

            <div className="mt-auto pt-6 border-t border-black/[0.08] flex flex-col gap-3">
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start gap-2 border-black/15 bg-paper-bg text-paper-ink"
                onClick={() => {
                  setIsMenuOpen(false);
                  openKeyModal();
                }}
              >
                <KeyRound size={15} strokeWidth={1.5} className="text-paper-secondary" />
                <span>API Key</span>
                {isUsingByok && (
                  <span
                    className={`ml-auto font-mono text-[11px] ${
                      isVerified ? "text-cobalt-ink" : "text-amber-700"
                    }`}
                  >
                    {isVerified ? "Active" : "Verify"}
                  </span>
                )}
              </Button>
              {isLoading ? (
                <Button className="w-full" disabled>
                  Loading
                </Button>
              ) : user ? (
                <>
                  <Button
                    variant="outline"
                    className="w-full border-black/15"
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigate("/dashboard");
                    }}
                  >
                    Dashboard
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full text-paper-secondary"
                    onClick={handleLogout}
                  >
                    Log out
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    className="w-full bg-paper-ink text-paper-card hover:bg-paper-ink/90"
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigate("/signup");
                    }}
                  >
                    Get started
                    <ArrowRight size={15} strokeWidth={1.5} />
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full border-black/15"
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigate("/login");
                    }}
                  >
                    Log in
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>
      <SignInPromptModal isOpen={showSignInModal} onClose={() => setShowSignInModal(false)} />
    </>
  );
}
