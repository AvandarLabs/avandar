import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RefreshPencil } from "../RefreshPencil";
import { RefreshCountTerms } from "./RefreshCountTerms";
import type { RefreshStep } from "../getRefreshPlanFromInput";
import type { Input } from "../StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";
import { propNotEq } from "@avandar/utils";

type Props = {
  input: Input;
  plan: readonly RefreshStep[];
  isApplied: boolean;
};

const PENCIL = { x: 720, y: 559 };
const NUMBER = { x: 755, y: 566, width: 145, maxLines: 1 };
const NUMBER_BOTTOM = 576;

/** Counts the writes of the refresh and names what they are. */
export function RefreshWriteCount({
  input,
  plan,
  isApplied,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const writes = plan.filter(propNotEq("kind", "same")).length;
  const numShownWrites = isApplied ? writes : 0;
  const text = String(numShownWrites);
  const { fontSize, drop } = useRoomyType({
    step: "md",
    rooms: [{ ...NUMBER, text, bottom: NUMBER_BOTTOM }],
  });
  const slot = getWrappedSlotFromHint({
    ...NUMBER,
    item: collector?.item ?? "stock-graphic",
    role,
    tokenPath: "text.graphic.data",
    text,
    y: NUMBER.y + drop,
    fontSize,
    anchor: "start",
    breakLongWords: true,
    normalizeWhitespace: true,
    hint: { slotId: "write-count", fieldPath: ["sourceRows"] },
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...slot, envelopeTexts: ["0", String(writes)] },
  });
  return (
    <g data-write-count={numShownWrites}>
      <RefreshPencil {...PENCIL} />
      <PaintedFitText fitted={fitted} />
      {isApplied ? <RefreshCountTerms {...{ input, plan }} /> : null}
    </g>
  );
}
