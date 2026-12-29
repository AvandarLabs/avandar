import "../theme.css";
import { StarterVideoTheme } from "../compositions/StarterVideoTheme/StarterVideoTheme";
import { TitleStudy } from "../compositions/TitleStudy";
import { FontReadinessGate } from "../textMetrics/loading/FontReadinessGate";
import type { ReactNode } from "react";

/** Renders the title study clip. */
export function TitleStudyClip(): ReactNode {
  return (
    <FontReadinessGate>
      <StarterVideoTheme itemId="title-study">
        <TitleStudy />
      </StarterVideoTheme>
    </FontReadinessGate>
  );
}
