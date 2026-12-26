import { useLingui } from "@lingui/react/macro";
import { Button, Stack, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { ExistingPlacesDatasetPicker } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/ExistingPlacesDatasetPicker";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type { ReactNode } from "react";

type Props = { controller: PlaceToolController };

/** Chooses the places dataset this map saves to, or creates one. */
export function PlaceDatasetStep({ controller }: Props): ReactNode {
  const { t } = useLingui();
  const [datasetName, setDatasetName] = useState(() => {
    return t`Exposure sites`;
  });
  return (
    <Stack gap="sm">
      <Text size="xs">
        {t`Places are saved in a dataset, so any map, chart, or query can use them.`}
      </Text>
      {controller.placesDatasetOptions.length > 0 ? (
        <ExistingPlacesDatasetPicker controller={controller} />
      ) : null}
      <Stack gap="xs" align="flex-start">
        <TextInput
          size="xs"
          w="100%"
          label={t`New places dataset name`}
          value={datasetName}
          onChange={(event) => {
            setDatasetName(event.currentTarget.value);
          }}
        />
        <Button
          size="xs"
          loading={controller.isSaving}
          disabled={datasetName.trim() === ""}
          onClick={() => {
            controller.createPlacesDataset(datasetName.trim());
          }}
        >
          {t`Create places dataset`}
        </Button>
      </Stack>
    </Stack>
  );
}
