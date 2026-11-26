import { prop } from "@avandar/utils";
import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./HouseholdMarketChoice.schema";

/** Stock preset identity for Household Market Choice text slots. */
export const HOUSEHOLD_MARKET_ITEM = "household-market-choice";

/** Half of the literal 1 px SVG stroke used on the tender card. */
export const HOUSEHOLD_MARKET_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths derived from the active video theme. */
export type MarketThemeMetrics = {
  defaultHalfStroke: number;
  emphasisHalfStroke: number;
  outlineHalfStroke: number;
  personHalfStroke: number;
};

type MarketProductPose = {
  x: number;
  y: number;
  bodyY: number;
};

type MarketShopperPose = {
  x: number;
  y: number;
  handX: number;
  handY: number;
};

/** Product, shopper, and tender poses across one loop frame. */
export type MarketFramePose = {
  frame: number;
  products: readonly MarketProductPose[];
  shopper: MarketShopperPose;
  tenderX: number;
  tenderY: number;
  tenderArmVisible: boolean;
};

type MarketDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
  motionNeighbor?: TextSlotIdentity;
};

type MarketSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _ramp(
  theme: ResolvedVideoTheme,
  kind: "travel" | "reveal",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

function _getProductPose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  index: number,
  stagger24: number,
): MarketProductPose {
  const product = input.products[index];
  const ordinal = input.products.slice(0, index).filter(prop("chosen")).length;
  const travel = product.chosen
    ? _ramp(
        theme,
        "travel",
        frame,
        34 + ordinal * stagger24,
        theme.semantic.motion.hero,
      )
    : 0;
  const lift = Math.min(1, travel / 0.25);
  const reach = Math.max(0, Math.min(1, (travel - 0.25) / 0.4));
  const lower = Math.max(0, (travel - 0.65) / 0.35);
  return {
    x: _mix(reach, 120 + index * 176, 330 + ordinal * 90),
    y: _mix(lower, _mix(lift, 260, 300), 430),
    bodyY: _mix(lower, 300, 370),
  };
}

function _getShopperPose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  stagger24: number,
): MarketShopperPose {
  const { press, chip } = theme.semantic.motion;
  const selections = input.products.flatMap((product, index) => {
    return product.chosen ? [index] : [];
  });
  const ordinal = Math.max(
    0,
    Math.min(selections.length - 1, Math.floor((frame - 30) / 24)),
  );
  const index = selections[ordinal];
  const start = 30 + ordinal * stagger24;
  const product = _getProductPose(input, theme, frame, index, stagger24);
  const approach = _ramp(theme, "reveal", frame, start, press);
  const release = _ramp(theme, "reveal", frame, start + 22, 2);
  const previousX =
    ordinal === 0 ? 170 + index * 176 : 380 + (ordinal - 1) * 90;
  const bodyX = _mix(Math.max(0, approach * 2 - 1), previousX, product.x + 50);
  const bodyY = _mix(
    Math.min(1, approach * 2),
    ordinal === 0 ? 300 : 370,
    product.bodyY,
  );
  const retreat = _ramp(
    theme,
    "reveal",
    frame,
    30 + selections.length * stagger24,
    chip,
  );
  const x = _mix(Math.max(0, retreat * 2 - 1), bodyX, 175);
  const y = _mix(Math.min(1, retreat * 2), bodyY, 414);
  const grip = approach * (1 - release) * (1 - retreat);
  return {
    x,
    y,
    handX: _mix(grip, x - 12, product.x + 23),
    handY: _mix(grip, y + 10, product.y),
  };
}

/** Returns the integer sum of prices across all chosen products. */
export function getMarketBasketTotal(input: Readonly<Input>): number {
  return input.products.filter(prop("chosen")).reduce((sum, product) => {
    return sum + product.price;
  }, 0);
}

/** Returns scaled stroke half-widths from `theme`. */
export function getMarketThemeMetrics(
  theme: ResolvedVideoTheme,
): MarketThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { stroke } = theme.semantic;
  return {
    defaultHalfStroke: scales.stroke(stroke.default) / 2,
    emphasisHalfStroke: scales.stroke(stroke.emphasis) / 2,
    outlineHalfStroke: scales.stroke(stroke.outline) / 2,
    personHalfStroke: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for Household Market diagnostics. */
export function createMarketNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: HOUSEHOLD_MARKET_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/reveal motion diagnostics. */
export function getMarketSlotDiagnostic(
  options: Readonly<MarketDiagnosticOptions>,
): MarketSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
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
  if (!motionKinds?.length || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples product, shopper, and tender positions across all 180 frames. */
export function getMarketTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): MarketFramePose[] {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const stagger24 = scales.scaleStagger(24);
  const shopperAt108 = _getShopperPose(input, theme, 108, stagger24);
  return LOOP_FRAMES.map((frame) => {
    const shopper = _getShopperPose(input, theme, frame, stagger24);
    const tenderOrigin = frame <= 108 ? shopper : shopperAt108;
    const payment = _ramp(
      theme,
      "travel",
      frame,
      108,
      theme.semantic.motion.hero,
    );
    return {
      frame,
      products: input.products.map((_product, index) => {
        return _getProductPose(input, theme, frame, index, stagger24);
      }),
      shopper,
      tenderX: _mix(Math.max(0, payment * 2 - 1), tenderOrigin.x + 45, 790),
      tenderY: _mix(Math.min(1, payment * 2), tenderOrigin.y + 10, 484),
      tenderArmVisible: frame < 108,
    };
  });
}
