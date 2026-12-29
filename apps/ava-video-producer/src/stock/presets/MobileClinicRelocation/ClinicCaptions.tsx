import { ClinicLabel } from "./ClinicText/ClinicLabel";
import { LETTER_RISE } from "./ClinicText/clinicText.constants";
import { useClinicTextSize } from "./ClinicText/useClinicTextSize";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { ReactNode } from "react";

type Props = { sceneLabel: string; map: string };

const COLUMN = { x: 50, width: 850, maxLines: 2 };
const USUAL_SIZE = 14;

/** Both captions at one size. Larger letters reach further up. */
function _getRooms({
  sceneLabel,
  map,
  fontSize,
}: Readonly<Props & { fontSize: FitTextSize }>): [LabelRoom, LabelRoom] {
  const growth = LETTER_RISE * (fontSize - USUAL_SIZE);
  return [
    {
      ...{ ...COLUMN, fontSize, text: sceneLabel, y: 38 },
      bottom: 57 - growth,
      fit: { slotId: "sceneLabel", fieldPath: ["sceneLabel"] },
    },
    {
      ...{ ...COLUMN, fontSize, text: map, y: 72 },
      bottom: 78,
      fit: { slotId: "copy.map", fieldPath: ["copy", "map"] },
    },
  ];
}

/** What the picture is, and that its map is a sketch, above everything. */
export function ClinicCaptions({
  sceneLabel,
  map,
}: Readonly<Props>): ReactNode {
  const fontSize = useClinicTextSize({
    usualSize: USUAL_SIZE,
    getRooms: (size) => {
      return _getRooms({ sceneLabel, map, fontSize: size });
    },
  });
  const [title, note] = _getRooms({ sceneLabel, map, fontSize });
  return (
    <>
      <ClinicLabel room={title} />
      <ClinicLabel room={note} />
    </>
  );
}
