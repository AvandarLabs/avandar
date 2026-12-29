import { ActionIcon } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Checkbox, TagsInput } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import type { CodePairRowProps } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairRow.types";
import type { ReactNode } from "react";

type Props = Pick<
  CodePairRowProps,
  "pair" | "canEdit" | "onChange" | "onRemove"
> & {
  rowNumber: number;
  valueName: string;
};

/** The other spellings, missing switch, and remove button of a value. */
export function CodePairOptions({
  pair,
  canEdit,
  onChange,
  onRemove,
  rowNumber,
  valueName,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <>
      <TagsInput
        aria-label={t`Other spellings of value ${rowNumber}`}
        placeholder={t`Also accept`}
        value={pair.acceptedSpellings}
        disabled={!canEdit}
        onChange={(acceptedSpellings) => {
          onChange({ ...pair, acceptedSpellings });
        }}
      />
      <Checkbox
        label={t`Missing`}
        checked={pair.isMissing}
        disabled={!canEdit}
        onChange={(event) => {
          onChange({ ...pair, isMissing: event.currentTarget.checked });
        }}
      />
      {canEdit ? (
        <ActionIcon
          variant="subtle"
          color="neutral"
          tooltip={t`Remove ${valueName}`}
          aria-label={t`Remove ${valueName}`}
          onClick={onRemove}
        >
          <IconTrash size={14} aria-hidden />
        </ActionIcon>
      ) : null}
    </>
  );
}
