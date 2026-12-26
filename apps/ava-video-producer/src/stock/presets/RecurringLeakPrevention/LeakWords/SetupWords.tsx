import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JOINT, SHOULDER } from "../leakLayout.constants";
import type { Input } from "../RecurringLeakPrevention.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "fixtureLabel" | "workerLabel">;

const MIDDLE = { anchor: "middle" } as const;
/** Over the joint. It grows upward, so a short name stays by it. */
const FIXTURE = { y: 145, bottom: 218, width: 320, maxLines: 3 };
const LAST_FIXTURE_BASELINE = 212;
const WORKER = { y: 482, bottom: 552, width: 180, maxLines: 4 };

/** The first baseline that puts the last line over the joint. */
function useFixtureBaseline({
  text,
  fontSize,
}: Readonly<{
  text: string;
  fontSize: ReturnType<typeof useRoomyType>["fontSize"];
}>): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const layout = getRoomyLabelLayout({ ...FIXTURE, text, role, fontSize });
  return layout
    ? Math.max(FIXTURE.y, LAST_FIXTURE_BASELINE - getLastBaselineRise(layout))
    : FIXTURE.y;
}

/** What leaks, over the joint, and who repairs it, under the worker. */
export function SetupWords({
  fixtureLabel,
  workerLabel,
}: Readonly<Props>): ReactNode {
  const fixture = { ...FIXTURE, text: fixtureLabel };
  const worker = { ...WORKER, text: workerLabel };
  const fixtureType = useRoomyType({ step: "xl", rooms: [fixture] });
  const workerType = useRoomyType({ step: "md", rooms: [worker] });
  const y = useFixtureBaseline({
    text: fixtureLabel,
    fontSize: fixtureType.fontSize,
  });
  return (
    <>
      <RoomyLabel
        {...fixture}
        {...MIDDLE}
        x={JOINT.x}
        y={y}
        type={{ ...fixtureType, drop: 0 }}
        fit={{ slotId: "fixtureLabel", fieldPath: ["fixtureLabel"] }}
      />
      <RoomyLabel
        {...worker}
        {...MIDDLE}
        x={SHOULDER.x}
        type={workerType}
        fit={{ slotId: "workerLabel", fieldPath: ["workerLabel"] }}
      />
    </>
  );
}
