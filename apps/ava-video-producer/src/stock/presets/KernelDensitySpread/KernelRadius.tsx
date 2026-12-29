import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getKernelRadiusTextFromRadius } from "./getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope";
import { KernelChange } from "./KernelChange";
import { KERNEL_CUES } from "./kernelCues.constants";
import { COLUMN } from "./kernelPlaces.constants";
import { RadiusFigure } from "./RadiusFigure";
import type { Input } from "./KernelDensitySpread.schema";
import type { ReactNode } from "react";

const ROOM = { width: 110, maxLines: 1, y: 122, bottom: 130 } as const;

type Props = { input: Input; radius: number; frame: number };

/** The radius, and from its change on both the first and the current one. */
export function KernelRadius({
  input,
  radius,
  frame,
}: Readonly<Props>): ReactNode {
  const { initial, final } = input.radii;
  const { fontSize } = useRoomyType({
    step: "2xl",
    rooms: [initial, final].map((value) => {
      return { ...ROOM, text: getKernelRadiusTextFromRadius(value) };
    }),
  });
  const figure = { y: ROOM.y, fontSize };
  const isMoving =
    frame >= KERNEL_CUES.spread && frame < KERNEL_CUES.spreadWhole;
  const text = getKernelRadiusTextFromRadius(
    isMoving ? Number(radius.toFixed(1)) : radius,
  );
  const fit = { slotId: "radii.initial", fieldPath: ["radii", "initial"] };
  return (
    <g data-radius-now={text}>
      {frame < KERNEL_CUES.spread ? (
        <RadiusFigure {...{ ...figure, input, text, x: COLUMN.x }} />
      ) : (
        <KernelChange
          {...{ ...figure, x: COLUMN.x, frame }}
          initial={getKernelRadiusTextFromRadius(initial)}
          fits={{ initial: fit, arrow: { ...fit, slotId: "radii.arrow" } }}
        >
          {(x) => {
            return <RadiusFigure {...{ ...figure, input, text, x }} />;
          }}
        </KernelChange>
      )}
    </g>
  );
}
