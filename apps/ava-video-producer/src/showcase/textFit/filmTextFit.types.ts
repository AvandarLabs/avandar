/*
 * Shared types for pure themed text-fit preflight reports across stock
 * graphics, storyboards, showcase films, and caption requests.
 */
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { StockTextLayout } from "../../stock/contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitFrameCoverage } from "../../stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import type { Storyboard } from "../../storyboard/schema/schema";
import type { StoryboardCaptionOptions } from "../../storyboard/schema/storyboardSchema/storyboardSchema";
import type { VideoThemeSnapshot } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { Film } from "../showcase.types";
import type { FILM_TEXT_FIT_REASONS } from "./filmTextFit.constants";

/** Failure reasons reported by unified film and storyboard text preflight. */
type FilmTextFitReason = (typeof FILM_TEXT_FIT_REASONS)[number];

/** Pinpoint diagnostic for one overflowing or unsupported text slot. */
export type FilmTextFitIssue = {
  item: string;
  scopePath: string;
  slotId: string;
  field: string;
  fieldPath: Array<string | number>;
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
  lines: string[];
  boxHeight: number;
  requiredBand: number;
};

/**
 * Pure themed text-fit report shared by CLI validation, preview, export
 * preparation, caption downloads, and live browser playback.
 */
export type FilmTextFitReport = {
  /** Effective stock frame coverage, even without stock checks. */
  frameCoverage: TextFitFrameCoverage;
  ok: boolean;
  revision: string;
  item: string;
  filmFontSignature: string;
  captionBand: number;
  captions: CaptionCueFit[];
  layouts: Record<string, StockTextLayout>;
  issues: FilmTextFitIssue[];
};

/** Inputs for checking a standalone stock request under an optional theme. */
export type StockRequestTextFitOptions = {
  /** Frames the stock checks render. Defaults to sampled. */
  frameCoverage?: TextFitFrameCoverage;
  request: StockRequest;
  theme?: VideoThemeSnapshot;
  revision?: string;
  item?: string;
  overrideIds?: string[];
};

/** Inputs for checking a storyboard plan under an optional theme. */
export type StoryboardTextFitOptions = {
  /** Frames the stock checks render. Defaults to sampled. */
  frameCoverage?: TextFitFrameCoverage;
  plan: Storyboard;
  theme?: VideoThemeSnapshot;
  revision?: string;
  showCaptions?: boolean;
  captionOptions?: StoryboardCaptionOptions;
  item?: string;
  overrideIds?: string[];
};

/** Inputs for checking any showcase film under its effective scoped theme. */
export type FilmTextFitOptions = {
  /** Frames the stock checks render. Defaults to sampled. */
  frameCoverage?: TextFitFrameCoverage;
  film: Film;
  revision?: string;
};
