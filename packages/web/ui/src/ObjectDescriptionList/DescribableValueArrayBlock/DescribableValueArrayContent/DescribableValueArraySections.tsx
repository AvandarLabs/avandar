import { Stack } from "@mantine/core";
import { NestedArraysBlock } from "../NestedArraysBlock";
import { ObjectArrayBlock } from "../ObjectArrayBlock/ObjectArrayBlock";
import { PrimitiveFieldValueArrayBlock } from "../PrimitiveFieldValueArrayBlock";
import type { NestedArrayItem } from "../../ObjectArrayRenderOptions.types";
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
 * Array elements partitioned by value kind for `DescribableValueArrayContent`,
 * preserving the caller's element type `T` on each branch.
 */
export type PartitionedDescribableValues<T> = {
  primitiveValues: ReadonlyArray<T & PrimitiveValue>;
  describableObjects: ReadonlyArray<T & DescribableObject>;
  describableValueArrays: ReadonlyArray<ReadonlyArray<NestedArrayItem<T>>>;
};

/**
 * Narrowed render options forwarded to each `DescribableValueArrayContent`
 * section, keeping primitive callback input types and variant discriminants.
 */
export type ArrayContentRenderOptions<T, RootData extends GenericRootData> = {
  primitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<T & PrimitiveValue, RootData>
  >;
  objectArrayRenderOptions?: ObjectArrayRenderOptions<
    T & DescribableObject,
    RootData
  >;
  nestedArrayRenderOptions?: NestedArrayRenderOptions<
    NestedArrayItem<T>,
    RootData
  >;
};

type Props<T, RootData extends GenericRootData> = {
  partitioned: PartitionedDescribableValues<T>;
  renderOptions: ArrayContentRenderOptions<T, RootData>;
  maxItemsCount?: number;
  rootData: RootData;
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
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
        {...renderOptions.primitiveRenderOptions}
      />
      {renderOptions.objectArrayRenderOptions ? (
        <ObjectArrayBlock<T & DescribableObject, RootData>
          values={partitioned.describableObjects}
          maxItemsCount={maxItemsCount}
          rootData={rootData}
          onSubmitChange={onSubmitChange}
          {...renderOptions.objectArrayRenderOptions}
        />
      ) : null}
      {renderOptions.nestedArrayRenderOptions ? (
        <NestedArraysBlock
          values={partitioned.describableValueArrays}
          maxItemsCount={maxItemsCount}
          rootData={rootData}
          onSubmitChange={onSubmitChange}
          {...renderOptions.nestedArrayRenderOptions}
        />
      ) : null}
    </Stack>
  );
}
