import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Card, Group, Stack } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { SeriesLabelColorRow } from "@/components/VisualizationContainer/VizSettingsForm/SeriesLabelColorRow";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  label: string | undefined;
  color: string | undefined;
  columnsClassName: string | undefined;
  inputClassName: string | undefined;
  onLabelChange: (nextLabel: string | undefined) => void;
  onColorChange: (nextColor: string | undefined) => void;
  onRemove: () => void;
};

/** Card shell with remove button and label/color row for series cards. */
export function NumericSeriesCardShell(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <Card withBorder shadow="none" padding="sm">
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Stack gap="xs" className={props.columnsClassName}>
            {props.children}
          </Stack>
          <ActionIcon
            aria-label={t`Remove series`}
            variant="subtle"
            color="red"
            onClick={props.onRemove}
            mt="lg"
          >
            <IconTrash size={16} />
          </ActionIcon>
        </Group>
        <SeriesLabelColorRow
          label={props.label}
          color={props.color}
          inputClassName={props.inputClassName}
          onLabelChange={props.onLabelChange}
          onColorChange={props.onColorChange}
        />
      </Stack>
    </Card>
  );
}
