import { isPlainObject } from "@avandar/utils";
import type { SharedArrayPrimitiveRenderOptions } from "../ObjectArrayRenderOptions.types";
import type {
  DescribableObject,
  DescribableValueArrayRenderOptions,
  GenericRootData,
  NestedArrayRenderOptions,
  ObjectArrayRenderOptions,
  ObjectRenderOptions,
  PrimitiveValueRenderOptions,
} from "../ObjectDescriptionList.types";
import type { ReactNode } from "react";

type TableHeaderRenderer<RootData extends GenericRootData> = (
  key: keyof DescribableObject,
  rootData: RootData,
) => ReactNode;

function _getOptionalIdKey(options: object): string | number | undefined {
  if (
    "idKey" in options &&
    (typeof options.idKey === "string" || typeof options.idKey === "number")
  ) {
    return options.idKey;
  }
  return undefined;
}

function _adaptTableHeaderRenderer<RootData extends GenericRootData>(
  options: object,
): TableHeaderRenderer<RootData> | undefined {
  if (
    !("renderTableHeader" in options) ||
    typeof options.renderTableHeader !== "function"
  ) {
    return undefined;
  }
  const renderHeader =
    options.renderTableHeader as TableHeaderRenderer<RootData>;
  return (key, rootData) => {
    return renderHeader(key, rootData);
  };
}

function _getObjectItemRenderOptions<RootData extends GenericRootData>(
  options: object,
): ObjectRenderOptions<DescribableObject, RootData> | undefined {
  if (
    "itemRenderOptions" in options &&
    isPlainObject(options.itemRenderOptions)
  ) {
    return options.itemRenderOptions as ObjectRenderOptions<
      DescribableObject,
      RootData
    >;
  }
  return undefined;
}

function _buildTableObjectArrayOptions<RootData extends GenericRootData>(
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >,
  moreRenderOptions: object,
  idKey: string | number | undefined,
  itemRenderOptions:
    | ObjectRenderOptions<DescribableObject, RootData>
    | undefined,
): Extract<
  ObjectArrayRenderOptions<DescribableObject, RootData>,
  { renderAsTable: true }
> {
  const editable =
    "editable" in moreRenderOptions &&
    typeof moreRenderOptions.editable === "boolean"
      ? moreRenderOptions.editable
      : undefined;
  return {
    ...parentPrimitiveRenderOptions,
    idKey,
    renderAsTable: true,
    renderTableHeader: _adaptTableHeaderRenderer<RootData>(moreRenderOptions),
    editable,
    itemRenderOptions,
    defaultExpanded: undefined,
    titleKey: undefined,
  };
}

function _buildListObjectArrayOptions<RootData extends GenericRootData>(
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >,
  moreRenderOptions: object,
  idKey: string | number | undefined,
  itemRenderOptions:
    | ObjectRenderOptions<DescribableObject, RootData>
    | undefined,
): Exclude<
  ObjectArrayRenderOptions<DescribableObject, RootData>,
  { renderAsTable: true }
> {
  const defaultExpanded =
    "defaultExpanded" in moreRenderOptions &&
    typeof moreRenderOptions.defaultExpanded === "boolean"
      ? moreRenderOptions.defaultExpanded
      : undefined;
  const titleKey =
    "titleKey" in moreRenderOptions &&
    typeof moreRenderOptions.titleKey === "string"
      ? moreRenderOptions.titleKey
      : undefined;
  return {
    ...parentPrimitiveRenderOptions,
    idKey,
    renderAsTable: false,
    defaultExpanded,
    titleKey,
    itemRenderOptions,
    renderTableHeader: undefined,
  };
}

function _adaptPrimitiveValueRenderer<RootData extends GenericRootData>(
  renderer: SharedArrayPrimitiveRenderOptions<RootData>["renderValue"],
): PrimitiveValueRenderOptions<unknown, RootData>["renderValue"] {
  if (typeof renderer !== "function") {
    return undefined;
  }
  const renderValue = renderer as NonNullable<
    PrimitiveValueRenderOptions<unknown, RootData>["renderValue"]
  >;
  return (value, rootData, parentObject) => {
    return renderValue(value, rootData, parentObject);
  };
}

/**
 * Extracts primitive render options from typed array rest options without
 * widening through `object`, adapting contravariant value renderers.
 */
export function buildParentPrimitiveRenderOptions<
  RootData extends GenericRootData,
>(
  moreRenderOptions: Readonly<SharedArrayPrimitiveRenderOptions<RootData>>,
): Partial<PrimitiveValueRenderOptions<unknown, RootData>> {
  return {
    renderAsType: moreRenderOptions.renderAsType,
    renderValue: _adaptPrimitiveValueRenderer(moreRenderOptions.renderValue),
    renderEditableValue: _adaptPrimitiveValueRenderer(
      moreRenderOptions.renderEditableValue,
    ),
    renderEmptyString: moreRenderOptions.renderEmptyString,
    renderNullString: moreRenderOptions.renderNullString,
    renderUndefinedString: moreRenderOptions.renderUndefinedString,
    renderBooleanTrue: moreRenderOptions.renderBooleanTrue,
    renderBooleanFalse: moreRenderOptions.renderBooleanFalse,
    dateFormat: moreRenderOptions.dateFormat,
    dateTimeZone: moreRenderOptions.dateTimeZone,
  };
}

/**
 * Narrows `DescribableValueArrayBlock` options into the discriminated table or
 * list `ObjectArrayRenderOptions` shape without erasing discriminant-dependent
 * fields.
 */
export function buildObjectArrayRenderOptions<RootData extends GenericRootData>(
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >,
  moreRenderOptions: Readonly<SharedArrayPrimitiveRenderOptions<RootData>>,
): ObjectArrayRenderOptions<DescribableObject, RootData> {
  const idKey = _getOptionalIdKey(moreRenderOptions);
  const itemRenderOptions =
    _getObjectItemRenderOptions<RootData>(moreRenderOptions);

  if (
    "renderAsTable" in moreRenderOptions &&
    moreRenderOptions.renderAsTable === true
  ) {
    return _buildTableObjectArrayOptions(
      parentPrimitiveRenderOptions,
      moreRenderOptions,
      idKey,
      itemRenderOptions,
    );
  }
  return _buildListObjectArrayOptions(
    parentPrimitiveRenderOptions,
    moreRenderOptions,
    idKey,
    itemRenderOptions,
  );
}

/**
 * Narrows `DescribableValueArrayBlock` options into `NestedArrayRenderOptions`,
 * forwarding only primitive options and plain-object `itemRenderOptions`.
 */
export function buildNestedArrayRenderOptions<
  T,
  RootData extends GenericRootData,
>(
  parentPrimitiveRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >,
  moreRenderOptions: Readonly<SharedArrayPrimitiveRenderOptions<RootData>>,
): NestedArrayRenderOptions<T, RootData> {
  const rawItemOptions =
    "itemRenderOptions" in moreRenderOptions &&
    isPlainObject(moreRenderOptions.itemRenderOptions)
      ? moreRenderOptions.itemRenderOptions
      : undefined;
  const itemRenderOptions = rawItemOptions as
    | DescribableValueArrayRenderOptions<T, RootData>
    | undefined;
  return {
    ...parentPrimitiveRenderOptions,
    itemRenderOptions,
  };
}
