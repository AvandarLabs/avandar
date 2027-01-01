import { CollapsibleItem } from "../../../CollapsibleItem";
import { ValueItemContainer } from "../../../ValueItemContainer";
import type {
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectRenderOptions,
} from "../../../ObjectDescriptionList.types";

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  entityValue: T;
  label: string;
  defaultOpen?: boolean;
  rootData: RootData;
  parentRenderOptions: ObjectRenderOptions<DescribableObject, RootData>;
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
};

/** Renders one collapsible object entry inside `ObjectArrayCollapsibleList`. */
export function ObjectArrayCollapsibleItem<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  entityValue,
  label,
  defaultOpen,
  rootData,
  parentRenderOptions,
  onSubmitChange,
}: Readonly<Props<T, RootData>>): JSX.Element {
  return (
    <CollapsibleItem label={label} defaultOpen={defaultOpen}>
      <ValueItemContainer
        type="object"
        value={entityValue}
        rootData={rootData}
        onSubmitChange={onSubmitChange}
        {...parentRenderOptions}
      />
    </CollapsibleItem>
  );
}
