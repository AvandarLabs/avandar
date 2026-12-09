import { useMemo, type ReactNode } from "react";
import { ContinuityThemePlans } from "../continuity/ContinuityThemePlans/ContinuityThemePlans";
import { getFontDependenciesFromStoryboard } from "../showcase/fontDependencies/hostFontDependencyHelpers";
import { assertTextFitReport } from "../showcase/textFit/assertTextFitReport";
import { getStoryboardTextFitReport } from "../showcase/textFit/getStoryboardTextFitReport";
import { FontReadinessGate } from "../textMetrics/loading/FontReadinessGate";
import { VideoThemeProvider } from "../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { hasProductShotsInStoryboard } from "./hasProductShotsInStoryboard/hasProductShotsInStoryboard";
import { StoryFilm } from "./StoryFilm/StoryFilm";
import type { VideoThemeSnapshot } from "../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { Storyboard } from "./schema/schema";
import type { ProductSceneRenderer } from "./StoryFilm/ShotView";

type Props = Readonly<{
  plan: Storyboard;
  theme?: VideoThemeSnapshot;
  productScene?: ProductSceneRenderer;
}>;
/**
 * A storyboard film drawn inside its theme, scoped by the plan id so the
 * theme's override for that composition applies. The root of every
 * `story-film` composition the `video` CLI renders.
 */
export function ThemedStoryFilm({
  plan,
  theme,
  productScene,
}: Props): ReactNode {
  const { themedPlan, dependencies } = useMemo(() => {
    const nextPlan = ContinuityThemePlans.fromVideoThemeSnapshot({
      plan,
      snapshot: theme,
      overrideIds: [plan.id],
    });
    const nextDependencies = getFontDependenciesFromStoryboard({
      plan,
      theme,
      showCaptions: plan.captions,
    });
    assertTextFitReport(
      getStoryboardTextFitReport({
        plan,
        theme,
        revision: nextDependencies.filmFontSignature,
        showCaptions: plan.captions,
      }),
    );
    return { themedPlan: nextPlan, dependencies: nextDependencies };
  }, [plan, theme]);
  return (
    <FontReadinessGate
      assets={dependencies.assets}
      requestKey={dependencies.filmFontSignature}
      needsProductFonts={
        Boolean(productScene) || hasProductShotsInStoryboard(plan)
      }
    >
      <VideoThemeProvider
        source={VideoThemeSnapshots.toSource({
          snapshot: theme,
          overrideIds: [plan.id],
        })}
      >
        <StoryFilm plan={themedPlan} productScene={productScene} />
      </VideoThemeProvider>
    </FontReadinessGate>
  );
}
