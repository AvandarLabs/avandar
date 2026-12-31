import { Trans, useLingui } from "@lingui/react/macro";
import { Input, SimpleGrid, Stack } from "@mantine/core";
import {
  IconChartArea,
  IconChartBar,
  IconChartLine,
  IconChartPie,
  IconTable,
} from "@tabler/icons-react";
import { useState } from "react";
import { ChartDrawingTiles } from "./ChartDrawingTiles";
import { MoreChartTypesButton } from "./MoreChartTypesButton";
import { MoreChartTypesSelect } from "./MoreChartTypesSelect";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { bindChartColumns } from "./bindChartColumns/bindChartColumns";
import type { ReactNode } from "react";

type ChartDrawingProps = Readonly<{
  bound: ReturnType<typeof bindChartColumns>;
  writeConfig: (config: AvaVizConfig.T, pickedDrawing?: boolean) => void;
}>;

/** Chooses a built-in chart type in ChartGadgetSettings. */
export function ChartDrawingSettings({
  bound,
  writeConfig,
}: ChartDrawingProps): ReactNode {
  const { t } = useLingui();
  const [more, setMore] = useState(false);
  const tiles = [
    { type: "bar", label: t`Bars`, icon: IconChartBar },
    { type: "line", label: t`Line`, icon: IconChartLine },
    { type: "area", label: t`Area`, icon: IconChartArea },
    { type: "pie", label: t`Pie`, icon: IconChartPie },
    { type: "table", label: t`Table`, icon: IconTable },
  ] as const;
  return (
    <Stack role="group" aria-label={t`Draw as`} gap={2}>
      <Input.Label>
        <Trans>Draw as</Trans>
      </Input.Label>
      <SimpleGrid cols={3} spacing="xs">
        <ChartDrawingTiles
          tiles={tiles}
          vizConfig={bound.vizConfig}
          writeConfig={writeConfig}
        />
        <MoreChartTypesButton
          more={more}
          selected={
            !tiles.some((tile) => {
              return tile.type === bound.vizConfig.vizType;
            })
          }
          setMore={setMore}
        />
      </SimpleGrid>
      {more ? <MoreChartTypesSelect {...{ bound, writeConfig }} /> : null}
    </Stack>
  );
}
