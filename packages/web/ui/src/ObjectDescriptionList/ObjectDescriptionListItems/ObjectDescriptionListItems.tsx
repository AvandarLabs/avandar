import { objectKeys } from "@avandar/utils";
import { ScrollArea } from "@mantine/core";
import { DescriptionList } from "../../DescriptionList/index";
import { getOrderedKeys } from "../gerOrderedKeys/getOrderedKeys";
import { getObjectKeyTransformFn } from "../getObjectKeyTransformFn";
import { ObjectDescriptionListRow } from "./ObjectDescriptionListRow";
import type {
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

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  data: T;
  rootData: RootData;
  customRenderedObject?: ReactNode;
  parentPrimitiveValueRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  listOptions: ListRenderOptions<T, RootData>;
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
};

function _buildListLayout<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(
  data: T,
  listOptions: Readonly<ListRenderOptions<T, RootData>>,
): {
  orderedKeys: Array<StringKeyOf<T>>;
  transformKey: (rawKey: string) => string;
} {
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
  const { orderedKeys, transformKey } = _buildListLayout(data, listOptions);
  const contentBlock =
    customRenderedObject !== undefined ? (
      <>{customRenderedObject}</>
    ) : (
      <DescriptionList>
        {orderedKeys.map((key) => {
          return (
            <ObjectDescriptionListRow
              key={key}
              itemKey={key}
              data={data}
              rootData={rootData}
              transformKey={transformKey}
              parentPrimitiveValueRenderOptions={
                parentPrimitiveValueRenderOptions
              }
              listOptions={listOptions}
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
