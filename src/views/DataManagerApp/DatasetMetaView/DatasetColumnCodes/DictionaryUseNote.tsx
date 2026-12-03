import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import css from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/DatasetDictionariesRailGroup.module.css";
import { LinkedDatasetNote } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/LinkedDatasetNote";
import { PinnedNote } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/PinnedNote";
import type { DictionaryUseNote as DictionaryUseNoteT } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/describeDictionaryUses/describeDictionaryUses";
import type { ReactNode } from "react";

type Props = {
  note: DictionaryUseNoteT;
  /** Shown under a pinned version that is behind, such as Re-apply. */
  action?: ReactNode;
};

/**
 * One line under a dictionary in a dataset's rail, saying one way the
 * dictionary reaches the dataset.
 */
export function DictionaryUseNote({
  note,
  action,
}: Readonly<Props>): ReactNode {
  return (
    <Text component="dd" size="xs" c="dimmed" className={css.dictionaryNote}>
      {note.kind === "reference" ? (
        <Trans>Attached as reference · data unchanged</Trans>
      ) : null}
      {note.kind === "converted_live" ? (
        <Trans>Converted as it loads · follows the dictionary</Trans>
      ) : null}
      {note.kind === "converted_pinned" ? (
        <PinnedNote
          appliedVersion={note.appliedVersion}
          currentVersion={note.currentVersion}
          canReapply={note.canReapply}
          action={action}
        />
      ) : null}
      {note.kind === "linked" ? (
        <LinkedDatasetNote
          datasetId={note.datasetId}
          datasetName={note.datasetName}
        />
      ) : null}
    </Text>
  );
}
