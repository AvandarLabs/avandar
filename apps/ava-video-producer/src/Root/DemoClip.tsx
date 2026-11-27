import { useMemo, type ReactNode } from "react";
import "../theme.css";
import { Demo } from "../compositions/Demo/Demo";
import { makeStarterVideoThemeSourceFromItemId } from "../compositions/StarterVideoTheme/makeStarterVideoThemeSourceFromItemId/makeStarterVideoThemeSourceFromItemId";
import { StarterVideoTheme } from "../compositions/StarterVideoTheme/StarterVideoTheme";
import { getFontDependenciesFromFixedComposition } from "../showcase/fontDependencies/hostFontDependencyHelpers";
import { FontReadinessGate } from "../textMetrics/loading/FontReadinessGate";
import { Clip } from "./Clip";

/** Renders the demo clip. */
export function DemoClip(): ReactNode {
  const dependencies = useMemo(() => {
    return getFontDependenciesFromFixedComposition({
      kind: "demo",
      source: makeStarterVideoThemeSourceFromItemId("demo"),
    });
  }, []);
  return (
    <FontReadinessGate
      assets={dependencies.assets}
      requestKey={dependencies.filmFontSignature}
    >
      <StarterVideoTheme itemId="demo">
        <Clip
          body={<Demo />}
          name="Acme Studio"
          kicker="Ask a question, publish the answer"
        />
      </StarterVideoTheme>
    </FontReadinessGate>
  );
}
