import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import {
  Upload,
  FileText,
  BarChart,
  FileEdit,
  ArrowUpRight,
  Clock,
  Calendar,
} from "lucide-react";
import { useState, useEffect } from "react";
import apiClient from "@/lib/api";

interface StatData {
  title: string;
  value: string;
  comparison?: string;
  isPositive?: boolean;
}

interface ActivityData {
  id: string;
  title: string;
  description: string;
  date: string;
  type: "resume_upload" | "resume_analysis" | "job_match" | "resume_generation";
}

interface TaskData {
  title: string;
  description: string;
  dueDate: string;
}

interface ResumeStrengthData {
  keywords: number;
  experience: number;
  skills: number;
  readability: number;
}

const getActivityIcon = (type: ActivityData["type"]) => {
  switch (type) {
    case "resume_upload":
      return <Upload size={16} strokeWidth={1.5} className="text-graphite-secondary" />;
    case "resume_analysis":
      return <FileText size={16} strokeWidth={1.5} className="text-graphite-secondary" />;
    case "job_match":
      return <BarChart size={16} strokeWidth={1.5} className="text-graphite-secondary" />;
    case "resume_generation":
      return <FileEdit size={16} strokeWidth={1.5} className="text-graphite-secondary" />;
    default:
      return <FileText size={16} strokeWidth={1.5} className="text-graphite-secondary" />;
  }
};

export default function DashboardHome() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [statsData, setStatsData] = useState<StatData[]>([]);
  const [recentActivitiesData, setRecentActivitiesData] = useState<ActivityData[]>([]);
  const [upcomingTasksData, setUpcomingTasksData] = useState<TaskData[]>([]);
  const [resumeStrength, setResumeStrength] = useState<ResumeStrengthData | null>(null);

  const formattedDate = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);

      setStatsData([
        {
          title: "Resume score",
          value: "78%",
          comparison: "+5 pts vs previous draft",
          isPositive: true,
        },
        {
          title: "Job match rate",
          value: "62%",
          comparison: "-2% vs target role",
          isPositive: false,
        },
        {
          title: "Resumes created",
          value: "3",
          comparison: "Active drafts",
        },
        {
          title: "Cover letters",
          value: "1",
          comparison: "Saved draft",
        },
      ]);

      setUpcomingTasksData([
        {
          title: "Follow up with Acme Corp",
          description: "Send a short note after the technical interview",
          dueDate: "Tomorrow",
        },
        {
          title: "Update skills section",
          description: "Add recent TypeScript and CI/CD project outcomes",
          dueDate: "End of week",
        },
      ]);

      setResumeStrength({ keywords: 85, experience: 70, skills: 90, readability: 75 });

      setRecentActivitiesData([
        {
          id: "sample-1",
          title: "Uploaded Resume_2026.pdf",
          description: "Ready for section scoring and keyword review",
          date: new Date(Date.now() - 1000 * 60 * 60).toLocaleString(),
          type: "resume_upload",
        },
        {
          id: "sample-2",
          title: "Analyzed Software_Engineer_Resume.docx",
          description: "Completed four-category audit with score 85%",
          date: new Date(Date.now() - 1000 * 60 * 60 * 3).toLocaleString(),
          type: "resume_analysis",
        },
      ]);

      try {
        const response = await apiClient.get<ActivityData[]>("/api/activity/recent");
        if (Array.isArray(response.data) && response.data.length > 0) {
          const fetchedActivities = response.data.map((act) => ({
            ...act,
            date: new Date(act.date).toLocaleString(),
          }));
          setRecentActivitiesData(fetchedActivities);
        }
      } catch (error) {
        console.error("Failed to fetch recent activity; showing baseline workspace items:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  const quickActions = [
    {
      title: "Analyze resume",
      description: "Score formatting, content, keywords, and impact",
      icon: <Upload size={16} strokeWidth={1.5} className="text-cobalt-ink" />,
      link: "/dashboard/analyze",
    },
    {
      title: "Build new resume",
      description: "Assemble a structured resume and export PDF",
      icon: <FileText size={16} strokeWidth={1.5} className="text-graphite-secondary" />,
      link: "/dashboard/builder",
    },
    {
      title: "Match to job",
      description: "Compare your resume against a job description",
      icon: <BarChart size={16} strokeWidth={1.5} className="text-graphite-secondary" />,
      link: "/dashboard/job-match",
    },
    {
      title: "Generate cover letter",
      description: "Draft a tailored letter from an uploaded resume",
      icon: <FileEdit size={16} strokeWidth={1.5} className="text-graphite-secondary" />,
      link: "/dashboard/cover-letter",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-black/[0.08]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-graphite-ink">
            Overview
          </h1>
          <p className="font-mono text-xs text-graphite-muted mt-1">{formattedDate}</p>
        </div>
        <Button onClick={() => navigate("/dashboard/analyze")} className="h-9">
          <Upload size={16} strokeWidth={1.5} />
          <span>Upload resume</span>
        </Button>
      </div>

      {/* Stat Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isLoading
          ? Array(4)
              .fill(0)
              .map((_, index) => (
                <Card key={index}>
                  <CardContent className="p-5 space-y-2">
                    <div className="h-4 bg-graphite-raised rounded w-1/2" />
                    <div className="h-7 bg-graphite-raised rounded w-1/3" />
                    <div className="h-3 bg-graphite-raised rounded w-2/3" />
                  </CardContent>
                </Card>
              ))
          : statsData.map((stat) => (
              <Card key={stat.title}>
                <CardContent className="p-5">
                  <p className="text-xs font-medium text-graphite-muted">{stat.title}</p>
                  <div className="text-3xl font-medium text-graphite-ink mt-2 tabular-figure leading-none">
                    {stat.value}
                  </div>
                  {stat.comparison && (
                    <p
                      className={`text-xs mt-2 font-mono tabular-figure ${
                        stat.isPositive === true
                          ? "text-emerald-700"
                          : stat.isPositive === false
                          ? "text-red-600"
                          : "text-graphite-muted"
                      }`}
                    >
                      {stat.comparison}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2/3 Column */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-medium">Quick actions</CardTitle>
              <CardDescription>Open a workspace tool</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {quickActions.map((action) => (
                  <Link
                    key={action.title}
                    to={action.link}
                    className="group flex items-start gap-3 p-4 rounded-lg border border-black/[0.08] bg-white hover:bg-graphite-bg transition-colors duration-150"
                  >
                    <div className="w-8 h-8 rounded-lg bg-graphite-raised flex items-center justify-center shrink-0">
                      {action.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-medium text-graphite-ink">{action.title}</h3>
                      <p className="text-xs text-graphite-muted mt-0.5 leading-relaxed">
                        {action.description}
                      </p>
                    </div>
                    <ArrowUpRight
                      size={16}
                      strokeWidth={1.5}
                      className="text-graphite-muted opacity-0 group-hover:opacity-100 transition-opacity duration-150 shrink-0 mt-0.5"
                    />
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-medium">Recent activity</CardTitle>
              <CardDescription>Latest uploads and evaluations</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-3 py-2">
                  {Array(3)
                    .fill(0)
                    .map((_, index) => (
                      <div key={index} className="h-12 bg-graphite-raised rounded-lg" />
                    ))}
                </div>
              ) : recentActivitiesData.length > 0 ? (
                <div className="divide-y divide-black/[0.06]">
                  {recentActivitiesData.map((activity) => (
                    <div
                      key={activity.id}
                      className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="w-8 h-8 rounded-lg bg-graphite-raised flex items-center justify-center shrink-0 mt-0.5">
                        {getActivityIcon(activity.type)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-medium text-graphite-ink">
                          {activity.title}
                        </h4>
                        <p className="text-xs text-graphite-secondary mt-0.5">
                          {activity.description}
                        </p>
                        <p className="font-mono text-[11px] text-graphite-muted mt-1 flex items-center gap-1 tabular-figure">
                          <Clock size={12} strokeWidth={1.5} />
                          <span>{activity.date}</span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <FileText size={24} strokeWidth={1.5} className="mx-auto text-graphite-muted mb-2" />
                  <h3 className="text-sm font-medium text-graphite-ink">No recent activity</h3>
                  <p className="text-xs text-graphite-muted mt-1">
                    Your uploads and analyses will appear here
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right 1/3 Column */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-medium">Resume strength</CardTitle>
              <CardDescription>Dimension breakdown</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading || !resumeStrength ? (
                <div className="space-y-3 py-2">
                  {Array(4)
                    .fill(0)
                    .map((_, index) => (
                      <div key={index} className="h-6 bg-graphite-raised rounded" />
                    ))}
                </div>
              ) : (
                <div className="space-y-3.5">
                  {[
                    { label: "Keywords", value: resumeStrength.keywords, primary: true },
                    { label: "Experience", value: resumeStrength.experience, primary: false },
                    { label: "Skills", value: resumeStrength.skills, primary: false },
                    { label: "Readability", value: resumeStrength.readability, primary: false },
                  ].map((item) => (
                    <div key={item.label}>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="font-medium text-graphite-secondary">{item.label}</span>
                        <span className="font-mono font-medium text-graphite-ink tabular-figure">
                          {item.value}%
                        </span>
                      </div>
                      <div className="w-full bg-graphite-raised rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            item.primary ? "bg-cobalt" : "bg-graphite-ink/70"
                          }`}
                          style={{ width: `${item.value}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
            {!isLoading && resumeStrength && (
              <CardFooter className="border-t border-black/[0.06] pt-3 pb-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/dashboard/analyze")}
                  className="w-full text-cobalt-ink hover:text-cobalt-ink hover:bg-cobalt-subtle"
                >
                  Open resume analyzer
                </Button>
              </CardFooter>
            )}
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-medium">Upcoming tasks</CardTitle>
              <CardDescription>Application follow-ups</CardDescription>
            </CardHeader>
            <CardContent>
              {upcomingTasksData.length > 0 ? (
                <div className="divide-y divide-black/[0.06]">
                  {upcomingTasksData.map((task) => (
                    <div key={task.title} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="w-8 h-8 rounded-lg bg-graphite-raised flex items-center justify-center shrink-0 mt-0.5">
                        <Calendar size={15} strokeWidth={1.5} className="text-graphite-secondary" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-medium text-graphite-ink">{task.title}</h4>
                        <p className="text-xs text-graphite-secondary mt-0.5">{task.description}</p>
                        <p className="font-mono text-[11px] text-graphite-muted mt-1">
                          Due: {task.dueDate}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-graphite-muted">No pending tasks</p>
              )}
            </CardContent>
          </Card>

          <Card className="bg-paper-card border-black/[0.08]">
            <CardContent className="p-5">
              <div className="font-mono text-[11px] text-cobalt-ink mb-1.5">Editing note</div>
              <p className="text-xs text-paper-secondary leading-relaxed">
                Pair action verbs with concrete scope, systems, or measured outcomes so both reviewers and ATS parsers see impact clearly.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
