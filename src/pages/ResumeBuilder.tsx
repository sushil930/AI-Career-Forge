import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CircleDashed,
  Trash2,
  Plus,
  FileText,
  CheckCircle,
  ChevronRight,
  ChevronLeft,
  Download,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import apiClient from "@/lib/api";
import { Progress } from "@/components/ui/progress";
import { useByok } from "@/context/ByokContext";
import { isByokError } from "@/lib/aiProviders";

interface ResumeInputData {
  personalInfo: {
    name: string;
    email: string;
    phone?: string;
    linkedin?: string;
    portfolio?: string;
    address?: string;
  };
  summary?: string;
  education: {
    institution: string;
    degree: string;
    fieldOfStudy?: string;
    startDate?: string;
    endDate?: string;
    details?: string[];
  }[];
  experience: {
    jobTitle: string;
    company: string;
    location?: string;
    startDate: string;
    endDate: string;
    responsibilities: string[];
  }[];
  skills: {
    category?: string;
    items: string[];
  }[];
  certifications?: {
    name: string;
    issuingOrganization?: string;
    dateObtained?: string;
  }[];
  projects?: {
    name: string;
    description: string;
    technologies?: string[];
    link?: string;
  }[];
  targetJobRole?: string;
  targetJobDescription?: string;
}

const initialUserInfo: ResumeInputData = {
  personalInfo: {
    name: "",
    email: "",
    phone: "",
    linkedin: "",
    portfolio: "",
    address: "",
  },
  summary: "",
  targetJobRole: "",
  experience: [
    {
      jobTitle: "",
      company: "",
      location: "",
      startDate: "",
      endDate: "",
      responsibilities: [],
    },
  ],
  education: [
    {
      institution: "",
      degree: "",
      fieldOfStudy: "",
      startDate: "",
      endDate: "",
      details: [],
    },
  ],
  skills: [{ category: "General", items: [] }],
  certifications: [],
  projects: [],
  targetJobDescription: "",
};

const mockResumeData: ResumeInputData = {
  personalInfo: {
    name: "Alex Johnson",
    email: "alex.johnson@example.com",
    phone: "555-123-4567",
    linkedin: "linkedin.com/in/alexjohnson",
    portfolio: "alexjohnson.dev",
    address: "San Francisco, CA",
  },
  summary:
    "Software Engineer with 5+ years of experience building scalable web applications across React, TypeScript, and Node.js. Focused on reliable frontend architecture, API design, and measurable performance gains.",
  targetJobRole: "Senior Software Engineer",
  experience: [
    {
      jobTitle: "Software Engineer",
      company: "Innovate Solutions Inc.",
      location: "San Francisco, CA",
      startDate: "2021-06",
      endDate: "Present",
      responsibilities: [
        "Built and maintained full-stack TypeScript services supporting enterprise customer workflows.",
        "Reduced initial bundle size by 28% through route-level code splitting and caching.",
        "Led code reviews and mentored three junior engineers across quarterly releases.",
      ],
    },
    {
      jobTitle: "Junior Developer",
      company: "Tech Start LLC",
      location: "Austin, TX",
      startDate: "2019-01",
      endDate: "2021-05",
      responsibilities: [
        "Shipped customer dashboard features using JavaScript, React, and Python.",
        "Added integration tests covering authentication and billing flows.",
      ],
    },
  ],
  education: [
    {
      institution: "University of Technology",
      degree: "Master of Science",
      fieldOfStudy: "Computer Science",
      startDate: "2017-09",
      endDate: "2019-05",
      details: ["GPA: 3.8/4.0"],
    },
  ],
  skills: [
    { category: "Languages", items: ["TypeScript", "JavaScript", "Python", "SQL"] },
    { category: "Frameworks", items: ["React", "Node.js", "Express", "Next.js"] },
    { category: "Databases", items: ["PostgreSQL", "MongoDB", "Redis"] },
    { category: "Infrastructure", items: ["Docker", "AWS", "Git", "CI/CD"] },
  ],
  certifications: [
    {
      name: "AWS Certified Solutions Architect - Associate",
      issuingOrganization: "Amazon Web Services",
      dateObtained: "2022-08-10",
    },
  ],
  projects: [
    {
      name: "Commerce Storefront",
      description:
        "Full-stack storefront with catalog filtering, cart state, and Stripe checkout.",
      technologies: ["React", "Node.js", "PostgreSQL", "Stripe"],
      link: "github.com/alexjohnson/storefront",
    },
  ],
  targetJobDescription:
    "Senior Software Engineer focused on full-stack TypeScript web applications, cloud infrastructure, and cross-team technical leadership.",
};

const TAB_ORDER = [
  "personal",
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certs",
] as const;

const ResumeBuilder = () => {
  const { ensureKeyReadyForUse, openKeyModal } = useByok();
  const [activeTab, setActiveTab] = useState<string>("personal");
  const [userInfo, setUserInfo] = useState<ResumeInputData>(initialUserInfo);
  const [respInput, setRespInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedText, setGeneratedText] = useState<string | null>(null);
  const [generatedResumeId, setGeneratedResumeId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let filled = 0;
    const total = 7;

    if (userInfo.personalInfo.name && userInfo.personalInfo.email) filled++;
    if (userInfo.summary && userInfo.summary.length > 10) filled++;
    if (userInfo.experience[0]?.jobTitle && userInfo.experience[0]?.company) filled++;
    if (userInfo.education[0]?.institution && userInfo.education[0]?.degree) filled++;
    if (userInfo.skills[0]?.items.length > 0) filled++;
    if (userInfo.projects && userInfo.projects.length > 0) filled++;
    if (userInfo.certifications && userInfo.certifications.length > 0) filled++;

    setProgress(Math.round((filled / total) * 100));
  }, [userInfo]);

  const handleFillWithMockData = () => {
    setUserInfo(mockResumeData);
    toast.info("Sample data loaded into form");
  };

  const handleInputChange = (
    section: keyof ResumeInputData,
    field: string,
    value: string | string[],
    index?: number
  ) => {
    setUserInfo((prev) => {
      const newState = JSON.parse(JSON.stringify(prev)) as ResumeInputData;

      if (index !== undefined && Array.isArray(newState[section])) {
        const list = newState[section] as Record<string, unknown>[];
        if (!list[index]) list[index] = {};
        list[index][field] = value;
      } else if (typeof newState[section] === "object" && newState[section] !== null) {
        (newState[section] as Record<string, unknown>)[field] = value;
      } else {
        (newState as unknown as Record<string, unknown>)[field] = value;
      }
      return newState;
    });
  };

  const addResponsibility = (expIndex: number) => {
    if (!respInput.trim()) return;
    setUserInfo((prev) => {
      const newState = JSON.parse(JSON.stringify(prev)) as ResumeInputData;
      if (!newState.experience[expIndex].responsibilities) {
        newState.experience[expIndex].responsibilities = [];
      }
      newState.experience[expIndex].responsibilities.push(respInput.trim());
      return newState;
    });
    setRespInput("");
  };

  const removeResponsibility = (expIndex: number, respIndex: number) => {
    setUserInfo((prev) => {
      const newState = JSON.parse(JSON.stringify(prev)) as ResumeInputData;
      newState.experience[expIndex].responsibilities.splice(respIndex, 1);
      return newState;
    });
  };

  const removeSkillSet = (skillIndex: number) => {
    setUserInfo((prev) => ({
      ...prev,
      skills: prev.skills.filter((_, i) => i !== skillIndex),
    }));
  };

  const addExperienceBlock = () => {
    setUserInfo((prev) => ({
      ...prev,
      experience: [
        ...prev.experience,
        { jobTitle: "", company: "", startDate: "", endDate: "", responsibilities: [] },
      ],
    }));
  };

  const removeExperienceBlock = (index: number) => {
    setUserInfo((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== index),
    }));
  };

  const addSkillCategory = () => {
    setUserInfo((prev) => ({
      ...prev,
      skills: [...prev.skills, { category: "New category", items: [] }],
    }));
  };

  const handleNextTab = () => {
    const idx = TAB_ORDER.indexOf(activeTab as (typeof TAB_ORDER)[number]);
    if (idx >= 0 && idx < TAB_ORDER.length - 1) {
      setActiveTab(TAB_ORDER[idx + 1]);
    }
  };

  const handlePrevTab = () => {
    const idx = TAB_ORDER.indexOf(activeTab as (typeof TAB_ORDER)[number]);
    if (idx > 0) {
      setActiveTab(TAB_ORDER[idx - 1]);
    }
  };

  const generateResumeContent = async () => {
    if (
      !userInfo.personalInfo.name ||
      !userInfo.personalInfo.email ||
      !userInfo.experience[0]?.company ||
      !userInfo.education[0]?.institution ||
      userInfo.skills[0]?.items.length === 0
    ) {
      toast.error(
        "Please fill in required fields (Name, Email, first Experience, first Education, first Skill set)."
      );
      return;
    }

    const keyReady = await ensureKeyReadyForUse();
    if (!keyReady) return;

    setIsGenerating(true);
    setGeneratedText(null);
    setGeneratedResumeId(null);

    try {
      const response = await apiClient.post("/api/builder/generate", userInfo);

      if (response.status === 201 && response.data.generatedText && response.data.generatedResumeId) {
        setGeneratedText(response.data.generatedText);
        setGeneratedResumeId(response.data.generatedResumeId);
        toast.success(response.data.message || "Resume generated");
      } else {
        toast.error("Generation succeeded but response format was unexpected.");
      }
    } catch (error: unknown) {
      console.error("Generation Error:", error);
      const err = error as { response?: { data?: { message?: string } }; request?: unknown };
      let errorMessage = "Error generating resume. Please try again.";
      if (err.response) {
        errorMessage = err.response.data?.message || errorMessage;
      } else if (err.request) {
        errorMessage = "Network error. Could not reach the server.";
      }
      if (isByokError(error)) {
        toast.error(errorMessage, {
          action: { label: "Check API key", onClick: () => openKeyModal() },
        });
      } else {
        toast.error(errorMessage);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadResume = () => {
    if (!generatedResumeId) {
      toast.error("Please generate a resume first.");
      return;
    }

    const baseUrl = (apiClient.defaults.baseURL || "").replace(/\/+$/, "");
    const downloadUrl = `${baseUrl}/api/builder/download/${generatedResumeId}`;
    toast.info("Starting PDF download");
    window.open(downloadUrl, "_blank");
  };

  return (
    <div className="container mx-auto py-8 px-4 sm:px-6 max-w-6xl space-y-6">
      <div className="pb-4 border-b border-black/[0.08] flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-graphite-ink">
            Resume builder
          </h1>
          <p className="text-sm text-graphite-secondary mt-1">
            Enter your experience and credentials to generate a structured resume and PDF
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button variant="outline" size="sm" onClick={handleFillWithMockData}>
            Load sample data
          </Button>
          {!generatedText && (
            <Button onClick={generateResumeContent} disabled={isGenerating} size="sm">
              {isGenerating ? (
                <>
                  <CircleDashed size={15} strokeWidth={1.5} className="animate-spin" />
                  <span>Generating</span>
                </>
              ) : (
                <>
                  <RefreshCw size={15} strokeWidth={1.5} />
                  <span>Generate resume</span>
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {!generatedText && (
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs">
            <span className="text-graphite-muted font-medium">Section completion</span>
            <span className="font-mono text-graphite-ink tabular-figure">{progress}%</span>
          </div>
          <Progress value={progress} className="h-1.5" />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {!generatedText ? (
          <div className="lg:col-span-2">
            <Card className="overflow-hidden">
              <CardHeader className="border-b border-black/[0.08] py-4">
                <CardTitle className="text-base font-medium">Resume sections</CardTitle>
                <CardDescription>Complete each section to draft your resume</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                  <TabsList className="w-full justify-start rounded-none border-b border-black/[0.08] bg-graphite-bg px-2 py-0 h-auto flex flex-wrap">
                    {[
                      { id: "personal", label: "Personal" },
                      { id: "summary", label: "Summary" },
                      { id: "experience", label: "Experience" },
                      { id: "education", label: "Education" },
                      { id: "skills", label: "Skills" },
                      { id: "projects", label: "Projects" },
                      { id: "certs", label: "Certifications" },
                    ].map((tab) => (
                      <TabsTrigger
                        key={tab.id}
                        value={tab.id}
                        className="py-2.5 px-3 text-xs sm:text-sm rounded-none border-b-2 border-transparent data-[state=active]:border-cobalt data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                      >
                        {tab.label}
                      </TabsTrigger>
                    ))}
                  </TabsList>

                  <TabsContent value="personal" className="p-6 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="name">
                          Full name <span className="text-red-600">*</span>
                        </Label>
                        <Input
                          id="name"
                          value={userInfo.personalInfo.name}
                          onChange={(e) => handleInputChange("personalInfo", "name", e.target.value)}
                          placeholder="Alex Johnson"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="email">
                          Email <span className="text-red-600">*</span>
                        </Label>
                        <Input
                          id="email"
                          type="email"
                          value={userInfo.personalInfo.email}
                          onChange={(e) => handleInputChange("personalInfo", "email", e.target.value)}
                          placeholder="alex@example.com"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="phone">Phone</Label>
                        <Input
                          id="phone"
                          value={userInfo.personalInfo.phone}
                          onChange={(e) => handleInputChange("personalInfo", "phone", e.target.value)}
                          placeholder="(555) 123-4567"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="linkedin">LinkedIn</Label>
                        <Input
                          id="linkedin"
                          value={userInfo.personalInfo.linkedin}
                          onChange={(e) =>
                            handleInputChange("personalInfo", "linkedin", e.target.value)
                          }
                          placeholder="linkedin.com/in/alexjohnson"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="portfolio">Portfolio</Label>
                        <Input
                          id="portfolio"
                          value={userInfo.personalInfo.portfolio}
                          onChange={(e) =>
                            handleInputChange("personalInfo", "portfolio", e.target.value)
                          }
                          placeholder="alexjohnson.dev"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="address">Location</Label>
                        <Input
                          id="address"
                          value={userInfo.personalInfo.address}
                          onChange={(e) =>
                            handleInputChange("personalInfo", "address", e.target.value)
                          }
                          placeholder="City, State"
                        />
                      </div>
                    </div>
                    <div className="pt-2 flex justify-end">
                      <Button onClick={handleNextTab} size="sm">
                        <span>Next: Summary</span>
                        <ChevronRight size={15} strokeWidth={1.5} />
                      </Button>
                    </div>
                  </TabsContent>

                  <TabsContent value="summary" className="p-6 space-y-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="summary">Professional summary</Label>
                        <span className="font-mono text-xs text-graphite-muted">Recommended</span>
                      </div>
                      <p className="text-xs text-graphite-muted">
                        Summarize your core background, domains, and target role focus.
                      </p>
                      <Textarea
                        id="summary"
                        value={userInfo.summary}
                        onChange={(e) => handleInputChange("summary", "summary", e.target.value)}
                        placeholder="Software engineer with 5+ years building web applications..."
                        rows={6}
                        className="resize-none"
                      />
                    </div>
                    <div className="pt-2 flex justify-between">
                      <Button variant="outline" size="sm" onClick={handlePrevTab}>
                        <ChevronLeft size={15} strokeWidth={1.5} />
                        <span>Previous</span>
                      </Button>
                      <Button onClick={handleNextTab} size="sm">
                        <span>Next: Experience</span>
                        <ChevronRight size={15} strokeWidth={1.5} />
                      </Button>
                    </div>
                  </TabsContent>

                  <TabsContent value="experience" className="p-6 space-y-5">
                    {userInfo.experience.map((exp, index) => (
                      <Card key={index} className="overflow-hidden">
                        <CardHeader className="p-4 bg-graphite-bg border-b border-black/[0.08]">
                          <div className="flex justify-between items-center">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                              <FileText size={15} strokeWidth={1.5} className="text-graphite-secondary" />
                              <span>Experience {index + 1}</span>
                              {exp.jobTitle && exp.company ? (
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700">
                                  <CheckCircle size={12} strokeWidth={1.5} /> Complete
                                </span>
                              ) : (
                                <span className="font-mono text-[11px] text-amber-700">Required</span>
                              )}
                            </CardTitle>
                            {userInfo.experience.length > 1 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive h-8"
                                onClick={() => removeExperienceBlock(index)}
                              >
                                <Trash2 size={14} strokeWidth={1.5} />
                                <span>Remove</span>
                              </Button>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent className="p-4 space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <Label htmlFor={`jobTitle-${index}`}>
                                Job title <span className="text-red-600">*</span>
                              </Label>
                              <Input
                                id={`jobTitle-${index}`}
                                value={exp.jobTitle}
                                onChange={(e) =>
                                  handleInputChange("experience", "jobTitle", e.target.value, index)
                                }
                                placeholder="Software Engineer"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor={`company-${index}`}>
                                Company <span className="text-red-600">*</span>
                              </Label>
                              <Input
                                id={`company-${index}`}
                                value={exp.company}
                                onChange={(e) =>
                                  handleInputChange("experience", "company", e.target.value, index)
                                }
                                placeholder="Acme Corp"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor={`location-${index}`}>Location</Label>
                              <Input
                                id={`location-${index}`}
                                value={exp.location}
                                onChange={(e) =>
                                  handleInputChange("experience", "location", e.target.value, index)
                                }
                                placeholder="San Francisco, CA"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1.5">
                                <Label htmlFor={`startDate-${index}`}>Start</Label>
                                <Input
                                  id={`startDate-${index}`}
                                  value={exp.startDate}
                                  onChange={(e) =>
                                    handleInputChange("experience", "startDate", e.target.value, index)
                                  }
                                  placeholder="YYYY-MM"
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label htmlFor={`endDate-${index}`}>End</Label>
                                <Input
                                  id={`endDate-${index}`}
                                  value={exp.endDate}
                                  onChange={(e) =>
                                    handleInputChange("experience", "endDate", e.target.value, index)
                                  }
                                  placeholder="YYYY-MM"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor={`responsibilities-${index}`}>
                              Responsibilities &amp; achievements
                            </Label>
                            {exp.responsibilities?.length > 0 && (
                              <ul className="space-y-2 mb-3">
                                {exp.responsibilities.map((resp, rIndex) => (
                                  <li
                                    key={rIndex}
                                    className="text-sm flex items-center bg-graphite-bg px-3 py-2 rounded-lg border border-black/[0.08]"
                                  >
                                    <span className="mr-2 text-cobalt-ink">•</span>
                                    <span className="flex-1">{resp}</span>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-graphite-muted hover:text-destructive"
                                      onClick={() => removeResponsibility(index, rIndex)}
                                    >
                                      <Trash2 size={14} strokeWidth={1.5} />
                                    </Button>
                                  </li>
                                ))}
                              </ul>
                            )}
                            <div className="flex gap-2">
                              <Input
                                id={`responsibilities-${index}`}
                                value={respInput}
                                onChange={(e) => setRespInput(e.target.value)}
                                placeholder="Add a bullet describing scope and outcome"
                                className="flex-grow"
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && respInput.trim()) {
                                    e.preventDefault();
                                    addResponsibility(index);
                                  }
                                }}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => addResponsibility(index)}
                              >
                                <Plus size={15} strokeWidth={1.5} />
                                <span>Add</span>
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}

                    <Button
                      variant="outline"
                      onClick={addExperienceBlock}
                      className="border-dashed border-black/20 w-full h-11"
                    >
                      <Plus size={15} strokeWidth={1.5} />
                      <span>Add another experience</span>
                    </Button>

                    <div className="pt-2 flex justify-between">
                      <Button variant="outline" size="sm" onClick={handlePrevTab}>
                        <ChevronLeft size={15} strokeWidth={1.5} />
                        <span>Previous</span>
                      </Button>
                      <Button onClick={handleNextTab} size="sm">
                        <span>Next: Education</span>
                        <ChevronRight size={15} strokeWidth={1.5} />
                      </Button>
                    </div>
                  </TabsContent>

                  <TabsContent value="education" className="p-6 space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="institution">Institution</Label>
                      <Input
                        id="institution"
                        value={userInfo.education[0]?.institution}
                        onChange={(e) =>
                          handleInputChange("education", "institution", e.target.value, 0)
                        }
                        placeholder="University of Technology"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="degree">Degree</Label>
                        <Input
                          id="degree"
                          value={userInfo.education[0]?.degree}
                          onChange={(e) =>
                            handleInputChange("education", "degree", e.target.value, 0)
                          }
                          placeholder="Master of Science"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="fieldOfStudy">Field of study</Label>
                        <Input
                          id="fieldOfStudy"
                          value={userInfo.education[0]?.fieldOfStudy}
                          onChange={(e) =>
                            handleInputChange("education", "fieldOfStudy", e.target.value, 0)
                          }
                          placeholder="Computer Science"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="eduStartDate">Start date</Label>
                        <Input
                          id="eduStartDate"
                          value={userInfo.education[0]?.startDate}
                          onChange={(e) =>
                            handleInputChange("education", "startDate", e.target.value, 0)
                          }
                          placeholder="YYYY-MM"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="eduEndDate">End date</Label>
                        <Input
                          id="eduEndDate"
                          value={userInfo.education[0]?.endDate}
                          onChange={(e) =>
                            handleInputChange("education", "endDate", e.target.value, 0)
                          }
                          placeholder="YYYY-MM"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="details">Details</Label>
                      <Textarea
                        id="details"
                        value={userInfo.education[0]?.details?.join("\n") || ""}
                        onChange={(e) =>
                          handleInputChange("education", "details", e.target.value.split("\n"), 0)
                        }
                        placeholder="Coursework, honors, or GPA"
                        rows={3}
                      />
                    </div>
                    <div className="pt-2 flex justify-between">
                      <Button variant="outline" size="sm" onClick={handlePrevTab}>
                        <ChevronLeft size={15} strokeWidth={1.5} />
                        <span>Previous</span>
                      </Button>
                      <Button onClick={handleNextTab} size="sm">
                        <span>Next: Skills</span>
                        <ChevronRight size={15} strokeWidth={1.5} />
                      </Button>
                    </div>
                  </TabsContent>

                  <TabsContent value="skills" className="p-6 space-y-5">
                    {userInfo.skills.map((skillSet, index) => (
                      <Card key={index} className="overflow-hidden">
                        <CardHeader className="p-4 bg-graphite-bg border-b border-black/[0.08]">
                          <div className="flex justify-between items-center">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                              <FileText size={15} strokeWidth={1.5} className="text-graphite-secondary" />
                              <span>Skill category {index + 1}</span>
                              {skillSet.items.length > 0 ? (
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700">
                                  <CheckCircle size={12} strokeWidth={1.5} /> Complete
                                </span>
                              ) : (
                                <span className="font-mono text-[11px] text-amber-700">Required</span>
                              )}
                            </CardTitle>
                            {userInfo.skills.length > 1 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive h-8"
                                onClick={() => removeSkillSet(index)}
                              >
                                <Trash2 size={14} strokeWidth={1.5} />
                                <span>Remove</span>
                              </Button>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent className="p-4 space-y-4">
                          <div className="space-y-1.5">
                            <Label htmlFor={`category-${index}`}>Category</Label>
                            <Input
                              id={`category-${index}`}
                              value={skillSet.category}
                              onChange={(e) =>
                                handleInputChange("skills", "category", e.target.value, index)
                              }
                              placeholder="Languages, Frameworks, Tools"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor={`skills-${index}`}>Skills (one per line)</Label>
                            <Textarea
                              id={`skills-${index}`}
                              value={skillSet.items.join("\n") || ""}
                              onChange={(e) =>
                                handleInputChange(
                                  "skills",
                                  "items",
                                  e.target.value.split("\n"),
                                  index
                                )
                              }
                              placeholder="TypeScript&#10;React&#10;Node.js"
                              rows={3}
                            />
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                    <Button
                      variant="outline"
                      onClick={addSkillCategory}
                      className="border-dashed border-black/20 w-full h-11"
                    >
                      <Plus size={15} strokeWidth={1.5} />
                      <span>Add another skill category</span>
                    </Button>
                    <div className="pt-2 flex justify-between">
                      <Button variant="outline" size="sm" onClick={handlePrevTab}>
                        <ChevronLeft size={15} strokeWidth={1.5} />
                        <span>Previous</span>
                      </Button>
                      <Button onClick={handleNextTab} size="sm">
                        <span>Next: Projects</span>
                        <ChevronRight size={15} strokeWidth={1.5} />
                      </Button>
                    </div>
                  </TabsContent>

                  <TabsContent value="projects" className="p-6 space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="project-name">Project name</Label>
                      <Input
                        id="project-name"
                        value={userInfo.projects?.[0]?.name || ""}
                        onChange={(e) => handleInputChange("projects", "name", e.target.value, 0)}
                        placeholder="Commerce Storefront"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-description">Project description</Label>
                      <Textarea
                        id="project-description"
                        value={userInfo.projects?.[0]?.description || ""}
                        onChange={(e) =>
                          handleInputChange("projects", "description", e.target.value, 0)
                        }
                        placeholder="Full-stack web application with..."
                        rows={3}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-technologies">Technologies used (one per line)</Label>
                      <Textarea
                        id="project-technologies"
                        value={userInfo.projects?.[0]?.technologies?.join("\n") || ""}
                        onChange={(e) =>
                          handleInputChange(
                            "projects",
                            "technologies",
                            e.target.value.split("\n"),
                            0
                          )
                        }
                        placeholder="TypeScript&#10;React&#10;PostgreSQL"
                        rows={3}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="project-link">Project URL</Label>
                      <Input
                        id="project-link"
                        value={userInfo.projects?.[0]?.link || ""}
                        onChange={(e) => handleInputChange("projects", "link", e.target.value, 0)}
                        placeholder="github.com/username/project"
                      />
                    </div>
                    <div className="pt-2 flex justify-between">
                      <Button variant="outline" size="sm" onClick={handlePrevTab}>
                        <ChevronLeft size={15} strokeWidth={1.5} />
                        <span>Previous</span>
                      </Button>
                      <Button onClick={handleNextTab} size="sm">
                        <span>Next: Certifications</span>
                        <ChevronRight size={15} strokeWidth={1.5} />
                      </Button>
                    </div>
                  </TabsContent>

                  <TabsContent value="certs" className="p-6 space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="cert-name">Certification name</Label>
                      <Input
                        id="cert-name"
                        value={userInfo.certifications?.[0]?.name || ""}
                        onChange={(e) =>
                          handleInputChange("certifications", "name", e.target.value, 0)
                        }
                        placeholder="AWS Certified Solutions Architect"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="issuingOrganization">Issuing organization</Label>
                      <Input
                        id="issuingOrganization"
                        value={userInfo.certifications?.[0]?.issuingOrganization || ""}
                        onChange={(e) =>
                          handleInputChange(
                            "certifications",
                            "issuingOrganization",
                            e.target.value,
                            0
                          )
                        }
                        placeholder="Amazon Web Services"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dateObtained">Date obtained</Label>
                      <Input
                        id="dateObtained"
                        value={userInfo.certifications?.[0]?.dateObtained || ""}
                        onChange={(e) =>
                          handleInputChange("certifications", "dateObtained", e.target.value, 0)
                        }
                        placeholder="2022-08-10"
                      />
                    </div>
                    <div className="pt-2 flex justify-between">
                      <Button variant="outline" size="sm" onClick={handlePrevTab}>
                        <ChevronLeft size={15} strokeWidth={1.5} />
                        <span>Previous</span>
                      </Button>
                      <Button onClick={generateResumeContent} disabled={isGenerating} size="sm">
                        {isGenerating ? (
                          <>
                            <CircleDashed size={15} strokeWidth={1.5} className="animate-spin" />
                            <span>Generating</span>
                          </>
                        ) : (
                          <span>Generate resume</span>
                        )}
                      </Button>
                    </div>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="lg:col-span-2">
            <Card className="overflow-hidden">
              <CardHeader className="border-b border-black/[0.08]">
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <FileText size={16} strokeWidth={1.5} className="text-graphite-secondary" />
                  <span>Generated resume</span>
                </CardTitle>
                <CardDescription>Review your formatted resume text below</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-[60vh] w-full p-6 font-mono text-sm leading-relaxed">
                  <div className="whitespace-pre-wrap">{generatedText}</div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="lg:col-span-1 space-y-6">
          <Card>
            <CardHeader className="border-b border-black/[0.08] py-4">
              <CardTitle className="text-base font-medium">Export</CardTitle>
            </CardHeader>
            <CardContent className="p-5">
              {generatedText ? (
                <div className="flex flex-col gap-2.5">
                  <Button onClick={downloadResume} className="w-full">
                    <Download size={15} strokeWidth={1.5} />
                    <span>Download PDF</span>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setGeneratedText(null);
                      setGeneratedResumeId(null);
                    }}
                    className="w-full"
                  >
                    <RefreshCw size={15} strokeWidth={1.5} />
                    <span>Edit information</span>
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-graphite-muted">
                  Generate your resume to enable PDF export.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-black/[0.08] py-4">
              <CardTitle className="text-base font-medium">Writing guidelines</CardTitle>
            </CardHeader>
            <CardContent className="p-5">
              <ul className="space-y-3 text-xs text-graphite-secondary leading-relaxed">
                {[
                  "Start bullet points with concrete verbs such as Built, Led, or Reduced.",
                  "Include scope or measured outcomes when available.",
                  "Match skill names to the terminology in target job postings.",
                  "Keep experience concise and prioritize recent work.",
                ].map((tip) => (
                  <li key={tip} className="flex items-start gap-2">
                    <CheckCircle
                      size={14}
                      strokeWidth={1.5}
                      className="text-emerald-700 mt-0.5 shrink-0"
                    />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default ResumeBuilder;
