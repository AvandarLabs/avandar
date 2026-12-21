import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  sheet: TextFitContainer;
  side: "local" | "journal";
  yOffset: number;
};

/** Checks the pending caption inside its proposal sheet as the sheet moves. */
export function OutboxProposalCaption({
  text,
  sheet,
  side,
  yOffset,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const x = sheet.left + 12;
  const y = 402;
  const width = 296;
  const fontSize = 12;
  const maxLines = 3;
  const slotId = `proposal.${side}.pending`;
  const slot = getWrappedSlotFromHint({
    item: "atomic-outbox-commit",
    tokenPath: "text.graphic.data",
    role,
    text,
    x,
    y: y + yOffset,
    width,
    fontSize,
    maxLines,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId,
      fieldPath: ["labels", "pending"],
      container: { ...sheet, top: sheet.top + yOffset },
    },
  });
  return measureSlotForPaint({ collector, slot }) ? (
    <LabelSlots
      labels={[[text, x, y, width, fontSize, maxLines]]}
      fits={[{ slotId, skip: true }]}
    />
  ) : null;
}
