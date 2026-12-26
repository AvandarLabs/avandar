import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { getPublishBlockerMessages } from "./publishPlanMessageHelpers";
import type { PublishBlocker } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { ReactNode } from "react";

type Props = {
  blocker: Extract<PublishBlocker, { kind: "map_shows_held_back_data" }>;
};

/** Names the map, its dataset and what the author can change. */
export function MapShowsHeldBackDataMessage({
  blocker,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const [reason, action] = getPublishBlockerMessages(blocker, i18n);
  return (
    <Stack gap={4}>
      <div>{reason}</div>
      <div>{action}</div>
    </Stack>
  );
}
