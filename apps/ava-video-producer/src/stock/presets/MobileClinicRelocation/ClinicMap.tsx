import { ClinicRoute } from "./ClinicRoute/ClinicRoute";
import { ClinicSite } from "./ClinicSite";
import { ClinicVehicle } from "./ClinicVehicle/ClinicVehicle";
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
  return (
    <g>
      <ClinicRoute sites={places} />
      {sites.map((site, index) => {
        return (
          <ClinicSite
            key={site.id}
            {...{ site, index, accent }}
            place={places[index]}
          />
        );
      })}
      <ClinicVehicle pose={clinic} accent={accent} />
    </g>
  );
}
