import { prop } from "@avandar/utils";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { PickerLiteral } from "./PickerLiteral";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

type Props = {
  observation: Input["observations"][number];
  x: number;
  index: number;
  container: TextFitContainer;
};

/** Grapheme-safe identity rows for the literal observation ID. */
export function PickerObservationIdentityLines({
  observation,
  x,
  index,
  container,
}: Readonly<Props>): ReactNode {
  const color = useCardInk("surface");
  return Array.from(GRAPHEMES.segment(observation.id), prop("segment"))
    .reduce<string[]>((lines, segment, graphemeIndex) => {
      const lineIndex = Math.floor(graphemeIndex / 6);
      lines[lineIndex] = `${lines[lineIndex] ?? ""}${segment}`;
      return lines;
    }, [])
    .map((line, lineIndex) => {
      return (
        <PickerLiteral
          key={`identity-${lineIndex}-${line}`}
          fit={{
            slotId: `observations.${index}.id.${lineIndex}`,
            fieldPath: ["observations", index, "id"],
            container,
          }}
          value={line}
          color={color}
          x={x + 8}
          y={180 + lineIndex * 16}
        />
      );
    });
}
