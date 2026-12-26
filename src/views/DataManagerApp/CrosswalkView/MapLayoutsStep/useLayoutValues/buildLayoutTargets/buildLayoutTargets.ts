import { CrosswalkMatch } from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatch";
import { toColumnNameKey } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useLayoutValues/toColumnNameKey";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";

/**
 * What a layout's columns are matched against: for each column of the
 * combined dataset, the reference dataset's profile of the column with its
 * name (ignoring case and surrounding spaces), or a name-and-type profile
 * for a column the reference dataset does not have, such as an added one.
 */
export function buildLayoutTargets(
  options: Readonly<{
    columns: readonly CrosswalkDraft.Column[];
    referenceProfiles: readonly ColumnProfile.T[];
    /** Names a name-and-type profile's dataset. The scorer ignores it. */
    dataset: Readonly<{ id: Dataset.Id; name: string }>;
  }>,
): CrosswalkMatch.Target[] {
  const profileByName = new Map(
    options.referenceProfiles.map((profile) => {
      return [toColumnNameKey(profile.columnName), profile] as const;
    }),
  );
  return options.columns.flatMap((column) => {
    const referenceProfile = profileByName.get(toColumnNameKey(column.name));
    const [profile] = referenceProfile
      ? [referenceProfile]
      : CrosswalkMatch.toNameAndTypeProfiles({
          datasetId: options.dataset.id,
          datasetName: options.dataset.name,
          columns: [{ name: column.name, dataType: column.dataType }],
        });
    return profile ? [{ columnId: column.id, profile }] : [];
  });
}
