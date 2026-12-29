import { ClinicRoute } from "./ClinicRoute/ClinicRoute";
import { ClinicSite } from "./ClinicSite";
import { useClinicTextSize } from "./ClinicText/useClinicTextSize";
import { ClinicVehicle } from "./ClinicVehicle/ClinicVehicle";
import { getSiteNameRoom, SITE_NAME_SIZE } from "./getSiteNameRoom";
import type { ClinicLayout } from "./getClinicLayoutFromInput";
import type { ClinicPose } from "./getClinicSceneFromFrame";
import type { Input } from "./MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  sites: Input["sites"];
  places: ClinicLayout["sites"];
  clinic: ClinicPose;
  accent: string;
};

/** The schematic road between both sites and the clinic on it. */
export function ClinicMap({
  sites,
  places,
  clinic,
  accent,
}: Readonly<Props>): ReactNode {
  const nameSize = useClinicTextSize({
    usualSize: SITE_NAME_SIZE,
    getRooms: (fontSize) => {
      return sites.map(({ label }, index) => {
        const place = places[index].name;
        return getSiteNameRoom({ label, index, place, fontSize });
      });
    },
  });
  return (
    <g>
      <ClinicRoute sites={places} />
      {sites.map((site, index) => {
        return (
          <ClinicSite
            key={site.id}
            {...{ site, index, nameSize, accent }}
            place={places[index]}
          />
        );
      })}
      <ClinicVehicle pose={clinic} accent={accent} />
    </g>
  );
}
