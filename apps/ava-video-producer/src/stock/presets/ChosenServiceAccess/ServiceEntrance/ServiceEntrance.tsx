import { getServiceBarrierPose } from "../getServiceBarrierPose";
import { useEntranceInks } from "../useEntranceInks/useEntranceInks";
import { ServiceBarrier } from "./ServiceBarrier";
import { ServiceDoor } from "./ServiceDoor";
import { ServiceFloor } from "./ServiceFloor";
import { ServiceSymbol } from "./ServiceSymbol";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ServiceEntranceLayout } from "../getServiceAccessLayout/getServiceAccessLayout";
import type { ServiceAccessMoment } from "../getServiceAccessMoment/getServiceAccessMoment";
import type { ReactNode } from "react";

type Props = {
  service: Input["services"][number];
  entrance: ServiceEntranceLayout;
  accessChange: Input["accessChange"];
  /** What happens at it, or none at an entrance nobody chooses. */
  moment: Pick<ServiceAccessMoment, "isChosen" | "clearing"> | undefined;
  accent: string;
};

/**
 * One service's door, the way up to it, and the ramp or block that keeps
 * people out. Only the chosen one ever changes: it answers the choice with an
 * accent outline, and then its barrier goes out of the way.
 */
export function ServiceEntrance({
  service,
  entrance,
  accessChange,
  moment,
  accent,
}: Readonly<Props>): ReactNode {
  const { isChosen, clearing } = moment ?? { isChosen: false, clearing: 0 };
  const inks = useEntranceInks({ accent, isChosen });
  const pose = getServiceBarrierPose({
    accessChange,
    entrance,
    progress: clearing,
  });
  return (
    <g data-entrance={service.id}>
      <ServiceFloor entrance={entrance} />
      <ServiceDoor entrance={entrance} ink={inks.frame} opening={clearing} />
      <ServiceSymbol service={service} x={entrance.x} ink={inks.frame} />
      <ServiceBarrier
        id={service.id}
        ink={inks.barrier}
        isChosen={moment !== undefined}
        {...{ accessChange, pose }}
      />
    </g>
  );
}
