/**
 * Shared types for pure themed text-fit preflight reports across stock
 * graphics, storyboards, showcase films, and caption requests.
 */
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { StockTextLayout } from "../../stock/contracts/stockTextLayout/stockTextLayout.types";
import type { Storyboard } from "../../storyboard/schema/schema";
import type { StoryboardCaptionOptions } from "../../storyboard/schema/storyboardSchema/storyboardSchema";
import type { TextIssue } from "../../textMetrics/textMetrics.types";
import type { VideoThemeSnapshot } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { Film } from "../showcase.types";

/** Failure reasons reported by unified film and storyboard text preflight. */
export type FilmTextFitReason =
  | TextIssue["reason"]
  | "stage-fit"
  | "caption-fit"
  | "invalid-storyboard";

/** Pinpoint diagnostic for one overflowing or unsupported text slot. */
export type FilmTextFitIssue = {
  item: string;
  scopePath: string;
  slotId: string;
  field: string;
  fieldPath: ReadonlyArray<string | number>;
  tokenPath: string;
  fontId: string;
  instanceId: string;
  reason: FilmTextFitReason;
  message: string;
  required?: number;
  available?: number;
  offendingText?: string;
  codePoint?: number;
};

/** Fitted lines and box metrics for one active storyboard caption cue. */
export type CaptionCueFit = {
  id: string;
  text: string;
  fontSize: number;
  lines: readonly string[];
  boxHeight: number;
  requiredBand: number;
};

/**
 * Pure themed text-fit report shared by CLI validation, preview, export
 * preparation, caption downloads, and live browser playback.
 */
export type FilmTextFitReport = {
  ok: boolean;
  revision: string;
  item: string;
  filmFontSignature: string;
  captionBand: number;
  captions: readonly CaptionCueFit[];
  layouts: Record<string, StockTextLayout>;
  issues: readonly FilmTextFitIssue[];
};

/** Inputs for checking a standalone stock request under an optional theme. */
export type StockRequestTextFitOptions = {
  request: Readonly<StockRequest>;
  theme?: VideoThemeSnapshot;
  revision?: string;
  item?: string;
  overrideIds?: readonly string[];
};

/** Inputs for checking a storyboard plan under an optional theme. */
export type StoryboardTextFitOptions = {
  plan: Readonly<Storyboard>;
  theme?: VideoThemeSnapshot;
  revision?: string;
  showCaptions?: boolean;
  captionOptions?: Readonly<StoryboardCaptionOptions>;
  item?: string;
  overrideIds?: readonly string[];
};

/** Inputs for checking any showcase film under its effective scoped theme. */
export type FilmTextFitOptions = {
  film: Readonly<Film>;
  revision?: string;
};
