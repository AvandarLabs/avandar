import { Table } from "@mantine/core";
import { ObjectTableRowActionCell } from "./ObjectTableRowActionCell";
import { ObjectTableRowCell } from "./ObjectTableRowCell";
import { useObjectTableRowEdit } from "./useObjectTableRowEdit";
import type {
  AnyDescribableValueRenderOptions,
  DescribableObject,
  GenericRootData,
  GetChildObjects,
  ObjectRowRenderOptions,
} from "../../ObjectDescriptionList.types";
import type { StringKeyOf } from "@avandar/utils";

const ACTION_COLUMN_HEADER_KEY = "__ACTION_COLUMN__";

type HeaderKey<T extends DescribableObject> =
  | StringKeyOf<T>
  | typeof ACTION_COLUMN_HEADER_KEY;

type Props<T extends DescribableObject, RootData extends GenericRootData> = {
  rowObject: T;
  headerKeysToRender: ReadonlyArray<HeaderKey<T>>;
  rootData: RootData;
  parentRenderOptions: AnyDescribableValueRenderOptions;
  itemRenderOptions?: ObjectRowRenderOptions<T, RootData>;
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void;
};

/** Renders object table row. */
export function ObjectTableRow<
  T extends DescribableObject,
  RootData extends GenericRootData,
>({
  rowObject,
  headerKeysToRender,
  rootData,
  parentRenderOptions,
  itemRenderOptions,
  onSubmitChange,
}: Props<T, RootData>): JSX.Element {
  const edit = useObjectTableRowEdit(rowObject, onSubmitChange);

  return (
    <Table.Tr>
      {headerKeysToRender.map((fieldKey) => {
        if (fieldKey === ACTION_COLUMN_HEADER_KEY) {
          return (
            <ObjectTableRowActionCell
              key={fieldKey}
              isEditing={edit.isEditing}
              onStartEdit={edit.onStartEdit}
              onSaveEdit={edit.onSaveEdit}
              onCancelEdit={edit.onCancelEdit}
            />
          );
        }
        return (
          <ObjectTableRowCell
            key={fieldKey}
            fieldKey={fieldKey}
            shownObjectValue={edit.shownObjectValue}
            isEditing={edit.isEditing}
            rootData={rootData}
            parentRenderOptions={parentRenderOptions}
            itemRenderOptions={itemRenderOptions}
            onFieldChange={edit.onFieldChange}
          />
        );
      })}
    </Table.Tr>
  );
}
