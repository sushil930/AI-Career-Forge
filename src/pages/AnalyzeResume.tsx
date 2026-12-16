import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ResumeScoreCard } from "@/components/ResumeScoreCard";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  CircleDashed,
  Upload,
  FileText,
  X,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  BarChart4,
  Lightbulb,
  Check,
  Clock,
  KeyRound,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import apiClient from "@/lib/api";
import { useByok } from "@/context/ByokContext";
import { getProviderMeta, isByokError } from "@/lib/aiProviders";

interface ResumeAnalysis {
  overallScore: number;
  categoryScores: {
    formatting: number;
    content: number;
    keywords: number;
    impact: number;
    [key: string]: number;
  };
  suggestions: string[];
  strengths: string[];
  analysisTimestamp?: string | number | { _seconds?: number };
}

interface RateLimitState {
  mode?: "server" | "byok";
  bypassed?: boolean;
  limit: number | null;
  remaining: number | null;
  resetSeconds: number | null;
}

interface AnalyzeApiResponse {
  message: string;
  analysis: ResumeAnalysis;
  rateLimit?: RateLimitState;
}

const getAxiosErrorMessage = (error: unknown, fallback: string): string => {
  const err = error as { response?: { data?: { message?: string } }; request?: unknown };
  if (err.response) return err.response.data?.message || fallback;
  if (err.request) return "Network error. Could not reach the server.";
  return fallback;
};

const parseRateLimitHeaders = (
  headers?: Record<string, unknown>
): RateLimitState | null => {
  if (!headers) return null;
  const rawLimit = headers["ratelimit-limit"];
  const rawRemaining = headers["ratelimit-remaining"];
  const rawReset = headers["ratelimit-reset"];

  const limit = Number(rawLimit);
  const remaining = Number(rawRemaining);
  if (!Number.isFinite(limit) || !Number.isFinite(remaining)) return null;

  const resetVal = Number(rawReset);
  return {
    limit,
    remaining: Math.max(0, remaining),
    resetSeconds: Number.isFinite(resetVal) && resetVal > 0 ? resetVal : null,
  };
};

const formatCountdown = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

const AnalyzeResume = () => {
  const [file, setFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedResumeId, setUploadedResumeId] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<ResumeAnalysis | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [rateLimit, setRateLimit] = useState<RateLimitState | null>(null);

  const navigate = useNavigate();
  const { config: byokConfig, isUsingByok, isVerified, openKeyModal, ensureKeyReadyForUse } = useByok();

  const fetchAnalyzeLimit = useCallback(async () => {
    try {
      const response = await apiClient.get<RateLimitState>("/api/resumes/analyze-limit");
      if (response.data?.bypassed || response.data?.mode === "byok") {
        setRateLimit({
          mode: "byok",
          bypassed: true,
          limit: null,
          remaining: null,
          resetSeconds: null,
        });
        return;
      }
      if (
        response.data &&
        typeof response.data.limit === "number" &&
        typeof response.data.remaining === "number"
      ) {
        setRateLimit({
          mode: "server",
          bypassed: false,
          limit: response.data.limit,
          remaining: Math.max(0, response.data.remaining),
          resetSeconds: response.data.resetSeconds ?? null,
        });
      }
    } catch (error) {
      console.error("Failed to fetch analysis limit status:", error);
    }
  }, []);

  useEffect(() => {
    fetchAnalyzeLimit();
  }, [fetchAnalyzeLimit, isUsingByok]);

  useEffect(() => {
    if (!rateLimit?.resetSeconds || rateLimit.resetSeconds <= 0) return;

    const timer = setInterval(() => {
      setRateLimit((prev) => {
        if (!prev || prev.resetSeconds === null) return prev;
        if (prev.resetSeconds <= 1) {
          void fetchAnalyzeLimit();
          return { ...prev, resetSeconds: 0 };
        }
        return { ...prev, resetSeconds: prev.resetSeconds - 1 };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [rateLimit?.resetSeconds, fetchAnalyzeLimit]);

  const isSupportedFile = (candidate: File) =>
    candidate.type === "application/pdf" ||
    candidate.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFile(null);
    setUploadedResumeId(null);
    setAnalysisResult(null);

    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (isSupportedFile(selectedFile)) {
        setFile(selectedFile);
      } else {
        toast.error("Please upload a PDF or DOCX file");
      }
    }
  };

  const clearFile = () => {
    setFile(null);
    const input = document.getElementById("resume-upload") as HTMLInputElement | null;
    if (input) input.value = "";
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(true);
  };

  const handleDragLeave = () => {
    setIsDragActive(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(false);

    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      if (isSupportedFile(droppedFile)) {
        setFile(droppedFile);
      } else {
        toast.error("Please upload a PDF or DOCX file");
      }
    }
  };

  const handleUpload = async () => {
    if (!file) {
      toast.error("Please select a file to upload");
      return;
    }

    setIsLoading(true);
    setUploadedResumeId(null);
    setAnalysisResult(null);

    const formData = new FormData();
    formData.append("resumeFile", file);

    try {
      const response = await apiClient.post("/api/resumes/upload", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      if (response.status === 201 && response.data.resumeId) {
        setUploadedResumeId(response.data.resumeId);
        toast.success(response.data.message || "Resume uploaded");
      } else {
        toast.error("Upload succeeded but response format was unexpected.");
      }
    } catch (error: unknown) {
      console.error("Upload Error:", error);
      toast.error(getAxiosErrorMessage(error, "Error uploading resume. Please try again."));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnalysisTrigger = async () => {
    if (!uploadedResumeId) {
      toast.error("No uploaded resume ID found to analyze.");
      return;
    }

    const keyReady = await ensureKeyReadyForUse();
    if (!keyReady) return;

    setIsLoading(true);
    setAnalysisResult(null);

    try {
      const response = await apiClient.post<AnalyzeApiResponse>(
        `/api/resumes/${uploadedResumeId}/analyze`
      );

      const headerLimit = parseRateLimitHeaders(
        response.headers as Record<string, unknown>
      );
      if (response.data?.rateLimit) {
        setRateLimit(response.data.rateLimit);
      } else if (headerLimit) {
        setRateLimit(headerLimit);
      } else {
        void fetchAnalyzeLimit();
      }

      if (response.status === 200 && response.data?.analysis) {
        setAnalysisResult(response.data.analysis);
        toast.success(response.data.message || "Resume analysis complete");
      } else {
        toast.error("Analysis completed but response format was unexpected.");
      }
    } catch (error: unknown) {
      console.error("Analysis Error:", error);
      const errHeaders = (error as { response?: { headers?: Record<string, unknown> } })
        ?.response?.headers;
      const headerLimit = parseRateLimitHeaders(errHeaders);
      if (headerLimit) {
        setRateLimit(headerLimit);
      } else {
        void fetchAnalyzeLimit();
      }
      const message = getAxiosErrorMessage(error, "Failed to analyze resume. Please try again.");
      if (isByokError(error)) {
        toast.error(message, {
          action: { label: "Check API key", onClick: () => openKeyModal() },
        });
      } else {
        toast.error(message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleUploadAnother = () => {
    setFile(null);
    setUploadedResumeId(null);
    setAnalysisResult(null);
  };

  const getScoreTone = (score: number) => {
    if (score >= 80) return { stroke: "#1d4ed8", text: "text-cobalt-ink", box: "border-black/[0.08] bg-graphite-bg" };
    if (score >= 60) return { stroke: "#16a34a", text: "text-emerald-700", box: "border-black/[0.08] bg-graphite-bg" };
    return { stroke: "#d97706", text: "text-amber-700", box: "border-black/[0.08] bg-graphite-bg" };
  };

  const currentStep = analysisResult ? 3 : uploadedResumeId ? 2 : 1;
  const isByokActive = isUsingByok || rateLimit?.bypassed === true;
  const serverLimit = rateLimit?.limit ?? null;
  const serverRemaining = rateLimit?.remaining ?? null;
  const isRateLimitExhausted = !isByokActive && serverRemaining !== null && serverRemaining <= 0;
  const limitDotClass =
    serverRemaining === null
      ? "bg-graphite-muted"
      : serverRemaining === 0
      ? "bg-red-600"
      : serverRemaining <= 3
      ? "bg-amber-600"
      : "bg-emerald-600";

  return (
    <div className="bg-graphite-bg min-h-screen">
      <div className="container mx-auto px-4 sm:px-6 py-10">
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="pb-5 border-b border-black/[0.08] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-medium tracking-tight text-graphite-ink">
                Resume analysis
              </h1>
              <p className="text-sm text-graphite-secondary mt-1 max-w-xl">
                Upload a PDF or DOCX resume to evaluate formatting, content clarity, keywords, and measurable impact.
              </p>
            </div>

            <div className="flex flex-col sm:items-end gap-2.5">
              {isByokActive ? (
                <button
                  type="button"
                  onClick={() => openKeyModal()}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-black/[0.1] bg-white hover:bg-graphite-raised font-mono text-xs text-graphite-secondary transition-colors"
                  aria-live="polite"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${isVerified ? "bg-cobalt" : "bg-amber-600"}`}
                    aria-hidden="true"
                  />
                  <span className="text-graphite-ink font-medium">Your key · Unlimited</span>
                  {byokConfig && (
                    <span className="text-graphite-muted border-l border-black/[0.08] pl-2">
                      {getProviderMeta(byokConfig.provider).label} · {byokConfig.model}
                    </span>
                  )}
                  {!isVerified && (
                    <span className="text-amber-700 border-l border-black/[0.08] pl-2">
                      Verify
                    </span>
                  )}
                </button>
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {rateLimit && serverLimit !== null && serverRemaining !== null && (
                    <div
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-black/[0.08] bg-white font-mono text-xs text-graphite-secondary tabular-figure"
                      aria-live="polite"
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${limitDotClass}`} aria-hidden="true" />
                      <span>
                        Analyses left:{" "}
                        <strong className="font-medium text-graphite-ink">
                          {serverRemaining} / {serverLimit}
                        </strong>
                      </span>
                      {rateLimit.resetSeconds !== null &&
                        rateLimit.resetSeconds > 0 &&
                        serverRemaining < serverLimit && (
                          <span className="inline-flex items-center gap-1 text-graphite-muted border-l border-black/[0.08] pl-2">
                            <Clock size={12} strokeWidth={1.5} />
                            <span>{formatCountdown(rateLimit.resetSeconds)}</span>
                          </span>
                        )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => openKeyModal()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-black/[0.08] bg-white hover:bg-graphite-raised text-xs text-cobalt-ink font-medium transition-colors"
                  >
                    <KeyRound size={13} strokeWidth={1.5} />
                    <span>Use your own key</span>
                  </button>
                </div>
              )}

              <div className="flex items-center gap-4 font-mono text-xs tabular-figure">
                {[
                  { num: 1, label: "01 Upload" },
                  { num: 2, label: "02 Analyze" },
                  { num: 3, label: "03 Results" },
                ].map((step) => (
                  <span
                    key={step.num}
                    className={
                      currentStep === step.num
                        ? "text-cobalt-ink font-medium border-b border-cobalt pb-0.5"
                        : currentStep > step.num
                        ? "text-graphite-secondary"
                        : "text-graphite-muted"
                    }
                  >
                    {step.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Step 1: Upload */}
          {!uploadedResumeId && !analysisResult && (
            <Card>
              <CardHeader className="border-b border-black/[0.08]">
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <Upload size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                  <span>Upload your resume</span>
                </CardTitle>
                <CardDescription>PDF or DOCX file up to 10 MB</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-6">
                <div
                  className={`flex flex-col items-center py-12 px-4 border border-dashed rounded-lg transition-colors duration-150 ${
                    isDragActive
                      ? "border-cobalt bg-cobalt-subtle/50"
                      : "border-black/20 bg-graphite-bg hover:border-black/30"
                  }`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <div className="w-11 h-11 rounded-lg bg-white border border-black/[0.08] flex items-center justify-center mb-4">
                    <Upload size={18} strokeWidth={1.5} className="text-graphite-secondary" />
                  </div>
                  <p className="text-sm font-medium text-graphite-ink mb-1">
                    {isDragActive ? "Drop your file here" : "Drag and drop your resume here"}
                  </p>
                  <p className="text-xs text-graphite-muted mb-5">or choose a file from your computer</p>

                  <Input
                    type="file"
                    accept=".pdf,.docx"
                    onChange={handleFileChange}
                    className="hidden"
                    id="resume-upload"
                    disabled={isLoading}
                  />
                  <label
                    htmlFor="resume-upload"
                    className={`inline-flex items-center justify-center rounded-lg text-sm font-medium border border-black/15 bg-white text-graphite-ink hover:bg-graphite-raised h-9 px-4 transition-colors duration-150 ${
                      isLoading ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                    }`}
                    aria-disabled={isLoading}
                  >
                    Browse files
                  </label>

                  {file && (
                    <div className="mt-6 text-sm flex items-center gap-3 bg-white p-3 rounded-lg border border-black/[0.08] max-w-sm w-full">
                      <div className="p-2 bg-graphite-raised rounded-md">
                        <FileText size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="truncate font-medium text-graphite-ink" title={file.name}>
                          {file.name}
                        </p>
                        <p className="font-mono text-xs text-graphite-muted tabular-figure">
                          {(file.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-graphite-muted hover:text-destructive"
                        onClick={clearFile}
                        disabled={isLoading}
                        title="Clear selection"
                      >
                        <X size={16} strokeWidth={1.5} />
                      </Button>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button
                    onClick={handleUpload}
                    disabled={!file || isLoading}
                    className="w-full sm:w-auto h-10 px-6"
                  >
                    {isLoading ? (
                      <>
                        <CircleDashed size={16} strokeWidth={1.5} className="animate-spin" />
                        <span>Uploading</span>
                      </>
                    ) : (
                      <>
                        <span>Upload resume</span>
                        <ArrowRight size={16} strokeWidth={1.5} />
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 2: Analyze */}
          {uploadedResumeId && !analysisResult && (
            <Card>
              <CardHeader className="border-b border-black/[0.08]">
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <BarChart4 size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                  <span>Run resume audit</span>
                </CardTitle>
                <CardDescription>Your resume is parsed and ready for evaluation</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-6">
                <div className="flex items-center gap-3 p-4 bg-graphite-bg border border-black/[0.08] rounded-lg">
                  <CheckCircle2 size={18} strokeWidth={1.5} className="text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-graphite-ink">Resume uploaded</p>
                    <p className="font-mono text-xs text-graphite-muted truncate">
                      ID: {uploadedResumeId}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm text-graphite-secondary">
                      Generate category scores, strengths, and concrete improvement notes.
                    </p>
                    {isRateLimitExhausted && (
                      <p className="text-xs font-mono text-red-600 tabular-figure">
                        Analysis limit reached (0 / {serverLimit} remaining)
                        {rateLimit?.resetSeconds ? ` — resets in ${formatCountdown(rateLimit.resetSeconds)}` : ""}
                        {" — "}
                        <button
                          type="button"
                          onClick={() => openKeyModal()}
                          className="underline text-cobalt-ink hover:text-cobalt"
                        >
                          use your own key
                        </button>
                      </p>
                    )}
                  </div>
                  <Button
                    onClick={handleAnalysisTrigger}
                    disabled={isLoading || isRateLimitExhausted}
                    className="w-full sm:w-auto h-10 px-6 shrink-0"
                  >
                    {isLoading ? (
                      <>
                        <CircleDashed size={16} strokeWidth={1.5} className="animate-spin" />
                        <span>Analyzing</span>
                      </>
                    ) : (
                      <>
                        <span>Run analysis</span>
                        <ArrowRight size={16} strokeWidth={1.5} />
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 3: Results */}
          {analysisResult && (
            <div className="space-y-8 animate-fade-in">
              <Card>
                <CardHeader className="pb-4 border-b border-black/[0.08]">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base font-medium">
                        <BarChart4 size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                        <span>Overall resume score</span>
                      </CardTitle>
                      <CardDescription className="mt-1">
                        Composite rating across formatting, content, keywords, and impact
                      </CardDescription>
                    </div>
                    <span className="font-mono text-xs text-graphite-muted tabular-figure">
                      {analysisResult.overallScore} / 100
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
                          stroke={getScoreTone(analysisResult.overallScore).stroke}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={2 * Math.PI * 52}
                          strokeDashoffset={
                            2 * Math.PI * 52 * (1 - analysisResult.overallScore / 100)
                          }
                          className="transition-[stroke-dashoffset] duration-700 ease-out-expo"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span
                          className={`font-mono text-4xl font-medium tabular-figure ${
                            getScoreTone(analysisResult.overallScore).text
                          }`}
                        >
                          {analysisResult.overallScore}%
                        </span>
                        <span className="text-xs text-graphite-muted mt-1">Overall</span>
                      </div>
                    </div>

                    <div className="flex-1 space-y-3">
                      <h2 className="text-lg font-medium text-graphite-ink">Score summary</h2>
                      <div
                        className={`p-4 rounded-lg border ${
                          getScoreTone(analysisResult.overallScore).box
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {analysisResult.overallScore >= 60 ? (
                            <CheckCircle2
                              size={18}
                              strokeWidth={1.5}
                              className="text-emerald-700 mt-0.5 shrink-0"
                            />
                          ) : (
                            <AlertTriangle
                              size={18}
                              strokeWidth={1.5}
                              className="text-amber-700 mt-0.5 shrink-0"
                            />
                          )}
                          <div>
                            <p className="text-sm font-medium text-graphite-ink mb-1">
                              {analysisResult.overallScore >= 80
                                ? "Strong overall readiness"
                                : analysisResult.overallScore >= 60
                                ? "Solid foundation with room to sharpen"
                                : "Needs focused revision before applying"}
                            </p>
                            <p className="text-sm text-graphite-secondary leading-relaxed">
                              {analysisResult.overallScore >= 80
                                ? "Formatting, clarity, and keyword coverage align well with standard ATS expectations."
                                : analysisResult.overallScore >= 60
                                ? "Key experience comes through, though tighter phrasing and targeted keywords will raise alignment."
                                : "Review the category ratings and improvement notes below to strengthen structure and impact."}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div>
                <h2 className="text-base font-medium text-graphite-ink mb-4">
                  Category breakdown
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <ResumeScoreCard
                    category="Formatting"
                    score={analysisResult?.categoryScores?.formatting || 0}
                    color="#1d4ed8"
                  />
                  <ResumeScoreCard
                    category="Content quality"
                    score={analysisResult?.categoryScores?.content || 0}
                    color="#171717"
                  />
                  <ResumeScoreCard
                    category="Keywords"
                    score={analysisResult?.categoryScores?.keywords || 0}
                    color="#525252"
                  />
                  <ResumeScoreCard
                    category="Impact"
                    score={analysisResult?.categoryScores?.impact || 0}
                    color="#16a34a"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="h-full">
                  <CardHeader className="border-b border-black/[0.08]">
                    <CardTitle className="flex items-center gap-2 text-base font-medium">
                      <Lightbulb size={16} strokeWidth={1.5} className="text-amber-700" />
                      <span>Areas for improvement</span>
                    </CardTitle>
                    <CardDescription>Specific edits to strengthen your resume</CardDescription>
                  </CardHeader>
                  <CardContent className="pt-5">
                    <ul className="divide-y divide-black/[0.06]">
                      {analysisResult?.suggestions?.map((suggestion, index) => (
                        <li key={index} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                          <span className="font-mono text-xs text-graphite-muted tabular-figure mt-0.5 shrink-0">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className="text-sm text-graphite-secondary leading-relaxed">
                            {suggestion}
                          </span>
                        </li>
                      )) || <li className="py-2 text-sm text-graphite-muted">No suggestions returned.</li>}
                    </ul>
                  </CardContent>
                </Card>

                <Card className="h-full">
                  <CardHeader className="border-b border-black/[0.08]">
                    <CardTitle className="flex items-center gap-2 text-base font-medium">
                      <CheckCircle2 size={16} strokeWidth={1.5} className="text-emerald-700" />
                      <span>Resume strengths</span>
                    </CardTitle>
                    <CardDescription>Sections that already read clearly</CardDescription>
                  </CardHeader>
                  <CardContent className="pt-5">
                    <ul className="divide-y divide-black/[0.06]">
                      {analysisResult?.strengths?.map((strength, index) => (
                        <li key={index} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                          <Check size={16} strokeWidth={1.5} className="text-emerald-700 mt-0.5 shrink-0" />
                          <span className="text-sm text-graphite-secondary leading-relaxed">
                            {strength}
                          </span>
                        </li>
                      )) || <li className="py-2 text-sm text-graphite-muted">No strengths highlighted.</li>}
                    </ul>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h3 className="text-base font-medium text-graphite-ink">Next steps</h3>
                    <p className="text-sm text-graphite-secondary mt-0.5">
                      Upload another revision or open the builder to apply these edits.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3 shrink-0">
                    <Button onClick={handleUploadAnother} variant="outline">
                      <Upload size={16} strokeWidth={1.5} />
                      <span>Upload another</span>
                    </Button>
                    <Button onClick={() => navigate("/builder")}>
                      <FileText size={16} strokeWidth={1.5} />
                      <span>Build improved resume</span>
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

export default AnalyzeResume;
