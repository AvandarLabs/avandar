import { pick } from "@avandar/utils";
import { Text } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { useMemo } from "react";
import {
  isDescribableObject,
  isDescribableValueArray,
  isPrimitiveDescribableValue,
  isStringOrNumber,
} from "../guards";
import { PRIMITIVE_VALUE_RENDER_OPTIONS_KEYS } from "../ObjectDescriptionList.types";
import { DescribableValueArrayContent } from "./DescribableValueArrayContent";
import {
  buildNestedArrayRenderOptions,
  buildObjectArrayRenderOptions,
} from "./narrowArrayRenderOptions";
import type {
  DescribableObject,
  DescribableValueArrayRenderOptions,
  GenericRootData,
  GetChildObjects,
  PrimitiveValue,
  PrimitiveValueRenderOptions,
} from "../ObjectDescriptionList.types";

type Props<T, RootData extends GenericRootData> = {
  data: readonly T[];
  rootData: RootData;

  /** Called when a value is edited and the changes are submitted */
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
} & DescribableValueArrayRenderOptions<T, RootData>;
export type { Props as DescribableValueArrayBlockProps };

function _partitionDescribableValues<T>(
  data: readonly T[],
): [DescribableObject[], Array<readonly T[]>, PrimitiveValue[]] {
  const objects: DescribableObject[] = [];
  const arrays: Array<readonly T[]> = [];
  const primitives: PrimitiveValue[] = [];
  data.forEach((item) => {
    if (isPrimitiveDescribableValue(item)) {
      primitives.push(item);
    } else if (isDescribableValueArray(item)) {
      arrays.push(item as readonly T[]);
      // Ignore non-plain objects (Maps, Sets, class instances) for now.
    } else if (isDescribableObject(item)) {
      objects.push(item);
    }
  });
  return [objects, arrays, primitives];
}

function _buildArrayContentRenderOptions<T, RootData extends GenericRootData>(
  moreRenderOptions: Readonly<DescribableValueArrayRenderOptions<T, RootData>>,
): {
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  objectArrayRenderOptions: ReturnType<
    typeof buildObjectArrayRenderOptions<T, RootData>
  >;
  nestedArrayRenderOptions: ReturnType<
    typeof buildNestedArrayRenderOptions<T, RootData>
  >;
} {
  const parentPrimitiveRenderOptions = pick(
    moreRenderOptions as PrimitiveValueRenderOptions<unknown, RootData>,
    PRIMITIVE_VALUE_RENDER_OPTIONS_KEYS,
  );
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
  const [describableObjects, describableValueArrays, primitiveValues] =
    useMemo(() => {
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
      primitiveValues={primitiveValues}
      describableObjects={describableObjects}
      describableValueArrays={describableValueArrays}
      maxItemsCount={maxItemsCount}
      maxHeight={maxHeight}
      customRenderedArray={renderArray?.(data as readonly T[], rootData)}
      rootData={rootData}
      onSubmitChange={onSubmitChange}
      {..._buildArrayContentRenderOptions(moreRenderOptions)}
    />
  );
}
