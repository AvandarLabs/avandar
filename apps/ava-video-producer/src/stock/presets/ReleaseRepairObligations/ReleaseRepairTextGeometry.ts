import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getVisibleReleaseIssueRowsFromInput } from "./getVisibleReleaseIssueRowsFromInput";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
  StockTextLayout,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ReleaseRepairObligations.schema";

/** Stock preset identity for Release Repair Obligations slots and neighbors. */
export const RELEASE_REPAIR_ITEM = "release-repair-obligations";
/** Initial x-origin of the release artifact before delivery travel. */
export const ARTIFACT_START_X = 60;
/** Final x-origin of the delivered artifact inside the recipient bay. */
export const ARTIFACT_DELIVERED_X = 580;
/** Top y-coordinate of the release artifact surface. */
export const ARTIFACT_Y = 100;
/** Width of the release artifact surface. */
export const ARTIFACT_WIDTH = 300;
/** Height of the release artifact surface. */
export const ARTIFACT_HEIGHT = 298;
/** Unscaled corner radius for `guide` artifacts. */
export const ARTIFACT_GUIDE_CORNER = 3;
/** Left x-coordinate of the dashed recipient bay. */
export const BAY_X = 550;
/** Top y-coordinate of the dashed recipient bay. */
export const BAY_Y = 88;
/** Width of the dashed recipient bay. */
export const BAY_WIDTH = 350;
/** Height of the dashed recipient bay. */
export const BAY_HEIGHT = 322;
/** Half of the default 1 px stroke on recipient bay and issue tab boxes. */
export const BOX_HALF_STROKE = 0.5;
/** Horizontal offset of `ReleaseIssueTab` relative to `artifactX`. */
export const TAB_OFFSET_X = -8;
/** Width of `ReleaseIssueTab`. */
export const TAB_WIDTH = 25;
/** Half-height of `ReleaseIssueTab` and `ReleaseIssueNotch`. */
export const MARK_HALF_HEIGHT = 12;
/** Unscaled corner radius of `ReleaseIssueTab`. */
export const TAB_CORNER = 2;
/** Horizontal tip offset of `ReleaseIssueNotch` relative to `artifactX`. */
export const NOTCH_TIP_X = 16;
/** Leftmost x-offset of the resolved checkmark relative to `artifactX`. */
export const RESOLVED_CHECK_OFFSET_X = 284;
/** Top y-offset of the resolved issue checkmark relative to row `y`. */
export const RESOLVED_CHECK_TOP_OFFSET_Y = -10;
/** Bottom y-offset of the resolved issue checkmark relative to row `y`. */
export const RESOLVED_CHECK_BOTTOM_OFFSET_Y = 1;
/** Left x-coordinate of `data-held-bracket`. */
export const HELD_BRACKET_X = 375;
/** Top y-coordinate of `data-held-bracket`. */
export const HELD_BRACKET_TOP_Y = 96;
/** Bottom y-coordinate of `data-held-bracket` (96 + 324). */
export const HELD_BRACKET_BOTTOM_Y = 420;
/** Center y of register port circles and horizontal entry divider lines. */
export const REGISTER_PORT_Y = 434;
/** Radius of each register port circle. */
export const REGISTER_PORT_RADIUS = 3;
/** Top horizontal lane y of `ObligationUnfold` connectors. */
export const CONNECTOR_TOP_LANE_Y = 420;
/** Vertical spacing between stacked connector horizontal lanes. */
export const CONNECTOR_LANE_STEP_Y = 3;
/** Leftmost vertical lane x of `ObligationUnfold` connectors. */
export const CONNECTOR_BASE_LANE_X = 16;
/** Horizontal spacing between stacked connector vertical lanes. */
export const CONNECTOR_LANE_STEP_X = 8;

const CONNECTOR_FADE_START_FRAME = 88;
const CONNECTOR_FADE_DURATION_FRAMES = 3;
const RELEASE_HANDOFF_FRAME = 91;

/** Unsupported geometry diagnostic fields shared across release slots. */
export type ReleaseRepairDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  neighbor: TextSlotIdentity;
  includeBox?: boolean;
  includeShape?: boolean;
  includeTravel?: boolean;
  includeReveal?: boolean;
  includeConnectorTempo?: boolean;
};

/** Returns true when at least one open blocking issue holds the artifact. */
export function isReleaseInputHeld(input: Readonly<Input>): boolean {
  return input.issues.some((issue) => {
    return issue.state === "open" && issue.releaseRole === "blocking";
  });
}

/** Returns visible open follow-up issue rows that unfold into the register. */
export function getReleaseFollowUpRows(
  input: Readonly<Input>,
): ReturnType<typeof getVisibleReleaseIssueRowsFromInput> {
  return getVisibleReleaseIssueRowsFromInput(input).filter(({ issue }) => {
    return issue.state === "open" && issue.releaseRole === "follow-up";
  });
}

/** Returns half of one scaled semantic stroke token width. */
export function getReleaseStrokeHalf(
  theme: ResolvedVideoTheme,
  token: "default" | "outline" | "heavy",
): number {
  return (theme.semantic.stroke[token] * theme.semantic.stroke.scale) / 2;
}

/** Creates a canonical non-text neighbor identity for release diagnostics. */
export function createReleaseNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: RELEASE_REPAIR_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Translates a checked wrapped slot and its `availableBounds` to a frame-local
 * `(x, y)` origin for the moving release artifact.
 */
export function translateReleaseWrappedSlot(
  slot: CheckedWrappedTextSlotContext,
  x: number,
  y: number,
): CheckedWrappedTextSlotContext {
  const deltaX = x - slot.x;
  const deltaY = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + deltaX,
          y: slot.availableBounds.y + deltaY,
        }
      : undefined,
  };
}

/**
 * Translates a checked single-line raw slot and its `availableBounds` to a
 * frame-local `(x, y)` origin for moving issue ordinals.
 */
export function translateReleaseRawSlot(
  slot: SingleLineTextSlot,
  x: number,
  y: number,
): SingleLineTextSlot {
  const deltaX = x - slot.x;
  const deltaY = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + deltaX,
          y: slot.availableBounds.y + deltaY,
        }
      : undefined,
  };
}

/** Measures one declared raw ordinal slot or throws its formatted issues. */
export function getCheckedReleaseRawLayout(
  slot: SingleLineTextSlot,
): StockTextLayout {
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  return measured.value;
}

function _getConnectorTempoDiagnostic(
  theme: ResolvedVideoTheme,
  neighbor: TextSlotIdentity,
  includeConnectorTempo: boolean,
): ReleaseRepairDiagnostic | undefined {
  if (!includeConnectorTempo) {
    return undefined;
  }
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  if (
    CONNECTOR_FADE_START_FRAME + scales.scale(CONNECTOR_FADE_DURATION_FRAMES) <=
    RELEASE_HANDOFF_FRAME
  ) {
    return undefined;
  }
  return {
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField: "motion.tempo",
    unsupportedNeighbors: [neighbor],
  };
}

/**
 * Returns rough-box, rough-shape, motion-easing, and connector-tempo
 * diagnostics for one `ReleaseRepairObligations` slot producer.
 */
export function getReleaseSlotDiagnostic({
  theme,
  neighbor,
  includeBox = false,
  includeShape = false,
  includeTravel = false,
  includeReveal = false,
  includeConnectorTempo = false,
}: Readonly<SlotDiagnosticOptions>): ReleaseRepairDiagnostic | undefined {
  if (includeBox && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [neighbor],
    };
  }
  if (includeShape && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [neighbor],
    };
  }
  const kinds: Array<"travel" | "reveal"> = [
    ...(includeTravel ? (["travel"] as const) : []),
    ...(includeReveal ? (["reveal"] as const) : []),
  ];
  const easingDiagnostic = kinds.length
    ? getUncertifiedMotionEasingFromTheme({
        theme,
        kinds,
        neighbors: [neighbor],
      })
    : undefined;
  return (
    easingDiagnostic ??
    _getConnectorTempoDiagnostic(theme, neighbor, includeConnectorTempo)
  );
}
