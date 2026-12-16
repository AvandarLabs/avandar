import { Trans } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import { CodeListNavItem } from "@/views/DataManagerApp/DataDictionaryView/DictionaryCodeListsTab/CodeListNavItem";
import css from "@/views/DataManagerApp/DataDictionaryView/DictionaryCodeListsTab/DictionaryCodeListsTab.module.css";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { ReactNode } from "react";

type Props = {
  draft: DataDictionary.Draft;
  selectedCodeListId: DataDictionaryCodeList.Id | undefined;
  canEdit: boolean;
  onSelectCodeList: (codeListId: DataDictionaryCodeList.Id) => void;
  onDraftChange: (draft: DataDictionary.Draft) => void;
};

/** Every code list in the dictionary, and the New code list button. */
export function CodeListNav({
  draft,
  selectedCodeListId,
  canEdit,
  onSelectCodeList,
  onDraftChange,
}: Readonly<Props>): ReactNode {
  const onAddCodeList = (): void => {
    const list = DataDictionary.makeNewCodeList(
      draft.codeLists.map((current) => {
        return current.name;
      }),
    );
    onDraftChange({ ...draft, codeLists: [...draft.codeLists, list] });
    onSelectCodeList(list.id);
  };

  return (
    <Stack gap="xs" className={css.dictionaryCodeListsTabList}>
      {draft.codeLists.map((list) => {
        return (
          <CodeListNavItem
            key={list.id}
            draft={draft}
            list={list}
            isSelected={list.id === selectedCodeListId}
            onSelect={onSelectCodeList}
          />
        );
      })}
      {canEdit ? (
        <Button
          variant="subtle"
          size="compact-sm"
          leftSection={<IconPlus size={14} aria-hidden />}
          onClick={onAddCodeList}
        >
          <Trans>New code list</Trans>
        </Button>
      ) : null}
    </Stack>
  );
}
