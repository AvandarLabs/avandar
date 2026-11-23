import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TradeoffGeometry } from "../TradeoffGeometry";
import type { Input } from "../TradeoffPivot.schema.ts";

/** Values needed to derive this visual's layout and appearance. */
type Options = {
  input: Input;
  side: "gain" | "concession";
  frame: number;
  accent: string;
};

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  input: Options["input"];
  side: Options["side"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  isGain: boolean;
  entrance: number;
  angle: number;
  x: number;
  color: string;
  panel: { x: number; y: number; width: number; height: number; rx: number };
  label: {
    text: string;
    x: number;
    y: number;
    width: number;
    fontSize: 18;
    maxLines: number;
    slotContext: ReturnType<typeof useStockWrappedTextSlot>;
  };
};

/**
 * Returns leaf angle, entrance progress, panel geometry, and label slot for
 * `TradeoffLeafOutline`, `TradeoffLeaf`.
 */
export function useTradeoffLeafPresentation({
  input,
  side,
  frame,
  accent,
}: Readonly<Options>): Presentation {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isGain = side === "gain";
  const isFirst = isGain === (input.revealOrder === "gain-first");
  const entrance = motion.ramp(
    frame,
    isFirst ? 36 : 72,
    motion.scale(isFirst ? 30 : 36),
    motion.travel.easing,
  );
  const angle = (isGain ? -7 : 7) * (1 - entrance);
  const geometry = TradeoffGeometry.panel(side);
  const x = geometry.x;
  const color = isGain ? accent : tokens.color.highlight;
  const panel = { ...geometry, rx: scales.corner(16) };
  const slotContext = useStockWrappedTextSlot(`sideLabels.${side}`);
  return {
    input,
    side,
    tokens,
    scales,
    isGain,
    entrance,
    angle,
    x,
    color,
    panel,
    label: {
      text: input.sideLabels[side],
      slotContext,
      x: slotContext.x,
      y: slotContext.y,
      width: slotContext.width,
      fontSize: 18 as const,
      maxLines: slotContext.maxLines,
    },
  };
}
