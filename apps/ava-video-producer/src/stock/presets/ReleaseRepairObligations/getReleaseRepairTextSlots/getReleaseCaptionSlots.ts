import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  ARTIFACT_HEIGHT,
  ARTIFACT_Y,
  BAY_HEIGHT,
  BAY_X,
  BAY_Y,
  BOX_HALF_STROKE,
  CONNECTOR_BASE_LANE_X,
  CONNECTOR_LANE_STEP_X,
  CONNECTOR_TOP_LANE_Y,
  createReleaseNeighbor,
  getReleaseFollowUpRows,
  getReleaseSlotDiagnostic,
  getReleaseStrokeHalf,
  HELD_BRACKET_BOTTOM_Y,
  HELD_BRACKET_TOP_Y,
  HELD_BRACKET_X,
  isReleaseInputHeld,
  REGISTER_PORT_Y,
  RELEASE_REPAIR_ITEM,
} from "../ReleaseRepairTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReleaseRepairObligations.schema";

type CaptionSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getSlotLineBounds(slot: WrappedTextSlot) {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (
    !measured.ok ||
    measured.value.profile === "classic" ||
    measured.value.layout.lines.length === 0
  ) {
    return [];
  }
  const firstBaseline = measured.value.layout.lines[0].baseline;
  const textStroke = (slot.role.strokeWidth ?? 0) / 2;
  return measured.value.layout.lines
    .filter((line) => {
      return line.run.graphemes.length > 0;
    })
    .map((line) => {
      const bounds = getTextBoundsFromRun({
        run: line.run,
        anchor: "start",
        baseline: slot.y + line.baseline - firstBaseline,
      });
      return {
        xMin: slot.x + bounds.xMin - textStroke,
        xMax: slot.x + bounds.xMax + textStroke,
        yMin: bounds.yMin - textStroke,
        yMax: bounds.yMax + textStroke,
      };
    });
}

function _buildRecipientSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isHeld: boolean,
  artifactTop: number,
): WrappedTextSlot {
  const bayTop = BAY_Y - BOX_HALF_STROKE;
  const bottom = isHeld ? bayTop : Math.min(bayTop, artifactTop);
  return {
    ...getStockLabelSlot(
      theme,
      RELEASE_REPAIR_ITEM,
      ["recipientLabel"],
      input.recipientLabel,
      550,
      35,
      350,
      16,
      3,
    ),
    availableBounds: { x: 0, y: 0, width: 960, height: bottom },
    ...getReleaseSlotDiagnostic({
      theme,
      neighbor: createReleaseNeighbor("recipientBay.frame", "sketch.box"),
      includeBox: true,
      includeReveal: true,
    }),
  };
}

function _buildLegendCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isHeld: boolean,
  artifactTop: number,
): WrappedTextSlot[] {
  const heavyHalf = getReleaseStrokeHalf(theme, "heavy");
  const openBottom = isHeld
    ? Math.min(artifactTop, HELD_BRACKET_TOP_Y - heavyHalf)
    : artifactTop;
  const specs = [
    ["resolved", input.labels.resolved, 60, artifactTop, false],
    ["open", input.labels.open, 300, openBottom, isHeld],
  ] as const;
  return specs.map(([key, text, x, bottom, includeShape]) => {
    return {
      ...getStockLabelSlot(
        theme,
        RELEASE_REPAIR_ITEM,
        ["labels", key],
        text,
        x,
        35,
        200,
        12,
        3,
      ),
      availableBounds: { x: 0, y: 0, width: 960, height: bottom },
      ...getReleaseSlotDiagnostic({
        theme,
        neighbor: createReleaseNeighbor(
          includeShape ? "heldBracket" : "artifact.frame",
          includeShape ? "sketch.shape" : "sketch.box",
        ),
        includeBox: true,
        includeShape,
        includeReveal: true,
      }),
    };
  });
}

function _getDispositionBottomY(
  base: WrappedTextSlot,
  isHeld: boolean,
  theme: ResolvedVideoTheme,
): number {
  const artifactTop = ARTIFACT_Y - getReleaseStrokeHalf(theme, "default");
  const heavyHalf = getReleaseStrokeHalf(theme, "heavy");
  const bracketTop = HELD_BRACKET_TOP_Y - heavyHalf;
  const hitsBracket =
    isHeld &&
    _getSlotLineBounds(base).some((line) => {
      return line.xMax > HELD_BRACKET_X - heavyHalf && line.yMax > bracketTop;
    });
  return Math.max(0.01, hitsBracket ? bracketTop : artifactTop);
}

function _buildDispositionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isHeld: boolean,
): WrappedTextSlot {
  const key = isHeld ? "held" : "ready";
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      RELEASE_REPAIR_ITEM,
      ["labels", key],
      isHeld ? input.labels.held : input.labels.ready,
      60,
      92,
      440,
      14,
      2,
    ),
    ...getReleaseSlotDiagnostic({
      theme,
      neighbor: createReleaseNeighbor(
        isHeld ? "heldBracket" : "artifact.frame",
        isHeld ? "sketch.shape" : "sketch.box",
      ),
      includeBox: true,
      includeShape: isHeld,
      includeReveal: true,
    }),
  };
  return {
    ...base,
    availableBounds: {
      x: 0,
      y: 0,
      width: STOCK_TEXT_CANVAS.width,
      height: _getDispositionBottomY(base, isHeld, theme),
    },
  };
}

function _getRegisterHorizontalBounds(
  lines: ReturnType<typeof _getSlotLineBounds>,
  followUpCount: number,
  isHeld: boolean,
  theme: ResolvedVideoTheme,
) {
  const outlineHalf = getReleaseStrokeHalf(theme, "outline");
  const heavyHalf = getReleaseStrokeHalf(theme, "heavy");
  const laneLeft =
    followUpCount > 0
      ? CONNECTOR_BASE_LANE_X +
        (followUpCount - 1) * CONNECTOR_LANE_STEP_X +
        outlineHalf
      : 0;
  const hitsDrop =
    followUpCount === 1 &&
    lines.some((line) => {
      return line.yMax > CONNECTOR_TOP_LANE_Y - outlineHalf;
    });
  const overlapsBay = lines.some((line) => {
    return line.yMin < BAY_Y + BAY_HEIGHT + BOX_HALF_STROKE;
  });
  const overlapsBracket =
    isHeld &&
    lines.some((line) => {
      return line.yMin < HELD_BRACKET_BOTTOM_Y + heavyHalf;
    });
  return {
    left: Math.max(laneLeft, hitsDrop ? 48 + outlineHalf : 0),
    right: Math.min(
      STOCK_TEXT_CANVAS.width,
      overlapsBay ? BAY_X - BOX_HALF_STROKE : STOCK_TEXT_CANVAS.width,
      overlapsBracket ? HELD_BRACKET_X - heavyHalf : STOCK_TEXT_CANVAS.width,
    ),
  };
}

function _getRegisterBounds(
  base: WrappedTextSlot,
  followUpCount: number,
  isHeld: boolean,
  theme: ResolvedVideoTheme,
) {
  const defaultHalf = getReleaseStrokeHalf(theme, "default");
  const outlineHalf = getReleaseStrokeHalf(theme, "outline");
  const lines = _getSlotLineBounds(base);
  const top = ARTIFACT_Y + ARTIFACT_HEIGHT + defaultHalf;
  const { left, right } = _getRegisterHorizontalBounds(
    lines,
    followUpCount,
    isHeld,
    theme,
  );
  const bottom =
    followUpCount >= 2
      ? CONNECTOR_TOP_LANE_Y - outlineHalf
      : followUpCount === 1
        ? REGISTER_PORT_Y - BOX_HALF_STROKE
        : STOCK_TEXT_CANVAS.height;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildRegisterCaptionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isHeld: boolean,
): WrappedTextSlot {
  const followUpCount = getReleaseFollowUpRows(input).length;
  const hasShape = isHeld || followUpCount > 0;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      RELEASE_REPAIR_ITEM,
      ["labels", "register"],
      input.labels.register,
      60,
      414,
      840,
      12,
      2,
    ),
    ...getReleaseSlotDiagnostic({
      theme,
      neighbor: createReleaseNeighbor(
        hasShape ? "register.connectors" : "artifact.frame",
        hasShape ? "sketch.shape" : "sketch.box",
      ),
      includeBox: true,
      includeShape: hasShape,
      includeReveal: true,
      includeConnectorTempo: followUpCount > 0,
    }),
  };
  return {
    ...base,
    availableBounds: _getRegisterBounds(base, followUpCount, isHeld, theme),
  };
}

function _buildExampleCaptionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const artifactBottom =
    ARTIFACT_Y + ARTIFACT_HEIGHT + getReleaseStrokeHalf(theme, "default");
  return {
    ...getStockLabelSlot(
      theme,
      RELEASE_REPAIR_ITEM,
      ["labels", "example"],
      input.labels.example,
      60,
      596,
      840,
      12,
      1,
    ),
    availableBounds: {
      x: 0,
      y: artifactBottom,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - artifactBottom),
    },
  };
}

/**
 * Declares scene-level captions (`recipientLabel`, `labels.resolved`,
 * `labels.open`, `labels.held`/`labels.ready`, `labels.register`, and
 * `labels.example`) for `getReleaseRepairTextSlots`.
 */
export function getReleaseCaptionSlots({
  input,
  theme,
}: Readonly<CaptionSlotsOptions>): WrappedTextSlot[] {
  const isHeld = isReleaseInputHeld(input);
  const artifactTop = ARTIFACT_Y - getReleaseStrokeHalf(theme, "default");
  return [
    _buildRecipientSlot(input, theme, isHeld, artifactTop),
    ..._buildLegendCaptionSlots(input, theme, isHeld, artifactTop),
    _buildDispositionSlot(input, theme, isHeld),
    _buildRegisterCaptionSlot(input, theme, isHeld),
    _buildExampleCaptionSlot(input, theme),
  ];
}
