import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { COLUMN } from "./kernelPlaces.constants";
import { PointCount } from "./PointCount";
import type { Input } from "./KernelDensitySpread.schema";
import type { ReactNode } from "react";

const QUALIFIER = "Zero modeled intensity does not establish zero population.";
const { x, width } = COLUMN;
const ROOMS = {
  radius: { width, maxLines: 3, y: 44, bottom: 98 },
  intensity: { width, maxLines: 3, y: 172, bottom: 216 },
  unit: { width, maxLines: 3, y: 236, bottom: 266 },
  points: { width, maxLines: 3, y: 386, bottom: 420 },
  qualifier: { width, maxLines: 4, y: 474, bottom: 540 },
} as const;

type Props = Pick<Input, "labels" | "points">;

/** What the column of figures is about, and how many points there are. */
export function KernelLabels({ labels, points }: Readonly<Props>): ReactNode {
  const radius = { ...ROOMS.radius, text: labels.radius };
  const intensity = { ...ROOMS.intensity, text: labels.intensity };
  const unit = { ...ROOMS.unit, text: labels.unit };
  const same = { ...ROOMS.points, text: labels.points };
  const qualifier = { ...ROOMS.qualifier, text: QUALIFIER };
  const radiusType = useRoomyType({ step: "md", rooms: [radius] });
  const intensityType = useRoomyType({ step: "xs", rooms: [intensity] });
  const type = useRoomyType({ step: "3xs", rooms: [unit, same, qualifier] });
  return (
    <g>
      {[
        { ...radius, type: radiusType, path: ["labels", "radius"] },
        { ...intensity, type: intensityType, path: ["labels", "intensity"] },
        { ...unit, type, path: ["labels", "unit"] },
        { ...same, type, path: ["labels", "points"] },
        { ...qualifier, type, path: ["displayCopy", "qualifier"] },
      ].map(({ path, ...label }) => {
        const slotId = path.join(".");
        const fit = { slotId, fieldPath: path };
        return <RoomyLabel key={slotId} {...{ ...label, x, fit }} />;
      })}
      <PointCount numPoints={points.length} />
    </g>
  );
}
