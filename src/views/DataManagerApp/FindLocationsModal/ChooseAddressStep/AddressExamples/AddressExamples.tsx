import { useLingui } from "@lingui/react/macro";
import { List, Loader, Stack, Text } from "@mantine/core";
import { useId } from "@mantine/hooks";
import { useAddressExamples } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/AddressExamples/useAddressExamples";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ReactNode } from "react";

type Props = Readonly<{ addressColumnIds: readonly DatasetColumn.Id[] }>;

function ExampleList(props: {
  labelId: string;
  examples: readonly string[];
}): JSX.Element {
  return (
    <List aria-labelledby={props.labelId} size="sm" spacing={2}>
      {props.examples.map((example, index) => {
        return <List.Item key={`${index}:${example}`}>{example}</List.Item>;
      })}
    </List>
  );
}

/** Three addresses as the chosen columns make them, so the order can be checked. */
export function AddressExamples({ addressColumnIds }: Props): JSX.Element {
  const { t } = useLingui();
  const labelId = useId();
  const { examples, isLoading, isError } = useAddressExamples(addressColumnIds);
  let body: ReactNode = <ExampleList labelId={labelId} examples={examples} />;
  if (isLoading) {
    body = <Loader size="xs" aria-label={t`Reading examples`} />;
  } else if (isError) {
    body = (
      <Text
        size="sm"
        c="danger"
      >{t`The examples could not be read. Close this window and try again.`}</Text>
    );
  } else if (addressColumnIds.length === 0) {
    body = (
      <Text size="sm" c="dimmed">{t`Choose a column to see examples.`}</Text>
    );
  } else if (examples.length === 0) {
    body = (
      <Text size="sm" c="dimmed">
        {t`The chosen columns hold no addresses. Choose other columns.`}
      </Text>
    );
  }
  return (
    <Stack gap={4}>
      <Text
        id={labelId}
        size="sm"
        fw={500}
      >{t`Examples from the first rows`}</Text>
      {body}
    </Stack>
  );
}
