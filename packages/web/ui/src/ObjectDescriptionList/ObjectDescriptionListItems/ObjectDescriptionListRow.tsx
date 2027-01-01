import { DescriptionList } from "../../DescriptionList/index";
import { ValueItemContainer } from "../ValueItemContainer";
import type {
  AnyDescribableValueRenderOptions,
  DescribableObject,
  GenericRootData,
  OnSubmitChange,
} from "../ObjectDescriptionList.types";
import type { ReactNode } from "react";

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  label: ReactNode;
  customContent: ReactNode;
  rawValue: unknown;
  childOptions: AnyDescribableValueRenderOptions;
  data: T;
  rootData: RootData;
  onSubmitChange?: OnSubmitChange<RootData>;
};

/** Renders a precomputed key/value row inside `ObjectDescriptionListItems`. */
export function ObjectDescriptionListRow<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  label,
  customContent,
  rawValue,
  childOptions,
  data,
  rootData,
  onSubmitChange,
}: Readonly<Props<T, RootData>>): JSX.Element {
  return (
    <DescriptionList.Item label={label}>
      {customContent === undefined ? (
        <ValueItemContainer
          type="unknown"
          value={rawValue}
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
