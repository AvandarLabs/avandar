import { DescriptionList } from "../../DescriptionList/index";
import { ValueItemContainer } from "../ValueItemContainer";
import type {
  AnyDescribableValueRenderOptions,
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectRenderOptions,
  PrimitiveValueRenderOptions,
} from "../ObjectDescriptionList.types";
import type { StringKeyOf } from "@avandar/utils";

type ListRenderOptions<
  T extends DescribableObject,
  RootData extends GenericRootData,
> = Partial<ObjectRenderOptions<NonNullable<T>, RootData>>;

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  itemKey: StringKeyOf<T>;
  data: T;
  rootData: RootData;
  transformKey: (rawKey: string) => string;
  parentPrimitiveValueRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  listOptions: ListRenderOptions<T, RootData>;
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
};

/** Renders a single key/value item inside `ObjectDescriptionListItems`. */
export function ObjectDescriptionListRow<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  itemKey,
  data,
  rootData,
  transformKey,
  parentPrimitiveValueRenderOptions,
  listOptions,
  onSubmitChange,
}: Readonly<Props<T, RootData>>): JSX.Element {
  const {
    renderObjectKeyValue,
    renderObjectKeyLabel,
    itemRenderOptions,
    keyRenderOptions,
  } = listOptions;
  const customContent = renderObjectKeyValue?.(itemKey, data, rootData);
  const customLabel = renderObjectKeyLabel?.(itemKey, data, rootData);
  const label =
    customLabel === undefined ? transformKey(String(itemKey)) : customLabel;
  const childOptions = {
    ...parentPrimitiveValueRenderOptions,
    ...(itemRenderOptions ?? {}),
    ...(keyRenderOptions?.[itemKey] ?? {}),
  } as AnyDescribableValueRenderOptions;

  return (
    <DescriptionList.Item label={label}>
      {customContent === undefined ? (
        <ValueItemContainer
          type="unknown"
          value={data[itemKey]}
          rootData={rootData}
          parentObject={data}
          onSubmitChange={onSubmitChange}
          {...childOptions}
        />
      ) : (
        customContent
      )}
    </DescriptionList.Item>
  );
}
