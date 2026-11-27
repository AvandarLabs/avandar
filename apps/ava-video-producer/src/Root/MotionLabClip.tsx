import { useMemo, type ReactNode } from "react";
import "../theme.css";
import { MotionLab } from "../compositions/MotionLab/MotionLab";
import { makeStarterVideoThemeSourceFromItemId } from "../compositions/StarterVideoTheme/makeStarterVideoThemeSourceFromItemId/makeStarterVideoThemeSourceFromItemId";
import { StarterVideoTheme } from "../compositions/StarterVideoTheme/StarterVideoTheme";
import { getFontDependenciesFromFixedComposition } from "../showcase/fontDependencies/hostFontDependencyHelpers";
import { FontReadinessGate } from "../textMetrics/loading/FontReadinessGate";
import { Clip } from "./Clip";

/** Renders the motion lab clip. */
export function MotionLabClip(): ReactNode {
  const dependencies = useMemo(() => {
    return getFontDependenciesFromFixedComposition({
      kind: "motion-lab",
      source: makeStarterVideoThemeSourceFromItemId("motion-lab"),
    });
  }, []);
  return (
    <FontReadinessGate
      assets={dependencies.assets}
      requestKey={dependencies.filmFontSignature}
    >
      <StarterVideoTheme itemId="motion-lab">
        <Clip
          body={<MotionLab />}
          name="Motion vocabulary"
          kicker="Four building blocks, one visual language"
        />
      </StarterVideoTheme>
    </FontReadinessGate>
  );
}
