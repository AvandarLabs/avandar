import { MapSelect } from "@/components/maps/MapSelect/MapSelect";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaPageFieldProps } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { ReactElement } from "react";

/** Picks the map for a legacy map block. */
export function MapPickerPField({
  value,
  onChange,
  readOnly,
}: AvaPageFieldProps<AvaMap.Id | undefined>): ReactElement {
  return <MapSelect value={value} onChange={onChange} readOnly={readOnly} />;
}
