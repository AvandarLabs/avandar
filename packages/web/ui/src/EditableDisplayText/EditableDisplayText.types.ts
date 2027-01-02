import type { BoxProps } from "@mantine/core";
import type { ReactNode } from "react";

/** Inputs accepted by `EditableDisplayText`. */
export type EditableDisplayTextProps = BoxProps & {
  /** The current text value. This makes the component controlled. */
  value: string;

  /** Called whenever the text changes while editing. */
  onChange: (value: string) => void;

  /**
   * Called when an edit is committed with a changed value: Enter (mod+Enter
   * for a textarea) or clicking away. `previousValue` is the text from before
   * the edit, to show again if the save fails.
   */
  onSave: (value: string, previousValue: string) => void;

  /**
   * Called when an edit ends without a save: Escape, a commit of the value
   * that the edit started with, or a commit while `isSaveDisabled` is set. The
   * value is already restored by then, so callers do not need to reset it.
   */
  onCancel?: () => void;

  /** While set, the text cannot be edited. */
  isSaving?: boolean;

  /** Disables editing entirely. */
  disabled?: boolean;

  /**
   * What the text is, such as "dataset name". It labels the input, and the
   * text announces itself as "Edit {name}".
   */
  name?: string;

  /** Text to show when `value` is empty or whitespace-only. */
  emptyDisplayText?: string;

  /**
   * When set, committing restores the previous value instead of saving, for
   * example when the value is blank.
   */
  isSaveDisabled?: boolean;

  /** Error shown below the text. */
  error?: ReactNode;

  /**
   * Edit in a multi-line textarea. Enter adds a line and mod+Enter saves.
   * @default false
   */
  textarea?: boolean;

  /** Min rows for the textarea. */
  minRows?: number;

  /** Max rows the textarea grows to. */
  maxRows?: number;
};
