import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CAPSULE,
  CARD,
  PRODUCER_ROW,
  SUBSCRIBER_ROW,
} from "./EventBus.constants";
import type { BusSide } from "./EventBus.types";

/** The heaviest line that still leaves a stem and its mark apart. */
const HEAVIEST_LINE = 5;
/** The most of a gap a card's outline may take from its stem. */
const WIDEST_OUTLINE = 16;

/** Line widths, and where each stem meets what it connects. */
export type BusLines = Readonly<{
  lineWidth: number;
  capsuleStroke: number;
  /** The painted edges a stem runs between, from top to bottom. */
  stems: Readonly<Record<BusSide, Readonly<{ top: number; bottom: number }>>>;
}>;

/**
 * The one place that knows the painted edges of the bus and its cards, outlines
 * included. The bus, the stems and the traveling events all read it, so they
 * meet under every theme. An event also follows the wobble of a hand-drawn
 * outline, see `useEventRoute`.
 */
export function useBusLines(): BusLines {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const capsuleStroke = Math.min(HEAVIEST_LINE, shapes.stroke(stroke.hairline));
  const outline = Math.min(
    WIDEST_OUTLINE,
    shapes.stroke(panel.strokeWidth) / 2,
  );
  return {
    capsuleStroke,
    lineWidth: Math.min(HEAVIEST_LINE, shapes.stroke(stroke.default)),
    stems: {
      producers: {
        top: PRODUCER_ROW.cardTop + CARD.height + outline,
        bottom: CAPSULE.y - capsuleStroke / 2,
      },
      subscribers: {
        top: CAPSULE.y + CAPSULE.height + capsuleStroke / 2,
        bottom: SUBSCRIBER_ROW.cardTop - outline,
      },
    },
  };
}
