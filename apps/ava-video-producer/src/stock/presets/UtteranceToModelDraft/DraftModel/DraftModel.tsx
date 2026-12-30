import { getDraftItems } from "../getDraftItems";
import { PhraseCopies } from "../PhraseCopies/PhraseCopies";
import { useDraftType } from "../useDraftType";
import { AttributeLine } from "./AttributeLine";
import { DraftCard } from "./DraftCard";
import { EmptyPlaces } from "./EmptyPlaces";
import { RelationArrow } from "./RelationArrow";
import { SourceGuides } from "./SourceGuides";
import type { Edges } from "../draftLayoutHelpers";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  parts: readonly PlacedPhrasePart[];
  /** The part of the stage that the draft's title keeps for itself. */
  title: Edges;
};

/**
 * Two things, what holds between them and maybe what is said about one of
 * them. Lines are under the cards, and phrases on their way over both.
 */
export function DraftModel({
  parts,
  title,
  ...scene
}: Readonly<Props>): ReactNode {
  const items = getDraftItems(scene.input);
  const type = useDraftType(scene.input);
  return (
    <g>
      <EmptyPlaces {...scene} />
      {scene.input.showSourceGuides ? (
        <SourceGuides {...{ ...scene, parts, title }} />
      ) : undefined}
      <RelationArrow {...scene} />
      <AttributeLine {...scene} />
      {items.map((item) => {
        return <DraftCard key={item.id} {...{ ...scene, item, type }} />;
      })}
      <PhraseCopies {...{ ...scene, parts, type, title }} />
    </g>
  );
}
