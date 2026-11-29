import { propEq } from "@avandar/utils";
import { useContext } from "react";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getProseSentenceSlot } from "../getProseLedgerTextSlots/getProseSentenceSlot";
import { getProseFragmentSpans } from "../ProseLedgerTextGeometry";
import { ClassicSentenceSpans } from "./ClassicSentenceSpans";
import { GenericSentenceSpans } from "./GenericSentenceSpans";
import type {
  StockTextLayout,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

function _getCheckedSentenceLayout(slot: TextSlot): StockTextLayout {
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  return measured.value;
}

/** Original sentence stays intact while exact authored spans gain guides. */
export function SentenceSpans({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = useContext(StockTextSlotsContext);
  const declaredSlot = slots?.find(propEq("slotId", "sentence"));
  const measured = _getCheckedSentenceLayout(
    declaredSlot ?? getProseSentenceSlot({ input, theme }),
  );
  const spans = getProseFragmentSpans(input);
  if (measured.profile === "generic") {
    return (
      <GenericSentenceSpans
        input={input}
        frame={frame}
        accent={accent}
        spans={spans}
        measured={measured}
      />
    );
  }
  return (
    <ClassicSentenceSpans
      input={input}
      frame={frame}
      accent={accent}
      spans={spans}
    />
  );
}
