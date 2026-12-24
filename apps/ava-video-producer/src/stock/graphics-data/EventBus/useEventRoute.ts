import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CAPSULE, CARD, PRODUCER_ROW } from "./EventBus.constants";
import { getDrawnEdgeFromBox } from "./getDrawnEdgeFromBox";
import { useBusLines } from "./useBusLines";

/**
 * The painted edges an event travels between: under its producer's card and
 * over the bus. A hand-drawn outline is read right at the event's stem, so the
 * event touches the line itself.
 */
export function useEventRoute(
  centerX: number,
): Readonly<{ top: number; bottom: number }> {
  const { box: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { capsuleStroke, stems } = useBusLines();
  if (profile.roughness === 0) {
    return stems.producers;
  }
  return {
    top: getDrawnEdgeFromBox({
      box: {
        x: centerX - CARD.width / 2,
        y: PRODUCER_ROW.cardTop,
        ...CARD,
      },
      strokeWidth: scales.stroke(panel.strokeWidth),
      side: "bottom",
      x: centerX,
      profile,
    }),
    bottom: getDrawnEdgeFromBox({
      box: CAPSULE,
      strokeWidth: capsuleStroke,
      side: "top",
      x: centerX,
      profile,
    }),
  };
}
