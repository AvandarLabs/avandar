import { useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { IconPointer } from "@tabler/icons-react";
import { useState } from "react";
import { AddressSearchField } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchField";
import { PlaceCoordinateField } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/PlaceCoordinateField";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type { ReactNode } from "react";

type Props = { controller: PlaceToolController };

/**
 * Sets a place's location three ways: a map click, typed coordinates, or
 * an address search.
 */
export function PlaceLocationStep({ controller }: Props): ReactNode {
  const { t } = useLingui();
  const [biasBox] = useState(controller.getBiasBox);
  return (
    <Stack gap="sm">
      <Button
        size="xs"
        variant="default"
        leftSection={<IconPointer size={14} />}
        onClick={controller.armMapPick}
      >
        {t`Click the map`}
      </Button>
      <PlaceCoordinateField onPlacePicked={controller.state.onPlacePicked} />
      <AddressSearchField
        biasBox={biasBox}
        onPick={(candidate) => {
          controller.state.onSearchResultPicked({
            coordinate: {
              latitude: candidate.latitude,
              longitude: candidate.longitude,
            },
            address: candidate.label,
          });
        }}
      />
    </Stack>
  );
}
