import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CircleDashed,
  Copy,
  Download,
  FileText,
  CheckCircle2,
  Edit3,
  ArrowRight,
  User,
  Briefcase,
  FileEdit,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import apiClient from "@/lib/api";
import { useByok } from "@/context/ByokContext";
import { isByokError } from "@/lib/aiProviders";

interface UploadedResumeOption {
  id: string;
  originalFilename?: string;
  title?: string;
}

const templates = [
  { id: "professional", name: "Professional", description: "Formal, structured business tone" },
  { id: "modern", name: "Modern", description: "Direct, concise, outcome-focused" },
  { id: "creative", name: "Creative", description: "Conversational and story-driven" },
];

export default function CoverLetterGenerator() {
  const { ensureKeyReadyForUse, openKeyModal } = useByok();
  const [resumes, setResumes] = useState<UploadedResumeOption[]>([]);
  const [selectedResume, setSelectedResume] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [roleName, setRoleName] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState("professional");
  const [isGenerating, setIsGenerating] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [activeTab, setActiveTab] = useState("create");
  const [editorMode, setEditorMode] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchResumes = async () => {
      try {
        const response = await apiClient.get("/api/resumes");
        if (response.data && Array.isArray(response.data.resumes)) {
          setResumes(response.data.resumes);
        } else {
          setResumes([]);
        }
      } catch (err) {
        console.error("Error fetching resumes:", err);
        toast.error("Failed to load your resumes");
        setResumes([]);
      }
    };

    fetchResumes();
  }, []);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;

    if (isGenerating) {
      interval = setInterval(() => {
        setGenerationProgress((prev) => (prev >= 95 ? 95 : prev + 5));
      }, 150);
    } else {
      setGenerationProgress(0);
    }

    return () => clearInterval(interval);
  }, [isGenerating]);

  useEffect(() => {
    if (activeTab === "view" && !coverLetter) {
      setActiveTab("create");
    }
  }, [activeTab, coverLetter]);

  const handleGenerate = async () => {
    if (!selectedResume || !jobDescription) {
      toast.error("Please select a resume and enter a job description");
      return;
    }

    const keyReady = await ensureKeyReadyForUse();
    if (!keyReady) return;

    setIsGenerating(true);
    setActiveTab("create");
    setError(null);
    setGenerationProgress(10);

    try {
      const payload = {
        selectedResume,
        jobDescription,
        companyName,
        roleName,
        selectedTemplate,
      };

      const response = await apiClient.post("/api/cover-letter/generate", payload);

      if (response.data && response.data.generatedCoverLetter) {
        setCoverLetter(response.data.generatedCoverLetter);
        setActiveTab("view");
        toast.success("Cover letter generated");
      } else {
        throw new Error("Unexpected API response format");
      }
    } catch (err: unknown) {
      console.error("Error generating cover letter:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      const errorMessage =
        apiErr.response?.data?.message || apiErr.message || "Failed to generate cover letter";
      setError(errorMessage);
      if (isByokError(err)) {
        toast.error(errorMessage, {
          action: { label: "Check API key", onClick: () => openKeyModal() },
        });
      } else {
        toast.error(errorMessage);
      }
    } finally {
      setIsGenerating(false);
      setGenerationProgress(0);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(coverLetter);
    toast.success("Cover letter copied to clipboard");
  };

  const handleDownload = () => {
    const element = document.createElement("a");
    const file = new Blob([coverLetter], { type: "text/plain" });
    element.href = URL.createObjectURL(file);
    element.download = `cover-letter-${companyName || "company"}-${roleName || "role"}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    toast.success("Cover letter downloaded");
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-black/[0.08]">
        <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-graphite-ink">
          Cover letter generator
        </h1>
        <p className="text-sm text-graphite-secondary mt-1">
          Draft a role-specific cover letter from an uploaded resume and job description
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2 mb-6">
          <TabsTrigger value="create" className="gap-2">
            <FileEdit size={15} strokeWidth={1.5} />
            <span>Create letter</span>
          </TabsTrigger>
          <TabsTrigger value="view" disabled={!coverLetter} className="gap-2">
            <FileText size={15} strokeWidth={1.5} />
            <span>View &amp; edit</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="create">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="border-b border-black/[0.08]">
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <User size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                  <span>Application details</span>
                </CardTitle>
                <CardDescription>
                  Select an uploaded resume and paste the target role
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-5">
                <div className="space-y-1.5">
                  <Label htmlFor="resume">Select resume</Label>
                  <Select value={selectedResume} onValueChange={setSelectedResume}>
                    <SelectTrigger id="resume">
                      <SelectValue placeholder="Select a resume" />
                    </SelectTrigger>
                    <SelectContent>
                      {resumes.length > 0 ? (
                        resumes.map((resume) => (
                          <SelectItem key={resume.id} value={resume.id}>
                            {resume.originalFilename || resume.title || `Resume ${resume.id.substring(0, 6)}`}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="no-resumes" disabled>
                          No resumes available
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="company-name">Company name</Label>
                    <Input
                      id="company-name"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Acme Corp"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="role-name">Role title</Label>
                    <Input
                      id="role-name"
                      value={roleName}
                      onChange={(e) => setRoleName(e.target.value)}
                      placeholder="Senior Frontend Engineer"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="job-description">Job description</Label>
                  <Textarea
                    id="job-description"
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Paste the job description"
                    rows={8}
                    className="resize-none"
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="flex flex-col">
              <CardHeader className="border-b border-black/[0.08]">
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <FileEdit size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                  <span>Tone &amp; generation</span>
                </CardTitle>
                <CardDescription>Choose a writing style for the draft</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-6 flex-1">
                <div className="space-y-2">
                  <Label>Template style</Label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                    {templates.map((template) => {
                      const active = selectedTemplate === template.id;
                      return (
                        <button
                          type="button"
                          key={template.id}
                          onClick={() => setSelectedTemplate(template.id)}
                          className={`text-left p-4 rounded-lg border transition-colors duration-150 ${
                            active
                              ? "border-cobalt bg-cobalt-subtle/60"
                              : "border-black/[0.08] bg-white hover:bg-graphite-bg"
                          }`}
                        >
                          <div className="flex justify-between items-center mb-1.5">
                            <span className="text-sm font-medium text-graphite-ink">
                              {template.name}
                            </span>
                            {active && (
                              <CheckCircle2 size={15} strokeWidth={1.5} className="text-cobalt-ink" />
                            )}
                          </div>
                          <p className="text-xs text-graphite-muted leading-relaxed">
                            {template.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 space-y-4">
                  <Button
                    onClick={handleGenerate}
                    disabled={isGenerating || !selectedResume || !jobDescription}
                    className="w-full h-10"
                  >
                    {isGenerating ? (
                      <>
                        <CircleDashed size={16} strokeWidth={1.5} className="animate-spin" />
                        <span>Generating draft</span>
                      </>
                    ) : (
                      <>
                        <span>Generate cover letter</span>
                        <ArrowRight size={16} strokeWidth={1.5} />
                      </>
                    )}
                  </Button>

                  {isGenerating && (
                    <div>
                      <div className="flex justify-between font-mono text-xs text-graphite-muted mb-1.5 tabular-figure">
                        <span>Drafting letter</span>
                        <span>{generationProgress}%</span>
                      </div>
                      <div className="w-full bg-graphite-raised rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-cobalt h-full rounded-full transition-[width] duration-200 ease-out-expo"
                          style={{ width: `${generationProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex items-start gap-2">
                      <AlertTriangle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}
                </div>
              </CardContent>
              <CardFooter className="bg-graphite-bg border-t border-black/[0.08] px-6 py-3.5">
                <div className="flex items-center gap-2 text-xs text-graphite-secondary">
                  <Briefcase size={15} strokeWidth={1.5} className="text-graphite-muted" />
                  <span>Aligned to your selected resume and target job posting</span>
                </div>
              </CardFooter>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="view">
          <Card>
            <CardHeader className="border-b border-black/[0.08]">
              <div className="flex justify-between items-center gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base font-medium">
                    <FileText size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                    <span>{editorMode ? "Edit cover letter" : "Generated cover letter"}</span>
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {editorMode
                      ? "Adjust phrasing directly before copying or downloading"
                      : `Draft for ${companyName || "Target Company"} — ${roleName || "Target Role"}`}
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditorMode(!editorMode)}
                >
                  {editorMode ? (
                    <>
                      <CheckCircle2 size={15} strokeWidth={1.5} />
                      <span>Done editing</span>
                    </>
                  ) : (
                    <>
                      <Edit3 size={15} strokeWidth={1.5} />
                      <span>Edit</span>
                    </>
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              <Textarea
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                rows={15}
                className={`resize-none text-sm leading-relaxed p-5 ${
                  editorMode ? "bg-white border-cobalt" : "bg-graphite-bg"
                }`}
                readOnly={!editorMode}
              />

              <div className="flex flex-wrap gap-3 justify-end">
                <Button variant="outline" onClick={handleCopy}>
                  <Copy size={15} strokeWidth={1.5} />
                  <span>Copy text</span>
                </Button>
                <Button variant="outline" onClick={() => setActiveTab("create")}>
                  <ArrowRight size={15} strokeWidth={1.5} />
                  <span>Draft another</span>
                </Button>
                <Button onClick={handleDownload}>
                  <Download size={15} strokeWidth={1.5} />
                  <span>Download TXT</span>
                </Button>
              </div>
            </CardContent>
            <CardFooter className="bg-graphite-bg border-t border-black/[0.08] px-6 py-3.5">
              <p className="text-xs text-graphite-muted">
                Review company names, dates, and specific project outcomes before sending.
              </p>
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
