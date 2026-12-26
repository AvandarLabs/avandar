import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = { slot: WrappedTextSlot };

/** Some words in the place and at the size `useFundingLabelSlots` found. */
export function FundingLabel({ slot }: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  return <PaintedFitText fitted={measureSlotForPaint({ collector, slot })} />;
}
