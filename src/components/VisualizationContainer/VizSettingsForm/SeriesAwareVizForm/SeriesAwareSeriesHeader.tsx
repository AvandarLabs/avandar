import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Tooltip } from "@mantine/core";
import { IconInfoCircle, IconPlus } from "@tabler/icons-react";
import css from "@/components/VisualizationContainer/VizSettingsForm/SeriesAwareVizForm/SeriesAwareVizForm.module.css";
import type { ReactNode } from "react";

type Props = {
  isRadar: boolean;
  axisKeyValue: string | undefined;
  isAddDisabled: boolean;
  onAddSeries: () => void;
};

function useSeriesHelpText({
  isRadar,
  axisKeyValue,
}: {
  isRadar: boolean;
  axisKeyValue: string | undefined;
}): string {
  const { t } = useLingui();
  if (isRadar) {
    return axisKeyValue
      ? t`Each series is a numeric column plotted on the radial value. Values are grouped by the category axis ("${axisKeyValue}").`
      : t`Each series is a numeric column plotted on the radial value. Pick the category axis below.`;
  }
  return axisKeyValue
    ? t`Each series is a numeric column plotted on the Y axis. Values are grouped by the X axis ("${axisKeyValue}").`
    : t`Each series is a numeric column plotted on the Y axis. Pick the X axis below.`;
}

/** Header bar with tooltip and Add button for `SeriesAwareSeriesGroup`. */
export function SeriesAwareSeriesHeader({
  isRadar,
  axisKeyValue,
  isAddDisabled,
  onAddSeries,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const helpLabel = useSeriesHelpText({ isRadar, axisKeyValue });

  return (
    <Group justify="space-between">
      <Group gap={6} align="center">
        <Tooltip multiline w={280} label={helpLabel}>
          <IconInfoCircle
            size={14}
            aria-label={t`What is a series?`}
            className={css.helpCursor}
          />
        </Tooltip>
      </Group>
      <Button
        size="xs"
        variant="light"
        leftSection={<IconPlus size={14} />}
        onClick={onAddSeries}
        disabled={isAddDisabled}
      >
        <Trans>Add series</Trans>
      </Button>
    </Group>
  );
}
