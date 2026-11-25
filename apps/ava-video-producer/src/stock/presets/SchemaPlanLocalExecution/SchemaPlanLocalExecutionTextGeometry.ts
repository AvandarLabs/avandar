import { propEq } from "@avandar/utils";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SchemaPlanLocalExecution.schema";

/** Stock preset identity for Schema Plan Local Execution slots. */
export const SCHEMA_PLAN_ITEM = "schema-plan-local-execution";
/** Half of the default 1 px stroke on remote box, row bodies, and cards. */
export const PLAN_UNIT_HALF_STROKE = 0.5;
/** Width of the outbound and inbound message cards. */
export const EXCHANGE_CARD_WIDTH = 280;
/** Height of the outbound question/schema card. */
export const OUTBOUND_CARD_HEIGHT = 186;
/** Height of the inbound plan card. */
export const INBOUND_CARD_HEIGHT = 90;

/** Scaled stroke and corner dimensions read from the resolved theme. */
export type PlanThemeMetrics = Readonly<{
  localHalf: number;
  panelRadius: number;
  cellRadius: number;
  inboundRadius: number;
}>;

type PlanSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type PlanDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled stroke halves and corner radii for schema-plan geometry. */
export function getPlanThemeMetrics(
  theme: ResolvedVideoTheme,
): PlanThemeMetrics {
  const strokeScale = theme.semantic.stroke.scale;
  const cornerScale = theme.semantic.corner.scale;
  return {
    localHalf: (theme.semantic.stroke.default * strokeScale) / 2,
    panelRadius: theme.semantic.corner.panel * cornerScale,
    cellRadius: theme.semantic.corner.cell * cornerScale,
    inboundRadius: 6 * cornerScale,
  };
}

/** Computes the exact finite local sum for the selected category. */
export function getLocalSumFromInput(input: Readonly<Input>): number {
  return input.rows
    .filter(propEq("category", input.request.selectedCategory))
    .reduce((sum, { value }) => {
      return sum + value;
    }, 0);
}

/** Creates a canonical non-text neighbor identity for plan diagnostics. */
export function createPlanNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SCHEMA_PLAN_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and travel-easing diagnostics for one
 * `SchemaPlanLocalExecution` slot producer.
 */
export function getPlanSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
}: Readonly<PlanDiagnosticOptions>): PlanSlotDiagnostic | undefined {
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
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}
