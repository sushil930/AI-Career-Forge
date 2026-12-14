import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { HeroProductStage } from "@/components/HeroProductStage";
import { SignInPromptModal } from "@/components/SignInPromptModal";
import { ArrowRight, Check } from "lucide-react";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Upload your resume",
    description:
      "Import an existing PDF or DOCX file, or start from structured sections inside the resume builder.",
  },
  {
    step: "02",
    title: "Inspect scores and keyword gaps",
    description:
      "Review formatting, content clarity, keywords, and measurable impact—or compare directly against a job posting.",
  },
  {
    step: "03",
    title: "Revise and export",
    description:
      "Apply targeted edits, draft a role-specific cover letter from your saved resume, and download clean documents.",
  },
];

const CAPABILITY_CARDS = [
  {
    tag: "Analyze",
    title: "Section-by-section resume audit",
    description:
      "Every upload returns a composite score alongside four category ratings, identified strengths, and specific edits.",
    items: [
      "Formatting, content, keywords, and impact scores",
      "Actionable bullet-level improvement notes",
      "Works without signing in",
    ],
  },
  {
    tag: "Match",
    title: "Job description keyword diff",
    description:
      "Upload your resume beside a target posting to isolate overlapping requirements and missing terminology before you apply.",
    items: [
      "Alignment score calibrated to the posting",
      "Matched vs. missing skill breakdown",
      "Tailored phrasing recommendations",
    ],
  },
  {
    tag: "Draft",
    title: "Structured resume & cover letter",
    description:
      "Assemble experience, projects, and education into a formatted PDF resume or generate an editable cover letter draft.",
    items: [
      "Seven-section guided resume builder",
      "Professional, creative, or concise letter tone",
      "One-click PDF and text export",
    ],
  },
];

const Home = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [showSignInModal, setShowSignInModal] = useState(false);

  const handleWorkspaceClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!user) {
      setShowSignInModal(true);
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-paper-bg text-paper-ink">
      {/* Hero */}
      <section className="relative overflow-hidden bg-paper-bg border-b border-black/[0.08] pt-12 md:pt-16 pb-0 md:pb-14">
        {/* Editorial Studio Scene Backdrop */}
        <div
          className="pointer-events-none select-none absolute inset-x-0 top-0 h-[540px] sm:h-[600px] lg:h-[680px]"
          aria-hidden="true"
        >
          <img
            src="/images/hero-editorial-scene.webp"
            alt=""
            className="h-full w-full object-cover object-[78%_30%] lg:object-right-top opacity-40 sm:opacity-65 lg:opacity-95"
          />
          {/* Left-edge readable canvas veil */}
          <div className="absolute inset-y-0 left-0 w-full lg:w-[68%] bg-gradient-to-r from-paper-bg via-paper-bg/85 to-transparent" />
          {/* Top-edge navbar transition */}
          <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-paper-bg/70 to-transparent" />
          {/* Bottom-edge seamless fade into page ground behind product stage */}
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-paper-bg via-paper-bg/85 to-transparent" />
        </div>

        <div className="relative z-10 container mx-auto px-6">
          <div className="max-w-5xl mx-auto">
            {/* Editorial Copy Block */}
            <div className="max-w-[38rem] space-y-6">
              <div className="inline-flex items-center gap-2 border-b border-black/15 pb-1.5 font-mono text-xs text-paper-secondary">
                <span className="h-1.5 w-1.5 rounded-full bg-cobalt" aria-hidden="true" />
                <span>Resume audit &amp; role alignment</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-medium tracking-[-0.03em] leading-[1.06] text-paper-ink">
                Career documents built for how hiring teams actually read
              </h1>

              <p className="text-base sm:text-lg text-paper-secondary leading-relaxed max-w-[34rem]">
                Upload a PDF or DOCX for structured scoring, compare keywords directly against a job description, or draft a role-specific resume and cover letter.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <Button
                  size="lg"
                  onClick={() => navigate("/analyze")}
                  className="h-11 px-5 bg-cobalt hover:bg-cobalt-ink text-white"
                >
                  <span>Analyze a resume</span>
                  <ArrowRight size={16} strokeWidth={1.5} />
                </Button>

                <Button
                  variant="outline"
                  size="lg"
                  onClick={handleWorkspaceClick}
                  className="h-11 px-5 border-black/15 bg-paper-card text-paper-ink hover:bg-paper-raised"
                >
                  {user ? "Open dashboard" : "Open workspace"}
                </Button>
              </div>

              {/* Grounded Spec Strip */}
              <div className="grid grid-cols-3 gap-4 sm:gap-6 max-w-lg pt-6 border-t border-black/[0.08]">
                <div>
                  <div className="font-mono text-sm font-medium text-paper-ink tabular-figure">
                    PDF &amp; DOCX
                  </div>
                  <div className="text-xs text-paper-muted mt-0.5">Supported uploads</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-medium text-paper-ink tabular-figure">
                    4 dimensions
                  </div>
                  <div className="text-xs text-paper-muted mt-0.5">Category scoring</div>
                </div>
                <div>
                  <div className="font-mono text-sm font-medium text-paper-ink tabular-figure">
                    No sign-up
                  </div>
                  <div className="text-xs text-paper-muted mt-0.5">To run an audit</div>
                </div>
              </div>
            </div>

            {/* Interactive Product Stage */}
            <div className="mt-10 -mb-px md:mb-0 md:mt-14">
              <HeroProductStage />
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Section */}
      <section id="features" className="py-16 md:py-24 bg-paper-bg">
        <div className="container mx-auto px-6">
          <div className="max-w-5xl mx-auto">
            <div className="max-w-xl mb-12">
              <div className="font-mono text-xs text-paper-muted mb-2">
                Workflow
              </div>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-paper-ink">
                Prepare an application in three steps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="bg-paper-card border border-black/[0.08] rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="font-mono text-xs text-cobalt-ink border-b border-black/[0.08] pb-3 mb-4 tabular-figure">
                      Step {item.step}
                    </div>
                    <h3 className="text-lg font-medium text-paper-ink mb-2">
                      {item.title}
                    </h3>
                    <p className="text-sm text-paper-secondary leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Product Capabilities */}
      <section className="py-16 md:py-24 bg-paper-card border-t border-black/[0.08]">
        <div className="container mx-auto px-6">
          <div className="max-w-5xl mx-auto">
            <div className="max-w-xl mb-12">
              <div className="font-mono text-xs text-paper-muted mb-2">
                Inside the workspace
              </div>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-paper-ink">
                Concrete output from every tool
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {CAPABILITY_CARDS.map((card) => (
                <div
                  key={card.tag}
                  className="bg-paper-bg border border-black/[0.08] rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <span className="inline-block font-mono text-xs text-paper-secondary border-b border-black/15 pb-1 mb-4">
                      {card.tag}
                    </span>
                    <h3 className="text-lg font-medium text-paper-ink mb-2">
                      {card.title}
                    </h3>
                    <p className="text-sm text-paper-secondary leading-relaxed mb-5">
                      {card.description}
                    </p>
                  </div>

                  <ul className="space-y-2 pt-4 border-t border-black/[0.08]">
                    {card.items.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2 text-xs text-paper-secondary"
                      >
                        <Check
                          size={14}
                          strokeWidth={1.5}
                          className="text-cobalt-ink shrink-0 mt-0.5"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="py-16 md:py-20 bg-paper-raised border-t border-black/[0.08]">
        <div className="container mx-auto px-6">
          <div className="max-w-5xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-paper-ink mb-2">
                Start reviewing your resume
              </h2>
              <p className="text-sm sm:text-base text-paper-secondary leading-relaxed">
                Run a resume audit immediately, or sign in to match job postings, build PDF resumes, and draft cover letters.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Button
                size="lg"
                onClick={() => navigate("/analyze")}
                className="h-11 px-5 bg-cobalt hover:bg-cobalt-ink text-white"
              >
                <span>Analyze a resume</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={handleWorkspaceClick}
                className="h-11 px-5 border-black/15 bg-paper-card text-paper-ink hover:bg-white"
              >
                {user ? "Go to dashboard" : "Sign in"}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <SignInPromptModal isOpen={showSignInModal} onClose={() => setShowSignInModal(false)} />
    </div>
  );
};

export default Home;
