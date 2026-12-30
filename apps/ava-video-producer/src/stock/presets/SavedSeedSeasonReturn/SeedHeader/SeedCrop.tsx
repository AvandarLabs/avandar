import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SEED_PLACES } from "../seedPlaces.constants";
import { CropSymbol } from "./CropSymbol";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  crop: Input["crop"];
  y: number;
  bottom: number;
};

const { left, right } = SEED_PLACES.tray;
/** The room of the symbol in front of the name. */
const SYMBOL = { width: 28, middle: 10 };
/** The middle of small letters over their baseline, in type sizes. */
const MIDDLE = 0.36;
const MOST_LINES = 5;

/** What was harvested: a small drawing and the name of the crop. */
export function SeedCrop({
  accent,
  crop: { label, symbol },
  y,
  bottom,
}: Readonly<Props>): ReactNode {
  const x = left + SYMBOL.width;
  const width = right - x;
  const { fontSize, drop } = useRoomyType({
    step: "md",
    rooms: [{ text: label, y, width, maxLines: 3, bottom }],
  });
  return (
    <>
      <CropSymbol
        {...{ accent, symbol }}
        x={left + SYMBOL.middle}
        y={y + drop - MIDDLE * fontSize}
      />
      <LabelInRoom
        {...{ x, width, fontSize, bottom }}
        text={label}
        y={y + drop}
        maxLines={MOST_LINES}
        fit={{ slotId: "crop.label", fieldPath: ["crop", "label"] }}
      />
    </>
  );
}
