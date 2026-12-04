import { Skeleton, Stack } from "@mantine/core";
import type { ReactNode } from "react";

/** Placeholder rows shown while the first page of catalog listings loads. */
export function DataCatalogLoadingSkeleton(): ReactNode {
  return (
    <Stack gap="md" p="md" aria-busy>
      {Array.from({ length: 8 }, (_, index) => {
        return (
          <Stack key={index} gap={6}>
            <Skeleton h={12} w="70%" />
            <Skeleton h={10} w="45%" />
          </Stack>
        );
      })}
    </Stack>
  );
}
