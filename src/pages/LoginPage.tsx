import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, LogIn } from "lucide-react";
import { toast } from "sonner";
import { auth } from "@/lib/firebase";
import { signInWithEmailAndPassword } from "firebase/auth";
import { useAuth } from "@/context/AuthContext";
import { Loader } from "@/components/ui/loader";

const LoginPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const [redirectPath, setRedirectPath] = useState("/dashboard");

  useEffect(() => {
    const savedPath = localStorage.getItem("authRedirectPath");
    if (savedPath) {
      setRedirectPath(savedPath);
      localStorage.removeItem("authRedirectPath");
    }
  }, []);

  useEffect(() => {
    if (user) {
      navigate(redirectPath);
    }
  }, [user, navigate, redirectPath]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please enter email and password.");
      return;
    }
    setIsLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      toast.success("Signed in");
      navigate("/dashboard");
    } catch (error: unknown) {
      console.error("Login Error:", error);
      const code = (error as { code?: string })?.code;
      if (
        code === "auth/user-not-found" ||
        code === "auth/wrong-password" ||
        code === "auth/invalid-credential" ||
        code === "auth/invalid-email"
      ) {
        toast.error("Invalid email or password.");
      } else {
        toast.error("Sign in failed. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {isLoading && <Loader fullScreen />}
      <div className="min-h-[calc(100vh-64px)] flex bg-graphite-bg">
        <div className="w-full lg:w-1/2 flex flex-col justify-center items-center p-6 sm:p-12 bg-white">
          <div className="w-full max-w-md space-y-6">
            <div className="flex justify-between items-center text-sm">
              <span className="font-mono text-xs text-muted-foreground">Account access</span>
              <div>
                <span className="text-muted-foreground">New here? </span>
                <Link to="/signup" className="font-medium text-cobalt-ink hover:underline">
                  Create account
                </Link>
              </div>
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl font-medium tracking-tight text-foreground">
                Sign in to AI Career Forge
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Access your resume builder, job description matcher, and cover letter drafts.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <Input
                  id="login-password"
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </div>
              <Button type="submit" className="w-full h-11 mt-2" disabled={isLoading}>
                <LogIn size={16} strokeWidth={1.5} />
                <span>Sign in</span>
              </Button>
            </form>
          </div>
        </div>

        <div className="hidden lg:flex w-1/2 bg-paper-bg border-l border-black/[0.08] items-center justify-center p-12">
          <div className="max-w-md w-full space-y-6">
            <div className="font-mono text-xs text-paper-muted border-b border-black/[0.08] pb-2">
              Workspace tools
            </div>
            <h2 className="text-3xl font-medium tracking-tight text-paper-ink leading-snug">
              Keep your resume aligned with every posting
            </h2>
            <ul className="space-y-3 text-sm text-paper-secondary">
              <li className="flex items-start gap-2.5">
                <Check size={16} strokeWidth={1.5} className="text-cobalt-ink mt-0.5 shrink-0" />
                <span>Four-dimension scoring on uploaded PDF and DOCX resumes</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check size={16} strokeWidth={1.5} className="text-cobalt-ink mt-0.5 shrink-0" />
                <span>Side-by-side keyword matching against job descriptions</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check size={16} strokeWidth={1.5} className="text-cobalt-ink mt-0.5 shrink-0" />
                <span>Guided resume builder with clean PDF export and cover letters</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
};

export default LoginPage;
