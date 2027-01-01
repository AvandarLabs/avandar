import { DescribableValueArrayBlock } from "./DescribableValueArrayBlock/index";
import { ObjectDescriptionListBlock } from "./ObjectDescriptionListBlock";
import type {
  DescribableObject,
  DescribableValueArrayRenderOptions,
  GenericRootData,
  GetChildObjects,
  ObjectRenderOptions,
} from "./ObjectDescriptionList.types";

type Props<RootData extends GenericRootData> = {
  rootData: RootData;
  parentObject?: DescribableObject;
  editMode?: boolean;
  onChange?: (value: unknown) => void;
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
} & (
  | ({
      type: "object";
      value: DescribableObject;
    } & ObjectRenderOptions<DescribableObject, RootData>)
  | ({
      type: "array";
      value: readonly unknown[];
    } & DescribableValueArrayRenderOptions<unknown, RootData>)
);

/** Renders typed array or object entries inside `ValueItemContainer`. */
export function CollectionValueItemContainer<RootData extends GenericRootData>(
  props: Props<RootData>,
): JSX.Element {
  if (props.type === "array") {
    const {
      type: _t,
      value,
      rootData,
      parentObject: _p,
      onSubmitChange,
      ...rest
    } = props;
    return (
      <DescribableValueArrayBlock
        data={value}
        rootData={rootData}
        onSubmitChange={onSubmitChange}
        {...rest}
      />
    );
  }
  const {
    type: _t,
    value,
    rootData,
    parentObject: _p,
    onSubmitChange,
    ...rest
  } = props;
  return (
    <ObjectDescriptionListBlock
      data={value}
      rootData={rootData}
      onSubmitChange={onSubmitChange}
      {...rest}
    />
  );
}
