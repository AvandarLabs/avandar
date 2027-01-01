import { useBoolean } from "@avandar/hooks";
import { useState } from "react";
import type {
  DescribableObject,
  GenericRootData,
  GetChildObjects,
} from "../../ObjectDescriptionList.types";
import type { StringKeyOf } from "@avandar/utils";

type UseObjectTableRowEditReturn<T extends DescribableObject> = {
  isEditing: boolean;
  shownObjectValue: T;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onFieldChange: (fieldKey: StringKeyOf<T>, newValue: unknown) => void;
};

/**
 * Manages inline edit state and draft mutations for `ObjectTableRow`. A save
 * hands over the edited row and the row as it was when the edit began, since
 * the row can change under an open edit.
 */
export function useObjectTableRowEdit<
  T extends DescribableObject,
  RootData extends GenericRootData,
>(
  rowObject: T,
  onSubmitChange?: (
    newValue: GetChildObjects<RootData>,
    previousValue: GetChildObjects<RootData>,
  ) => void,
): UseObjectTableRowEditReturn<T> {
  const [isEditing, startEditMode, endEditMode] = useBoolean(false);
  const [editedObjectValue, setEditedObjectValue] = useState<T>(rowObject);
  const [previousObjectValue, setPreviousObjectValue] = useState<T>(rowObject);
  // Outside edit mode the row shows its current data, so a refetch that
  // changes a value reaches the screen. An edit starts from that data.
  const shownObjectValue = isEditing ? editedObjectValue : rowObject;

  const onStartEdit = (): void => {
    setEditedObjectValue(rowObject);
    setPreviousObjectValue(rowObject);
    startEditMode();
  };
  const onSaveEdit = (): void => {
    onSubmitChange?.(
      editedObjectValue as GetChildObjects<RootData>,
      previousObjectValue as GetChildObjects<RootData>,
    );
    endEditMode();
  };
  const onCancelEdit = (): void => {
    setEditedObjectValue(rowObject);
    endEditMode();
  };
  const onFieldChange = (fieldKey: StringKeyOf<T>, newValue: unknown): void => {
    setEditedObjectValue((prevObject) => {
      return { ...prevObject, [fieldKey]: newValue };
    });
  };

  return {
    isEditing,
    shownObjectValue,
    onStartEdit,
    onSaveEdit,
    onCancelEdit,
    onFieldChange,
  };
}
