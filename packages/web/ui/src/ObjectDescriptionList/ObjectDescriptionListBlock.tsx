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

/**
 * This is the internal ObjectDescriptionList component which only accepts
 * objects as the data.
 */
export function ObjectDescriptionListBlock<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  data,
  rootData,
  onSubmitChange,
  excludeKeys,
  includeKeys,
  excludeKeysPattern = "_",
  maxHeight,
  getRenderableValue,
  renderObject,
  renderObjectKeyValue,
  renderObjectKeyLabel,
  renderObjectKeyTransform = "camel-to-title-case",
  ...renderOptions
}: Props<T, RootData>): JSX.Element {
  const parentPrimitiveOptions = pick(
    renderOptions,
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
      maxHeight={maxHeight}
      customRenderedObject={renderObject?.(data, rootData)}
      orderedKeys={getOrderedKeys({
        allKeys: objectKeys(data),
        includeKeys,
        excludeKeys,
        excludeKeysPattern,
      })}
      parentPrimitiveValueRenderOptions={parentPrimitiveOptions}
      renderOptions={renderOptions}
      renderObjectKeyValue={renderObjectKeyValue}
      renderObjectKeyLabel={renderObjectKeyLabel}
      renderObjectKeyTransform={renderObjectKeyTransform}
      onSubmitChange={onSubmitChange}
    />
  );
}
