import { Textarea } from "@mantine/core";
import css from "@/views/DataPageView/blocks/PageByline/PageByline.module.css";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

type Props = {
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
      className={css.control}
      classNames={{ input: css.input }}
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
