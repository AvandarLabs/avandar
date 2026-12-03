import { ScrollArea } from "@mantine/core";
import { DescriptionList } from "../DescriptionList/index";
import { getObjectKeyTransformFn } from "./getObjectKeyTransformFn";
import { ValueItemContainer } from "./ValueItemContainer";
import type {
  AnyDescribableValueRenderOptions,
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectKeyTransformationType,
  ObjectRenderOptions,
  PrimitiveValueRenderOptions,
} from "./ObjectDescriptionList.types";
import type { StringKeyOf } from "@avandar/utils";
import type { ReactNode } from "react";

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  data: T;
  rootData: RootData;
  orderedKeys: ReadonlyArray<StringKeyOf<T>>;
  maxHeight?: string | number;
  customRenderedObject?: ReactNode;
  parentPrimitiveValueRenderOptions: Partial<
    PrimitiveValueRenderOptions<unknown, RootData>
  >;
  renderOptions: Partial<ObjectRenderOptions<NonNullable<T>, RootData>>;
  renderObjectKeyValue?: ObjectRenderOptions<
    NonNullable<T>,
    RootData
  >["renderObjectKeyValue"];
  renderObjectKeyLabel?: ObjectRenderOptions<
    NonNullable<T>,
    RootData
  >["renderObjectKeyLabel"];
  renderObjectKeyTransform: ObjectKeyTransformationType;
  onSubmitChange?: (newValue: GetChildObjects<RootData>) => void;
};

function _getChildRenderOptions<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(
  parentPrimitiveValueRenderOptions: Props<
    T,
    RootData
  >["parentPrimitiveValueRenderOptions"],
  renderOptions: Props<T, RootData>["renderOptions"],
  key: StringKeyOf<T>,
): AnyDescribableValueRenderOptions {
  return {
    ...parentPrimitiveValueRenderOptions,
    ...(renderOptions?.itemRenderOptions ?? {}),
    ...(renderOptions?.keyRenderOptions?.[key] ?? {}),
  } as AnyDescribableValueRenderOptions;
}

function _getItemLabel<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(
  key: StringKeyOf<T>,
  data: T,
  rootData: RootData,
  transformKey: (rawKey: string) => string,
  renderObjectKeyLabel?: Props<T, RootData>["renderObjectKeyLabel"],
): ReactNode {
  const customLabel = renderObjectKeyLabel?.(key, data, rootData);
  return customLabel === undefined ? transformKey(String(key)) : customLabel;
}

/** Renders ordered key/value rows inside a `DescriptionList`. */
export function ObjectDescriptionListItems<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  data,
  rootData,
  orderedKeys,
  maxHeight,
  customRenderedObject,
  parentPrimitiveValueRenderOptions,
  renderOptions,
  renderObjectKeyValue,
  renderObjectKeyLabel,
  renderObjectKeyTransform,
  onSubmitChange,
}: Props<T, RootData>): JSX.Element {
  const transformKey = getObjectKeyTransformFn(renderObjectKeyTransform);
  const contentBlock =
    customRenderedObject !== undefined ? (
      <>{customRenderedObject}</>
    ) : (
      <DescriptionList>
        {orderedKeys.map((key) => {
          const customContent = renderObjectKeyValue?.(key, data, rootData);
          const label = _getItemLabel(
            key,
            data,
            rootData,
            transformKey,
            renderObjectKeyLabel,
          );
          const childOptions = _getChildRenderOptions(
            parentPrimitiveValueRenderOptions,
            renderOptions,
            key,
          );
          return (
            <DescriptionList.Item key={key} label={label}>
              {customContent === undefined ? (
                <ValueItemContainer
                  type="unknown"
                  value={data[key]}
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
        })}
      </DescriptionList>
    );

  return maxHeight === undefined ? (
    <>{contentBlock}</>
  ) : (
    <ScrollArea.Autosize mah={maxHeight} type="auto">
      {contentBlock}
    </ScrollArea.Autosize>
  );
}
