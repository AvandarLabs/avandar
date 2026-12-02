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
    PrimitiveValueRenderOptions<PrimitiveValue, RootData>
  >;
  objectOrNestedArrayRenderOptions: Record<string, unknown>;
};

/** Renders partitioned primitive, object, and nested array blocks. */
export function DescribableValueArrayContent<
  T,
  RootData extends GenericRootData,
>(props: Props<T, RootData>): JSX.Element {
  const {
    maxItemsCount, maxHeight, customRenderedArray, rootData, onSubmitChange,
    parentPrimitiveRenderOptions, objectOrNestedArrayRenderOptions,
  } = props;
  const contentBlock =
    customRenderedArray !== undefined ? customRenderedArray : (
      <Stack>
        <PrimitiveFieldValueArrayBlock
          values={props.primitiveValues}
          maxItemsCount={maxItemsCount}
          rootData={rootData}
          {...parentPrimitiveRenderOptions}
        />
        <ObjectArrayBlock
          values={props.describableObjects}
          maxItemsCount={maxItemsCount}
          rootData={rootData}
          onSubmitChange={onSubmitChange}
          // oxlint-disable-next-line eslint-js/max-len -- Generic JSX cast
          {...(objectOrNestedArrayRenderOptions as unknown as ObjectArrayRenderOptions<
            DescribableObject,
            RootData
          >)}
        />
        <NestedArraysBlock
          values={props.describableValueArrays}
          maxItemsCount={maxItemsCount}
          rootData={rootData}
          onSubmitChange={onSubmitChange}
          // oxlint-disable-next-line eslint-js/max-len -- Generic JSX cast
          {...(objectOrNestedArrayRenderOptions as unknown as NestedArrayRenderOptions<
            T,
            RootData
          >)}
        />
      </Stack>
    );

  return maxHeight === undefined ? <>{contentBlock}</> : (
    <ScrollArea.Autosize mah={maxHeight} type="auto">
      {contentBlock}
    </ScrollArea.Autosize>
  );
}
