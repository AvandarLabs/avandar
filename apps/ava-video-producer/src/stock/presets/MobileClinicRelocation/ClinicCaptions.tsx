import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { ReactNode } from "react";

type Props = { sceneLabel: string; map: string };

const COLUMN = { x: 50, width: 850, maxLines: 2 };
const FONT_SIZE = 14;

/** What the picture is, and that its map is a sketch, above everything. */
export function ClinicCaptions({
  sceneLabel,
  map,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <LabelInRoom
        {...COLUMN}
        fontSize={FONT_SIZE}
        text={sceneLabel}
        y={38}
        bottom={57}
        fit={{ slotId: "sceneLabel", fieldPath: ["sceneLabel"] }}
      />
      <LabelInRoom
        {...COLUMN}
        fontSize={FONT_SIZE}
        text={map}
        y={72}
        bottom={78}
        fit={{ slotId: "copy.map", fieldPath: ["copy", "map"] }}
      />
    </>
  );
}
