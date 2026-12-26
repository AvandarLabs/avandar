import morphStudy from "../../storyboards/explainers/study-frame-to-interface.json";
import { ContinuityThemePlans } from "../continuity/ContinuityThemePlans/ContinuityThemePlans";
import { storyboardSchema } from "../storyboard/schema/schema";
import { makeResolvedVideoThemeFromLibrary } from "../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import type { ContinuityPlan } from "../continuity/continuitySchema/continuitySchema";
import type {
  ResolvedVideoTheme,
  VideoThemePatch,
} from "../videoTheme/videoTheme.types";

/** Every frame from `from` up to, but not including, `until`. */
export function listFrames({
  from,
  until,
}: Readonly<{ from: number; until: number }>): number[] {
  return Array.from({ length: until - from }, (_, offset) => {
    return from + offset;
  });
}

/** `classic` with one patch over it. */
export function makePatchedTheme(patch: VideoThemePatch): ResolvedVideoTheme {
  return makeResolvedVideoThemeFromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    scope: { patches: [patch] },
  });
}

/** A patch that plays every unnamed motion cue, overlaps included, slower. */
export function makeHandoffSpeedPatch(speed: number): VideoThemePatch {
  return {
    other: {
      video: { semantic: { camera: { presets: { brisk: { speed } } } } },
    },
  };
}

/**
 * A patch that keeps every camera key within a zoom, and can move the top of
 * the diagrams on the stage.
 */
export function makeDiagramViewPatch({
  zoomMax,
  graphicTop,
}: Readonly<{ zoomMax?: number; graphicTop?: number }>): VideoThemePatch {
  return {
    other: {
      video: {
        ...(zoomMax === undefined
          ? {}
          : { atomic: { zoom: { max: zoomMax } } }),
        ...(graphicTop === undefined
          ? {}
          : {
              semantic: {
                layout: { stage: { graphicInset: { top: graphicTop } } },
              },
            }),
      },
    },
  };
}

/**
 * The frame-to-interface study fitted to a patched theme and validated again,
 * as the players and the export do it.
 */
export function makeThemedMorphStudy(patch: VideoThemePatch): ContinuityPlan {
  const themed = ContinuityThemePlans.fromVideoTheme({
    plan: storyboardSchema.parse(structuredClone(morphStudy)),
    theme: makePatchedTheme(patch),
  });
  const [shot] = storyboardSchema.parse(themed).shots;
  if (shot.scene !== "continuity") {
    throw new Error("The study is a continuity shot");
  }
  return shot.props;
}
