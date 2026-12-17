import { Editable, Input } from "@mantine/core";
import { clsx } from "clsx";
import classes from "./EditableDisplayText.module.css";
import { EditableDisplayTextField } from "./EditableDisplayTextField";
import { EditableDisplayTextPreview } from "./EditableDisplayTextPreview";
import { useEditableDisplayText } from "./useEditableDisplayText";
import type { EditableDisplayTextProps as Props } from "./EditableDisplayText.types";

/**
 * Controlled inline text, built on Mantine's `Editable`. The text shows a
 * hover background and a text cursor. Clicking or focusing it swaps in an
 * input with the same typography. Enter (mod+Enter for a textarea) or
 * clicking away saves, and Escape cancels. There is no pencil button and no
 * save or cancel buttons.
 */
export function EditableDisplayText(props: Props): JSX.Element {
  const {
    value,
    onChange,
    onSave: _onSave,
    onCancel: _onCancel,
    isSaving = false,
    disabled = false,
    name,
    emptyDisplayText,
    isSaveDisabled: _isSaveDisabled,
    error,
    textarea = false,
    className,
    ...boxProps
  } = props;
  const handlers = useEditableDisplayText(props);
  return (
    <div className={classes.wrapper}>
      <Editable
        {...boxProps}
        className={clsx(classes.root, className)}
        value={value}
        onChange={onChange}
        {...handlers}
        disabled={disabled}
        readOnly={isSaving}
        multiline={textarea}
        autosize={textarea}
        selectOnFocus={!textarea}
      >
        <EditableDisplayTextField name={name} isTextarea={textarea} />
        <EditableDisplayTextPreview
          value={value}
          name={name}
          emptyDisplayText={emptyDisplayText}
          isTextarea={textarea}
        />
      </Editable>
      {error ? <Input.Error>{error}</Input.Error> : null}
    </div>
  );
}
