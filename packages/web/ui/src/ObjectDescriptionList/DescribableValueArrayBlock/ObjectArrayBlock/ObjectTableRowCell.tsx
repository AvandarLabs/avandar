import { Table } from "@mantine/core";
import { ValueItemContainer } from "../../ValueItemContainer";
import type {
  AnyDescribableValueRenderOptions,
  DescribableObject,
  GenericRootData,
  ObjectRowRenderOptions,
} from "../../ObjectDescriptionList.types";
import type { StringKeyOf } from "@avandar/utils";

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  fieldKey: StringKeyOf<T>;
  shownObjectValue: T;
  isEditing: boolean;
  rootData: RootData;
  parentRenderOptions: AnyDescribableValueRenderOptions;
  itemRenderOptions?: ObjectRowRenderOptions<T, RootData>;
  onFieldChange: (fieldKey: StringKeyOf<T>, newValue: unknown) => void;
};

/** Renders a single data cell in `ObjectTableRow`. */
export function ObjectTableRowCell<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  fieldKey,
  shownObjectValue,
  isEditing,
  rootData,
  parentRenderOptions,
  itemRenderOptions,
  onFieldChange,
}: Props<T, RootData>): JSX.Element {
  const childRenderOptions = {
    ...parentRenderOptions,
    ...(itemRenderOptions?.keyRenderOptions?.[fieldKey] ?? {}),
  } as AnyDescribableValueRenderOptions;

  return (
    <Table.Td>
      <ValueItemContainer
        editMode={isEditing}
        onChange={(newValue) => {
          onFieldChange(fieldKey, newValue);
        }}
        type="unknown"
        value={shownObjectValue[fieldKey]}
        rootData={rootData}
        parentObject={shownObjectValue}
        {...childRenderOptions}
      />
    </Table.Td>
  );
}
