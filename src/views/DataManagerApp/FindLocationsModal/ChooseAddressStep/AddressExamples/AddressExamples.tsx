import { useLingui } from "@lingui/react/macro";
import { Loader, Stack, Text } from "@mantine/core";
import { useId } from "@mantine/hooks";
import { ExampleList } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/AddressExamples/ExampleList";
import { useAddressExamples } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/AddressExamples/useAddressExamples";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ReactNode } from "react";

type Props = Readonly<{ addressColumnIds: readonly DatasetColumn.Id[] }>;

/** Three addresses as the chosen columns make them, to check the order. */
export function AddressExamples({ addressColumnIds }: Props): JSX.Element {
  const { t } = useLingui();
  const labelId = useId();
  const { examples, isLoading, isError } = useAddressExamples(addressColumnIds);
  const body = ((): ReactNode => {
    if (isLoading) {
      return <Loader size="xs" aria-label={t`Reading examples`} />;
    }
    if (isError) {
      return (
        <Text size="sm" c="danger">
          {t`The examples could not be read. Close this window and try again.`}
        </Text>
      );
    }
    if (addressColumnIds.length === 0) {
      return (
        <Text size="sm" c="dimmed">{t`Choose a column to see examples.`}</Text>
      );
    }
    if (examples.length === 0) {
      return (
        <Text size="sm" c="dimmed">
          {t`The chosen columns hold no addresses. Choose other columns.`}
        </Text>
      );
    }
    return <ExampleList labelId={labelId} examples={examples} />;
  })();
  return (
    <Stack gap={4}>
      <Text id={labelId} size="sm" fw={500}>{t`Example addresses`}</Text>
      {body}
    </Stack>
  );
}
