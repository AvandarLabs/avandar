import { PeriodControls } from "@/components/caseFields/PeriodControls/PeriodControls";
import {
  getFormRuleField,
  readFormBucketError,
  writeFormShapeFields,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/formShapeFields";
import { ValueRuleField } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/ValueRuleField";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";
import type { ConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormShapeFields } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/formShapeFields";
import type { FormType } from "@avandar/ui/hooks";
import type { ReactNode } from "react";

type Props = {
  conceptForm: FormType<ConceptFormValues>;
  attributeIdx: number;
  attributeName: string;
  /** The type of the dataset column this field reads. */
  columnDataType: AvaDataType.T;
  /** Whether the field's column is the ID column of its dataset. */
  isIdentifierColumn: boolean;
  /** The field's stored shape, which holds its period and date column. */
  shape: FormShapeFields;
  /** The date columns the period can read, from the field's dataset. */
  dateColumnOptions: readonly DateColumnOption[];
};

/**
 * A per-period form field's period, date column, and which value to keep in
 * each period. Rendered by `ValueShapeFields` once the field keeps one value
 * per period.
 */
export function PerPeriodFields({
  conceptForm,
  attributeIdx,
  attributeName,
  columnDataType,
  isIdentifierColumn,
  shape,
  dateColumnOptions,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <PeriodControls
        withLabels
        fieldName={attributeName}
        bucketGrain={shape.bucketGrain ?? "month"}
        bucketColumnId={shape.bucketColumnId}
        // The form stores the date column's error at the period's path.
        dateColumnError={readFormBucketError({ conceptForm, attributeIdx })}
        dateColumnOptions={dateColumnOptions}
        onChange={(choice) => {
          writeFormShapeFields({
            conceptForm,
            attributeIdx,
            nextShape: { isArray: true, ...choice },
          });
        }}
      />
      <ValueRuleField
        ruleField={getFormRuleField({ conceptForm, attributeIdx })}
        attributeName={attributeName}
        columnDataType={columnDataType}
        isIdentifierColumn={isIdentifierColumn}
        isPerPeriod
      />
    </>
  );
}
