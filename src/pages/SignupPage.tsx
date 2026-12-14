import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, UserPlus } from "lucide-react";
import { toast } from "sonner";
import apiClient from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Loader } from "@/components/ui/loader";

const SignupPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [redirectPath, setRedirectPath] = useState("/dashboard");

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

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

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || !displayName) {
      toast.error("Please fill in all fields.");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters long.");
      return;
    }

    setIsLoading(true);
    try {
      const response = await apiClient.post("/api/auth/signup", {
        email,
        password,
        displayName,
      });

      toast.success(`Account created for ${response.data.displayName}. Please sign in.`);
      navigate("/login");
    } catch (error: unknown) {
      console.error("Signup Error:", error);
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      if (message) {
        toast.error(`Signup failed: ${message}`);
      } else {
        toast.error("Signup failed. Please try again.");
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
              <span className="font-mono text-xs text-muted-foreground">New account</span>
              <div>
                <span className="text-muted-foreground">Already have an account? </span>
                <Link to="/login" className="font-medium text-cobalt-ink hover:underline">
                  Sign in
                </Link>
              </div>
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl font-medium tracking-tight text-foreground">
                Create your AI Career Forge account
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Save uploaded resumes, run job match comparisons, and generate tailored PDF resumes and cover letters.
              </p>
            </div>

            <form onSubmit={handleSignup} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="signup-name">Name</Label>
                <Input
                  id="signup-name"
                  placeholder="Your name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-email">Email</Label>
                <Input
                  id="signup-email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-password">Password</Label>
                <Input
                  id="signup-password"
                  type="password"
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  disabled={isLoading}
                />
              </div>
              <Button type="submit" className="w-full h-11 mt-2" disabled={isLoading}>
                <UserPlus size={16} strokeWidth={1.5} />
                <span>Create account</span>
              </Button>
            </form>
          </div>
        </div>

        <div className="hidden lg:flex w-1/2 bg-paper-bg border-l border-black/[0.08] items-center justify-center p-12">
          <div className="max-w-md w-full space-y-6">
            <div className="font-mono text-xs text-paper-muted border-b border-black/[0.08] pb-2">
              Included in your workspace
            </div>
            <h2 className="text-3xl font-medium tracking-tight text-paper-ink leading-snug">
              Built for focused job applications
            </h2>
            <ul className="space-y-3 text-sm text-paper-secondary">
              <li className="flex items-start gap-2.5">
                <Check size={16} strokeWidth={1.5} className="text-cobalt-ink mt-0.5 shrink-0" />
                <span>Structured resume feedback with category scores</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check size={16} strokeWidth={1.5} className="text-cobalt-ink mt-0.5 shrink-0" />
                <span>Keyword gap checks tailored to each job description</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check size={16} strokeWidth={1.5} className="text-cobalt-ink mt-0.5 shrink-0" />
                <span>Editable cover letters and downloadable PDF resumes</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
};

export default SignupPage;
