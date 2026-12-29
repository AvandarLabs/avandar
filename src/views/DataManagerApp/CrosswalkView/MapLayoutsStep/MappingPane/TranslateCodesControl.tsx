import { useLingui } from "@lingui/react/macro";
import { Select, Stack } from "@mantine/core";
import { TranslateHoldsControl } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/TranslateHoldsControl";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch";
import type { ReactNode } from "react";

/** The list Select's value for "Don't translate". */
const NO_TRANSLATION = "";

/** What translating a column's codes changes in its fill. */
export type TranslationChange = {
  codeListId: DataDictionaryCodeList.Id | undefined;
  holdsLabels: boolean;
};

type Props = TranslationChange & {
  /** The entry that governs the column, or undefined when it is gone. */
  entry: DictionaryMatch.Entry | undefined;
  onChange: (change: TranslationChange) => void;
};

function _hasMissingCodeList({
  codeLists,
  codeListId,
}: Readonly<{
  codeLists: DictionaryMatch.Entry["codeLists"];
  codeListId: DataDictionaryCodeList.Id | undefined;
}>): boolean {
  return (
    codeListId !== undefined &&
    !codeLists.some((codeList) => {
      return codeList.id === codeListId;
    })
  );
}

/**
 * For a governed column: which of the entry's code lists this dataset's
 * values are written in, and whether they are its codes or its labels. The
 * combined dataset reconciles them to the entry's primary list. A list
 * that was deleted is called out until another is chosen.
 */
export function TranslateCodesControl(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const codeLists = props.entry?.codeLists ?? [];
  const { codeListId } = props;
  const isMissing = _hasMissingCodeList({ codeLists, codeListId });
  return (
    <Stack gap="xs">
      <Select
        size="xs"
        label={t`Translate values with`}
        allowDeselect={false}
        value={isMissing ? null : (codeListId ?? NO_TRANSLATION)}
        error={
          isMissing
            ? t`The code list this used was deleted. Choose another.`
            : undefined
        }
        data={[
          { value: NO_TRANSLATION, label: t`Don't translate` },
          ...codeLists.map((codeList) => {
            return { value: codeList.id, label: codeList.name };
          }),
        ]}
        onChange={(value) => {
          const chosen = codeLists.find((codeList) => {
            return codeList.id === value;
          });
          props.onChange({
            codeListId: chosen?.id,
            holdsLabels: chosen ? props.holdsLabels : false,
          });
        }}
      />
      {codeListId && !isMissing ? (
        <TranslateHoldsControl
          codeListId={codeListId}
          holdsLabels={props.holdsLabels}
          onChange={props.onChange}
        />
      ) : null}
    </Stack>
  );
}
