import { MATERIAL_WORDS } from "./materialWords.constants";
import { RouteKey } from "./RouteKey";
import { ZoneName } from "./ZoneName";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialBoard } from "./getMaterialBoardFromInput";
import type { MaterialType } from "./useMaterialType";
import type { ReactNode } from "react";

type Props = { board: MaterialBoard; input: Input; type: MaterialType };

/** Each zone on the bench with its name, and the route that ends there. */
const ZONES = [
  { place: "residue", field: "residue", route: "residue" },
  { place: "recycle", field: "recycle", route: "recycle" },
  { place: "returned", field: "returned" },
  { place: "assembled", field: "output" },
  { place: "replacement", field: "replacement", route: "replacement" },
] as const;

/**
 * The name of every zone below it, and what the marks of the two routes into
 * the output stand for. Repair is named at its cradle where that has room.
 */
export function MaterialCaptions({
  board,
  input,
  type,
}: Readonly<Props>): ReactNode {
  const { heading, left } = MATERIAL_WORDS;
  const { cradleNameWidth } = type;
  return (
    <g>
      <RouteKey {...{ input, type }} route="reuse" x={left} />
      {cradleNameWidth === undefined ? (
        <RouteKey {...{ input, type }} route="repair" x={heading.rightX} />
      ) : (
        <ZoneName
          {...{ board, input, type }}
          place="cradle"
          field="repair"
          route="repair"
          width={cradleNameWidth}
        />
      )}
      {ZONES.map((zone) => {
        return (
          <ZoneName
            key={zone.place}
            {...{ ...zone, board, input, type }}
            width={board.wordWidth}
          />
        );
      })}
    </g>
  );
}
