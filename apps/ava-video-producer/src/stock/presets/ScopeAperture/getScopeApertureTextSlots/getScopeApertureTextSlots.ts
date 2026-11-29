import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  SCOPE_ITEM,
  createScopeNeighbor,
  getScopeSlotDiagnostic,
  getScopeThemeMetrics,
  getScopeTimelineFromTheme,
  getScopeTopicEndpoints,
} from "../ScopeApertureTextGeometry";
import {
  getScopeFocusedQuestionBounds,
  getScopeHeadingBounds,
  getScopeInsideLabelBounds,
  getScopeOutsideCaptionBounds,
  type ScopeStaticCaptionContext,
} from "./getScopeStaticCaptionBounds";
import { getScopeTopicSlotBounds } from "./getScopeTopicSlotBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ScopeAperture.schema";
import type { ScopeSceneBands } from "./getScopeFrameBounds";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type CenteredSlotOptions = {
  x: number;
  y: number;
  width: number;
  fontSize: 14 | 16 | 18 | 20 | 24;
  maxLines: number;
};

type BaseScopeSlots = {
  broadTopic: WrappedTextSlot;
  focusedQuestion: WrappedTextSlot;
  insideLabel: WrappedTextSlot;
  outsideLabel: WrappedTextSlot;
  topics: WrappedTextSlot[];
};

function _createCenteredSlot(
  theme: ResolvedVideoTheme,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  options: Readonly<CenteredSlotOptions>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      SCOPE_ITEM,
      fieldPath,
      text,
      options.x,
      options.y,
      options.width,
      options.fontSize,
      options.maxLines,
    ),
    anchor: "middle",
  };
}

function _createBaseTopicSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return input.topics.map((topic, index) => {
    const endpoint = getScopeTopicEndpoints(input, index);
    return _createCenteredSlot(theme, ["topics", index, "label"], topic.label, {
      x: endpoint.finalX,
      y: endpoint.finalY,
      width: topic.included ? 420 : 180,
      fontSize: 16,
      maxLines: topic.included ? 1 : 4,
    });
  });
}

function _createBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): BaseScopeSlots {
  return {
    broadTopic: _createCenteredSlot(theme, ["broadTopic"], input.broadTopic, {
      x: 480,
      y: 50,
      width: 840,
      fontSize: 24,
      maxLines: 3,
    }),
    focusedQuestion: _createCenteredSlot(
      theme,
      ["focusedQuestion"],
      input.focusedQuestion,
      { x: 480, y: 198, width: 420, fontSize: 20, maxLines: 4 },
    ),
    insideLabel: _createCenteredSlot(
      theme,
      ["insideLabel"],
      input.insideLabel,
      {
        x: 480,
        y: 138,
        width: 430,
        fontSize: 14,
        maxLines: 1,
      },
    ),
    outsideLabel: _createCenteredSlot(
      theme,
      ["outsideLabel"],
      input.outsideLabel,
      { x: 480, y: 552, width: 840, fontSize: 18, maxLines: 1 },
    ),
    topics: _createBaseTopicSlots(input, theme),
  };
}

function _getTopicDiagnostic(
  theme: ResolvedVideoTheme,
): ReturnType<typeof getScopeSlotDiagnostic> {
  return getScopeSlotDiagnostic({
    theme,
    boxNeighbor: createScopeNeighbor("aperture.frame", "sketch.box"),
    shapeNeighbor: createScopeNeighbor("topics.rule", "sketch.shape"),
    motionNeighbor: createScopeNeighbor(
      "aperture.contraction",
      "motion.travel.easing",
    ),
  });
}

function _createStaticSlots(
  base: Readonly<BaseScopeSlots>,
  context: Readonly<ScopeStaticCaptionContext>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const apertureDiagnostic = getScopeSlotDiagnostic({
    theme,
    boxNeighbor: createScopeNeighbor("aperture.frame", "sketch.box"),
    motionNeighbor: createScopeNeighbor(
      "aperture.contraction",
      "motion.travel.easing",
    ),
  });
  const questionDiagnostic = _getTopicDiagnostic(theme);
  return [
    {
      ...base.broadTopic,
      availableBounds: getScopeHeadingBounds(base.broadTopic, context),
      ...apertureDiagnostic,
    },
    {
      ...base.focusedQuestion,
      availableBounds: getScopeFocusedQuestionBounds(
        base.focusedQuestion,
        context,
      ),
      ...questionDiagnostic,
    },
    {
      ...base.insideLabel,
      availableBounds: getScopeInsideLabelBounds(base.insideLabel, context),
      ...apertureDiagnostic,
    },
    {
      ...base.outsideLabel,
      availableBounds: getScopeOutsideCaptionBounds(base.outsideLabel, context),
      ...apertureDiagnostic,
    },
  ];
}

/**
 * Declares every painted text slot for `scope-aperture` in authored viewBox
 * coordinates, shared by Node preflight and SVG rendering.
 */
export function getScopeApertureTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const metrics = getScopeThemeMetrics(theme);
  const timeline = getScopeTimelineFromTheme(input, theme);
  const base = _createBaseSlots(input, theme);
  const sceneBands: ScopeSceneBands = {
    broadTopic: getStockSlotLineBounds(base.broadTopic),
    focusedQuestion: getStockSlotLineBounds(base.focusedQuestion),
    insideLabel: getStockSlotLineBounds(base.insideLabel),
    outsideLabel: getStockSlotLineBounds(base.outsideLabel),
    topics: base.topics.map((slot) => {
      return getStockSlotLineBounds(slot);
    }),
  };
  const context: ScopeStaticCaptionContext = { timeline, metrics, sceneBands };
  const topicDiagnostic = _getTopicDiagnostic(theme);
  const settledTopics = timeline[timeline.length - 1].topics;
  return [
    ..._createStaticSlots(base, context, theme),
    ...base.topics.map((slot, index) => {
      return {
        ...slot,
        availableBounds: getScopeTopicSlotBounds({
          slot,
          topicIndex: index,
          included: input.topics[index].included,
          settled: settledTopics[index],
          timeline,
          metrics,
          sceneBands,
        }),
        ...topicDiagnostic,
      };
    }),
  ];
}
