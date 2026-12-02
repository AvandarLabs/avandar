import { useLingui } from "@lingui/react/macro";
import { Select, TextInput } from "@mantine/core";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ReactNode } from "react";

type Props = {
  kind: AvaMapConfig.CustomBasemapKind;
  url: string;
  attribution: string;
  onKindChange: (kind: AvaMapConfig.CustomBasemapKind) => void;
  onUrlChange: (url: string) => void;
  onAttributionChange: (attribution: string) => void;
};

function _isCustomBasemapKind(
  value: string | null,
): value is AvaMapConfig.CustomBasemapKind {
  return value === "xyz" || value === "wms" || value === "wmts";
}

/** Edits a custom basemap's protocol, URL, and attribution. */
export function CustomBasemapFields(props: Readonly<Props>): ReactNode {
  const { kind, url, attribution } = props;
  const { t } = useLingui();
  const urlDescription =
    kind === "wms"
      ? t`Include the bbox-epsg-3857 placeholder where the server expects the bounding box.`
      : t`Include the z, x and y placeholders where the server expects the tile index.`;
  return (
    <>
      <Select
        label={t`Protocol`}
        data={[
          { value: "xyz", label: t`XYZ tiles` },
          { value: "wms", label: t`WMS` },
          { value: "wmts", label: t`WMTS` },
        ]}
        value={kind}
        allowDeselect={false}
        onChange={(value) => {
          if (_isCustomBasemapKind(value)) {
            props.onKindChange(value);
          }
        }}
      />
      <TextInput
        label={t`URL template`}
        description={urlDescription}
        value={url}
        onChange={(event) => {
          props.onUrlChange(event.currentTarget.value);
        }}
      />
      <TextInput
        label={t`Attribution`}
        description={t`Shown under the map and in every export. Required.`}
        value={attribution}
        onChange={(event) => {
          props.onAttributionChange(event.currentTarget.value);
        }}
      />
    </>
  );
}
