import type { Input } from "./UtteranceToModelDraft.schema";

/** The lists of a draft. */
export type DraftKind = keyof Input["draft"];

/** Something a phrase of the sentence becomes a card for. */
export type DraftItem = {
  id: string;
  label: string;
  partId: string;
  kind: DraftKind;
  /** Its place in its list. */
  index: number;
  /** The entity an attribute belongs to. */
  entityId?: string;
};

/**
 * Every item of a draft in the order in which it comes: the things first,
 * then what holds between them, then what is said about one of them.
 */
export function getDraftItems({ draft }: Readonly<Input>): DraftItem[] {
  return (["entities", "relationships", "attributes"] as const).flatMap(
    (kind) => {
      return draft[kind].map((item, index) => {
        const { id, label, partId } = item;
        const entityId = "entityId" in item ? item.entityId : undefined;
        return { id, label, partId, kind, index, entityId };
      });
    },
  );
}
