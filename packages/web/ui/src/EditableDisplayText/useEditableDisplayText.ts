import { useRef } from "react";
import type { EditableDisplayTextProps } from "./EditableDisplayText.types";

type Params = Pick<
  EditableDisplayTextProps,
  "value" | "onChange" | "onSave" | "onCancel" | "isSaveDisabled"
>;

type EditableHandlers = {
  onEditingChange: (isEditing: boolean) => void;
  onValueCommit: (committedValue: string) => void;
  onValueRevert: () => void;
};

/**
 * Turns Mantine `Editable` commits into `EditableDisplayText` saves. An
 * unchanged commit does nothing, and a commit while `isSaveDisabled` is set
 * restores the value from when editing started.
 */
export function useEditableDisplayText({
  value,
  onChange,
  onSave,
  onCancel,
  isSaveDisabled = false,
}: Params): EditableHandlers {
  const valueAtEditStartRef = useRef(value);

  const onEditingChange = (isEditing: boolean): void => {
    if (isEditing) {
      valueAtEditStartRef.current = value;
    }
  };

  const onValueCommit = (committedValue: string): void => {
    const valueAtEditStart = valueAtEditStartRef.current;
    if (committedValue === valueAtEditStart) {
      return;
    }
    if (isSaveDisabled) {
      onChange(valueAtEditStart);
      onCancel?.();
      return;
    }
    onSave(committedValue, valueAtEditStart);
  };

  const onValueRevert = (): void => {
    onCancel?.();
  };

  return { onEditingChange, onValueCommit, onValueRevert };
}
