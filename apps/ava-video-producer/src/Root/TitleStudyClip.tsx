import { useMemo, type ReactNode } from "react";
import "../theme.css";
import { makeStarterVideoThemeSourceFromItemId } from "../compositions/StarterVideoTheme/makeStarterVideoThemeSourceFromItemId/makeStarterVideoThemeSourceFromItemId";
import { StarterVideoTheme } from "../compositions/StarterVideoTheme/StarterVideoTheme";
import { TitleStudy } from "../compositions/TitleStudy";
import { getFontDependenciesFromFixedComposition } from "../showcase/fontDependencies/hostFontDependencyHelpers";
import { FontReadinessGate } from "../textMetrics/loading/FontReadinessGate";

/** Renders the title study clip. */
export function TitleStudyClip(): ReactNode {
  const dependencies = useMemo(() => {
    return getFontDependenciesFromFixedComposition({
      kind: "title-study",
      source: makeStarterVideoThemeSourceFromItemId("title-study"),
    });
  }, []);
  return (
    <FontReadinessGate
      assets={dependencies.assets}
      requestKey={dependencies.filmFontSignature}
    >
      <StarterVideoTheme itemId="title-study">
        <TitleStudy />
      </StarterVideoTheme>
    </FontReadinessGate>
  );
}
