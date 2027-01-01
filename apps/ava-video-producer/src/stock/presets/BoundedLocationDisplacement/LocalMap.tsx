import { SIGN } from "./displacementPlaces.constants";
import { getLocalPlaces } from "./getLocalPlaces";
import { getNumberPlaces } from "./getNumberPlaces";
import { LocalMove } from "./LocalMove";
import { LocalSource } from "./LocalSource";
import { MapFrame } from "./MapFrame";
import { OffsetLine } from "./OffsetLine";
import type { Input } from "./BoundedLocationDisplacement.schema";
import type { DisplayPlace } from "./getDisplayPlacesFromLocations";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  displayPlaces: readonly DisplayPlace[];
  frame: number;
  accent: string;
};

/**
 * The map that stays local. A line leads from each true place to the moved
 * one, which gets its ring at the end of the line and fills when it is given
 * out. A location that is not moved has no line.
 */
export function LocalMap({
  input: { locations, showLocalOriginal: showOriginal },
  displayPlaces,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const places = getLocalPlaces({ locations, displayPlaces });
  const numbers = getNumberPlaces({
    map: "local",
    points: places.map(({ from, to }) => {
      return showOriginal ? from : to;
    }),
    marks: places.flatMap(({ from, to, radius }) => {
      return [
        { ...from, radius: SIGN.source },
        { ...to, radius },
      ];
    }),
    lines: places.map(({ from, to }) => {
      return [from, to] as const;
    }),
  });
  return (
    <g>
      <MapFrame map="local" accent={accent} />
      {places.map(({ id, isMoved, from, to, cues }) => {
        return isMoved ? (
          <OffsetLine key={id} {...{ id, from, to, frame, cues, accent }} />
        ) : undefined;
      })}
      {places.map((place) => {
        return <LocalMove key={place.id} {...{ place, frame, accent }} />;
      })}
      {places.map((place, index) => {
        const number = numbers[index];
        const shown = { place, index, number, showOriginal, frame, accent };
        return <LocalSource key={place.id} {...shown} />;
      })}
    </g>
  );
}
