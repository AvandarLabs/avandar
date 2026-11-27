/**
 * Pure caption text-fit evaluation matching `CaptionLayout` reservation and
 * drawing with structured cue and caption-band diagnostics.
 */
import { CaptionLayout } from "../../scenes/layout/CaptionLayout";
import type { Storyboard } from "../../storyboard/schema/schema";
import type { StoryboardCaptionOptions } from "../../storyboard/schema/storyboardSchema/storyboardSchema";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";
import type { CaptionCueFit, FilmTextFitIssue } from "./filmTextFit.types";

/** Caption band, fitted cue geometries, safe scene height, and issues. */
export type CaptionFitEvaluation = {
  captionBand: number;
  captions: CaptionCueFit[];
  sceneHeight: number;
  issues: FilmTextFitIssue[];
};

/** Inputs for evaluating storyboard caption band and cue line wrapping. */
export type EvaluateCaptionsOptions = {
  plan: Readonly<Storyboard>;
  planTheme: Readonly<ResolvedVideoTheme>;
  item: string;
  showCaptions: boolean;
  captionOptions?: Readonly<StoryboardCaptionOptions>;
};

type CueFitOptions = {
  cue: Storyboard["narration"][number];
  cueIndex: number;
  plan: Readonly<Storyboard>;
  item: string;
  captionRole: Readonly<ResolvedTypeStyle>;
  effectiveCaption: ReturnType<typeof CaptionLayout.getCaptionOptionsFromTheme>;
};

function _makeCaptionIssue(
  options: Readonly<{
    item: string;
    slotId: string;
    fieldPath: ReadonlyArray<string | number>;
    role: Readonly<ResolvedTypeStyle>;
    message: string;
    required?: number;
    available?: number;
    offendingText?: string;
  }>,
): FilmTextFitIssue {
  return {
    item: options.item,
    scopePath: "captions",
    slotId: options.slotId,
    field: options.fieldPath.join("."),
    fieldPath: options.fieldPath,
    tokenPath: "text.stage.caption",
    fontId: options.role.fontId,
    instanceId: String(options.role.fontWeight),
    reason: "caption-fit",
    message: options.message,
    ...(options.required === undefined ? {} : { required: options.required }),
    ...(options.available === undefined
      ? {}
      : { available: options.available }),
    ...(options.offendingText === undefined
      ? {}
      : { offendingText: options.offendingText }),
  };
}

function _evaluateSingleCue(options: Readonly<CueFitOptions>): {
  cue?: CaptionCueFit;
  issue?: FilmTextFitIssue;
} {
  const { cue, cueIndex, plan, item, captionRole, effectiveCaption } = options;
  try {
    const geometry = CaptionLayout.captionGeometry({
      text: cue.text,
      width: plan.width,
      height: plan.height,
      ...effectiveCaption,
    });
    return {
      cue: {
        id: cue.id,
        text: cue.text,
        fontSize: geometry.fontSize,
        lines: geometry.lines,
        boxHeight: geometry.boxHeight,
        requiredBand: geometry.requiredBand,
      },
    };
  } catch (error) {
    return {
      issue: _makeCaptionIssue({
        item,
        slotId: `caption:${cue.id}`,
        fieldPath: ["narration", cueIndex, "text"],
        role: captionRole,
        message:
          error instanceof Error
            ? error.message
            : "Caption text cannot fit legibly",
        offendingText: cue.text,
      }),
    };
  }
}

function _getBandSpaceIssues(
  options: Readonly<{
    item: string;
    planHeight: number;
    reservedBand: number;
    captionRole: Readonly<ResolvedTypeStyle>;
    hasCueIssues: boolean;
  }>,
): FilmTextFitIssue[] {
  const { item, planHeight, reservedBand, captionRole, hasCueIssues } = options;
  if (hasCueIssues || planHeight - reservedBand >= 640) {
    return [];
  }
  return [
    _makeCaptionIssue({
      item,
      slotId: "captions.band",
      fieldPath: ["narration"],
      role: captionRole,
      message:
        "Captioned films need at least 640px scene height after reserving the tallest caption; increase canvas height or shorten the cues",
      required: reservedBand,
      available: planHeight - 640,
    }),
  ];
}

function _getReservedCaptionBand(fittedCues: readonly CaptionCueFit[]): number {
  if (fittedCues.length === 0) {
    return 0;
  }
  return Math.max(
    160,
    ...fittedCues.map((cue) => {
      return cue.requiredBand;
    }),
  );
}

function _evaluateAllCues(
  options: Readonly<{
    plan: Readonly<Storyboard>;
    item: string;
    captionRole: Readonly<ResolvedTypeStyle>;
    effectiveCaption: ReturnType<
      typeof CaptionLayout.getCaptionOptionsFromTheme
    >;
  }>,
): { fittedCues: CaptionCueFit[]; cueIssues: FilmTextFitIssue[] } {
  const results = options.plan.narration.map((cue, cueIndex) => {
    return _evaluateSingleCue({
      cue,
      cueIndex,
      plan: options.plan,
      item: options.item,
      captionRole: options.captionRole,
      effectiveCaption: options.effectiveCaption,
    });
  });
  return {
    fittedCues: results.flatMap((entry) => {
      return entry.cue ? [entry.cue] : [];
    }),
    cueIssues: results.flatMap((entry) => {
      return entry.issue ? [entry.issue] : [];
    }),
  };
}

/**
 * Computes exact caption cue lines and band reservation using `CaptionLayout`,
 * matching `StoryFilm` and reporting structured issues when cues cannot fit.
 */
export function evaluateCaptionsTextFit(
  options: Readonly<EvaluateCaptionsOptions>,
): CaptionFitEvaluation {
  const { plan, planTheme, item, showCaptions, captionOptions } = options;
  if (!plan.captions || plan.narration.length === 0) {
    return {
      captionBand: 0,
      captions: [],
      sceneHeight: plan.height,
      issues: [],
    };
  }
  const effectiveCaption = CaptionLayout.getCaptionOptionsFromTheme({
    theme: planTheme,
    ...captionOptions,
  });
  const captionRole =
    effectiveCaption.role ?? planTheme.semantic.text.stage.caption;
  const { fittedCues, cueIssues } = _evaluateAllCues({
    plan,
    item,
    captionRole,
    effectiveCaption,
  });
  const reservedBand = _getReservedCaptionBand(fittedCues);
  const bandIssues = _getBandSpaceIssues({
    item,
    planHeight: plan.height,
    reservedBand,
    captionRole,
    hasCueIssues: cueIssues.length > 0,
  });
  return {
    captionBand: showCaptions ? reservedBand : 0,
    captions: showCaptions ? fittedCues : [],
    sceneHeight: plan.height - reservedBand,
    issues: [...cueIssues, ...bandIssues],
  };
}
