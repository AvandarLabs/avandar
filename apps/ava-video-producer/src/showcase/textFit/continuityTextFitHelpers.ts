/**
 * Pure continuity-shot text-fit helpers checking stage dimensions and nested
 * stock/composite beat scopes in drawing order.
 */
import { prop } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  evaluateStockRequestTextFit,
  type StockFitEvaluation,
} from "./evaluateStockRequestTextFit";
import type { ContinuityBeat } from "../../continuity/continuitySchema/continuitySchema";
import type { TextFitFrameCoverage } from "../../stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import type { Storyboard } from "../../storyboard/schema/schema";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { FilmTextFitIssue } from "./filmTextFit.types";

type EvaluateContinuityShotOptions = {
  frameCoverage?: TextFitFrameCoverage;
  planWidth: number;
  shot: Extract<Storyboard["shots"][number], { scene: "continuity" }>;
  shotIndex: number;
  shotSource: VideoThemeSource;
  sceneHeight: number;
  item: string;
  revision: string;
  scopePath: string;
};

type ContinuityBeatEvaluationOptions = {
  frameCoverage?: TextFitFrameCoverage;
  beat: ContinuityBeat;
  beatIndex: number;
  shotIndex: number;
  shotSource: VideoThemeSource;
  item: string;
  revision: string;
  scopePath: string;
};

type ContinuityStageIssueOptions = {
  planWidth: number;
  sceneHeight: number;
  shotId: string;
  shotIndex: number;
  shotSource: VideoThemeSource;
  item: string;
  scopePath: string;
};

/** Merges multiple stock/stage evaluation parts into one flat evaluation. */
export function mergeStockFitEvaluations(
  parts: readonly StockFitEvaluation[],
): StockFitEvaluation {
  return {
    layouts: Object.assign({}, ...parts.map(prop("layouts"))),
    issues: parts.flatMap((part) => {
      return part.issues;
    }),
  };
}

function _evaluateContinuityBeat(
  options: Readonly<ContinuityBeatEvaluationOptions>,
): StockFitEvaluation[] {
  const { beat, beatIndex, shotIndex, shotSource, item, revision, scopePath } =
    options;
  const beatScope = `${scopePath}:beat:${beatIndex}:${beat.id}`;
  const prefix = ["shots", shotIndex, "props", "beats", beatIndex, "content"];
  if (beat.content.kind === "stock") {
    const request = beat.content.request;
    return [
      evaluateStockRequestTextFit({
        outerSource: shotSource,
        request,
        item,
        revision,
        scopePath: `${beatScope}:stock:${request.preset}`,
        fieldPrefix: [...prefix, "request", "input"],
        frameCoverage: options.frameCoverage,
      }),
    ];
  }
  if (beat.content.kind !== "composite") {
    return [];
  }
  return beat.content.diagrams.map((diagram, diagramIndex) => {
    return evaluateStockRequestTextFit({
      outerSource: shotSource,
      request: diagram.request,
      item,
      revision,
      scopePath: `${beatScope}:diagram:${diagramIndex}:stock:${diagram.request.preset}`,
      fieldPrefix: [...prefix, "diagrams", diagramIndex, "request", "input"],
      frameCoverage: options.frameCoverage,
    });
  });
}

function _makeContinuityStageIssues(
  options: Readonly<ContinuityStageIssueOptions>,
): FilmTextFitIssue[] {
  if (options.planWidth === 1600 && options.sceneHeight === 840) {
    return [];
  }
  const role = makeResolvedVideoThemeFromSource(options.shotSource).semantic
    .text.stage.caption;
  return [
    {
      item: options.item,
      scopePath: options.scopePath,
      slotId: "continuity.stage",
      field: `shots.${options.shotIndex}.props`,
      fieldPath: ["shots", options.shotIndex, "props"],
      tokenPath: "text.stage.caption",
      fontId: role.fontId,
      instanceId: String(role.fontWeight),
      reason: "stage-fit",
      message: `${options.shotId}: continuity requires the validated 1600 by 840 stage`,
      required: 840,
      available: options.sceneHeight,
    },
  ];
}

/** Evaluates continuity stage dimensions and every nested stock beat scope. */
export function evaluateContinuityShotTextFit(
  options: Readonly<EvaluateContinuityShotOptions>,
): StockFitEvaluation {
  const {
    planWidth,
    shot,
    shotIndex,
    shotSource,
    sceneHeight,
    item,
    revision,
  } = options;
  const stageIssues = _makeContinuityStageIssues({
    planWidth,
    sceneHeight,
    shotId: shot.id,
    shotIndex,
    shotSource,
    item,
    scopePath: options.scopePath,
  });
  const beatParts = shot.props.beats.flatMap((beat, beatIndex) => {
    return _evaluateContinuityBeat({
      beat,
      beatIndex,
      shotIndex,
      shotSource,
      item,
      revision,
      scopePath: options.scopePath,
      frameCoverage: options.frameCoverage,
    });
  });
  return mergeStockFitEvaluations([
    { layouts: {}, issues: stageIssues },
    ...beatParts,
  ]);
}
