import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Stack, Switch } from "@mantine/core";
import type { AvaPieChartVizConfig } from "$/models/vizs/AvaPieChartVizConfig/AvaPieChartVizConfig.types";
import type { ReactNode } from "react";

type Props = {
  config: AvaPieChartVizConfig;
  onConfigChange: (newConfig: AvaPieChartVizConfig) => void;
};

/** Chart-level toggles for donut style and slice labels in `PieChartForm`. */
export function PieChartSettingsFields({
  config,
  onConfigChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const labelsTypeOptions = [
    { label: t`Value`, value: "value" },
    { label: t`Percent`, value: "percent" },
  ];

  return (
    <Stack gap="xs">
      <Switch
        label={t`Donut style`}
        checked={config.isDonut}
        onChange={(event) => {
          onConfigChange({ ...config, isDonut: event.currentTarget.checked });
        }}
      />
      <Switch
        label={t`Show labels`}
        checked={config.withLabels}
        onChange={(event) => {
          onConfigChange({
            ...config,
            withLabels: event.currentTarget.checked,
          });
        }}
      />
      {config.withLabels ? (
        <Select
          allowDeselect={false}
          data={labelsTypeOptions}
          label={t`Label type`}
          value={config.labelsType}
          onChange={(value) => {
            if (value === "value" || value === "percent") {
              onConfigChange({ ...config, labelsType: value });
            }
          }}
        />
      ) : null}
    </Stack>
  );
}
