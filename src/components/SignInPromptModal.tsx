import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface SignInPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SignInPromptModal({ isOpen, onClose }: SignInPromptModalProps) {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const handleLoginClick = () => {
    onClose();
    navigate("/login");
  };

  const handleSignupClick = () => {
    onClose();
    navigate("/signup");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="relative bg-card border border-black/[0.08] p-6 rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.08)] max-w-sm w-full">
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-3 right-3 text-muted-foreground hover:bg-secondary"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <X size={16} strokeWidth={1.5} />
        </Button>
        <h2 className="text-xl font-medium text-foreground mb-2">Sign in required</h2>
        <p className="text-sm text-muted-foreground leading-relaxed mb-6">
          Sign in or create an account to save builds, compare job descriptions, and draft cover letters. Resume analysis works without an account.
        </p>
        <div className="flex flex-col gap-2">
          <Button onClick={handleLoginClick} className="w-full">
            Sign in
          </Button>
          <Button onClick={handleSignupClick} variant="outline" className="w-full">
            Create account
          </Button>
        </div>
      </div>
    </div>
  );
}
