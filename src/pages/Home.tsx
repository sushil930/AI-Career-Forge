import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { SignInPromptModal } from "@/components/SignInPromptModal";
import { ArrowRight, Check, FileText, Minus } from "lucide-react";

const SAMPLE_DIMENSIONS = [
  { label: "Formatting", score: 92 },
  { label: "Content", score: 86 },
  { label: "Keywords", score: 81 },
  { label: "Impact", score: 89 },
];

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
      <section className="pt-12 pb-16 md:pt-20 md:pb-24 border-b border-black/[0.08]">
        <div className="container mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 border-b border-black/15 pb-1.5 font-mono text-xs text-paper-secondary">
                <span className="h-1.5 w-1.5 rounded-full bg-cobalt" aria-hidden="true" />
                <span>Resume audit &amp; role alignment</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-medium tracking-[-0.03em] leading-[1.06] text-paper-ink">
                Targeted resumes, scored against the role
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
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-black/[0.08]">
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

            {/* Right Visual: Coded Resume + Scorecard Preview */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-black/[0.1] bg-paper-card shadow-[0_8px_24px_rgba(31,27,22,0.06)] overflow-hidden">
                {/* Preview Window Header */}
                <div className="px-5 py-3.5 bg-paper-raised/60 border-b border-black/[0.08] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText size={16} strokeWidth={1.5} className="text-paper-secondary shrink-0" />
                    <span className="text-sm font-medium text-paper-ink truncate">
                      Elena_Rostova_Resume.pdf
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs text-paper-secondary shrink-0 tabular-figure">
                    <span>Overall</span>
                    <span className="px-2 py-0.5 rounded bg-paper-card border border-black/10 text-cobalt-ink font-medium">
                      87 / 100
                    </span>
                  </div>
                </div>

                {/* Two-pane Product Moment */}
                <div className="grid grid-cols-1 md:grid-cols-12">
                  {/* Left: Typeset Resume Sample */}
                  <div className="md:col-span-7 p-6 border-b md:border-b-0 md:border-r border-black/[0.08] bg-white">
                    <div className="border-b border-black/[0.08] pb-3 mb-4">
                      <div className="text-base font-medium text-graphite-ink">
                        Elena Rostova
                      </div>
                      <div className="text-xs text-graphite-muted font-mono mt-0.5">
                        Senior Frontend Engineer · Seattle, WA
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <div className="text-xs font-medium text-graphite-secondary mb-1.5">
                          Experience
                        </div>
                        <div className="text-xs font-medium text-graphite-ink">
                          Northstar Systems — Staff UI Engineer
                        </div>
                        <div className="font-mono text-[11px] text-graphite-muted mb-2 tabular-figure">
                          2022 – Present
                        </div>
                        <ul className="space-y-1.5 text-xs text-graphite-secondary leading-relaxed">
                          <li className="flex items-start gap-2">
                            <span className="text-cobalt-ink mt-1">•</span>
                            <span>
                              Migrated design system to{" "}
                              <mark className="bg-cobalt-subtle text-cobalt-ink px-1 rounded">
                                TypeScript
                              </mark>{" "}
                              and{" "}
                              <mark className="bg-cobalt-subtle text-cobalt-ink px-1 rounded">
                                React
                              </mark>
                              , cutting bundle size by 28%
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="text-cobalt-ink mt-1">•</span>
                            <span>
                              Automated visual regression checks in{" "}
                              <mark className="bg-cobalt-subtle text-cobalt-ink px-1 rounded">
                                CI/CD
                              </mark>{" "}
                              across 42 shared components
                            </span>
                          </li>
                        </ul>
                      </div>

                      <div className="pt-3 border-t border-black/[0.06]">
                        <div className="text-xs font-medium text-graphite-secondary mb-1.5">
                          Core skills
                        </div>
                        <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-graphite-raised text-graphite-ink">
                            TypeScript
                          </span>
                          <span className="px-2 py-0.5 rounded bg-graphite-raised text-graphite-ink">
                            React 18
                          </span>
                          <span className="px-2 py-0.5 rounded bg-graphite-raised text-graphite-ink">
                            GraphQL
                          </span>
                          <span className="px-2 py-0.5 rounded bg-graphite-raised text-graphite-ink">
                            Accessibility
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Editor's Scorecard */}
                  <div className="md:col-span-5 p-6 bg-paper-card flex flex-col justify-between gap-5">
                    <div>
                      <div className="flex items-baseline justify-between border-b border-black/[0.08] pb-2 mb-3">
                        <span className="text-xs font-medium text-paper-ink">
                          Scorecard
                        </span>
                        <span className="font-mono text-xs text-paper-muted tabular-figure">
                          4 categories
                        </span>
                      </div>

                      <div className="space-y-3">
                        {SAMPLE_DIMENSIONS.map((dim, idx) => (
                          <div key={dim.label}>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-paper-secondary">{dim.label}</span>
                              <span className="font-mono font-medium text-paper-ink tabular-figure">
                                {dim.score}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-paper-raised overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  idx === 0 ? "bg-cobalt" : "bg-paper-ink/75"
                                }`}
                                style={{ width: `${dim.score}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-black/[0.08] space-y-2.5">
                      <div className="text-xs font-medium text-paper-ink">
                        Role keyword check
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-paper-secondary">
                          <span className="inline-flex items-center gap-1.5">
                            <Check size={14} strokeWidth={1.5} className="text-emerald-700" />
                            <span>TypeScript, React, CI/CD</span>
                          </span>
                          <span className="font-mono text-[11px] text-emerald-700">Matched</span>
                        </div>
                        <div className="flex items-center justify-between text-paper-secondary">
                          <span className="inline-flex items-center gap-1.5">
                            <Minus size={14} strokeWidth={1.5} className="text-amber-700" />
                            <span>Playwright, Web Vitals</span>
                          </span>
                          <span className="font-mono text-[11px] text-amber-700">Missing</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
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
