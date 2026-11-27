import type { Storyboard } from "../../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

/** Proof binds a preview to its exact source plan, assets and renderer. */
export type PlanFingerprint = {
  sourcePlanSha256: string;
  parsedPlanSha256: string;
  assets: Array<{ path: string; sha256: string }>;
  rendererSha256: string;
};

/** Inputs required to fingerprint a storyboard plan and its assets. */
export type FingerprintPlanOptions = {
  root: string;
  filename: string;
  plan: Readonly<Storyboard>;
  assetRoot?: string;
  theme?: Readonly<VideoThemeSnapshot>;
};
