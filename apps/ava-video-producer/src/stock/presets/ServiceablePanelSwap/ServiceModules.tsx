import { prop } from "@avandar/utils";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getPartLabelRoom } from "./getPartLabelRoom";
import { SERVICE_PART } from "./getServiceLayoutFromInput";
import { SERVICE_CUES } from "./serviceCues.constants";
import { ServiceModule } from "./ServiceModule";
import type { ServiceScene } from "./getServiceSceneFromFrame";
import type { Input } from "./ServiceablePanelSwap.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "modules" | "replacement"> & {
  frame: number;
  scene: ServiceScene;
  accent: string;
};

/** The parts of the case, wherever they are, and the one that joins them. */
export function ServiceModules({
  modules,
  replacement,
  frame,
  scene: { layout, ...places },
  accent,
}: Readonly<Props>): ReactNode {
  const labels = [...modules, replacement].map(prop("label"));
  const type = useRoomyType({
    step: "xs",
    rooms: labels.map(getPartLabelRoom),
  });
  return (
    <>
      {modules.map((part, index) => {
        const isTarget = index === layout.targetIndex;
        const slot = { x: layout.slots[index], y: SERVICE_PART.slotY };
        return (
          <ServiceModule
            key={part.id}
            {...{ part, type, accent }}
            kind={isTarget ? "old" : "neighbor"}
            fieldPath={["modules", index, "label"]}
            place={isTarget ? places.original : slot}
            isRemoved={isTarget && frame >= SERVICE_CUES.putAway.last}
          />
        );
      })}
      <ServiceModule
        {...{ type, accent }}
        part={replacement}
        kind="new"
        fieldPath={["replacement", "label"]}
        place={places.replacement}
      />
    </>
  );
}
