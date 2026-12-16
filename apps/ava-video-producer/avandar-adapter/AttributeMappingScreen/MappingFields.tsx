import { DatasetColumnMappingCreator } from "../../../../src/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/DatasetColumnMappingCreator";
import { ManualEntryAttributesBlock } from "../../../../src/views/OntologyDesignerApp/ConceptCreatorView/ManualEntryAttributesBlock/ManualEntryAttributesBlock";
import {
  makeMappingFormFromFrame,
  MAPPING_CONCEPT_ID,
} from "./makeMappingFormFromFrame";
import type { ComponentProps, ReactNode } from "react";

type Props = { frame: number };

/**
 * Unchanged mapping leaves consuming the checked frame-owned form projection.
 */
export function MappingFields({ frame }: Props): ReactNode {
  const projection = makeMappingFormFromFrame({
    frame,
    defaultManualFieldName: "New field",
  });
  // The unchanged controls accept the complete form type. This seam supplies
  // only the checked read/binding methods they use, with inert write callbacks.
  // Validation, submission, full model metadata and change callbacks are
  // absent.
  const conceptForm = projection as ComponentProps<
    typeof DatasetColumnMappingCreator
  >["conceptForm"];
  return (
    <>
      <div data-video-target="mapping-dataset-controls">
        <DatasetColumnMappingCreator
          conceptForm={conceptForm}
          attributeIdx={0}
          attributeName="supply_kits_delivered"
          // A numeric column, so the authored "sum" rule is one it offers.
          columnDataType="bigint"
          isIdentifierColumn={false}
          isLabelColumn={false}
        />
      </div>
      <div data-video-target="mapping-manual-controls">
        <ManualEntryAttributesBlock
          conceptForm={conceptForm}
          conceptId={MAPPING_CONCEPT_ID}
        />
      </div>
    </>
  );
}
