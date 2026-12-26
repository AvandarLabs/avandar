import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DocumentRegionFitBounds } from "../DocumentRegionFitBounds";
import { COLUMN_X } from "../driftLayout.constants";
import { getRegionFromInput } from "../getRegionFromInput";
import { KEY, NAME_ROOM, NAME_WIDTHS } from "./regionNames.constants";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { Side } from "../driftLayout.constants";
import type { ReactNode } from "react";

/** The name of the region under a page, with a small copy of its box. */
export function RegionName({
  input,
  side,
}: Readonly<{ input: Input; side: Side }>): ReactNode {
  const { sketch, stroke, alpha, text } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  // The key stands on the stage, like the name beside it.
  const ink = text.graphic.data.color;
  const { isTiny } = getRegionFromInput(input);
  const width = NAME_WIDTHS[isTiny ? "own" : "only"];
  const room = { ...NAME_ROOM, width, text: input.labels.geometry };
  const step = isTiny ? "3xs" : "xs";
  const type = useRoomyType({ step, rooms: [room] });
  return (
    <>
      <g data-region-key={side}>
        <SketchedShape
          shape={{ ...KEY, kind: "rect", x: COLUMN_X[side] + KEY.x }}
          // A box this small drawn by hand would no longer look like one.
          profile={{ ...sketch.box, roughness: 0 }}
          fill={ink}
          fillOpacity={scales.wash(alpha.wash)}
          stroke={ink}
          strokeWidth={strokeWidth}
        />
      </g>
      <RoomyLabel
        {...{ ...room, type }}
        x={COLUMN_X[side] + NAME_ROOM.x}
        fit={{
          slotId:
            side === "saved" ? "labels.geometry" : "labels.geometry.current",
          fieldPath: ["labels", "geometry"],
          bounds: DocumentRegionFitBounds.getFooterBounds({ input, stroke }),
        }}
      />
    </>
  );
}
