import { Stack } from "@mantine/core";
import type { PlaceFeatureActionHandlers } from "@/views/GisApp/places/PlaceTool.types";
import type { PointResults } from "@/views/GisApp/useFeatureInspector";
import type { ReactNode } from "react";
import { PointResultsGroup } from "@/views/GisApp/panels/FeatureInspector/PointResultsTables/PointResultsGroup";

type Props = {
  results: PointResults;
  placeActions: PlaceFeatureActionHandlers | undefined;
  seenCategoryNames: ReadonlySet<string>;
};

/**
 * The tables `FeatureInspector` shows when several points share a click: one
 * per layer, each with its own columns and pages. The rows are already in
 * memory, so nothing is fetched.
 */
export function PointResultsTables(props: Readonly<Props>): ReactNode {
  return (
    <Stack gap="md">
      {props.results.groups.map((group) => {
        return (
          <PointResultsGroup key={group.layer.id} {...props} group={group} />
        );
      })}
    </Stack>
  );
}
