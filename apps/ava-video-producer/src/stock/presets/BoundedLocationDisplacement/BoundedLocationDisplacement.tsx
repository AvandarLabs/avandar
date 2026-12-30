import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { DISPLACEMENT_CUES } from "./displacementCues.constants";
import { DisplacementHeadings } from "./DisplacementHeadings";
import { DisplayMap } from "./DisplayMap";
import { DisplayRows } from "./DisplayRows";
import { getDisplayPlacesFromLocations } from "./getDisplayPlacesFromLocations";
import { LocalMap } from "./LocalMap";
import { LocalRows } from "./LocalRows";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./BoundedLocationDisplacement.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * The true places stay on the local map, and each is moved there by a bounded
 * step. The display side only ever gets the moved places. Its components are
 * not handed the true ones, so nothing they draw can tell them.
 */
export function BoundedLocationDisplacement({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const places = getDisplayPlacesFromLocations(input.locations);
  const approximate = input.labels.approximate;
  const fade = {
    frame,
    cue: DISPLACEMENT_CUES.places,
    last: DISPLACEMENT_CUES.placesWhole,
    step: "reveal" as const,
  };
  return (
    <g>
      <DisplacementHeadings copy={input.copy} labels={input.labels} />
      <CueFadeIn {...fade} data-local-map="">
        <LocalMap {...{ input, frame, accent }} displayPlaces={places} />
        <LocalRows {...{ input, frame, accent }} />
      </CueFadeIn>
      <CueFadeIn {...fade} data-display-map="">
        <DisplayMap {...{ places, frame, accent }} />
        <DisplayRows {...{ places, approximate, frame, accent }} />
      </CueFadeIn>
    </g>
  );
}
