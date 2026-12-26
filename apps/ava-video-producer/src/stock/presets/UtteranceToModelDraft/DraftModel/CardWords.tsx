import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD_ROOMS } from "../draftLayout";
import { ROLE_COPY_KEYS } from "../useDraftType";
import { CardLabel } from "./CardLabel";
import { getMiddleRoom } from "./getMiddleRoom";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { CardRoom, Point } from "../draftLayout";
import type { DraftItem } from "../getDraftItems";
import type { useDraftType } from "../useDraftType";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  item: DraftItem;
  type: ReturnType<typeof useDraftType>;
  /** The upper left corner of the card. */
  place: Point;
  container: TextFitContainer;
};

/** The rooms of a card's role and of its label at their sizes. */
function _getRooms({
  input,
  item: { kind, label: words },
  type,
  style,
}: Readonly<
  Pick<Props, "input" | "item" | "type"> & { style: ResolvedTypeStyle }
>): { role: CardRoom; label: CardRoom } {
  const role = {
    ...CARD_ROOMS.role,
    text: input.copy[ROLE_COPY_KEYS[kind]],
    fontSize: type.role.fontSize,
    y: CARD_ROOMS.role.y + type.role.drop,
  };
  const label = {
    ...CARD_ROOMS.label,
    text: words,
    fontSize: type.label.fontSize,
    y: CARD_ROOMS.label.y + type.label.drop,
  };
  return kind === "relationships"
    ? { role, label: getMiddleRoom({ role, label, style }) }
    : { role, label };
}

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
  const rooms = _getRooms({ input, item, type, style: text.graphic.data });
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
