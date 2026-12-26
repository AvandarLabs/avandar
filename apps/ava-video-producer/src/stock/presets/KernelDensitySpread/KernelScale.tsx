import { useId } from "react";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SCALE } from "./kernelPlaces.constants";
import { ScaleGradient } from "./ScaleGradient";
import { usePaintedWidth } from "./usePaintedWidth";
import type { ReactNode } from "react";

type Props = { legendMaximum: number; accent: string };

const ROOM = { width: 120, maxLines: 1, y: 322, bottom: 330 } as const;

/** Which color means which value. It never changes with the field. */
export function KernelScale({
  legendMaximum,
  accent,
}: Readonly<Props>): ReactNode {
  const gradientId = useId();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const least = { ...ROOM, text: "0" };
  const most = { ...ROOM, text: String(legendMaximum) };
  const type = useRoomyType({ step: "xs", rooms: [least, most] });
  const mostWidth = usePaintedWidth({ room: most, fontSize: type.fontSize });
  const fieldPath = ["legendMaximum"];
  return (
    <g>
      <ScaleGradient id={gradientId} accent={accent} />
      <SteadyShape
        shape={{ kind: "rect", ...SCALE }}
        profile={sketch.box}
        fill={`url(#${gradientId})`}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <RoomyLabel
        {...{ ...least, type, x: SCALE.x }}
        fit={{ slotId: "legend.minimum", fieldPath }}
      />
      <RoomyLabel
        {...{ ...most, type, x: SCALE.x + SCALE.width - mostWidth }}
        fit={{ slotId: "legend.maximum", fieldPath }}
      />
    </g>
  );
}
