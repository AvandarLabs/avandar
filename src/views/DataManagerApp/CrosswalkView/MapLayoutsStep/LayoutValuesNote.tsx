import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Loader, Text } from "@mantine/core";
import type { LayoutValues } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useLayoutValues/useLayoutValues";
import type { ReactNode } from "react";

type Props = {
  status: LayoutValues["status"];
  datasetName: string;
};

/** Status note shown while reading a layout's values or if reading failed. */
export function LayoutValuesNote(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { datasetName } = props;
  if (props.status === "reading") {
    return (
      <Group gap="xs" role="status">
        <Loader size="xs" />
        <Text size="sm" c="dimmed">
          <Trans>Reading the values of {datasetName} on this device</Trans>
        </Text>
      </Group>
    );
  }
  if (props.status === "failed") {
    return (
      <Callout
        color="warning"
        titleOrder={3}
        titleSize="sm"
        messageSize="sm"
        title={t`The values could not be read`}
        message={t`Matches use column names and types only. You can still map ${datasetName}.`}
      />
    );
  }
  return null;
}
