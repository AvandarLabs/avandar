import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROLE_COPY_KEYS } from "../useDraftType";
import { CardLabel } from "./CardLabel";
import { getCardRooms } from "./getCardRooms";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Point } from "../draftLayoutHelpers";
import type { DraftItem } from "../getDraftItems";
import type { DraftType } from "../useDraftType";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  item: DraftItem;
  type: DraftType;
  /** The upper left corner of the card. */
  place: Point;
  container: TextFitContainer;
};

/**
 * The role of a card over its label. The words of a relation stand in the
 * middle of their card, which is the middle of the relation's line.
 */
export function CardWords({
  input,
  item,
  type,
  place,
  container,
}: Readonly<Props>): ReactNode {
  const { sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const { kind, index } = item;
  const rooms = getCardRooms({ input, item, type, style: text.graphic.data });
  const card = { place, isCentered: kind === "relationships" };
  const fit = {
    container,
    unsupportedGeometry: sketch.box.roughness
      ? ("rough-box" as const)
      : undefined,
  };
  return (
    <>
      <CardLabel
        {...card}
        room={rooms.role}
        fit={{
          ...fit,
          slotId: `draft.${kind}.${index}.role`,
          fieldPath: ["copy", ROLE_COPY_KEYS[kind]],
        }}
      />
      <CardLabel
        {...card}
        room={rooms.label}
        fit={{
          ...fit,
          slotId: `draft.${kind}.${index}.label`,
          fieldPath: ["draft", kind, index, "label"],
        }}
      />
    </>
  );
}
