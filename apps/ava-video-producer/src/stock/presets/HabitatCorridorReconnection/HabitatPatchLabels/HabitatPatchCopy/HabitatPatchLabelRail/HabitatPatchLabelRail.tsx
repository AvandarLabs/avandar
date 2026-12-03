import { HabitatCheckedLabel } from "../../../HabitatCheckedLabel";
import type { Input } from "../../../HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

type Props = {
  patch: Input["patches"][number];
  index: number;
};

/** Displays each patch identity and area on reserved label rails. */
export function HabitatPatchLabelRail({ index }: Readonly<Props>): ReactNode {
  return (
    <>
      <HabitatCheckedLabel slotId={`patches.${index}.label`} />
      <HabitatCheckedLabel slotId={`patches.${index}.areaHa`} />
    </>
  );
}
