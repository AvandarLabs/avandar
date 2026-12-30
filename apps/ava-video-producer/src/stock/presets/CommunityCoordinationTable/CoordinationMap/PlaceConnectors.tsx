import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPlaceCenter } from "../coordinationPlan/getPlaceCenter";
import { getRequestLayout } from "../coordinationRailHelpers";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { ReactNode } from "react";

type Props = { places: Input["places"]; look: CoordinationLook };

/** The faint line from each request to its place on the map. */
export function PlaceConnectors({ places, look }: Readonly<Props>): ReactNode {
  const { opacity } = GraphicThemeHooks.useGraphicTheme().atomic;
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  return places.map((place, index) => {
    const { x, y } = getPlaceCenter(place);
    const start = getRequestLayout(index).name.y;
    return (
      <SteadyShape
        key={place.id}
        shape={{ kind: "path", d: `M322 ${start} L330 ${start} L${x} ${y}` }}
        {...{ profile, "data-place-connector": place.id }}
        stroke={look.places[index].line}
        strokeWidth={look.lines.connector}
        strokeOpacity={opacity["50"]}
      />
    );
  });
}
