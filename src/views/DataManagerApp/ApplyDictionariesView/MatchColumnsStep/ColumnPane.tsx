import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text, Title } from "@mantine/core";
import { avaDataTypeLabel } from "$/copy/avaDataTypeLabel";
import { OtherMatchesNote } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/OtherMatchesNote";
import { PickedEntryDetails } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/PickedEntryDetails";
import type {
  ApplyDictionariesAction,
  ColumnPick,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ConversionCopy } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/useConversionCopy";
import type { ApplyColumnRow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { Dispatch, ReactNode } from "react";

type Props = {
  row: ApplyColumnRow;
  pick: ColumnPick | undefined;
  lookups: ApplyLookups;
  copy: ConversionCopy;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

function useUnpickedMessage(hasMatches: boolean): string {
  const { t } = useLingui();
  return hasMatches
    ? t`Nothing is applied to this column. Pick a match in the table to apply it.`
    : t`No entry in the dictionaries you are using matches this column.`;
}

/**
 * The selected column: its type and values, the entry applied to it, and
 * what that does. Sits beside the pairing table.
 */
export function ColumnPane(props: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const { column, profile } = props.row;
  const typeLabel = avaDataTypeLabel(column.dataType);
  const distinctText = profile ? i18n.number(profile.distinctCount) : undefined;
  const unpickedMessage = useUnpickedMessage(props.row.matches.length > 0);
  return (
    <Stack gap="md">
      <Stack gap={2}>
        <Title order={3} size="h5">
          {column.name}
        </Title>
        <Text size="xs" c="dimmed">
          {distinctText ? (
            <Trans>
              {typeLabel} · {distinctText} different values
            </Trans>
          ) : (
            typeLabel
          )}
        </Text>
      </Stack>
      {props.pick ? (
        <PickedEntryDetails
          row={props.row}
          pick={props.pick}
          lookups={props.lookups}
          copy={props.copy}
          dispatch={props.dispatch}
        />
      ) : (
        <Text size="sm" c="dimmed">
          {unpickedMessage}
        </Text>
      )}
      <OtherMatchesNote
        row={props.row}
        pick={props.pick}
        lookups={props.lookups}
      />
    </Stack>
  );
}
