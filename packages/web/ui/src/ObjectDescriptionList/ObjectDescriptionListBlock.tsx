import { pick } from "@avandar/utils";
import { PRIMITIVE_VALUE_RENDER_OPTIONS_KEYS } from "./ObjectDescriptionList.types";
import { ObjectDescriptionListItems } from "./ObjectDescriptionListItems/ObjectDescriptionListItems";
import { ValueItemContainer } from "./ValueItemContainer";
import type {
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectRenderOptions,
  PrimitiveValueRenderOptions,
} from "./ObjectDescriptionList.types";

/** Inputs accepted by props. */
type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  data: T;
  rootData: RootData;

  /** Called when a value is edited and the changes are submitted */
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
} & ObjectRenderOptions<NonNullable<T>, RootData>;

export type { Props as ObjectDescriptionListBlockProps };

function _getSingleRenderableValue<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  getRenderableValue,
  data,
  rootData,
}: {
  getRenderableValue: NonNullable<
    ObjectRenderOptions<NonNullable<T>, RootData>["getRenderableValue"]
  >;
  data: T;
  rootData: RootData;
}): unknown {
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
  getRenderableValue,
  renderObject,
  ...listOptions
}: Readonly<Props<T, RootData>>): JSX.Element {
  const parentPrimitiveOptions = pick(
    listOptions,
    PRIMITIVE_VALUE_RENDER_OPTIONS_KEYS,
  );

  if (getRenderableValue !== undefined) {
    return (
      <ValueItemContainer
        type="unknown"
        value={_getSingleRenderableValue({
          getRenderableValue,
          data,
          rootData,
        })}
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
      customRenderedObject={renderObject?.(data, rootData)}
      parentPrimitiveValueRenderOptions={parentPrimitiveOptions}
      listOptions={listOptions}
      onSubmitChange={onSubmitChange}
    />
  );
}
