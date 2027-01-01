import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { ClusterFeatureTableBody } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTableBody";
import { CLUSTER_LEAVES_PAGE_SIZE } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/useClusterLeavesPage/useClusterLeavesPage";
import { PAINT_PROPERTY_NAMES } from "@/views/GisApp/panels/FeatureInspector/FeatureInspector.constants";
import { getHiddenColumnNamesFromLayer } from "@/views/GisApp/panels/FeatureInspector/hiddenColumnHelpers";
import type { PlaceFeatureActionHandlers } from "@/views/GisApp/places/PlaceTool.types";
import type { PointResults } from "@/views/GisApp/useFeatureInspector";
import type { ReactNode } from "react";

type Props = {
  group: PointResults["groups"][number];
  results: PointResults;
  placeActions: PlaceFeatureActionHandlers | undefined;
  seenCategoryNames: ReadonlySet<string>;
};

/**
 * One layer's heading and current page of rows, as `PointResultsTables`
 * stacks them.
 */
export function PointResultsGroup(props: Readonly<Props>): ReactNode {
  const { group, results, placeActions, seenCategoryNames } = props;
  const { layer, features, page } = group;
  const { t } = useLingui();
  const layerName = layer.name;
  const count = features.length;
  const label = t`${layerName} (${count})`;
  const firstRow = (page - 1) * CLUSTER_LEAVES_PAGE_SIZE;
  return (
    <Stack role="group" aria-label={label} gap={0}>
      <Text fw={600} size="sm" px="sm">
        {label}
      </Text>
      <ClusterFeatureTableBody
        layer={layer}
        leaves={features.slice(firstRow, firstRow + CLUSTER_LEAVES_PAGE_SIZE)}
        page={page}
        totalPages={Math.ceil(count / CLUSTER_LEAVES_PAGE_SIZE)}
        onPageChange={(nextPage) => {
          results.onPageChange({ layerId: layer.id, page: nextPage });
        }}
        onRowClick={(feature) => {
          results.onView({ layerId: layer.id, feature });
        }}
        hiddenColumnNames={[
          ...PAINT_PROPERTY_NAMES,
          ...(getHiddenColumnNamesFromLayer({
            layer,
            placeActions,
            seenCategoryNames,
          }) ?? []),
        ]}
      />
    </Stack>
  );
}
