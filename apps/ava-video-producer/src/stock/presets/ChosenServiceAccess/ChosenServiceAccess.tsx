import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AccessParticipant } from "./AccessParticipant/AccessParticipant";
import { DEFAULT_INPUT } from "./ChosenServiceAccess.fixtures";
import { getServiceAccessLayout } from "./getServiceAccessLayout/getServiceAccessLayout";
import { getServiceAccessMoment } from "./getServiceAccessMoment/getServiceAccessMoment";
import { getServiceBarrierPose } from "./getServiceBarrierPose";
import { ServiceEntrance } from "./ServiceEntrance/ServiceEntrance";
import { ServiceForecourt } from "./ServiceEntrance/ServiceForecourt";
import { ServiceChoiceLabel } from "./ServiceLabels/ServiceChoiceLabel";
import { ServiceNames } from "./ServiceLabels/ServiceNames";
import { ServiceSceneLabels } from "./ServiceLabels/ServiceSceneLabels";
import { ServiceStaff } from "./ServiceStaff/ServiceStaff";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ChosenServiceAccess.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A person chooses a service, the team clears that one entrance, and then the
 * person goes in on their own.
 */
export function ChosenServiceAccess({
  input = DEFAULT_INPUT,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { services, accessChange, participantMobility } = input;
  const layout = getServiceAccessLayout(input);
  const moment = getServiceAccessMoment({ frame, motion });
  const { chosen, entrances, floor } = layout;
  const { handle } = getServiceBarrierPose({
    accessChange,
    entrance: chosen,
    progress: moment.clearing,
  });
  return (
    <g>
      <ServiceForecourt y={floor[0].y} />
      {services.map((service, index) => {
        return (
          <ServiceEntrance
            key={service.id}
            entrance={entrances[index]}
            moment={service.id === chosen.id ? moment : undefined}
            {...{ service, accessChange, accent }}
          />
        );
      })}
      <ServiceNames {...{ input, layout }} />
      {input.showChoiceLabel && moment.isChosen ? (
        <ServiceChoiceLabel input={input} x={chosen.x} />
      ) : undefined}
      <ServiceStaff
        handle={handle}
        gripping={moment.gripping}
        groundY={floor[0].y}
      />
      <AccessParticipant
        mobility={participantMobility}
        {...{ layout, moment, frame, accent }}
      />
      <ServiceSceneLabels input={input} />
    </g>
  );
}
