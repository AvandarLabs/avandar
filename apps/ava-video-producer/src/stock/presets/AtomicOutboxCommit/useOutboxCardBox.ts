import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePickerStroke } from "../GroupedValuePicker/usePickerStroke";
import {
  OUTBOX_CARD,
  OUTBOX_DRAFT,
  OUTBOX_LASTING,
  OUTBOX_LEFT,
  type OutboxSide,
} from "./outboxLayout.constants";
import type { TextFitContainer } from "../../textFit/textFit.types";

/** The heaviest edge that leaves the words of a card their distance. */
const HEAVIEST = 3;

/** The outline of a card, for its paint and for what has to fit on it. */
export function useOutboxCardBox({
  side,
  kind,
}: Readonly<{
  side: OutboxSide;
  kind: "lasting" | "draft";
}>): TextFitContainer {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const stroke = Math.min(usePickerStroke("default"), HEAVIEST);
  const { top, height } = kind === "lasting" ? OUTBOX_LASTING : OUTBOX_DRAFT;
  return {
    left: OUTBOX_LEFT[side],
    top,
    width: OUTBOX_CARD.width,
    height,
    radius: scales.corner(corner.chip),
    stroke: stroke / 2,
  };
}
