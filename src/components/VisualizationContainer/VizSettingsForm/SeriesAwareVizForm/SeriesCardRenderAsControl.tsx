import { Trans, useLingui } from "@lingui/react/macro";
import { Box, SegmentedControl, Text } from "@mantine/core";
import type { RenderAs } from "$/models/vizs/series.types";
import type { ReactNode } from "react";

type Props = {
  value: RenderAs | "radar";
  onChange: (nextRenderAs: string) => void;
};

/** Segmented control switching how an XY series renders (bar/line/area). */
export function SeriesCardRenderAsControl({
  value,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const options: ReadonlyArray<{ value: RenderAs; label: string }> = [
    { value: "bar", label: t`Bar` },
    { value: "line", label: t`Line` },
    { value: "area", label: t`Area` },
  ];

  return (
    <Box>
      <Text size="xs" c="dimmed" mb={4}>
        <Trans>Render as</Trans>
      </Text>
      <SegmentedControl
        fullWidth
        size="xs"
        data={[...options]}
        value={value}
        onChange={onChange}
      />
    </Box>
  );
}
