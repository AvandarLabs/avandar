import { prop } from "@avandar/utils";
import { useLabelStacks } from "../../../primitives/useLabelStacks/useLabelStacks";
import { useStackWidth } from "../../../primitives/useLabelStacks/useStackWidth";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import { getStripFromInput } from "../shadeAmountHelpers";
import { getKeyPlacesFromWidths } from "./getKeyPlacesFromWidths";
import type { LabelStackRoom } from "../../../primitives/useLabelStacks/getLabelStackRooms/getLabelStackRooms";
import type { ShadeRow } from "../getShadeLayoutFromInput";
import type { Input } from "../StreetShadeInstallation.schema";
import type { KeyPlaces } from "./getKeyPlacesFromWidths";

/** One line under a bar: an installation, and what it stands next to. */
export type KeyRoom = KeyPlaces & {
  index: number;
  y: number;
  name: LabelStackRoom;
  /** The room for the word of the stage, on the first line of a site. */
  stage?: LabelStackRoom;
};

const { nameWidth, stageWidth } = SHADE_PLACES.keys;

/** The lines of every site, with the stage at the new shade of the site. */
export function useKeyRooms({
  input,
  rows,
}: Readonly<{ input: Input; rows: readonly ShadeRow[] }>): KeyRoom[] {
  const getWidth = useStackWidth();
  const { installations, copy, decision } = input;
  const stageText = copy[decision.stage];
  const lines = rows.flatMap(prop("keys"));
  const names = lines.map(({ index, y }) => {
    const labels = [[installations[index].label]];
    return { rows: labels, width: nameWidth, y: y + 14, bottom: y + 31 };
  });
  const stages = names.map((stack) => {
    return { ...stack, rows: [[stageText]], width: stageWidth };
  });
  const rooms = useLabelStacks([...names, ...stages]);
  return rows.flatMap(({ keys }) => {
    return keys.map(({ index, y }, line) => {
      const [name] = rooms[lines.indexOf(keys[line])];
      const [stage] = rooms[lines.length + lines.indexOf(keys[line])];
      const widths = keys.map((key) => {
        const [room] = rooms[lines.indexOf(key)];
        return getWidth({ text: installations[key.index].label, room });
      });
      const places = getKeyPlacesFromWidths({
        stripX: getStripFromInput({ input, index: keys[0].index }).x,
        name: Math.max(...widths),
        stage: getWidth({ text: stageText, room: stage }),
      });
      return {
        ...places,
        ...{ index, y, name },
        stage: line === 0 ? stage : undefined,
      };
    });
  });
}
