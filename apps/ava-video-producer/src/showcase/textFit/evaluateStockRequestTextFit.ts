import { makeStockDataFromContract } from "../../stock/contracts/makeStockDataFromContract/makeStockDataFromContract";
import { stockContracts } from "../../stock/registry/stockContracts";
import { getStockFitFromParsedRequest } from "../../stock/textFit/getStockFitFromParsedRequest";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeThemePatchFromStockColors } from "../../videoTheme/makeThemePatchFromStockColors/makeThemePatchFromStockColors";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import type {
  StockContract,
  StockInputByPreset,
  StockPresetId,
  StockRequest,
} from "../../stock/contracts/StockContract.types";
import type {
  StockTextLayout,
  TextSlotIssue,
  TextSlot,
} from "../../stock/contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitFrameCoverage } from "../../stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";
import type { FilmTextFitIssue } from "./filmTextFit.types";
import type { z } from "zod";

/** Accumulated fitted stock layouts and structured issues for one scope. */
export type StockFitEvaluation = {
  layouts: Record<string, StockTextLayout>;
  issues: FilmTextFitIssue[];
  normalizedRequest?: StockRequest;
  fontSlots?: readonly TextSlot[];
};

type EvaluateStockRequestOptions = {
  frameCoverage?: TextFitFrameCoverage;
  outerSource: VideoThemeSource;
  request: StockRequest;
  item: string;
  revision: string;
  scopePath: string;
  fieldPrefix: Array<string | number>;
};

type IssueContext = {
  item: string;
  scopePath: string;
  fieldPrefix: Array<string | number>;
};

type ParsedStockSlotsOptions = IssueContext & {
  frameCoverage?: TextFitFrameCoverage;
  contract: StockContract<StockInputByPreset[StockPresetId]>;
  outerSource: VideoThemeSource;
  theme: ResolvedVideoTheme;
  revision: string;
  normalizedRequest: StockRequest;
};

function _toFilmIssue(
  options: Readonly<IssueContext & { issue: Readonly<TextSlotIssue> }>,
): FilmTextFitIssue {
  const { item, scopePath, fieldPrefix, issue } = options;
  const fieldPath = [...fieldPrefix, ...issue.fieldPath];
  const required =
    issue.required ??
    issue.requiredWidth ??
    issue.requiredHeight ??
    issue.requiredLines;
  const available =
    issue.available ??
    (issue.requiredHeight !== undefined
      ? issue.availableHeight
      : issue.requiredLines !== undefined
        ? issue.availableLines
        : issue.availableWidth);
  return {
    item,
    scopePath,
    slotId: issue.slotId,
    field: fieldPath.join("."),
    fieldPath,
    tokenPath: issue.tokenPath,
    fontId: issue.fontId,
    instanceId: issue.instanceId,
    reason: issue.reason,
    message:
      issue.message ?? `${issue.reason} (${issue.fontId}/${issue.instanceId})`,
    ...(required === undefined ? {} : { required }),
    ...(available === undefined ? {} : { available }),
    ...(issue.word === undefined ? {} : { offendingText: issue.word }),
    ...(issue.codepoint === undefined ? {} : { codePoint: issue.codepoint }),
  };
}

function _mapStructuralIssues(
  options: Readonly<
    IssueContext & {
      issues: readonly z.core.$ZodIssue[];
      theme: Readonly<ResolvedVideoTheme>;
    }
  >,
): StockFitEvaluation {
  const dataRole = options.theme.semantic.text.graphic.data;
  return {
    layouts: {},
    issues: options.issues.map((zodIssue) => {
      const normalizedPath = zodIssue.path.map((segment) => {
        return typeof segment === "symbol" ? String(segment) : segment;
      });
      const fieldPath = [...options.fieldPrefix, ...normalizedPath];
      return {
        item: options.item,
        scopePath: options.scopePath,
        slotId: normalizedPath.length > 0 ? normalizedPath.join(".") : "input",
        field: fieldPath.join("."),
        fieldPath,
        tokenPath: "text.graphic.data",
        fontId: dataRole.fontId,
        instanceId: String(dataRole.fontWeight),
        reason: "invalid-input",
        message: zodIssue.message,
      };
    }),
  };
}

function _buildScopedStockSource(
  options: Readonly<{
    outerSource: VideoThemeSource;
    request: Readonly<StockRequest>;
  }>,
): VideoThemeSource {
  const { outerSource, request } = options;
  const patches =
    request.accent || request.background
      ? [
          makeThemePatchFromStockColors({
            accent: request.accent,
            background: request.background,
          }),
        ]
      : [];
  return getScopedVideoThemeSource({
    outer: outerSource,
    inner: { overrideIds: [request.preset], patches },
  });
}

function _evaluateParsedStockSlots(
  options: Readonly<ParsedStockSlotsOptions>,
): StockFitEvaluation {
  const {
    contract,
    outerSource,
    theme,
    revision,
    item,
    scopePath,
    fieldPrefix,
    normalizedRequest,
    frameCoverage,
  } = options;
  const { report, slots } = getStockFitFromParsedRequest({
    contract,
    request: normalizedRequest,
    outerSource,
    theme,
    revision,
    frameCoverage,
  });
  const layouts = Object.fromEntries(
    Object.entries(report.layouts).map(([slotId, layout]) => {
      return [`${scopePath}::${slotId}`, layout];
    }),
  );
  return {
    layouts,
    issues: report.issues.map((issue) => {
      return _toFilmIssue({ item, scopePath, fieldPrefix, issue });
    }),
    normalizedRequest,
    fontSlots: slots,
  };
}

/**
 * Evaluates a stock request's declared text slots using the same normalized
 * input, effective scoped theme (including explicit accent/background color
 * patches), and authored viewBox canvas as `StockGraphic` / `CanvasLayers`.
 */
export function evaluateStockRequestTextFit(
  options: Readonly<EvaluateStockRequestOptions>,
): StockFitEvaluation {
  const { outerSource, request, item, revision, scopePath, fieldPrefix } =
    options;
  const stockSource = _buildScopedStockSource({ outerSource, request });
  const scopedTheme = makeResolvedVideoThemeFromSource(stockSource);
  const contract: StockContract<StockInputByPreset[StockPresetId]> =
    stockContracts[request.preset];
  const candidate =
    request.input === undefined
      ? makeStockDataFromContract(contract).defaultInput
      : request.input;
  const schema = contract.textLayout?.structuralSchema ?? contract.inputSchema;
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) {
    return _mapStructuralIssues({
      item,
      scopePath,
      fieldPrefix,
      issues: parsed.error.issues,
      theme: scopedTheme,
    });
  }
  const normalizedRequest = { ...request, input: parsed.data } as StockRequest;
  return _evaluateParsedStockSlots({
    contract,
    outerSource,
    theme: scopedTheme,
    revision,
    item,
    scopePath,
    fieldPrefix,
    normalizedRequest,
    frameCoverage: options.frameCoverage,
  });
}
