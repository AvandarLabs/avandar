import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapViewerCamera } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactElement } from "react";

type Props = {
  mapId: AvaMap.Id | undefined;
  value: MapViewerCamera;
  onChange: (value: MapViewerCamera) => void;
  readOnly?: boolean;
};

/** Select value standing for the map's saved view. */
const SAVED_VIEW_VALUE = "saved";

function _selectValueToCamera(
  options: Readonly<{
    selectedValue: string | undefined;
    bookmarks: readonly AvaMapConfig.Bookmark[];
  }>,
): MapViewerCamera {
  const bookmark = options.bookmarks.find((candidate) => {
    return candidate.id === options.selectedValue;
  });
  return bookmark
    ? { type: "bookmark", bookmarkId: bookmark.id }
    : { type: "saved" };
}

/** Picks whether a Map block opens on the map's saved view or a bookmark. */
export function MapOpeningViewSelect({
  mapId,
  value,
  onChange,
  readOnly,
}: Props): ReactElement {
  const { t } = useLingui();
  const [avaMap] = AvaMapClient.useGetById({
    id: mapId,
    useQueryOptions: { enabled: mapId !== undefined },
  });
  const bookmarks = avaMap?.config.bookmarks ?? [];
  return (
    <Select
      label={t`Opens on`}
      data={[
        { value: SAVED_VIEW_VALUE, label: t`The map's saved view` },
        ...bookmarks.map((bookmark) => {
          return { value: bookmark.id, label: bookmark.name };
        }),
      ]}
      value={value.type === "saved" ? SAVED_VIEW_VALUE : value.bookmarkId}
      allowDeselect={false}
      disabled={readOnly || mapId === undefined}
      onChange={(selectedValue) => {
        onChange(
          _selectValueToCamera({
            selectedValue: selectedValue ?? undefined,
            bookmarks,
          }),
        );
      }}
    />
  );
}
