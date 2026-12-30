import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  SUBSCRIPTION_PANEL,
  type SubscriptionPlace,
} from "../subscriptionLayoutHelpers";
import { useSubscriptionStroke } from "../useSubscriptionStroke";
import type { TextFitContainer } from "../../../textFit/textFit.types";

/** The card of a view as the theme draws it, which bounds all its words. */
export function useSubscriptionPanel({
  left,
  width,
  height,
}: Readonly<SubscriptionPlace>): TextFitContainer {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const stroke = useSubscriptionStroke("hairline") / 2;
  const { top } = SUBSCRIPTION_PANEL;
  const radius = scales.corner(corner.card);
  return { left, top, width, height, radius, stroke };
}
