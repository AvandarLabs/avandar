import { useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { IconPointer } from "@tabler/icons-react";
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
  const { t, i18n } = useLingui();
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
        key={`${controller.searchScopeKey}:${i18n.locale}`}
        getBiasBox={controller.getBiasBox}
        previewAddress={controller.previewAddress}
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
