import { objectKeys } from "@avandar/utils";
import { ScrollArea } from "@mantine/core";
import { DescriptionList } from "../../DescriptionList/index";
import { getOrderedKeys } from "../gerOrderedKeys/getOrderedKeys";
import { getObjectKeyTransformFn } from "../getObjectKeyTransformFn";
import { ObjectDescriptionListRow } from "./ObjectDescriptionListRow";
import type {
  AnyDescribableValueRenderOptions,
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectRenderOptions,
  PrimitiveValueRenderOptions,
} from "../ObjectDescriptionList.types";
import type { StringKeyOf } from "@avandar/utils";
import type { ReactNode } from "react";

type ListRenderOptions<
  T extends DescribableObject,
  RootData extends GenericRootData,
> = Partial<ObjectRenderOptions<NonNullable<T>, RootData>>;

type BuildListRowsOptions<
  T extends DescribableObject,
  RootData extends GenericRootData,
> = {
  data: T;
  rootData: RootData;
  parentPrimitiveValueRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  listOptions: Readonly<ListRenderOptions<T, RootData>>;
};

type PreparedListRow<T extends DescribableObject> = {
  itemKey: StringKeyOf<T>;
  label: ReactNode;
  customContent: ReactNode;
  rawValue: unknown;
  childOptions: AnyDescribableValueRenderOptions;
};

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  data: T;
  rootData: RootData;
  customRenderedObject?: ReactNode;
  parentPrimitiveValueRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  listOptions: ListRenderOptions<T, RootData>;
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
};

function _buildListLayout<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(options: {
  data: T;
  listOptions: Readonly<ListRenderOptions<T, RootData>>;
}): {
  orderedKeys: Array<StringKeyOf<T>>;
  transformKey: (rawKey: string) => string;
} {
  const { data, listOptions } = options;
  return {
    orderedKeys: getOrderedKeys({
      allKeys: objectKeys(data),
      includeKeys: listOptions.includeKeys,
      excludeKeys: listOptions.excludeKeys,
      excludeKeysPattern: listOptions.excludeKeysPattern ?? "_",
    }),
    transformKey: getObjectKeyTransformFn(
      listOptions.renderObjectKeyTransform ?? "camel-to-title-case",
    ),
  };
}

function _buildListRows<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(options: BuildListRowsOptions<T, RootData>): Array<PreparedListRow<T>> {
  const { data, rootData, parentPrimitiveValueRenderOptions, listOptions } =
    options;
  const { orderedKeys, transformKey } = _buildListLayout({ data, listOptions });
  const {
    renderObjectKeyValue,
    renderObjectKeyLabel,
    itemRenderOptions,
    keyRenderOptions,
  } = listOptions;

  return orderedKeys.map((itemKey) => {
    const customContent = renderObjectKeyValue?.(itemKey, data, rootData);
    const customLabel = renderObjectKeyLabel?.(itemKey, data, rootData);
    const label =
      customLabel === undefined ? transformKey(String(itemKey)) : customLabel;
    const childOptions = {
      ...parentPrimitiveValueRenderOptions,
      ...(itemRenderOptions ?? {}),
      ...(keyRenderOptions?.[itemKey] ?? {}),
    } as AnyDescribableValueRenderOptions;

    return {
      itemKey,
      label,
      customContent,
      rawValue: customContent === undefined ? data[itemKey] : undefined,
      childOptions,
    };
  });
}

/** Renders ordered key/value rows inside a `DescriptionList`. */
export function ObjectDescriptionListItems<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  data,
  rootData,
  customRenderedObject,
  parentPrimitiveValueRenderOptions,
  listOptions,
  onSubmitChange,
}: Readonly<Props<T, RootData>>): JSX.Element {
  const contentBlock =
    customRenderedObject !== undefined ? (
      <>{customRenderedObject}</>
    ) : (
      <DescriptionList>
        {_buildListRows({
          data,
          rootData,
          parentPrimitiveValueRenderOptions,
          listOptions,
        }).map((row) => {
          return (
            <ObjectDescriptionListRow
              key={row.itemKey}
              label={row.label}
              customContent={row.customContent}
              rawValue={row.rawValue}
              childOptions={row.childOptions}
              data={data}
              rootData={rootData}
              onSubmitChange={onSubmitChange}
            />
          );
        })}
      </DescriptionList>
    );

  return listOptions.maxHeight === undefined ? (
    <>{contentBlock}</>
  ) : (
    <ScrollArea.Autosize mah={listOptions.maxHeight} type="auto">
      {contentBlock}
    </ScrollArea.Autosize>
  );
}
