import { propEq } from "@avandar/utils";
import { getDraftItems } from "../getDraftItems";
import { getTransfer } from "../getTransfer";
import { PhraseCopy } from "./PhraseCopy";
import type { Edges } from "../draftLayoutHelpers";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { DraftType } from "../useDraftType";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  parts: readonly PlacedPhrasePart[];
  type: DraftType;
  /** The part of the stage that the draft's title keeps for itself. */
  title: Edges;
};

/** The phrase that is on its way to its card, while there is one. */
export function PhraseCopies(scene: Readonly<Props>): ReactNode {
  const { frame, input, parts } = scene;
  return getDraftItems(input)
    .filter((item) => {
      const { cue, land } = getTransfer(item);
      return frame >= cue && frame < land;
    })
    .map((item) => {
      const partIndex = parts.findIndex(propEq("id", item.partId));
      return partIndex < 0 ? null : (
        <PhraseCopy key={item.id} {...{ ...scene, item, partIndex }} />
      );
    });
}
