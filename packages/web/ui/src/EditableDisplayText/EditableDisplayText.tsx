import { Input } from "@mantine/core";
import { useId } from "react";
import classes from "./EditableDisplayText.module.css";
import { EditableDisplayTextControl } from "./EditableDisplayTextControl/EditableDisplayTextControl";
import type { EditableDisplayTextProps as Props } from "./EditableDisplayText.types";

/**
 * Controlled inline text built on Mantine's `Editable`, for labels or
 * descriptions such as a dataset title or dictionary name. Clicking or
 * focusing swaps in an input with matching typography; Enter (mod+Enter for
 * a textarea) or blur saves, and Escape cancels without extra buttons.
 */
export function EditableDisplayText({
  error,
  ...controlProps
}: Readonly<Props>): JSX.Element {
  const errorId = useId();
  return (
    <div className={classes.editableDisplayTextWrapper}>
      <EditableDisplayTextControl
        {...controlProps}
        errorId={error ? errorId : undefined}
      />
      {error ? (
        <Input.Error id={errorId} role="alert">
          {error}
        </Input.Error>
      ) : null}
    </div>
  );
}
