import { getTextBoundsFromRun } from "../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextSlot } from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Atomic Outbox Commit slots and neighbors. */
export const ATOMIC_OUTBOX_ITEM = "atomic-outbox-commit";
/** Half of the default 1 px stroke on enclosure, ticket, and proposal boxes. */
export const BOX_HALF_STROKE = 0.5;
/** Outer enclosure left x-coordinate. */
export const ENCLOSURE_X = 70;
/** Outer enclosure top y-coordinate. */
export const ENCLOSURE_Y = 140;
/** Outer enclosure width. */
export const ENCLOSURE_WIDTH = 820;
/** Outer enclosure height. */
export const ENCLOSURE_HEIGHT = 360;
/** Center dashed boundary x-coordinate between local and outbox stores. */
export const BOUNDARY_X = 480;
/** Latch bar horizontal span start x-coordinate. */
export const LATCH_LEFT_X = 100;
/** Latch bar horizontal span end x-coordinate. */
export const LATCH_RIGHT_X = 860;
/** Initial open latch bar y-coordinate at frame 56. */
export const LATCH_OPEN_Y = 128;
/** Final closed latch bar y-coordinate from frame 110 onward. */
export const LATCH_CLOSED_Y = 150;
/** Latch handle left x-coordinate. */
export const LATCH_HANDLE_LEFT_X = 465;
/** Latch handle right x-coordinate. */
export const LATCH_HANDLE_RIGHT_X = 495;
/** Latch handle height above `latchY`. */
export const LATCH_HANDLE_HEIGHT = 12;
/** Pending delivery ticket left x-coordinate. */
export const TICKET_X = 540;
/** Pending delivery ticket top y-coordinate. */
export const TICKET_Y = 235;
/** Pending delivery ticket width. */
export const TICKET_WIDTH = 320;
/** Pending delivery ticket height. */
export const TICKET_HEIGHT = 145;
/** Pending delivery ticket corner radius before corner scaling. */
export const TICKET_CORNER = 5;
/** Local proposal sheet left x-coordinate. */
export const PROPOSAL_LOCAL_X = 100;
/** Journal proposal sheet left x-coordinate. */
export const PROPOSAL_JOURNAL_X = 540;
/** Proposal sheet top y-coordinate at rest. */
export const PROPOSAL_SHEET_Y = 390;
/** Proposal sheet width. */
export const PROPOSAL_SHEET_WIDTH = 320;
/** Proposal sheet height. */
export const PROPOSAL_SHEET_HEIGHT = 84;
/** Progress bar centerline y-coordinate inside each proposal sheet. */
export const PROPOSAL_BAR_Y = 465;
/** Downward translation of each proposal half during withdrawal. */
export const PROPOSAL_WITHDRAWAL_DY = 34;
/** Right commit stamp center x-coordinate. */
export const COMMIT_STAMP_RIGHT_X = 840;
/** Commit stamp center y-coordinate. */
export const COMMIT_STAMP_Y = 490;
/** Full grown radius of each commit stamp circle. */
export const COMMIT_STAMP_RADIUS = 9;

/** Stroked per-line paint bounds in authored viewBox coordinates. */
export type OutboxSlotLineBox = Readonly<{
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}>;

/** Unsupported geometry diagnostic fields shared across outbox slots. */
export type AtomicOutboxDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeTravel?: boolean;
  includeReveal?: boolean;
  includeEntrance?: boolean;
};

/** Returns half of one scaled semantic stroke token width. */
export function getOutboxStrokeHalf(
  theme: ResolvedVideoTheme,
  token: "default" | "emphasis" | "heavy",
): number {
  return (theme.semantic.stroke[token] * theme.semantic.stroke.scale) / 2;
}

/** Creates a canonical non-text neighbor identity for outbox diagnostics. */
export function createOutboxNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: ATOMIC_OUTBOX_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Selects one checked wrapped text slot from the provider list. */
export function getCheckedOutboxWrappedSlot(
  slots: readonly TextSlot[] | null,
  slotId: string,
): CheckedWrappedTextSlotContext {
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const slot = getStockTextSlot(slots, slotId);
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped stock slot ${slotId}`);
  }
  return { ...slot, checked: true };
}

/**
 * Measures every non-empty stroked line box of a wrapped outbox slot without
 * enforcing `availableBounds` or unsupported geometry diagnostics.
 *
 * Called by `getAtomicOutboxCaptionSlots` and `getAtomicOutboxTextSlots` to
 * test 2D line intersections against the latch, handle, and withdrawing IDs.
 */
export function getOutboxSlotLineBounds(
  slot: WrappedTextSlot,
): OutboxSlotLineBox[] {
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

/**
 * Returns rough-box, rough-shape, and motion-easing diagnostics for one
 * `AtomicOutboxCommit` slot producer.
 */
export function getOutboxSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeTravel = false,
  includeReveal = false,
  includeEntrance = false,
}: Readonly<SlotDiagnosticOptions>): AtomicOutboxDiagnostic | undefined {
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  const kinds: Array<"travel" | "reveal" | "entrance"> = [
    ...(includeTravel ? (["travel"] as const) : []),
    ...(includeReveal ? (["reveal"] as const) : []),
    ...(includeEntrance ? (["entrance"] as const) : []),
  ];
  const targetNeighbor = motionNeighbor ?? shapeNeighbor ?? boxNeighbor;
  if (kinds.length === 0 || !targetNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds,
    neighbors: [targetNeighbor],
  });
}
