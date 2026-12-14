import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname
    );
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-paper-bg px-4">
      <div className="max-w-md w-full bg-paper-card border border-black/[0.08] rounded-xl p-8 space-y-4">
        <div className="font-mono text-xs text-cobalt-ink tabular-figure border-b border-black/[0.08] pb-2">
          Error 404
        </div>
        <h1 className="text-2xl font-medium tracking-tight text-paper-ink">
          Page not found
        </h1>
        <p className="text-sm text-paper-secondary leading-relaxed">
          The page you requested could not be found or has been moved.
        </p>
        <div className="pt-2">
          <Button asChild>
            <Link to="/">Return home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
