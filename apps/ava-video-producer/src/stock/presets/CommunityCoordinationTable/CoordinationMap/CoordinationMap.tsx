import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PLACE_RADIUS,
  TABLE,
} from "../coordinationPlan/coordinationPlan.constants";
import { getPlaceCenter } from "../coordinationPlan/getPlaceCenter";
import { PlaceConnectors } from "./PlaceConnectors";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { ReactNode } from "react";

type Props = { places: Input["places"]; look: CoordinationLook };

/** The table's own corner, before the theme's corner style. */
const TABLE_CORNER = 24;

/** The two dashed lines that make the table read as a map. */
const MAP_LINES = "M350 220 Q470 290 610 220 M350 390 Q470 330 610 390";

/** Draws the table with its map, and joins each request to its place. */
export function CoordinationMap({ places, look }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <SteadyRect
        {...TABLE}
        rx={scales.corner(TABLE_CORNER)}
        fill={look.surface}
        stroke={look.neutral}
        strokeWidth={look.lines.table}
      />
      <SteadyShape
        shape={{ kind: "path", d: MAP_LINES }}
        profile={profile}
        stroke={look.neutral}
        strokeWidth={look.lines.thin}
        strokeDasharray={atomic.dash.open.join(" ")}
      />
      <PlaceConnectors {...{ places, look }} />
      {places.map((place, index) => {
        const { x: cx, y: cy } = getPlaceCenter(place);
        return (
          <g key={place.id} data-place={place.id}>
            <SteadyShape
              shape={{ kind: "circle", cx, cy, r: PLACE_RADIUS }}
              profile={profile}
              fill={look.surface}
              stroke={look.places[index].line}
              strokeWidth={look.lines.thin}
            />
          </g>
        );
      })}
    </g>
  );
}
