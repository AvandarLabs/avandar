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
import {
  buildNestedArrayRenderOptions,
  buildObjectArrayRenderOptions,
  buildParentPrimitiveRenderOptions,
} from "./narrowArrayRenderOptions";
import type {
  DescribableObject,
  DescribableValueArrayRenderOptions,
  GenericRootData,
  GetChildObjects,
  PrimitiveValue,
} from "../ObjectDescriptionList.types";
import type {
  ArrayContentRenderOptions,
  PartitionedDescribableValues,
} from "./DescribableValueArrayContent/DescribableValueArraySections";

type Props<T, RootData extends GenericRootData> = {
  data: readonly T[];
  rootData: RootData;

  /** Called when a value is edited and the changes are submitted */
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
} & DescribableValueArrayRenderOptions<T, RootData>;
export type { Props as DescribableValueArrayBlockProps };

type ArrayRestRenderOptions<T, RootData extends GenericRootData> = Omit<
  Props<T, RootData>,
  | "data"
  | "rootData"
  | "onSubmitChange"
  | "renderEmptyArray"
  | "renderArray"
  | "maxHeight"
  | "maxItemsCount"
>;

function _partitionDescribableValues<T>(
  data: readonly T[],
): PartitionedDescribableValues<T> {
  const describableObjects: DescribableObject[] = [];
  const describableValueArrays: Array<readonly T[]> = [];
  const primitiveValues: PrimitiveValue[] = [];
  data.forEach((item) => {
    if (isPrimitiveDescribableValue(item)) {
      primitiveValues.push(item);
    } else if (isDescribableValueArray(item)) {
      describableValueArrays.push(item as readonly T[]);
      // Ignore non-plain objects (Maps, Sets, class instances) for now.
    } else if (isDescribableObject(item)) {
      describableObjects.push(item);
    }
  });
  return { describableObjects, describableValueArrays, primitiveValues };
}

function _buildArrayContentRenderOptions<T, RootData extends GenericRootData>(
  moreRenderOptions: Readonly<ArrayRestRenderOptions<T, RootData>>,
): ArrayContentRenderOptions<T, RootData> {
  const parentPrimitiveRenderOptions =
    buildParentPrimitiveRenderOptions<RootData>(moreRenderOptions);
  return {
    parentPrimitiveRenderOptions,
    objectArrayRenderOptions: buildObjectArrayRenderOptions(
      parentPrimitiveRenderOptions,
      moreRenderOptions,
    ),
    nestedArrayRenderOptions: buildNestedArrayRenderOptions<T, RootData>(
      parentPrimitiveRenderOptions,
      moreRenderOptions,
    ),
  };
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
      renderOptions={_buildArrayContentRenderOptions<T, RootData>(
        moreRenderOptions,
      )}
      maxItemsCount={maxItemsCount}
      maxHeight={maxHeight}
      customRenderedArray={renderArray?.(data as readonly T[], rootData)}
      rootData={rootData}
      onSubmitChange={onSubmitChange}
    />
  );
}
