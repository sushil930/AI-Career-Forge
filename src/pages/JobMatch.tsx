import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  CircleDashed,
  FileText,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Target,
  Briefcase,
  CheckCheck,
  X,
  Upload,
  Lightbulb,
} from "lucide-react";
import { toast } from "sonner";
import apiClient from "@/lib/api";
import { cn } from "@/lib/utils";
import { useByok } from "@/context/ByokContext";
import { isByokError } from "@/lib/aiProviders";

interface MatchAnalysisResult {
  matchScore: number;
  missingKeywords: string[];
  matchingKeywords: string[];
  suggestions: string[];
}

const getMatchErrorMessage = (error: unknown, fallback: string): string => {
  const err = error as { response?: { data?: { message?: string } }; request?: unknown };
  if (err.response) return err.response.data?.message || fallback;
  if (err.request) return "Network error. Could not reach the server.";
  return fallback;
};

const JobMatchPage = () => {
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [isResumeDragActive, setIsResumeDragActive] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [matchResult, setMatchResult] = useState<MatchAnalysisResult | null>(null);
  const [showResumeGuide, setShowResumeGuide] = useState(false);
  const [showJobGuide, setShowJobGuide] = useState(false);
  const { ensureKeyReadyForUse, openKeyModal } = useByok();

  const isSupportedFile = (candidate: File) =>
    candidate.type === "application/pdf" ||
    candidate.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  const handleResumeFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setResumeFile(null);
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (isSupportedFile(selectedFile)) {
        setResumeFile(selectedFile);
      } else {
        toast.error("Please upload a PDF or DOCX file for the resume.");
      }
    }
  };

  const clearResumeFile = () => {
    setResumeFile(null);
    const input = document.getElementById("resume-file-upload") as HTMLInputElement | null;
    if (input) input.value = "";
  };

  const handleResumeDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsResumeDragActive(true);
  };

  const handleResumeDragLeave = () => {
    setIsResumeDragActive(false);
  };

  const handleResumeDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsResumeDragActive(false);
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      if (isSupportedFile(droppedFile)) {
        setResumeFile(droppedFile);
      } else {
        toast.error("Please upload a PDF or DOCX file for the resume.");
      }
    }
  };

  const handleMatch = async () => {
    if (!resumeFile || !jobDescription.trim()) {
      toast.error("Please upload your resume and enter the job description");
      return;
    }

    const keyReady = await ensureKeyReadyForUse();
    if (!keyReady) return;

    setIsAnalyzing(true);
    setMatchResult(null);

    const formData = new FormData();
    formData.append("resumeFile", resumeFile);
    formData.append("jobDescription", jobDescription);

    try {
      const response = await apiClient.post("/api/match/resume-job", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      if (response.status === 200 && response.data.analysis) {
        setMatchResult(response.data.analysis);
        toast.success(response.data.message || "Job match analysis complete");
      } else {
        toast.error("Analysis completed but response format was unexpected.");
      }
    } catch (error: unknown) {
      console.error("Match Error:", error);
      const message = getMatchErrorMessage(error, "Error analyzing job match. Please try again.");
      if (isByokError(error)) {
        toast.error(message, {
          action: { label: "Check API key", onClick: () => openKeyModal() },
        });
      } else {
        toast.error(message);
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const getScoreData = (score: number) => {
    if (score < 50) {
      return {
        text: "Low alignment",
        description: "Your resume needs significant keyword and experience adjustments for this posting.",
        color: "text-red-600",
        stroke: "#dc2626",
        icon: <AlertTriangle size={18} strokeWidth={1.5} className="text-red-600 shrink-0 mt-0.5" />,
      };
    }
    if (score < 70) {
      return {
        text: "Partial match",
        description: "Core qualifications overlap, and adding missing terminology will strengthen the fit.",
        color: "text-amber-700",
        stroke: "#d97706",
        icon: <AlertTriangle size={18} strokeWidth={1.5} className="text-amber-700 shrink-0 mt-0.5" />,
      };
    }
    if (score < 90) {
      return {
        text: "Strong match",
        description: "Your resume aligns well with this posting. A few targeted updates will sharpen coverage.",
        color: "text-emerald-700",
        stroke: "#16a34a",
        icon: <CheckCircle2 size={18} strokeWidth={1.5} className="text-emerald-700 shrink-0 mt-0.5" />,
      };
    }
    return {
      text: "High alignment",
      description: "Your resume directly reflects the requirements and keywords in this job posting.",
      color: "text-cobalt-ink",
      stroke: "#1d4ed8",
      icon: <CheckCircle2 size={18} strokeWidth={1.5} className="text-cobalt-ink shrink-0 mt-0.5" />,
    };
  };

  return (
    <div className="bg-graphite-bg min-h-screen">
      <div className="container mx-auto px-4 sm:px-6 py-10">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="pb-5 border-b border-black/[0.08]">
            <h1 className="text-3xl font-medium tracking-tight text-graphite-ink">
              Resume to job match
            </h1>
            <p className="text-sm text-graphite-secondary mt-1 max-w-2xl">
              Compare your resume against a job description to see matched keywords, missing terms, and tailored edits.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="h-full overflow-hidden">
              <CardHeader className="border-b border-black/[0.08]">
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <FileText size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                  <span>Your resume</span>
                </CardTitle>
                <CardDescription className="flex justify-between items-center">
                  <span>Upload PDF or DOCX</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => setShowResumeGuide(!showResumeGuide)}
                  >
                    {showResumeGuide ? "Hide tips" : "Upload tips"}
                  </Button>
                </CardDescription>
              </CardHeader>
              {showResumeGuide && (
                <div className="bg-graphite-bg px-6 py-3 text-xs text-graphite-secondary border-b border-black/[0.08]">
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Upload a text-selectable PDF or DOCX resume.</li>
                    <li>Keep file size under 5 MB for faster parsing.</li>
                  </ul>
                </div>
              )}
              <CardContent className="p-6">
                <div
                  className={cn(
                    "flex flex-col items-center justify-center py-10 px-4 border border-dashed rounded-lg transition-colors duration-150",
                    isResumeDragActive
                      ? "border-cobalt bg-cobalt-subtle/50"
                      : "border-black/20 bg-graphite-bg hover:border-black/30",
                    isAnalyzing && "opacity-50 cursor-not-allowed"
                  )}
                  onDragOver={handleResumeDragOver}
                  onDragLeave={handleResumeDragLeave}
                  onDrop={handleResumeDrop}
                >
                  <div className="w-11 h-11 rounded-lg bg-white border border-black/[0.08] flex items-center justify-center mb-3">
                    <Upload size={18} strokeWidth={1.5} className="text-graphite-secondary" />
                  </div>
                  <p className="text-sm font-medium text-graphite-ink mb-1">
                    {isResumeDragActive ? "Drop your resume here" : "Drag and drop or browse"}
                  </p>
                  <p className="text-graphite-muted mb-4 text-xs">PDF or DOCX</p>
                  <Input
                    type="file"
                    accept=".pdf,.docx"
                    onChange={handleResumeFileChange}
                    className="hidden"
                    id="resume-file-upload"
                    disabled={isAnalyzing}
                  />
                  {!resumeFile && (
                    <label
                      htmlFor="resume-file-upload"
                      className={cn(
                        "inline-flex items-center justify-center rounded-lg text-sm font-medium border border-black/15 bg-white text-graphite-ink hover:bg-graphite-raised h-9 px-4 transition-colors duration-150",
                        isAnalyzing ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                      )}
                      aria-disabled={isAnalyzing}
                    >
                      Browse files
                    </label>
                  )}
                </div>

                {resumeFile && (
                  <div className="mt-4 text-sm flex items-center gap-3 bg-graphite-bg p-3 rounded-lg border border-black/[0.08]">
                    <div className="p-2 bg-white border border-black/[0.06] rounded-md">
                      <FileText size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="truncate font-medium text-graphite-ink" title={resumeFile.name}>
                        {resumeFile.name}
                      </p>
                      <p className="font-mono text-xs text-graphite-muted tabular-figure">
                        {(resumeFile.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-graphite-muted hover:text-destructive"
                      onClick={clearResumeFile}
                      disabled={isAnalyzing}
                      title="Clear selection"
                    >
                      <X size={16} strokeWidth={1.5} />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="h-full overflow-hidden flex flex-col">
              <CardHeader className="border-b border-black/[0.08]">
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <Briefcase size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                  <span>Job description</span>
                </CardTitle>
                <CardDescription className="flex justify-between items-center">
                  <span>Paste the full posting requirements</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => setShowJobGuide(!showJobGuide)}
                  >
                    {showJobGuide ? "Hide tips" : "Posting tips"}
                  </Button>
                </CardDescription>
              </CardHeader>
              {showJobGuide && (
                <div className="bg-graphite-bg px-6 py-3 text-xs text-graphite-secondary border-b border-black/[0.08]">
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Include requirements, qualifications, and responsibilities.</li>
                    <li>Full descriptions yield a more accurate keyword diff.</li>
                  </ul>
                </div>
              )}
              <CardContent className="p-0 flex-1">
                <Textarea
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste the job description"
                  rows={13}
                  className="resize-none rounded-none border-0 h-full focus-visible:ring-0 p-4 text-sm"
                  disabled={isAnalyzing}
                />
              </CardContent>
            </Card>
          </div>

          <div className="flex justify-end">
            <Button
              onClick={handleMatch}
              disabled={isAnalyzing || !resumeFile || !jobDescription.trim()}
              size="lg"
              className="h-11 px-6"
            >
              {isAnalyzing ? (
                <>
                  <CircleDashed size={16} strokeWidth={1.5} className="animate-spin" />
                  <span>Analyzing match</span>
                </>
              ) : (
                <>
                  <span>Analyze match</span>
                  <ArrowRight size={16} strokeWidth={1.5} />
                </>
              )}
            </Button>
          </div>

          {matchResult && (
            <div className="space-y-6 animate-fade-in">
              <Card>
                <CardHeader className="pb-4 border-b border-black/[0.08]">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base font-medium">
                        <Target size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                        <span>Job match results</span>
                      </CardTitle>
                      <CardDescription className="mt-1">
                        Alignment between your resume and the job requirements
                      </CardDescription>
                    </div>
                    <span className="font-mono text-xs text-graphite-muted tabular-figure">
                      {matchResult.matchScore} / 100
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="pt-6 pb-8">
                  <div className="flex flex-col md:flex-row items-center gap-8">
                    <div className="w-40 h-40 relative shrink-0">
                      <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                        <circle
                          cx="60"
                          cy="60"
                          r="52"
                          fill="none"
                          stroke="#eceef1"
                          strokeWidth="8"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="52"
                          fill="none"
                          stroke={getScoreData(matchResult.matchScore).stroke}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={2 * Math.PI * 52}
                          strokeDashoffset={
                            2 * Math.PI * 52 * (1 - matchResult.matchScore / 100)
                          }
                          className="transition-[stroke-dashoffset] duration-700 ease-out-expo"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span
                          className={`font-mono text-4xl font-medium tabular-figure ${
                            getScoreData(matchResult.matchScore).color
                          }`}
                        >
                          {matchResult.matchScore}%
                        </span>
                        <span className="text-xs text-graphite-muted mt-1">Match</span>
                      </div>
                    </div>

                    <div className="flex-1 space-y-4">
                      <div className="p-4 rounded-lg border border-black/[0.08] bg-graphite-bg flex items-start gap-3">
                        {getScoreData(matchResult.matchScore).icon}
                        <div>
                          <h2 className="text-sm font-medium text-graphite-ink mb-1">
                            {getScoreData(matchResult.matchScore).text}
                          </h2>
                          <p className="text-sm text-graphite-secondary leading-relaxed">
                            {getScoreData(matchResult.matchScore).description}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-4 font-mono text-xs text-graphite-secondary tabular-figure">
                        <span>{matchResult.matchingKeywords.length} matched</span>
                        <span>{matchResult.missingKeywords.length} missing</span>
                        <span>{matchResult.suggestions.length} suggestions</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader className="border-b border-black/[0.08]">
                    <CardTitle className="flex items-center gap-2 text-base font-medium">
                      <CheckCheck size={16} strokeWidth={1.5} className="text-emerald-700" />
                      <span>Matching keywords</span>
                    </CardTitle>
                    <CardDescription>Terms present in both your resume and posting</CardDescription>
                  </CardHeader>
                  <CardContent className="pt-5">
                    {matchResult.matchingKeywords?.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {matchResult.matchingKeywords.map((keyword, index) => (
                          <span
                            key={index}
                            className="inline-flex items-center gap-1.5 bg-emerald-50/70 text-emerald-800 px-2.5 py-1 rounded-md border border-emerald-200 text-xs font-mono"
                          >
                            <CheckCircle2 size={13} strokeWidth={1.5} />
                            <span>{keyword}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-graphite-muted py-4">
                        No strong keyword matches found.
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="border-b border-black/[0.08]">
                    <CardTitle className="flex items-center gap-2 text-base font-medium">
                      <X size={16} strokeWidth={1.5} className="text-red-600" />
                      <span>Missing keywords</span>
                    </CardTitle>
                    <CardDescription>Posting requirements missing from your resume</CardDescription>
                  </CardHeader>
                  <CardContent className="pt-5">
                    {matchResult.missingKeywords?.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {matchResult.missingKeywords.map((keyword, index) => (
                          <span
                            key={index}
                            className="inline-flex items-center gap-1.5 bg-red-50/70 text-red-800 px-2.5 py-1 rounded-md border border-red-200 text-xs font-mono"
                          >
                            <X size={13} strokeWidth={1.5} />
                            <span>{keyword}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-graphite-muted py-4">
                        No missing keywords identified.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="border-b border-black/[0.08]">
                  <CardTitle className="flex items-center gap-2 text-base font-medium">
                    <Lightbulb size={16} strokeWidth={1.5} className="text-amber-700" />
                    <span>Tailoring suggestions</span>
                  </CardTitle>
                  <CardDescription>
                    Edits to align your resume with this role
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-5">
                  {matchResult.suggestions?.length > 0 ? (
                    <ul className="divide-y divide-black/[0.06]">
                      {matchResult.suggestions.map((suggestion, index) => (
                        <li key={index} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                          <span className="font-mono text-xs text-graphite-muted tabular-figure mt-0.5 shrink-0">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className="text-sm text-graphite-secondary leading-relaxed">
                            {suggestion}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-graphite-muted py-4">
                      No additional suggestions needed.
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h3 className="text-base font-medium text-graphite-ink">Next steps</h3>
                    <p className="text-sm text-graphite-secondary mt-0.5">
                      Update your resume or compare against another posting.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3 shrink-0">
                    <Button asChild variant="outline">
                      <a href="/builder">
                        <FileText size={16} strokeWidth={1.5} />
                        <span>Update resume</span>
                      </a>
                    </Button>
                    <Button onClick={() => setMatchResult(null)}>
                      <span>Analyze another job</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default JobMatchPage;
