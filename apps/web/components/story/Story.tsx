"use client";

import { LazyMotion, domAnimation } from "framer-motion";
import dynamic from "next/dynamic";
import { StoryStage } from "./StoryStage";
import { StoryIntro } from "./StoryIntro";
import { Scene01Forward } from "./scenes/Scene01Forward";
import { Scene02Echo } from "./scenes/Scene02Echo";
import { Scene03MissingLine } from "./scenes/Scene03MissingLine";
import { Scene04HumanCost } from "./scenes/Scene04HumanCost";
import { Scene05Evidence } from "./scenes/Scene05Evidence";
import { Scene06YourTurn } from "./scenes/Scene06YourTurn";
import type { AnalyticsOverview } from "@mizan/shared";
import type { StoryExample } from "@/lib/story/example";

const StoryCanvas = dynamic(() => import("./StoryCanvas"), { ssr: false, loading: () => null });

export interface StoryProps {
  example: StoryExample | null;
  overview: AnalyticsOverview;
  live: boolean;
}

/** Act I composition. Three.js is fetched only when the device qualifies for 3D (R1.6). */
export function Story({ example, overview, live }: StoryProps) {
  return (
    // LazyMotion + `m` keeps the animation runtime small in the initial bundle.
    <LazyMotion features={domAnimation} strict>
      <StoryStage canvas={(mode) => (mode === "motion3d" ? <StoryCanvas /> : null)}>
        <StoryIntro />
        <Scene01Forward />
        <Scene02Echo />
        <Scene03MissingLine example={example} />
        <Scene04HumanCost />
        <Scene05Evidence overview={overview} live={live} />
        <Scene06YourTurn />
      </StoryStage>
    </LazyMotion>
  );
}
