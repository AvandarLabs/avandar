import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  field: string;
  text: string;
  envelopeTexts: readonly string[];
  x: number;
  color: string;
};

/** Measures every attainable visit-prefix total at this ledger baseline. */
export function OutreachLedgerValue(props: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { field, text, envelopeTexts, x, color } = props;
  const slot = getWrappedSlotFromHint({
    item: "outreach-household-revisits",
    tokenPath: "text.graphic.data",
    role,
    text,
    ...{ x, y: 448, width: 135, fontSize: 20, maxLines: 1 },
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: {
      slotId: `ledger.${field}.value`,
      fieldPath: [field === "denominator" ? "households" : "visits"],
    },
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts },
  });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={color} />
  ) : (
    <GenericFitText fitted={fitted} color={color} slotId={slot.slotId} />
  );
}
