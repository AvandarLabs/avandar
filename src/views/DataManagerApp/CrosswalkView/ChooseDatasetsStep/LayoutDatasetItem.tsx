import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Text } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import css from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/ChooseDatasetsStep.module.css";
import type { ReactNode } from "react";

type Props = {
  datasetName: string;
  registerButton: (button: HTMLButtonElement | null) => void;
  onRemove: () => void;
};

/** One dataset of an opened layout, with its Remove button. */
export function LayoutDatasetItem(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { datasetName } = props;
  return (
    <li className={css.layoutDataset}>
      <Text size="sm" truncate>
        {datasetName}
      </Text>
      <ActionIcon
        ref={props.registerButton}
        variant="subtle"
        color="neutral"
        size="sm"
        aria-label={t`Remove ${datasetName}`}
        onClick={props.onRemove}
      >
        <IconTrash size={14} aria-hidden />
      </ActionIcon>
    </li>
  );
}
