import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Button, Group, Select } from "@mantine/core";
import { useState } from "react";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type { ReactNode } from "react";

type Props = { controller: PlaceToolController };

/** Picks a places dataset that is not on this map yet and adds it. */
export function ExistingPlacesDatasetPicker({
  controller,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [selectedValue, setSelectedValue] = useState<string | null>(null);
  const selectedOption = controller.placesDatasetOptions.find(
    propEq("value", selectedValue),
  );
  return (
    <Group align="flex-end" gap="xs" wrap="nowrap">
      <Select
        size="xs"
        label={t`Places dataset`}
        data={[...controller.placesDatasetOptions]}
        value={selectedValue}
        onChange={setSelectedValue}
      />
      <Button
        size="xs"
        variant="default"
        disabled={!selectedOption}
        onClick={() => {
          if (selectedOption) {
            controller.addPlacesLayer(selectedOption.value);
          }
        }}
      >
        {t`Add to map`}
      </Button>
    </Group>
  );
}
