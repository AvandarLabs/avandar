import { Text } from "@mantine/core";
import { DescribableValueArrayBlock } from "./DescribableValueArrayBlock/index";
import {
  isDescribableObject,
  isDescribableValueArray,
  isPrimitiveDescribableValue,
} from "./guards";
import { ObjectDescriptionListBlock } from "./ObjectDescriptionListBlock";
import { PrimitiveValueItem } from "./PrimitiveValueItem/PrimitiveValueItem";
import type {
  AnyDescribableValueRenderOptions,
  DescribableObject,
  GenericRootData,
  GetChildObjects,
} from "./ObjectDescriptionList.types";

type Props<RootData extends GenericRootData> = {
  value: unknown;
  rootData: RootData;
  parentObject?: DescribableObject;
  editMode?: boolean;
  onChange?: (value: unknown) => void;
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
} & AnyDescribableValueRenderOptions;

/** Narrows an untyped describable value at runtime to the matching renderer. */
export function UnknownValueItemContainer<RootData extends GenericRootData>({
  value,
  rootData,
  parentObject,
  editMode,
  onChange,
  onSubmitChange,
  ...renderOptions
}: Props<RootData>): JSX.Element {
  if (isPrimitiveDescribableValue(value)) {
    return (
      <PrimitiveValueItem
        editMode={editMode}
        value={value}
        onChange={onChange}
        rootData={rootData}
        parentObject={parentObject}
        {...renderOptions}
      />
    );
  }

  if (isDescribableValueArray(value)) {
    return (
      <DescribableValueArrayBlock
        data={value}
        rootData={rootData}
        onSubmitChange={onSubmitChange}
        {...renderOptions}
      />
    );
  }

  if (isDescribableObject(value)) {
    return (
      <ObjectDescriptionListBlock
        data={value}
        rootData={rootData}
        onSubmitChange={onSubmitChange}
        {...renderOptions}
      />
    );
  }

  return <Text>{String(value)}</Text>;
}
