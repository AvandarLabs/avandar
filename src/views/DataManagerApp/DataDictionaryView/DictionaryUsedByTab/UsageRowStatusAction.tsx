import { ReapplyButton } from "@/components/dataDictionaries/ReapplyButton/ReapplyButton";
import { OpenCrosswalkLink } from "@/views/DataManagerApp/DataDictionaryView/DictionaryUsedByTab/OpenCrosswalkLink";
import type {
  DictionaryUsage,
  DictionaryUsageRow,
} from "@/views/DataManagerApp/DataDictionaryView/useDictionaryUsage/useDictionaryUsage";
import type { ReactNode } from "react";

type Props = {
  row: DictionaryUsageRow;
  usage: DictionaryUsage;
  /** Whether the user can edit the row's dataset. */
  canEdit: boolean;
  /** Whether the user can edit crosswalks. */
  canEditCrosswalks: boolean;
};

/**
 * What a row that is behind offers inside `UsageRow`: Open crosswalk on a
 * crosswalk's combined dataset, for crosswalk editors, and Re-apply on any
 * other dataset the user can edit.
 */
export function UsageRowStatusAction({
  row,
  usage,
  canEdit,
  canEditCrosswalks,
}: Readonly<Props>): ReactNode {
  if (!row.isBehind) {
    return null;
  }
  if (row.crosswalk) {
    return canEditCrosswalks ? (
      <OpenCrosswalkLink crosswalk={row.crosswalk} />
    ) : null;
  }
  return canEdit ? (
    <ReapplyButton
      dataset={{
        id: row.datasetId,
        name: row.datasetName,
        sourceType: row.sourceType,
      }}
      dictionaryId={usage.dictionaryId}
      dictionaryName={usage.dictionaryName}
    />
  ) : null;
}
