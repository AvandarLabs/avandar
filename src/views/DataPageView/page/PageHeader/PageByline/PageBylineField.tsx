import { Textarea } from "@mantine/core";
import cx from "clsx";
import css from "./PageBylineField.module.css";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

type Props = {
  className?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onAdvance: () => void;
  input: RefObject<HTMLTextAreaElement | null>;
};

function _advanceOnEnter({
  event,
  onAdvance,
}: {
  event: KeyboardEvent<HTMLTextAreaElement>;
  onAdvance: () => void;
}): void {
  if (
    event.key === "Enter" &&
    !event.nativeEvent.isComposing &&
    event.nativeEvent.keyCode !== 229
  ) {
    event.preventDefault();
    onAdvance();
  }
}

/** Edits one byline field and advances when the user presses Enter. */
export function PageBylineField({
  className,
  label,
  value,
  onChange,
  onAdvance,
  input,
}: Props): ReactNode {
  return (
    <Textarea
      autosize
      minRows={1}
      variant="unstyled"
      data-page-byline-field
      ref={input}
      className={cx(css.pageBylineFieldControl, className)}
      classNames={{ input: css.pageBylineFieldInput }}
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(event) => {
        onChange(event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        _advanceOnEnter({ event, onAdvance });
      }}
    />
  );
}
