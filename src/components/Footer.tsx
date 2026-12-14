import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "./Navbar";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-paper-bg border-t border-black/[0.08] py-12 md:py-16">
      <div className="container mx-auto px-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 md:gap-12">
          <div className="col-span-1 sm:col-span-2">
            <div className="flex items-center gap-2.5 mb-4">
              <BrandMark />
              <span className="font-medium text-[17px] tracking-tight text-paper-ink">
                AI Career Forge
              </span>
            </div>
            <p className="text-sm text-paper-secondary max-w-sm leading-relaxed">
              Structured resume analysis, job description comparison, PDF resume building, and cover letter drafting.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-medium text-paper-muted mb-4">
              Workspace tools
            </h3>
            <ul className="space-y-3">
              <li>
                <Link
                  to="/analyze"
                  className="text-sm text-paper-secondary hover:text-paper-ink transition-colors duration-150 inline-flex items-center gap-1"
                >
                  <span>Resume analysis</span>
                  <ArrowUpRight size={14} strokeWidth={1.5} className="text-paper-muted" />
                </Link>
              </li>
              <li>
                <Link
                  to="/builder"
                  className="text-sm text-paper-secondary hover:text-paper-ink transition-colors duration-150 inline-flex items-center gap-1"
                >
                  <span>Resume builder</span>
                  <ArrowUpRight size={14} strokeWidth={1.5} className="text-paper-muted" />
                </Link>
              </li>
              <li>
                <Link
                  to="/job-match"
                  className="text-sm text-paper-secondary hover:text-paper-ink transition-colors duration-150 inline-flex items-center gap-1"
                >
                  <span>Job match</span>
                  <ArrowUpRight size={14} strokeWidth={1.5} className="text-paper-muted" />
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-medium text-paper-muted mb-4">
              Account
            </h3>
            <ul className="space-y-3">
              <li>
                <Link
                  to="/login"
                  className="text-sm text-paper-secondary hover:text-paper-ink transition-colors duration-150 inline-flex items-center gap-1"
                >
                  <span>Sign in</span>
                  <ArrowUpRight size={14} strokeWidth={1.5} className="text-paper-muted" />
                </Link>
              </li>
              <li>
                <Link
                  to="/signup"
                  className="text-sm text-paper-secondary hover:text-paper-ink transition-colors duration-150 inline-flex items-center gap-1"
                >
                  <span>Create account</span>
                  <ArrowUpRight size={14} strokeWidth={1.5} className="text-paper-muted" />
                </Link>
              </li>
              <li>
                <a
                  href="mailto:support@aicareerforge.com"
                  className="text-sm text-paper-secondary hover:text-paper-ink transition-colors duration-150 inline-flex items-center gap-1"
                >
                  <span>support@aicareerforge.com</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-black/[0.08] mt-12 pt-6 flex flex-col sm:flex-row justify-between items-center text-paper-muted text-xs gap-4">
          <p className="font-mono tabular-figure">
            {currentYear} AI Career Forge
          </p>
          <p>Built for clear, ATS-readable applications</p>
        </div>
      </div>
    </footer>
  );
}
