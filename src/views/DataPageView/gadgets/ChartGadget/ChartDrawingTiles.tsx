import { Text, UnstyledButton } from "@mantine/core";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import css from "../GadgetSetup/GadgetSetup.module.css";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { Icon } from "@tabler/icons-react";
import type { ReactNode } from "react";

type ChartDrawingTilesProps = Readonly<{
  tiles: ReadonlyArray<{
    type: "bar" | "line" | "area" | "pie" | "table";
    label: string;
    icon: Icon;
  }>;
  vizConfig: AvaVizConfig.T;
  writeConfig: (config: AvaVizConfig.T, pickedDrawing?: boolean) => void;
}>;

/** Offers the common chart types in ChartDrawingSettings. */
export function ChartDrawingTiles({
  tiles,
  vizConfig,
  writeConfig,
}: ChartDrawingTilesProps): ReactNode {
  return (
    <>
      {tiles.map(({ type, label, icon: Icon }) => {
        return (
          <UnstyledButton
            className={css.tile}
            key={type}
            aria-pressed={vizConfig.vizType === type}
            onClick={() => {
              return writeConfig(
                AvaVizConfigs.convertVizConfig(vizConfig, type),
                true,
              );
            }}
          >
            <Icon size={18} aria-hidden="true" />
            <Text size="xs">{label}</Text>
          </UnstyledButton>
        );
      })}
    </>
  );
}
