import { Trans } from "@lingui/react/macro";
import { IconBook } from "@tabler/icons-react";
import { ReapplyButton } from "@/components/dataDictionaries/ReapplyButton/ReapplyButton";
import { AppViewRail } from "@/components/layouts/AppView/AppViewRail/AppViewRail";
import { useCanEditDataset } from "@/hooks/datasets/useCanEditDataset/useCanEditDataset";
import css from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/DatasetDictionariesRailGroup.module.css";
import { describeDictionaryUses } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/describeDictionaryUses/describeDictionaryUses";
import { DictionaryName } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/DictionaryName";
import { DictionaryUseNote } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/DictionaryUseNote";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LinkedDataset } from "@/hooks/datasets/useLinkedDatasets/useLinkedDatasets";
import type { ReactNode } from "react";

type Props = {
  /** The dataset the rail describes. */
  dataset: Pick<Dataset.T, "id" | "name" | "sourceType">;
  columnCodes: ReadonlyMap<string, ColumnCodes.T>;
  /** The linked datasets that read this dataset. */
  linkedDatasets: readonly LinkedDataset[];
};

/**
 * The rail group naming each dictionary that reaches a dataset, one row
 * each, with every way it is applied underneath: attached as reference,
 * converted in place or as it loads, and each linked dataset that reads
 * this one. A version that is behind gets Re-apply, the rail's one
 * action, for someone who can edit the dataset. Nothing renders while no
 * dictionary is attached.
 */
export function DatasetDictionariesRailGroup({
  dataset,
  columnCodes,
  linkedDatasets,
}: Readonly<Props>): ReactNode {
  const uses = describeDictionaryUses(columnCodes, linkedDatasets);
  const { canEdit } = useCanEditDataset(dataset.id);
  if (uses.length === 0) {
    return null;
  }
  return (
    <AppViewRail.Group title={<Trans>Dictionaries</Trans>}>
      {uses.map((use) => {
        return (
          <div key={use.dictionaryId} className={css.dictionaryRow}>
            <dt className={css.dictionaryName}>
              <IconBook size={16} stroke={1.5} aria-hidden />
              <DictionaryName use={use} />
            </dt>
            {use.notes.map((note) => {
              const key = note.kind === "linked" ? note.datasetId : note.kind;
              return (
                <DictionaryUseNote
                  key={key}
                  note={note}
                  action={
                    canEdit && use.dictionaryId !== "" ? (
                      <ReapplyButton
                        dataset={dataset}
                        dictionaryId={use.dictionaryId as DataDictionary.Id}
                        dictionaryName={use.dictionaryName}
                      />
                    ) : undefined
                  }
                />
              );
            })}
          </div>
        );
      })}
    </AppViewRail.Group>
  );
}
