import { useOutletContext } from "react-router-dom";
import { Hero, BigTag, About, Problem, HowItWorks } from "./home/Sections";
import { AIStudioSection } from "./home/AIStudio";
import { Readiness, Niches, Ways, Trust, Live, AppBand, Faq, Final } from "./home/More";

export default function Home() {
  const { openInstall } = useOutletContext() || {};
  return (
    <div data-testid="home-page">
      <Hero onInstall={openInstall} />
      <BigTag />
      <About />
      <Problem />
      <HowItWorks />
      <AIStudioSection />
      <Readiness />
      <Niches />
      <Ways />
      <Live />
      <Trust />
      <AppBand onInstall={openInstall} />
      <Faq />
      <Final />
    </div>
  );
}
