import { Button, Stack } from "@mantine/core";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { ReactNode } from "react";

type Props = {
  datasets: readonly Dataset.T[] | undefined;
  activeDatasetHeading: DatasetId | undefined;
  onSelectDataset: (datasetId: DatasetId) => void;
};

/** Table of contents sidebar buttons for jumping between dataset groups. */
export function DatasetColumnPickerToc({
  datasets,
  activeDatasetHeading,
  onSelectDataset,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap={0}>
      {datasets?.map((dataset) => {
        const isActive = activeDatasetHeading === dataset.id;
        return (
          <Button
            size="compact-md"
            fw="normal"
            fz="sm"
            key={dataset.id}
            variant={isActive ? "light" : "default"}
            style={{
              border: "none",
              transition: "transform 100ms ease",
              zIndex: isActive ? 1 : 0,
              transform: isActive ? "scale(1.1)" : "scale(1)",
            }}
            onClick={() => {
              onSelectDataset(dataset.id);
            }}
          >
            {dataset.name}
          </Button>
        );
      })}
    </Stack>
  );
}
