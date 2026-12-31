import { useLingui } from "@lingui/react/macro";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { VizTypeSelect } from "@/components/VisualizationContainer/VizSettingsForm/VizTypeSelect/VizTypeSelect";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { bindChartColumns } from "./bindChartColumns/bindChartColumns";
import type { ReactNode } from "react";

/** Lists the additional chart types in ChartDrawingSettings. */
export function MoreChartTypesSelect({
  bound,
  writeConfig,
}: Readonly<{
  bound: ReturnType<typeof bindChartColumns>;
  writeConfig: (config: AvaVizConfig.T, pickedDrawing?: boolean) => void;
}>): ReactNode {
  const { t } = useLingui();
  return (
    <VizTypeSelect
      vizConfig={bound.vizConfig}
      columns={bound.columns}
      builtInTypes={["scatter", "funnel", "radar", "bubble"]}
      label={t`More chart types`}
      onChange={(target) => {
        writeConfig(
          typeof target === "string"
            ? AvaVizConfigs.convertVizConfig(bound.vizConfig, target)
            : target,
          true,
        );
      }}
    />
  );
}
