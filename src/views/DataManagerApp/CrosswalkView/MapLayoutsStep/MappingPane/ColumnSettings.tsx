import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Select, Stack, TextInput, Tooltip } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { ColumnTypeSelect } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ColumnTypeSelect";
import { getColumnNameProblem } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/getColumnNameProblem/getColumnNameProblem";
import { useColumnNameError } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useColumnNameError";
import { useDictionaryNames } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useDictionaryNames";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type {
  CrosswalkAction,
  CrosswalkContext,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { ComboboxData } from "@mantine/core";
import type { Dispatch, ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  column: CrosswalkDraft.Column;
  context: CrosswalkContext;
  dispatch: Dispatch<CrosswalkAction>;
};

/** The entry Select's value for "No code list". */
const NO_ENTRY = "";

/** Renames the column when the field is left, if the name is usable. */
function ColumnNameInput({
  draft,
  column,
  context,
  dispatch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const toError = useColumnNameError();
  const [name, setName] = useState(column.name);
  const problem = getColumnNameProblem({
    name,
    draft,
    exceptColumnId: column.id,
  });
  const commit = (): void => {
    if (problem === undefined && name.trim() !== column.name) {
      dispatch({
        type: "column_changed",
        columnId: column.id,
        changes: { name: name.trim() },
        context,
      });
    }
  };
  return (
    <TextInput
      size="xs"
      label={t`Name`}
      value={name}
      error={toError(problem, name)}
      onChange={(event) => {
        setName(event.currentTarget.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          commit();
        }
      }}
    />
  );
}

/**
 * The entry Select's options: "No code list", then every entry with a code
 * list, grouped by dictionary in the user's dictionary order. The entry
 * that governs the column now is always listed, so the Select never shows
 * blank: even when it has no code list, or is no longer in the catalog.
 */
function useEntryOptions(
  context: CrosswalkContext,
  currentEntryId: DataDictionaryEntry.Id | undefined,
): ComboboxData {
  const { t } = useLingui();
  const dictionaryNames = useDictionaryNames();
  const entries = [...context.entriesById.values()]
    .filter((entry) => {
      return entry.codeLists.length > 0 || entry.entryId === currentEntryId;
    })
    .sort((entryA, entryB) => {
      return (
        entryA.dictionaryRank - entryB.dictionaryRank ||
        entryA.position - entryB.position
      );
    });
  const dictionaryIds = [
    ...new Set(
      entries.map((entry) => {
        return entry.dictionaryId;
      }),
    ),
  ];
  const groups = dictionaryIds.map((dictionaryId) => {
    return {
      group: dictionaryNames.get(dictionaryId) ?? "",
      items: entries
        .filter((entry) => {
          return entry.dictionaryId === dictionaryId;
        })
        .map((entry) => {
          return { value: entry.entryId, label: entry.entryName };
        }),
    };
  });
  const isCurrentMissing =
    currentEntryId !== undefined && !context.entriesById.has(currentEntryId);
  return [
    { value: NO_ENTRY, label: t`No code list` },
    ...groups,
    ...(isCurrentMissing
      ? [{ value: currentEntryId, label: t`Entry no longer available` }]
      : []),
  ];
}

function EntrySelect({
  column,
  context,
  dispatch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const options = useEntryOptions(context, column.entryId);
  return (
    <Select
      size="xs"
      label={t`Dictionary entry`}
      searchable
      allowDeselect={false}
      value={column.entryId ?? NO_ENTRY}
      data={options}
      onChange={(value) => {
        const entryId = value ? (value as DataDictionaryEntry.Id) : null;
        if (entryId !== (column.entryId ?? null)) {
          dispatch({
            type: "column_changed",
            columnId: column.id,
            changes: { entryId },
            context,
          });
        }
      }}
    />
  );
}

/**
 * Remove column. Unavailable for the only column, and while a layout the
 * user can't open may fill this one, with a tooltip saying why.
 */
function RemoveColumnButton({
  draft,
  column,
  dispatch,
}: Readonly<Pick<Props, "draft" | "column" | "dispatch">>): ReactNode {
  const { t } = useLingui();
  const columnName = column.name;
  const isFilledByHiddenLayouts = draft.hiddenLayoutCount > 0;
  return (
    <Tooltip
      label={t`Some layouts hold only datasets you can't open and may fill this column, so it can't be removed.`}
      disabled={!isFilledByHiddenLayouts}
    >
      <Button
        variant="subtle"
        color="danger"
        size="compact-xs"
        justify="flex-start"
        leftSection={<IconTrash size={14} aria-hidden />}
        disabled={draft.columns.length <= 1}
        // `data-disabled` rather than `disabled`, so the tooltip still
        // explains why on hover and focus.
        data-disabled={isFilledByHiddenLayouts || undefined}
        aria-disabled={isFilledByHiddenLayouts || undefined}
        aria-label={t`Remove column ${columnName}`}
        onClick={(event) => {
          if (isFilledByHiddenLayouts) {
            event.preventDefault();
            return;
          }
          dispatch({ type: "column_removed", columnId: column.id });
        }}
      >
        <Trans>Remove column</Trans>
      </Button>
    </Tooltip>
  );
}

/**
 * The selected column of the combined dataset itself: its name, the type
 * of an ungoverned column (a governed column's type follows its code list
 * and Labels or Codes), the dictionary entry that governs it, and Remove
 * column, unless it is the only column or a hidden layout may fill it.
 */
export function ColumnSettings(props: Readonly<Props>): ReactNode {
  const { draft, column, context, dispatch } = props;
  return (
    <Stack gap="sm">
      <ColumnNameInput {...props} />
      {column.entryId ? null : (
        <ColumnTypeSelect
          value={column.dataType}
          onChange={(dataType) => {
            dispatch({
              type: "column_changed",
              columnId: column.id,
              changes: { dataType },
              context,
            });
          }}
        />
      )}
      <EntrySelect {...props} />
      <RemoveColumnButton draft={draft} column={column} dispatch={dispatch} />
    </Stack>
  );
}
