import { useLingui } from "@lingui/react/macro";
import { Checkbox, Divider, Stack } from "@mantine/core";
import css from "./CaseTypeDraftCard.module.css";
import { CaseTypeDraftIdentityFields } from "./CaseTypeDraftIdentityFields";
import { CaseTypeDraftManualEntrySection } from "./CaseTypeDraftManualEntrySection";
import { CaseTypeDraftSourcesList } from "./CaseTypeDraftSourcesList";
import { CaseTypeDraftStatusSection } from "./CaseTypeDraftStatusSection";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { CaseTypeDraftEditor } from "./useCaseTypeDraftEditor/useCaseTypeDraftEditor";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";

type Props = {
  editor: CaseTypeDraftEditor;
  datasets: ReadonlyArray<{ id: string; name: string }>;
  columnsByDatasetId: Readonly<
    Record<string, ReadonlyArray<{ id: string; name: string }>>
  >;
  datasetNamesById: Readonly<Record<string, string>>;
  columnNamesById: Readonly<Record<string, string>>;
  columnDataTypesById: Readonly<Record<string, AvaDataType.T>>;
  dateColumnOptionsByDatasetId: Readonly<
    Record<string, readonly DateColumnOption[]>
  >;
  labelOptions: ReadonlyArray<{ value: string; label: string }>;
};

/** Scrollable body of the case type draft card with all editable sections. */
export function CaseTypeDraftCardBody(props: Readonly<Props>): React.ReactNode {
  const { t } = useLingui();
  const { editor } = props;

  return (
    <div className={css.draftCardBody} data-testid="case-type-draft-body">
      <Stack gap="sm">
        <CaseTypeDraftIdentityFields
          editor={editor}
          labelOptions={props.labelOptions}
        />
        <Divider
          label={t`Where the fields come from`}
          labelPosition="left"
          variant="dashed"
        />
        <CaseTypeDraftSourcesList
          editor={editor}
          datasets={props.datasets}
          columnsByDatasetId={props.columnsByDatasetId}
          datasetNamesById={props.datasetNamesById}
          columnNamesById={props.columnNamesById}
          columnDataTypesById={props.columnDataTypesById}
          dateColumnOptionsByDatasetId={props.dateColumnOptionsByDatasetId}
        />
        <CaseTypeDraftManualEntrySection editor={editor} />
        <CaseTypeDraftStatusSection editor={editor} />
        <Checkbox
          size="xs"
          label={t`Let people create cases by hand too`}
          checked={editor.draft.allowManualCreation}
          onChange={(event) => {
            editor.setAllowManualCreation(event.currentTarget.checked);
          }}
        />
      </Stack>
    </div>
  );
}
