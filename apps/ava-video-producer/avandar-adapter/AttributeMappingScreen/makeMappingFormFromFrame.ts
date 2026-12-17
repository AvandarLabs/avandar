import { uuid } from "../../../../shared/lib/uuid";
import { makeMappingStageFromFrame } from "./makeMappingStageFromFrame/makeMappingStageFromFrame";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type {
  MappingFieldPath,
  MappingFormProjection,
  MappingInputProps,
  MappingValuesProjection,
} from "./AttributeMappingScreen.types";

/** Stable fixture concept identity. No backend object uses this ID. */
export const MAPPING_CONCEPT_ID = uuid<Concept.Id>(
  "00000000-0000-4000-8000-000000000801",
);
const MANUAL_ATTRIBUTE_ID = uuid<ConceptAttribute.Id>(
  "00000000-0000-4000-8000-000000000802",
);
const ignoreEdit = () => {
  return undefined;
};

/** The input props for one field: its value, and the rule menu's open state. */
function _createMappingInputProps(options: {
  value: unknown;
  path: MappingFieldPath;
  isRuleMenuOpen: boolean;
}): MappingInputProps {
  const { value, path, isRuleMenuOpen } = options;
  return {
    ...(typeof value === "boolean"
      ? { checked: value }
      : { value: value ?? "" }),
    onChange: ignoreEdit,
    ...(path.endsWith(".valuePickerRuleType")
      ? {
          dropdownOpened: isRuleMenuOpen,
          comboboxProps: {
            withinPortal: false,
            transitionProps: { duration: 0 },
          },
        }
      : {}),
  };
}

function _createMappingValuesFromStage(options: {
  stage: ReturnType<typeof makeMappingStageFromFrame>;
  manualFieldName: string;
}): MappingValuesProjection {
  const { stage, manualFieldName } = options;
  const manualField = stage.manualField;
  return {
    datasetColumnAttributes: [
      {
        isArray: stage.isArray,
        allowManualEdit: stage.allowManualEdit,
        mappings: {
          datasetColumn: { valuePickerRuleType: stage.valuePickerRuleType },
        },
      },
    ],
    manualEntryAttributes: manualField
      ? [
          {
            id: MANUAL_ATTRIBUTE_ID,
            name: manualFieldName,
            allowManualEdit: manualField.allowManualEdit,
            isArray: manualField.isArray,
          },
        ]
      : [],
    sourceDatasets: [],
  };
}

/** Checked controlled form projection for a requested source frame. */
export function makeMappingFormFromFrame(options: {
  frame: number;
  defaultManualFieldName: string;
}): MappingFormProjection {
  const { frame, defaultManualFieldName } = options;
  const stage = makeMappingStageFromFrame(frame);
  const manualField = stage.manualField;
  const manualFieldName =
    manualField?.name.kind === "typed"
      ? manualField.name.value
      : defaultManualFieldName;
  const values = _createMappingValuesFromStage({ stage, manualFieldName });
  const readValue = (path: MappingFieldPath): unknown => {
    return path.split(".").reduce<unknown>((value, key) => {
      return value === undefined ? undefined : Reflect.get(Object(value), key);
    }, values);
  };
  const getInputProps = (path: MappingFieldPath): MappingInputProps => {
    return _createMappingInputProps({
      value: readValue(path),
      path,
      isRuleMenuOpen: stage.isRuleMenuOpen,
    });
  };
  return {
    errors: {},
    useWatchValue: readValue,
    getInputProps,
    getField: (path) => {
      return {
        getInputProps: () => {
          return getInputProps(path);
        },
      };
    },
    setFieldValue: ignoreEdit,
    removeListItem: ignoreEdit,
    insertListItem: ignoreEdit,
  };
}
