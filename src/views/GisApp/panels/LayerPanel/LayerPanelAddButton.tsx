import { useLingui } from "@lingui/react/macro";
import { ActionIcon } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import css from "@/views/GisApp/panels/LayerPanel/LayerPanel.module.css";
import { LayerSourcePicker } from "@/views/GisApp/panels/LayerPanel/LayerSourcePicker/LayerSourcePicker";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { ReactNode } from "react";

type Props = {
  onAddLayerFromSource: (dataSource: QueryDataSource.T) => void;
};

/** Header action icon that opens the source picker to add a layer. */
export function LayerPanelAddButton({
  onAddLayerFromSource,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <LayerSourcePicker onSourceSelected={onAddLayerFromSource}>
      {(pickerProps) => {
        return (
          <ActionIcon
            {...pickerProps}
            className={css.layerPanelHeaderAction}
            variant="subtle"
            color="neutral"
            aria-label={t`Add layer`}
          >
            <IconPlus size={16} stroke={1.8} />
          </ActionIcon>
        );
      }}
    </LayerSourcePicker>
  );
}
