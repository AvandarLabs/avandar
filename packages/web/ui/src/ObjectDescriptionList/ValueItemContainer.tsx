import { CollectionValueItemContainer } from "./CollectionValueItemContainer";
import { PrimitiveValueItem } from "./PrimitiveValueItem/PrimitiveValueItem";
import { UnknownValueItemContainer } from "./UnknownValueItemContainer";
import type {
  AnyDescribableValueRenderOptions,
  DescribableObject,
  DescribableValueArrayRenderOptions,
  GenericRootData,
  GetChildObjects,
  ObjectRenderOptions,
  PrimitiveValue,
  PrimitiveValueRenderOptions,
} from "./ObjectDescriptionList.types";

type Props<RootData extends GenericRootData> = {
  /**
   * The root data of the object description list. This is used to pass
   * to any custom `render` functions, like `renderValue`, `renderObject`,
   * `renderObjectKey`, or `renderArray`.
   */
  rootData: RootData;

  /**
   * The object this value is a key of, such as the row a table cell sits
   * in. A primitive value passes it to its `renderValue` and
   * `renderEditableValue`.
   */
  parentObject?: DescribableObject;

  /** Whether to render the value in edit mode. */
  editMode?: boolean;

  /** Called when a value changes. */
  onChange?: (value: unknown) => void;

  /** Called when a value is edited and the changes are submitted */
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
} & (
  | ({
      type: "primitive";
      value: PrimitiveValue;
    } & PrimitiveValueRenderOptions<PrimitiveValue, RootData>)
  | ({
      type: "object";
      value: DescribableObject;
    } & ObjectRenderOptions<DescribableObject, RootData>)
  | ({
      type: "array";
      value: readonly unknown[];
    } & DescribableValueArrayRenderOptions<unknown, RootData>)
  | ({
      type: "unknown";
      value: unknown;
    } & AnyDescribableValueRenderOptions)
);

/**
 * A generic component that renders a value of any type. This is useful for when
 * we don't know exactly what subcomponent to render. It inspects the type of
 * the value to call the appropriate subcomponent.
 */
export function ValueItemContainer<RootData extends GenericRootData>(
  props: Props<RootData>,
): JSX.Element | null {
  if (props.type === "primitive") {
    const {
      type: _t, value, rootData, parentObject, onChange, ...rest
    } = props;
    return (
      <PrimitiveValueItem
        value={value}
        onChange={onChange}
        rootData={rootData}
        parentObject={parentObject}
        {...rest}
      />
    );
  }
  if (props.type === "array" || props.type === "object") {
    return <CollectionValueItemContainer {...props} />;
  }
  const { type: _t, ...unknownProps } = props;
  return <UnknownValueItemContainer {...unknownProps} />;
}
