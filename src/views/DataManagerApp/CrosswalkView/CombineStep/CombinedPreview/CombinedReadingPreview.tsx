import { plural } from "@lingui/core/macro";
import { Center, Loader, Stack, Text } from "@mantine/core";
import { CombinedReadingAnnouncement } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombinedPreview/CombinedReadingAnnouncement";
import { CombiningProgress } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombiningProgress/CombiningProgress";
import type { CombiningProgressCount } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombiningProgress/useCombiningProgress";
import type { ReactNode } from "react";

type Props = {
  datasetCount: number;
  progress: CombiningProgressCount;
};

/** Progress state shown while reading datasets for the combined preview. */
export function CombinedReadingPreview({
  datasetCount,
  progress,
}: Readonly<Props>): ReactNode {
  const message = plural(datasetCount, {
    one: "Reading # dataset on this device. The first time can take a few minutes.",
    other:
      "Reading # datasets on this device. The first time can take a few minutes.",
  });
  return (
    <Center py="lg">
      <CombinedReadingAnnouncement progress={progress} />
      <Stack align="center" gap="sm" w="100%">
        <Loader size="sm" />
        <CombiningProgress
          readCount={progress.readCount}
          totalCount={progress.totalCount}
        />
        <Text size="sm" c="dimmed">
          {message}
        </Text>
      </Stack>
    </Center>
  );
}
