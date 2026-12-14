import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ScoreProps {
  category: string;
  score: number;
  color: string;
}

export function ResumeScoreCard({ category, score, color }: ScoreProps) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const clampedScore = Math.max(0, Math.min(100, score));
  const offset = circumference - (clampedScore / 100) * circumference;

  const statusLabel =
    clampedScore < 50
      ? "Needs work"
      : clampedScore < 70
      ? "Fair"
      : clampedScore < 90
      ? "Strong"
      : "Excellent";

  return (
    <Card className="h-full overflow-hidden">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-graphite-secondary">{category}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-center pt-2 pb-5">
        <div className="relative w-24 h-24 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 96 96">
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke="#eceef1"
              strokeWidth="6"
            />
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              className="transition-[stroke-dashoffset] duration-500 ease-out-expo"
            />
          </svg>

          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-mono text-xl font-medium text-graphite-ink tabular-figure">
              {clampedScore}%
            </span>
          </div>
        </div>

        <div className="mt-3 font-mono text-xs text-graphite-muted">{statusLabel}</div>
      </CardContent>
    </Card>
  );
}
