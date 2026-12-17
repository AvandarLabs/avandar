import { Editable } from "@mantine/core";
import classes from "./EditableDisplayText.module.css";

type Props = {
  name?: string;
  isTextarea: boolean;
};

/** Puts the cursor after the text. A new textarea starts it before. */
function _moveCursorToEnd(textarea: HTMLTextAreaElement | null): void {
  textarea?.setSelectionRange(textarea.value.length, textarea.value.length);
}

/** The input or textarea `EditableDisplayText` swaps in while editing. */
export function EditableDisplayTextField({
  name,
  isTextarea,
}: Readonly<Props>): JSX.Element {
  const fieldProps = { "aria-label": name, className: classes.input };
  return isTextarea ? (
    <Editable.Textarea {...fieldProps} ref={_moveCursorToEnd} />
  ) : (
    <Editable.Input {...fieldProps} />
  );
}
