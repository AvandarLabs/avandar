import { propEq } from "@avandar/utils";
import { BorderContacts } from "./BorderContacts";
import { FocusedFootprint } from "./FocusedFootprint";
import { FootprintCircle } from "./FootprintCircle";
import { LocationPin } from "./LocationPin";
import { MapDistricts } from "./MapDistricts";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = { input: Input; progress: number; accent: string };

/**
 * The districts and the points, which stay, and the circles around them. The
 * explained circle lies over the others, the points over every circle, and the
 * lit border over the points, which may stand right beside it.
 */
export function UncertaintyMap({
  input: { districts, locations, focusedLocationId, showOtherFootprints },
  ...circle
}: Readonly<Props>): ReactNode {
  const { accent } = circle;
  const focus = locations.find(propEq("id", focusedLocationId))!;
  const others = showOtherFootprints
    ? locations.filter(({ id }) => {
        return id !== focusedLocationId;
      })
    : [];
  return (
    <g>
      <MapDistricts {...{ districts, accent }} />
      {others.map((location) => {
        return (
          <FootprintCircle
            key={location.id}
            {...{ ...circle, location }}
            isFocused={false}
          />
        );
      })}
      <FocusedFootprint {...circle} location={focus} />
      {locations.map((location, index) => {
        return (
          <LocationPin
            key={location.id}
            {...{ location, index, accent }}
            isFocused={location.id === focusedLocationId}
          />
        );
      })}
      <BorderContacts
        {...{ districts }}
        location={focus}
        progress={circle.progress}
      />
    </g>
  );
}
