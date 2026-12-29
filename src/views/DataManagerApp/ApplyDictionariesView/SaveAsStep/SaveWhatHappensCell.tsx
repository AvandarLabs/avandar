import { Trans } from "@lingui/react/macro";
import { Group } from "@mantine/core";
import { IconTag } from "@tabler/icons-react";
import { SaveConversionCell } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/SaveConversionCell";
import type { ColumnPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { WhatHappens } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/saveRequest";
import type { ReactNode } from "react";

type Props = {
  happens: WhatHappens;
  pick: ColumnPick | undefined;
  columnName: string;
  datasetName: string;
  isLinkedTarget: boolean;
};

/** Renders the What happens cell for one column in the save summary table. */
export function SaveWhatHappensCell(props: Readonly<Props>): ReactNode {
  const { happens } = props;
  switch (happens.kind) {
    case "decode":
    case "encode":
      return props.pick ? (
        <SaveConversionCell {...props} happens={happens} pick={props.pick} />
      ) : null;
    case "reference":
      return (
        <Group gap={6} wrap="nowrap">
          <IconTag size={14} aria-hidden />
          <Trans>Attached as reference, values unchanged</Trans>
        </Group>
      );
    case "restored":
      return <Trans>Back to the original values</Trans>;
    case "described":
      return <Trans>Description added</Trans>;
    case "removed":
      return happens.restoresValues ? (
        <Trans>Removed, back to the original values</Trans>
      ) : (
        <Trans>Removed</Trans>
      );
  }
}
