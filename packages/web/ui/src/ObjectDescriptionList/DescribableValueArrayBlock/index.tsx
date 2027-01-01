import { Text } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { useMemo } from "react";
import {
  isDescribableObject,
  isDescribableValueArray,
  isPrimitiveDescribableValue,
  isStringOrNumber,
} from "../guards";
import { DescribableValueArrayContent } from "./DescribableValueArrayContent/DescribableValueArrayContent";
import { narrowArrayRenderOptions } from "./narrowArrayRenderOptions";
import type { NestedArrayItem } from "../ObjectArrayRenderOptions.types";
import type {
  DescribableObject,
  DescribableValueArrayRenderOptions,
  GenericRootData,
  GetChildObjects,
  PrimitiveValue,
} from "../ObjectDescriptionList.types";
import type { PartitionedDescribableValues } from "./DescribableValueArrayContent/DescribableValueArraySections";

/** Inputs accepted by props. */
type Props<T, RootData extends GenericRootData> = {
  data: readonly T[];
  rootData: RootData;

  /** Called when a value is edited and the changes are submitted */
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
} & DescribableValueArrayRenderOptions<T, RootData>;
export type { Props as DescribableValueArrayBlockProps };

function _isTypedNestedArray<T>(
  value: T,
): value is T & ReadonlyArray<NestedArrayItem<T>> {
  return isDescribableValueArray(value);
}

function _partitionDescribableValues<T>(
  data: readonly T[],
): PartitionedDescribableValues<T> {
  const describableObjects: Array<T & DescribableObject> = [];
  const describableValueArrays: Array<ReadonlyArray<NestedArrayItem<T>>> = [];
  const primitiveValues: Array<T & PrimitiveValue> = [];
  data.forEach((item) => {
    if (isPrimitiveDescribableValue(item)) {
      primitiveValues.push(item);
    } else if (_isTypedNestedArray(item)) {
      describableValueArrays.push(item);
      // Ignore non-plain objects (Maps, Sets, class instances) for now.
    } else if (isDescribableObject(item)) {
      describableObjects.push(item);
    }
  });
  return { describableObjects, describableValueArrays, primitiveValues };
}

/**
 * Renders an array of potentially mixed describable values, so it
 * splits it between primitive values, object values, and array values.
 */
export function DescribableValueArrayBlock<
  T,
  RootData extends GenericRootData,
>({
  data,
  rootData,
  onSubmitChange,
  renderEmptyArray,
  renderArray,
  maxHeight,
  maxItemsCount,
  ...moreRenderOptions
}: Props<T, RootData>): JSX.Element {
  const i18n = useI18nMessages();
  const emptyArrayLabel = renderEmptyArray ?? i18n.noValues;
  const partitioned = useMemo(() => {
    return _partitionDescribableValues(data);
  }, [data]);

  if (data.length === 0) {
    return isStringOrNumber(emptyArrayLabel) ? (
      <Text span fs="italic">
        {emptyArrayLabel}
      </Text>
    ) : (
      <>{emptyArrayLabel}</>
    );
  }

  return (
    <DescribableValueArrayContent
      partitioned={partitioned}
      renderOptions={narrowArrayRenderOptions<T, RootData>({
        moreRenderOptions,
        partitioned,
      })}
      maxItemsCount={maxItemsCount}
      maxHeight={maxHeight}
      customRenderedArray={renderArray?.(data, rootData)}
      rootData={rootData}
      onSubmitChange={onSubmitChange}
    />
  );
}
