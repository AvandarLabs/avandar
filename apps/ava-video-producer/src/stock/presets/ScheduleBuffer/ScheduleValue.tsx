import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  StockTextLayout,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  TextFitCollector,
  TextFitContainer,
} from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  width: number;
  fieldPath: ReadonlyArray<string | number>;
  container: TextFitContainer;
  envelopeTexts?: readonly string[];
};

// The shared envelope validates up to 64 witnesses per measurement.
const MAX_ENVELOPE_TEXTS = 64;

function _measureScheduleValue({
  collector,
  slot,
  envelopeTexts,
}: Readonly<{
  collector: TextFitCollector | undefined;
  slot: WrappedTextSlot;
  envelopeTexts?: readonly string[];
}>): StockTextLayout | undefined {
  if (!envelopeTexts || envelopeTexts.length <= MAX_ENVELOPE_TEXTS) {
    return measureSlotForPaint({ collector, slot: { ...slot, envelopeTexts } });
  }
  let fitted: StockTextLayout | undefined;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Strides through the witnesses one envelope limit at a time and stops at
     the first batch that does not fit */
  for (
    let start = 0;
    start < envelopeTexts.length;
    start += MAX_ENVELOPE_TEXTS
  ) {
    const measured = measureSlotForPaint({
      collector,
      slot: {
        ...slot,
        envelopeTexts: envelopeTexts.slice(start, start + MAX_ENVELOPE_TEXTS),
      },
    });
    if (!measured) {
      return undefined;
    }
    fitted ??= measured;
  }
  return fitted;
}

/** Checks the current value and every other reading the reserve can show. */
export function ScheduleValue({
  fieldPath,
  container,
  envelopeTexts,
  ...label
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slotId = fieldPath.join(".");
  const slot = getWrappedSlotFromHint({
    ...label,
    item: "schedule-buffer",
    tokenPath: "text.graphic.data",
    role,
    y: 518,
    fontSize: 16,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: { slotId, fieldPath, container },
  });
  const fitted = _measureScheduleValue({ collector, slot, envelopeTexts });
  if (!fitted) {
    return null;
  }
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={fitted} color={role.color} />
  ) : (
    <GenericFitText fitted={fitted} color={role.color} slotId={slotId} />
  );
}
