import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertTriangle, ArrowLeft, CheckCircle2, ExternalLink, HelpCircle, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import apiClient from "@/lib/api";

interface Tip {
  id: string;
  category?: string;
  content: string;
}

const videoTutorials = [
  {
    id: "vid1",
    title: "How to Write an ATS-Friendly Resume",
    description: "Learn the key formatting and keyword practices to get past applicant tracking systems.",
    embedId: "Tt08KmFfIYQ",
    thumbnail: "https://img.youtube.com/vi/Tt08KmFfIYQ/hqdefault.jpg",
  },
  {
    id: "vid2",
    title: "Resume Writing Tips for Tech Roles",
    description: "Strategies for presenting software and technical projects on a concise resume.",
    embedId: "u75hUSShvnc",
    thumbnail: "https://img.youtube.com/vi/u75hUSShvnc/hqdefault.jpg",
  },
  {
    id: "vid3",
    title: "Crafting a Cover Letter",
    description: "Write cover letters that highlight role alignment without repeating your resume verbatim.",
    embedId: "N38L3wT9lD0",
    thumbnail: "https://img.youtube.com/vi/N38L3wT9lD0/hqdefault.jpg",
  },
  {
    id: "vid4",
    title: "How to Tailor Your Resume to a Job Description",
    description: "Analyze job postings for core requirements and align your bullet points accordingly.",
    embedId: "2oZ-Q9f2fJ8",
    thumbnail: "https://img.youtube.com/vi/2oZ-Q9f2fJ8/hqdefault.jpg",
  },
];

const YouTubeEmbed = ({ embedId }: { embedId: string }) => (
  <div className="aspect-video w-full overflow-hidden rounded-lg border border-black/[0.08]">
    <iframe
      className="w-full h-full"
      src={`https://www.youtube.com/embed/${embedId}`}
      title="YouTube video player"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
    />
  </div>
);

export default function HelpAndTips() {
  const [selectedVideo, setSelectedVideo] = useState<string | null>(null);
  const [tips, setTips] = useState<Tip[]>([]);
  const [isLoadingTips, setIsLoadingTips] = useState(true);
  const [tipsError, setTipsError] = useState<string | null>(null);

  useEffect(() => {
    const fetchTips = async () => {
      setIsLoadingTips(true);
      setTipsError(null);
      try {
        const response = await apiClient.get("/api/tips");
        if (response.data && Array.isArray(response.data.tips)) {
          setTips(response.data.tips);
        } else {
          setTips([]);
        }
      } catch (err: unknown) {
        const message =
          (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data
            ?.message ||
          (err as { message?: string })?.message ||
          "Could not load resume tips";
        setTipsError(message);
      } finally {
        setIsLoadingTips(false);
      }
    };

    fetchTips();
  }, []);

  const faqItems = [
    {
      question: "How do I know if my resume is ATS-friendly?",
      answer:
        "Use a single-column layout without complex tables or graphics, include relevant keywords from the job description, and export as a text-selectable PDF or DOCX.",
    },
    {
      question: "Should I include a photo on my resume?",
      answer:
        "In most regions such as the US, UK, and Canada, omit photos on resumes to keep focus on qualifications and prevent ATS parsing issues.",
    },
    {
      question: "How far back should my work history go?",
      answer:
        "Include the past 10 to 15 years of relevant work experience—typically 3 to 5 roles with detailed outcomes for recent positions.",
    },
    {
      question: "Do I need a cover letter?",
      answer:
        "When optional or requested, a concise cover letter helps explain role motivation, career transitions, or domain fit.",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-black/[0.08]">
        <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-graphite-ink">
          Help &amp; tips
        </h1>
        <p className="text-sm text-graphite-secondary mt-1">
          Reference guidelines for formatting, keyword matching, and cover letters
        </p>
      </div>

      <Tabs defaultValue="tips">
        <TabsList className="grid w-full max-w-md grid-cols-3">
          <TabsTrigger value="tips">Resume tips</TabsTrigger>
          <TabsTrigger value="faqs">FAQs</TabsTrigger>
          <TabsTrigger value="videos">Tutorials</TabsTrigger>
        </TabsList>

        <TabsContent value="tips" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-medium">Resume writing tips</CardTitle>
              <CardDescription>
                Guidelines for clarity, ATS parsing, and impact
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingTips ? (
                <div className="flex flex-col items-center justify-center py-10 gap-3">
                  <Loader />
                  <span className="text-xs text-muted-foreground">Loading tips</span>
                </div>
              ) : tipsError ? (
                <div className="flex flex-col items-center justify-center py-10 text-destructive">
                  <AlertTriangle size={24} strokeWidth={1.5} className="mb-2" />
                  <p className="text-sm font-medium">Failed to load tips</p>
                  <p className="text-xs text-muted-foreground mt-1">{tipsError}</p>
                </div>
              ) : tips.length > 0 ? (
                <div className="divide-y divide-black/[0.06]">
                  {tips.map((tip) => (
                    <div key={tip.id} className="flex gap-3 py-3.5 first:pt-0 last:pb-0">
                      <CheckCircle2
                        size={16}
                        strokeWidth={1.5}
                        className="text-emerald-700 shrink-0 mt-0.5"
                      />
                      <div>
                        <h3 className="text-sm font-medium text-graphite-ink">
                          {tip.category || "General tip"}
                        </h3>
                        <p className="text-sm text-graphite-secondary mt-0.5 leading-relaxed">
                          {tip.content}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-10 text-sm text-muted-foreground">
                  No tips available at the moment.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="faqs" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-medium">Frequently asked questions</CardTitle>
              <CardDescription>
                Common questions about resume structure and applications
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Accordion type="single" collapsible className="w-full">
                {faqItems.map((item, index) => (
                  <AccordionItem key={index} value={`item-${index}`}>
                    <AccordionTrigger className="text-left text-sm font-medium">
                      <div className="flex items-center gap-2.5">
                        <HelpCircle size={16} strokeWidth={1.5} className="text-graphite-muted shrink-0" />
                        <span>{item.question}</span>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="pl-6 text-sm text-graphite-secondary leading-relaxed">
                      {item.answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="videos" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-medium">Video tutorials</CardTitle>
              <CardDescription>
                Walkthroughs on ATS structure and role tailoring
              </CardDescription>
            </CardHeader>
            <CardContent>
              {selectedVideo ? (
                <div className="space-y-4">
                  <YouTubeEmbed embedId={selectedVideo} />
                  <div className="flex justify-between items-center">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedVideo(null)}
                    >
                      <ArrowLeft size={15} strokeWidth={1.5} />
                      <span>Back to videos</span>
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <a
                        href={`https://www.youtube.com/watch?v=${selectedVideo}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span>Watch on YouTube</span>
                        <ExternalLink size={14} strokeWidth={1.5} />
                      </a>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {videoTutorials.map((video) => (
                    <button
                      type="button"
                      key={video.id}
                      className="text-left border border-black/[0.08] rounded-xl overflow-hidden hover:border-black/15 transition-colors duration-150 bg-white"
                      onClick={() => setSelectedVideo(video.embedId)}
                    >
                      <div className="aspect-video bg-graphite-raised relative group">
                        <img
                          src={video.thumbnail}
                          alt={`Thumbnail for ${video.title}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/10 group-hover:bg-black/25 transition-colors duration-150">
                          <PlayCircle size={40} strokeWidth={1.5} className="text-white" />
                        </div>
                      </div>
                      <div className="p-4">
                        <h3 className="text-sm font-medium text-graphite-ink">{video.title}</h3>
                        <p className="text-xs text-graphite-muted mt-1 leading-relaxed">
                          {video.description}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
