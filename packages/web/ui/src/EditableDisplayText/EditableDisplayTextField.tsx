import { Editable } from "@mantine/core";
import classes from "./EditableDisplayTextField.module.css";

type Props = {
  name?: string;
  isTextarea: boolean;
  errorId?: string;
};

/** Puts the cursor after the text. A new textarea starts it before. */
function _moveCursorToEnd(textarea: HTMLTextAreaElement | null): void {
  textarea?.setSelectionRange(textarea.value.length, textarea.value.length);
}

/** The input or textarea `EditableDisplayText` swaps in while editing. */
export function EditableDisplayTextField({
  name,
  isTextarea,
  errorId,
}: Readonly<Props>): JSX.Element {
  const fieldProps = {
    "aria-label": name,
    "aria-invalid": Boolean(errorId) || undefined,
    "aria-describedby": errorId,
    className: classes.editableDisplayTextFieldInput,
  };
  return isTextarea ? (
    <Editable.Textarea {...fieldProps} ref={_moveCursorToEnd} />
  ) : (
    <Editable.Input {...fieldProps} />
  );
}
