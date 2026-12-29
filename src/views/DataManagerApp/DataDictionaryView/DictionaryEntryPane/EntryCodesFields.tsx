import { propEq } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack } from "@mantine/core";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import { CodeListValuesTable } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntryPane/CodeListValuesTable";
import { OtherCodeListsSelect } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntryPane/OtherCodeListsSelect";
import { PrimaryCodeListSelect } from "@/views/DataManagerApp/DataDictionaryView/DictionaryEntryPane/PrimaryCodeListSelect";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { ReactNode } from "react";

type Props = {
  draft: DataDictionary.Draft;
  entry: DataDictionary.EntryDraft;
  issues: readonly DataDictionary.DraftIssue[];
  canEdit: boolean;
  onDraftChange: (draft: DataDictionary.Draft) => void;
  onOpenCodeList: (codeListId: DataDictionaryCodeList.Id) => void;
};

/**
 * The code list a categorical or ordered entry uses, a read-only preview of
 * its values, and the other code lists the entry also recognizes.
 */
export function EntryCodesFields(props: Readonly<Props>): ReactNode {
  const { draft, entry, canEdit, onDraftChange, onOpenCodeList } = props;
  const primaryId = DataDictionary.getPrimaryCodeListId(entry);
  const primaryList = draft.codeLists.find(propEq("id", primaryId));
  const listName = primaryList?.name;

  return (
    <Stack gap="xs">
      <PrimaryCodeListSelect {...props} />
      {primaryList ? (
        <>
          <CodeListValuesTable codeList={primaryList} />
          <Group>
            <Button
              variant="subtle"
              size="compact-sm"
              onClick={() => {
                onOpenCodeList(primaryList.id);
              }}
            >
              <Trans>Edit {listName}</Trans>
            </Button>
          </Group>
          <OtherCodeListsSelect
            draft={draft}
            entry={entry}
            canEdit={canEdit}
            onDraftChange={onDraftChange}
          />
        </>
      ) : null}
    </Stack>
  );
}
