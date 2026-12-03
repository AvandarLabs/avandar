import type {
  DescribableArrayVariantOptions,
  NestedArrayItem,
  NonPrimitiveArrayVariantOptions,
} from "../ObjectArrayRenderOptions.types";
import type {
  DescribableObject,
  GenericRootData,
  NestedArrayRenderOptions,
  ObjectArrayRenderOptions,
  PrimitiveValue,
  PrimitiveValueRenderOptions,
} from "../ObjectDescriptionList.types";
import type {
  ArrayContentRenderOptions,
  PartitionedDescribableValues,
} from "./DescribableValueArrayContent/DescribableValueArraySections";

type ListObjectArrayRenderOptions<
  T,
  RootData extends GenericRootData,
> = Exclude<
  ObjectArrayRenderOptions<T & DescribableObject, RootData>,
  { renderAsTable: true }
>;

function _pickPrimitiveOptions<TValue, RootData extends GenericRootData>(
  options: Readonly<PrimitiveValueRenderOptions<TValue, RootData>>,
): Partial<PrimitiveValueRenderOptions<TValue, RootData>> {
  return {
    renderAsType: options.renderAsType,
    renderValue: options.renderValue,
    renderEditableValue: options.renderEditableValue,
    renderEmptyString: options.renderEmptyString,
    renderNullString: options.renderNullString,
    renderUndefinedString: options.renderUndefinedString,
    renderBooleanTrue: options.renderBooleanTrue,
    renderBooleanFalse: options.renderBooleanFalse,
    dateFormat: options.dateFormat,
    dateTimeZone: options.dateTimeZone,
  };
}

function _hasNonPrimitiveVariantOptions<
  T,
  RootData extends GenericRootData,
>(options: {
  moreRenderOptions: Readonly<DescribableArrayVariantOptions<T, RootData>>;
  hasNonPrimitiveItems: boolean;
}): options is {
  moreRenderOptions: Readonly<NonPrimitiveArrayVariantOptions<T, RootData>>;
  hasNonPrimitiveItems: true;
} {
  return options.hasNonPrimitiveItems;
}

function _isListObjectArrayVariant<
  T,
  RootData extends GenericRootData,
>(options: {
  moreRenderOptions: Readonly<NonPrimitiveArrayVariantOptions<T, RootData>>;
  hasOnlyObjects: boolean;
}): options is {
  moreRenderOptions: Readonly<ListObjectArrayRenderOptions<T, RootData>>;
  hasOnlyObjects: boolean;
} {
  const { moreRenderOptions, hasOnlyObjects } = options;
  if (
    "renderAsTable" in moreRenderOptions &&
    moreRenderOptions.renderAsTable === true
  ) {
    return false;
  }
  if (
    "renderAsTable" in moreRenderOptions ||
    "idKey" in moreRenderOptions ||
    "defaultExpanded" in moreRenderOptions ||
    "titleKey" in moreRenderOptions
  ) {
    return true;
  }
  return hasOnlyObjects && "itemRenderOptions" in moreRenderOptions;
}

function _isNestedArrayVariant<T, RootData extends GenericRootData>(options: {
  moreRenderOptions: Readonly<NonPrimitiveArrayVariantOptions<T, RootData>>;
  hasOnlyNestedArrays: boolean;
}): options is {
  moreRenderOptions: Readonly<
    NestedArrayRenderOptions<NestedArrayItem<T>, RootData>
  >;
  hasOnlyNestedArrays: boolean;
} {
  const { moreRenderOptions, hasOnlyNestedArrays } = options;
  if (
    "renderAsTable" in moreRenderOptions ||
    "idKey" in moreRenderOptions ||
    "defaultExpanded" in moreRenderOptions ||
    "titleKey" in moreRenderOptions
  ) {
    return false;
  }
  return hasOnlyNestedArrays && "itemRenderOptions" in moreRenderOptions;
}

function _buildListObjectArrayRenderOptions<
  T,
  RootData extends GenericRootData,
>(options: {
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  moreRenderOptions: Readonly<NonPrimitiveArrayVariantOptions<T, RootData>>;
  hasOnlyObjects: boolean;
}): ListObjectArrayRenderOptions<T, RootData> {
  const { parentPrimitiveRenderOptions, moreRenderOptions, hasOnlyObjects } =
    options;
  const listContext = { moreRenderOptions, hasOnlyObjects };
  if (_isListObjectArrayVariant<T, RootData>(listContext)) {
    const listOptions = listContext.moreRenderOptions;
    return {
      ...parentPrimitiveRenderOptions,
      idKey: listOptions.idKey,
      renderAsTable: false,
      defaultExpanded: listOptions.defaultExpanded,
      titleKey: listOptions.titleKey,
      itemRenderOptions: listOptions.itemRenderOptions,
      renderTableHeader: undefined,
    };
  }
  return {
    ...parentPrimitiveRenderOptions,
    renderAsTable: false,
    renderTableHeader: undefined,
  };
}

function _buildObjectArrayRenderOptions<
  T,
  RootData extends GenericRootData,
>(options: {
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  moreRenderOptions: Readonly<NonPrimitiveArrayVariantOptions<T, RootData>>;
  hasOnlyObjects: boolean;
}): ObjectArrayRenderOptions<T & DescribableObject, RootData> {
  const { parentPrimitiveRenderOptions, moreRenderOptions, hasOnlyObjects } =
    options;
  if (
    "renderAsTable" in moreRenderOptions &&
    moreRenderOptions.renderAsTable === true
  ) {
    return {
      ...parentPrimitiveRenderOptions,
      idKey: moreRenderOptions.idKey,
      renderAsTable: true,
      renderTableHeader: moreRenderOptions.renderTableHeader,
      editable: moreRenderOptions.editable,
      itemRenderOptions: moreRenderOptions.itemRenderOptions,
      defaultExpanded: undefined,
      titleKey: undefined,
    };
  }
  return _buildListObjectArrayRenderOptions<T, RootData>({
    parentPrimitiveRenderOptions,
    moreRenderOptions,
    hasOnlyObjects,
  });
}

function _buildNestedArrayRenderOptions<
  T,
  RootData extends GenericRootData,
>(options: {
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  moreRenderOptions: Readonly<NonPrimitiveArrayVariantOptions<T, RootData>>;
  hasOnlyNestedArrays: boolean;
}): NestedArrayRenderOptions<NestedArrayItem<T>, RootData> {
  const {
    parentPrimitiveRenderOptions,
    moreRenderOptions,
    hasOnlyNestedArrays,
  } = options;
  const nestedContext = { moreRenderOptions, hasOnlyNestedArrays };
  if (_isNestedArrayVariant<T, RootData>(nestedContext)) {
    return {
      ...parentPrimitiveRenderOptions,
      itemRenderOptions: nestedContext.moreRenderOptions.itemRenderOptions,
    };
  }
  return { ...parentPrimitiveRenderOptions };
}

/**
 * Narrows typed `DescribableValueArrayBlock` rest options into section-specific
 * primitive, object-array, and nested-array options for
 * `DescribableValueArrayContent` based on the partitioned array contents.
 */
export function narrowArrayRenderOptions<
  T,
  RootData extends GenericRootData,
>(options: {
  moreRenderOptions: Readonly<DescribableArrayVariantOptions<T, RootData>>;
  partitioned: PartitionedDescribableValues<T>;
}): ArrayContentRenderOptions<T, RootData> {
  const { moreRenderOptions, partitioned } = options;
  const primitiveRenderOptions = _pickPrimitiveOptions<
    T & PrimitiveValue,
    RootData
  >(moreRenderOptions);
  const hasObjects = partitioned.describableObjects.length > 0;
  const hasNestedArrays = partitioned.describableValueArrays.length > 0;
  const nonPrimitiveContext = {
    moreRenderOptions,
    hasNonPrimitiveItems: hasObjects || hasNestedArrays,
  };

  if (!_hasNonPrimitiveVariantOptions<T, RootData>(nonPrimitiveContext)) {
    return { primitiveRenderOptions };
  }

  const nonPrimitiveOptions = nonPrimitiveContext.moreRenderOptions;
  const parentPrimitiveRenderOptions = _pickPrimitiveOptions<unknown, RootData>(
    nonPrimitiveOptions,
  );
  return {
    primitiveRenderOptions,
    objectArrayRenderOptions: hasObjects
      ? _buildObjectArrayRenderOptions<T, RootData>({
          parentPrimitiveRenderOptions,
          moreRenderOptions: nonPrimitiveOptions,
          hasOnlyObjects: !hasNestedArrays,
        })
      : undefined,
    nestedArrayRenderOptions: hasNestedArrays
      ? _buildNestedArrayRenderOptions<T, RootData>({
          parentPrimitiveRenderOptions,
          moreRenderOptions: nonPrimitiveOptions,
          hasOnlyNestedArrays: !hasObjects,
        })
      : undefined,
  };
}
