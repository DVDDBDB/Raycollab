import { PageHeader } from "@/components/common";
import { AIStudioSection } from "@/pages/public/home/AIStudio";

export default function AIStudio() {
  return (
    <div data-testid="app-ai-studio-page">
      <PageHeader eyebrow="AI" title="AI Studio" subtitle="Six quick tools — Smart Match, Brief Writer, Fair Rate Guide, Audience Check, Content Ideas and Campaign Forecast. Every result is a suggestion; you make the decision." />
      <AIStudioSection embedded />
    </div>
  );
}
