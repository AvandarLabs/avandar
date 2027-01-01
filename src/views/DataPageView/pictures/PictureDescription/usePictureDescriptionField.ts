import { useRef, useState } from "react";
import type { ChangeEventHandler, KeyboardEventHandler } from "react";

type Field = {
  value: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
  onBlur: () => void;
  onKeyDown: KeyboardEventHandler<HTMLInputElement>;
};

type DescriptionDraft = { draft: string; setDraft: (text: string) => void };

function _prepareDescriptionAdvance(field: HTMLInputElement): () => void {
  const row = field.closest("[data-page-row]");
  const fields = row
    ? [
        ...row.querySelectorAll<HTMLInputElement>("[data-picture-description]"),
      ].filter((item) => {
        return item.closest("[data-page-row]") === row;
      })
    : [];
  const nextField = fields[fields.indexOf(field) + 1];
  return () => {
    if (nextField) {
      nextField.focus();
    } else {
      field.blur();
    }
  };
}

function useDescriptionDraft({
  value,
  isOpen,
}: {
  value: string;
  isOpen: boolean;
}): DescriptionDraft {
  const [{ draft, storedValue }, setFieldState] = useState({
    storedValue: value,
    draft: value,
  });
  if (storedValue !== value) {
    // Keep outgoing text during collapse. Undo starts from the restored value.
    setFieldState({ storedValue: value, draft: isOpen ? value : draft });
  }
  return {
    draft,
    setDraft: (text) => {
      setFieldState({ storedValue: value, draft: text });
    },
  };
}

/** Manages the description draft and row navigation for PictureDescription. */
export function usePictureDescriptionField({
  value,
  isOpen,
  onSave,
  onEscape,
}: {
  value: string;
  isOpen: boolean;
  onSave: (value: string) => void;
  onEscape?: () => void;
}): Field {
  const cancelled = useRef(false);
  const { draft, setDraft } = useDescriptionDraft({ value, isOpen });
  return {
    value: draft,
    onChange: (event) => {
      setDraft(event.currentTarget.value);
    },
    onBlur: () => {
      if (isOpen && !cancelled.current) {
        onSave(draft);
      }
      cancelled.current = false;
    },
    onKeyDown: (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        const advance = _prepareDescriptionAdvance(event.currentTarget);
        cancelled.current = true;
        onSave(draft);
        advance();
      }
      if (event.key === "Escape") {
        cancelled.current = true;
        setDraft(value);
        event.currentTarget.blur();
        event.stopPropagation();
        onEscape?.();
      }
    },
  };
}
