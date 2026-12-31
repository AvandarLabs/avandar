import { isPlainObject } from "@avandar/utils";
import { uuidType } from "$/lib/zodHelpers";
import { MapOpeningViewSelect } from "@/components/maps/MapOpeningViewSelect/MapOpeningViewSelect";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaPageFieldProps } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { MapViewerCamera } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactElement } from "react";

/** Picks the opening view for a legacy map block. */
export function MapViewPField({
  field,
  value,
  onChange,
  readOnly,
}: AvaPageFieldProps<MapViewerCamera>): ReactElement {
  const parsed = uuidType<AvaMap.Id>().safeParse(
    isPlainObject(field.metadata) ? field.metadata.mapId : undefined,
  );
  return (
    <MapOpeningViewSelect
      mapId={parsed.success ? parsed.data : undefined}
      value={value}
      onChange={onChange}
      readOnly={readOnly}
    />
  );
}
