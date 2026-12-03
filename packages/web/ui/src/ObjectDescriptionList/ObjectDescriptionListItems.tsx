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

function _buildItemRow<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(
  props: Readonly<Props<T, RootData>>,
  key: StringKeyOf<T>,
  transformKey: (rawKey: string) => string,
): {
  customContent: ReactNode;
  label: ReactNode;
  childOptions: AnyDescribableValueRenderOptions;
} {
  const customLabel = props.renderObjectKeyLabel?.(
    key,
    props.data,
    props.rootData,
  );
  return {
    customContent: props.renderObjectKeyValue?.(
      key,
      props.data,
      props.rootData,
    ),
    label: customLabel === undefined ? transformKey(String(key)) : customLabel,
    childOptions: {
      ...props.parentPrimitiveValueRenderOptions,
      ...(props.renderOptions?.itemRenderOptions ?? {}),
      ...(props.renderOptions?.keyRenderOptions?.[key] ?? {}),
    } as AnyDescribableValueRenderOptions,
  };
}

/** Renders ordered key/value rows inside a `DescriptionList`. */
export function ObjectDescriptionListItems<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(props: Readonly<Props<T, RootData>>): JSX.Element {
  const { data, rootData, customRenderedObject, maxHeight } = props;
  const transformKey = getObjectKeyTransformFn(props.renderObjectKeyTransform);
  const contentBlock =
    customRenderedObject !== undefined ? (
      <>{customRenderedObject}</>
    ) : (
      <DescriptionList>
        {props.orderedKeys.map((key) => {
          const item = _buildItemRow(props, key, transformKey);
          return (
            <DescriptionList.Item key={key} label={item.label}>
              {item.customContent === undefined ? (
                <ValueItemContainer
                  type="unknown"
                  value={data[key]}
                  rootData={rootData}
                  parentObject={data}
                  onSubmitChange={props.onSubmitChange}
                  {...item.childOptions}
                />
              ) : (
                item.customContent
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
