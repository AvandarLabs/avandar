import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import type { ColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { WhatHappens } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/saveRequest";
import type { ReactNode } from "react";

type Props = {
  happens: Extract<WhatHappens, { kind: "decode" | "encode" }>;
  pick: ColumnPick;
  columnName: string;
  datasetName: string;
  isLinkedTarget: boolean;
};

function useConversionText({
  happens,
  isLinkedTarget,
}: {
  happens: Extract<WhatHappens, { kind: "decode" | "encode" }>;
  isLinkedTarget: boolean;
}): string {
  const { t } = useLingui();
  if (happens.kind === "decode") {
    return isLinkedTarget
      ? t`Source values become target values in the linked dataset`
      : t`Source values become target values`;
  }
  return isLinkedTarget
    ? t`Target values become source values in the linked dataset`
    : t`Target values become source values`;
}

/** Describes how a converted column's values change in the save summary. */
export function SaveConversionCell(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const text = useConversionText({
    happens: props.happens,
    isLinkedTarget: props.isLinkedTarget,
  });
  const originalName = `${props.columnName}_original`;
  const datasetName = props.datasetName;
  return (
    <Stack gap={2}>
      <Text size="sm">{text}</Text>
      {props.pick.keepsOriginal ? (
        <Text
          size="xs"
          c="dimmed"
        >{t`Keeps the original values in ${originalName}`}</Text>
      ) : null}
      {props.isLinkedTarget && props.happens.restoresSource ? (
        <Text
          size="xs"
          c="dimmed"
        >{t`Back to the original values in ${datasetName}`}</Text>
      ) : null}
    </Stack>
  );
}
