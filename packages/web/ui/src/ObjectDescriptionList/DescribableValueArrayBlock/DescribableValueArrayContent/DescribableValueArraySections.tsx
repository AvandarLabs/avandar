import { Stack } from "@mantine/core";
import { NestedArraysBlock } from "../NestedArraysBlock";
import { ObjectArrayBlock } from "../ObjectArrayBlock/ObjectArrayBlock";
import { PrimitiveFieldValueArrayBlock } from "../PrimitiveFieldValueArrayBlock";
import type {
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  NestedArrayRenderOptions,
  ObjectArrayRenderOptions,
  PrimitiveValue,
  PrimitiveValueRenderOptions,
} from "../../ObjectDescriptionList.types";

/**
 * Mixed array elements split by value kind for `DescribableValueArrayContent`.
 */
export type PartitionedDescribableValues<T> = {
  primitiveValues: readonly PrimitiveValue[];
  describableObjects: readonly DescribableObject[];
  describableValueArrays: ReadonlyArray<readonly T[]>;
};

/**
 * Narrowed render options forwarded to each `DescribableValueArrayContent`
 * block.
 */
export type ArrayContentRenderOptions<T, RootData extends GenericRootData> = {
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  objectArrayRenderOptions: ObjectArrayRenderOptions<
    DescribableObject,
    RootData
  >;
  nestedArrayRenderOptions: NestedArrayRenderOptions<T, RootData>;
};

type Props<T, RootData extends GenericRootData> = {
  partitioned: PartitionedDescribableValues<T>;
  renderOptions: ArrayContentRenderOptions<T, RootData>;
  maxItemsCount?: number;
  rootData: RootData;
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
};

/** Renders the stacked primitive, object, and nested array sections. */
export function DescribableValueArraySections<
  T,
  RootData extends GenericRootData,
>({
  partitioned,
  renderOptions,
  maxItemsCount,
  rootData,
  onSubmitChange,
}: Readonly<Props<T, RootData>>): JSX.Element {
  return (
    <Stack>
      <PrimitiveFieldValueArrayBlock
        values={partitioned.primitiveValues}
        maxItemsCount={maxItemsCount}
        rootData={rootData}
        {...renderOptions.parentPrimitiveRenderOptions}
      />
      <ObjectArrayBlock
        values={partitioned.describableObjects}
        maxItemsCount={maxItemsCount}
        rootData={rootData}
        onSubmitChange={onSubmitChange}
        {...renderOptions.objectArrayRenderOptions}
      />
      <NestedArraysBlock
        values={partitioned.describableValueArrays}
        maxItemsCount={maxItemsCount}
        rootData={rootData}
        onSubmitChange={onSubmitChange}
        {...renderOptions.nestedArrayRenderOptions}
      />
    </Stack>
  );
}
