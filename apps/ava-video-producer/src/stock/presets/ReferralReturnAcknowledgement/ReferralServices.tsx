import { REFERRAL_ROOMS } from "./referralRooms.constants";
import { ReferralService } from "./ReferralService";
import { useThemedType } from "./useThemedType";
import type { Input } from "./ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

type Props = {
  services: Input["services"];
  /** Where the area of both services ends, under the last referral. */
  bottom: number;
};

const PLACES = [
  { field: "referring", left: 70, right: 325, textX: 85, textWidth: 230 },
  { field: "receiving", left: 570, right: 890, textX: 600, textWidth: 275 },
] as const;

/**
 * The two services as areas the rows run through. People move from one to the
 * other, and a message ends in the area of the service that waits for it.
 */
export function ReferralServices({
  services,
  bottom,
}: Readonly<Props>): ReactNode {
  const type = useThemedType({
    step: "md",
    rooms: PLACES.map(({ field, textWidth: width }) => {
      return { ...REFERRAL_ROOMS.heading, width, text: services[field] };
    }),
  });
  return (
    <>
      {PLACES.map((place) => {
        return (
          <ReferralService
            key={place.field}
            {...{ place, type, bottom }}
            name={services[place.field]}
          />
        );
      })}
    </>
  );
}
