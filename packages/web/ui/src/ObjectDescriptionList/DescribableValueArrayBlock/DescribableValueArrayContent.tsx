import { ScrollArea, Stack } from "@mantine/core";
import { NestedArraysBlock } from "./NestedArraysBlock";
import { ObjectArrayBlock } from "./ObjectArrayBlock/ObjectArrayBlock";
import { PrimitiveFieldValueArrayBlock } from "./PrimitiveFieldValueArrayBlock";
import type {
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  NestedArrayRenderOptions,
  ObjectArrayRenderOptions,
  PrimitiveValue,
  PrimitiveValueRenderOptions,
} from "../ObjectDescriptionList.types";
import type { ReactNode } from "react";

type Props<T, RootData extends GenericRootData> = {
  primitiveValues: readonly PrimitiveValue[];
  describableObjects: readonly DescribableObject[];
  describableValueArrays: ReadonlyArray<readonly T[]>;
  maxItemsCount?: number;
  maxHeight?: string | number;
  customRenderedArray?: ReactNode;
  rootData: RootData;
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  objectArrayRenderOptions: ObjectArrayRenderOptions<
    DescribableObject,
    RootData
  >;
  nestedArrayRenderOptions: NestedArrayRenderOptions<T, RootData>;
};

/** Renders partitioned primitive, object, and nested array blocks. */
export function DescribableValueArrayContent<
  T,
  RootData extends GenericRootData,
>({
  primitiveValues,
  describableObjects,
  describableValueArrays,
  maxItemsCount,
  maxHeight,
  customRenderedArray,
  rootData,
  onSubmitChange,
  parentPrimitiveRenderOptions,
  objectArrayRenderOptions,
  nestedArrayRenderOptions,
}: Props<T, RootData>): JSX.Element {
  const contentBlock =
    customRenderedArray !== undefined ? (
      customRenderedArray
    ) : (
      <Stack>
        <PrimitiveFieldValueArrayBlock
          values={primitiveValues}
          maxItemsCount={maxItemsCount}
          rootData={rootData}
          {...parentPrimitiveRenderOptions}
        />
        <ObjectArrayBlock
          values={describableObjects}
          maxItemsCount={maxItemsCount}
          rootData={rootData}
          onSubmitChange={onSubmitChange}
          {...objectArrayRenderOptions}
        />
        <NestedArraysBlock
          values={describableValueArrays}
          maxItemsCount={maxItemsCount}
          rootData={rootData}
          onSubmitChange={onSubmitChange}
          {...nestedArrayRenderOptions}
        />
      </Stack>
    );

  return maxHeight === undefined ? (
    <>{contentBlock}</>
  ) : (
    <ScrollArea.Autosize mah={maxHeight} type="auto">
      {contentBlock}
    </ScrollArea.Autosize>
  );
}
