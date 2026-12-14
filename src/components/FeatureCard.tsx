import { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface FeatureCardProps {
  icon: ReactNode;
  title: string;
  description: string;
}

export function FeatureCard({ icon, title, description }: FeatureCardProps) {
  return (
    <Card className="border border-black/[0.08] bg-card transition-colors duration-150 hover:border-black/15">
      <CardHeader className="pb-2">
        <div className="mb-3 text-graphite-secondary w-9 h-9 flex items-center justify-center rounded-lg bg-graphite-raised border border-black/[0.06]">
          {icon}
        </div>
        <CardTitle className="text-lg font-medium">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <CardDescription className="text-sm leading-relaxed">{description}</CardDescription>
      </CardContent>
    </Card>
  );
}
