import { useState } from "react";
import { Check, FileEdit, FileText, Minus, Target } from "lucide-react";

type StageTab = "audit" | "match" | "letter";

const AUDIT_DIMENSIONS = [
  { label: "Formatting", score: 92 },
  { label: "Content", score: 86 },
  { label: "Keywords", score: 81 },
  { label: "Impact", score: 89 },
];

export function HeroProductStage() {
  const [activeTab, setActiveTab] = useState<StageTab>("audit");

  const tabs: { id: StageTab; label: string; icon: typeof FileText; badge: string }[] = [
    { id: "audit", label: "Resume audit", icon: FileText, badge: "87 / 100" },
    { id: "match", label: "Job match", icon: Target, badge: "84% fit" },
    { id: "letter", label: "Cover letter", icon: FileEdit, badge: "Ready" },
  ];

  const activeMeta = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  return (
    <div className="rounded-t-2xl md:rounded-2xl border border-black/[0.1] bg-paper-card shadow-[0_16px_40px_rgba(31,27,22,0.08)] overflow-hidden">
      {/* Window Chrome + Interactive Mode Switcher */}
      <div className="px-4 sm:px-6 py-3 bg-paper-raised/70 border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 mr-2" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-black/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-black/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-black/15" />
          </div>
          <span className="font-mono text-xs text-paper-secondary truncate">
            Elena_Rostova_Resume.pdf
          </span>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-paper-bg border border-black/[0.08]"
          role="tablist"
          aria-label="Product workflow preview"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors duration-150 ${
                  active
                    ? "bg-white text-paper-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-paper-secondary hover:text-paper-ink"
                }`}
              >
                <Icon
                  size={13}
                  strokeWidth={1.5}
                  className={active ? "text-cobalt-ink" : "text-paper-muted"}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden sm:flex items-center gap-2 font-mono text-xs text-paper-secondary tabular-figure">
          <span>Status</span>
          <span className="px-2 py-0.5 rounded bg-white border border-black/10 text-cobalt-ink font-medium">
            {activeMeta.badge}
          </span>
        </div>
      </div>

      {/* Mode 1: Resume Audit */}
      {activeTab === "audit" && (
        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-7 p-6 sm:p-7 border-b md:border-b-0 md:border-r border-black/[0.08] bg-white">
            <div className="flex items-start justify-between border-b border-black/[0.08] pb-3.5 mb-4">
              <div>
                <div className="text-base font-medium text-graphite-ink">
                  Elena Rostova
                </div>
                <div className="text-xs text-graphite-muted font-mono mt-0.5">
                  Senior Frontend Engineer · Seattle, WA
                </div>
              </div>
              <span className="font-mono text-[11px] text-graphite-muted">2 pages · PDF</span>
            </div>

            <div className="space-y-4">
              <div>
                <div className="text-xs font-medium text-graphite-secondary mb-1.5">
                  Experience
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-graphite-ink">
                    Northstar Systems — Staff UI Engineer
                  </span>
                  <span className="font-mono text-[11px] text-graphite-muted tabular-figure shrink-0">
                    2022 – Present
                  </span>
                </div>
                <ul className="space-y-2 text-xs text-graphite-secondary leading-relaxed mt-2">
                  <li className="flex items-start gap-2">
                    <span className="text-cobalt-ink mt-0.5">•</span>
                    <span>
                      Led design system migration to{" "}
                      <mark className="bg-cobalt-subtle text-cobalt-ink px-1 rounded">
                        TypeScript
                      </mark>{" "}
                      and{" "}
                      <mark className="bg-cobalt-subtle text-cobalt-ink px-1 rounded">
                        React
                      </mark>
                      , reducing production bundle size by 28% across 14 product surfaces.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-cobalt-ink mt-0.5">•</span>
                    <span>
                      Automated visual regression gates in{" "}
                      <mark className="bg-cobalt-subtle text-cobalt-ink px-1 rounded">
                        CI/CD
                      </mark>{" "}
                      covering 42 shared interface primitives.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="pt-3 border-t border-black/[0.06]">
                <div className="text-xs font-medium text-graphite-secondary mb-2">
                  Extracted competencies
                </div>
                <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                  {["TypeScript", "React 18", "Design Systems", "GraphQL", "WCAG 2.1"].map(
                    (skill) => (
                      <span
                        key={skill}
                        className="px-2 py-0.5 rounded bg-graphite-raised text-graphite-ink"
                      >
                        {skill}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="md:col-span-5 p-6 sm:p-7 bg-paper-card flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-baseline justify-between border-b border-black/[0.08] pb-2 mb-3.5">
                <span className="text-xs font-medium text-paper-ink">Category scorecard</span>
                <span className="font-mono text-xs text-paper-muted tabular-figure">
                  4 dimensions
                </span>
              </div>

              <div className="space-y-3">
                {AUDIT_DIMENSIONS.map((dim, idx) => (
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

            <div className="pt-4 border-t border-black/[0.08] space-y-2">
              <div className="text-xs font-medium text-paper-ink">Top suggested edits</div>
              <p className="text-xs text-paper-secondary leading-relaxed">
                01. Add Core Web Vitals metrics to the Northstar Systems summary bullet.
              </p>
              <p className="text-xs text-paper-secondary leading-relaxed">
                02. Surface Playwright test ownership alongside CI/CD tooling.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Job Match */}
      {activeTab === "match" && (
        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-6 p-6 sm:p-7 border-b md:border-b-0 md:border-r border-black/[0.08] bg-white space-y-4">
            <div className="border-b border-black/[0.08] pb-3">
              <div className="font-mono text-[11px] text-graphite-muted">Target job posting</div>
              <div className="text-base font-medium text-graphite-ink mt-0.5">
                Staff Frontend Engineer — Platform Core
              </div>
            </div>
            <p className="text-xs text-graphite-secondary leading-relaxed">
              Own component architecture in TypeScript and React 18, maintain accessible design tokens, partner with product engineers on CI/CD quality gates, and drive Core Web Vitals and Playwright E2E coverage.
            </p>
            <div className="pt-3 border-t border-black/[0.06] flex items-center justify-between text-xs">
              <span className="text-graphite-muted">Alignment score</span>
              <span className="font-mono font-medium text-cobalt-ink tabular-figure">
                84 / 100
              </span>
            </div>
          </div>

          <div className="md:col-span-6 p-6 sm:p-7 bg-paper-card space-y-5">
            <div>
              <div className="flex items-center justify-between border-b border-black/[0.08] pb-2 mb-3">
                <span className="text-xs font-medium text-paper-ink">Matched keywords</span>
                <span className="font-mono text-[11px] text-emerald-700 tabular-figure">
                  4 found
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                {["TypeScript", "React 18", "CI/CD", "WCAG Accessibility"].map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50/70 text-emerald-800"
                  >
                    <Check size={11} strokeWidth={1.5} />
                    <span>{kw}</span>
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between border-b border-black/[0.08] pb-2 mb-3">
                <span className="text-xs font-medium text-paper-ink">Missing from resume</span>
                <span className="font-mono text-[11px] text-amber-700 tabular-figure">
                  2 gaps
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                {["Playwright", "Core Web Vitals"].map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-200 bg-amber-50/70 text-amber-800"
                  >
                    <Minus size={11} strokeWidth={1.5} />
                    <span>{kw}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode 3: Cover Letter */}
      {activeTab === "letter" && (
        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-4 p-6 sm:p-7 border-b md:border-b-0 md:border-r border-black/[0.08] bg-paper-card space-y-4">
            <div className="border-b border-black/[0.08] pb-2">
              <div className="font-mono text-[11px] text-paper-muted">Draft inputs</div>
              <div className="text-sm font-medium text-paper-ink mt-0.5">
                Cover letter settings
              </div>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <div className="text-paper-muted">Company</div>
                <div className="font-medium text-paper-ink mt-0.5">Meridian Financial</div>
              </div>
              <div>
                <div className="text-paper-muted">Role</div>
                <div className="font-medium text-paper-ink mt-0.5">Staff Frontend Engineer</div>
              </div>
              <div>
                <div className="text-paper-muted">Tone</div>
                <div className="font-mono text-cobalt-ink mt-0.5">Professional</div>
              </div>
            </div>
          </div>

          <div className="md:col-span-8 p-6 sm:p-7 bg-white space-y-3">
            <div className="font-mono text-[11px] text-graphite-muted border-b border-black/[0.06] pb-2 flex justify-between">
              <span>Editable preview</span>
              <span>Grounded in Elena_Rostova_Resume.pdf</span>
            </div>
            <div className="text-xs sm:text-sm text-graphite-secondary leading-relaxed space-y-2.5">
              <p className="text-graphite-ink font-medium">Dear Hiring Team,</p>
              <p>
                Having led Northstar Systems&apos; migration of 42 shared interface components to TypeScript and React 18—cutting production bundle size by 28%—I am excited to bring that same systems discipline to Meridian Financial&apos;s Platform Core team.
              </p>
              <p>
                My background pairing automated CI/CD regression checks with WCAG 2.1 accessibility standards aligns closely with your focus on dependable frontend infrastructure.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
