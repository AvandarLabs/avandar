import { objectKeys, pick } from "@avandar/utils";
import { getOrderedKeys } from "./gerOrderedKeys/getOrderedKeys";
import { PRIMITIVE_VALUE_RENDER_OPTIONS_KEYS } from "./ObjectDescriptionList.types";
import { ObjectDescriptionListItems } from "./ObjectDescriptionListItems";
import { ValueItemContainer } from "./ValueItemContainer";
import type {
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectRenderOptions,
  PrimitiveValueRenderOptions,
} from "./ObjectDescriptionList.types";
import type { StringKeyOf } from "@avandar/utils";

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  data: T;
  rootData: RootData;

  /** Called when a value is edited and the changes are submitted */
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
} & ObjectRenderOptions<NonNullable<T>, RootData>;

export type { Props as ObjectDescriptionListBlockProps };

function _getSingleRenderableValue<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(
  getRenderableValue: NonNullable<
    ObjectRenderOptions<NonNullable<T>, RootData>["getRenderableValue"]
  >,
  data: T,
  rootData: RootData,
): unknown {
  return typeof getRenderableValue === "function"
    ? getRenderableValue(data, rootData)
    : data[getRenderableValue];
}

function _buildListItemsConfig<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(
  props: Readonly<Props<T, RootData>>,
): {
  orderedKeys: Array<StringKeyOf<T>>;
  renderOptions: {
    itemRenderOptions: Props<T, RootData>["itemRenderOptions"];
    keyRenderOptions: Props<T, RootData>["keyRenderOptions"];
  };
  renderObjectKeyTransform: NonNullable<
    Props<T, RootData>["renderObjectKeyTransform"]
  >;
} {
  return {
    orderedKeys: getOrderedKeys({
      allKeys: objectKeys(props.data),
      includeKeys: props.includeKeys,
      excludeKeys: props.excludeKeys,
      excludeKeysPattern: props.excludeKeysPattern ?? "_",
    }),
    renderOptions: {
      itemRenderOptions: props.itemRenderOptions,
      keyRenderOptions: props.keyRenderOptions,
    },
    renderObjectKeyTransform:
      props.renderObjectKeyTransform ?? "camel-to-title-case",
  };
}

/**
 * This is the internal ObjectDescriptionList component which only accepts
 * objects as the data.
 */
export function ObjectDescriptionListBlock<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(props: Readonly<Props<T, RootData>>): JSX.Element {
  const { data, rootData, onSubmitChange, getRenderableValue } = props;
  const parentPrimitiveOptions = pick(
    props,
    PRIMITIVE_VALUE_RENDER_OPTIONS_KEYS,
  );

  if (getRenderableValue !== undefined) {
    return (
      <ValueItemContainer
        type="unknown"
        value={_getSingleRenderableValue(getRenderableValue, data, rootData)}
        rootData={rootData}
        onSubmitChange={onSubmitChange}
        {...(parentPrimitiveOptions as PrimitiveValueRenderOptions<
          unknown,
          GenericRootData
        >)}
      />
    );
  }

  return (
    <ObjectDescriptionListItems
      data={data}
      rootData={rootData}
      maxHeight={props.maxHeight}
      customRenderedObject={props.renderObject?.(data, rootData)}
      parentPrimitiveValueRenderOptions={parentPrimitiveOptions}
      renderObjectKeyValue={props.renderObjectKeyValue}
      renderObjectKeyLabel={props.renderObjectKeyLabel}
      onSubmitChange={onSubmitChange}
      {..._buildListItemsConfig(props)}
    />
  );
}
