import { CustodyStopGlyph } from "./CustodyStopGlyph";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ColdChainCustody.schema";
import type { StopPlace } from "./getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  stops: Input["stops"];
  places: readonly StopPlace[];
  /** How far each heading has come in. */
  opacities: readonly number[];
  accent: string;
};

/** The three stops of the route, each heading over the middle of its column. */
export function CustodyStops({
  stops,
  places,
  opacities,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {stops.map(({ id, kind, label }, index) => {
        const { x, glyph, label: room } = places[index];
        return (
          <g key={id} data-stop-glyph={id} opacity={opacities[index]}>
            <CustodyStopGlyph {...{ kind, x, ...glyph }} color={accent} />
            <SceneLabel
              {...room}
              text={label}
              fit={{
                slotId: `stops.${index}.label`,
                fieldPath: ["stops", index, "label"],
              }}
              anchor="middle"
            />
          </g>
        );
      })}
    </g>
  );
}
