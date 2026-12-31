import { Trans, useLingui } from "@lingui/react/macro";
import { Collapse } from "@mantine/core";
import { useId, useRef, useState } from "react";
import css from "./PictureDescription.module.css";
import type { ReactNode } from "react";

const COLLAPSE_DURATION_MS = 160;

type Props = {
  value: string;
  onSave: (value: string) => void;
  onEscape?: () => void;
};

/** Lets an author describe an otherwise undescribed picture. */
export function PictureDescription({
  value,
  onSave,
  onEscape,
}: Props): ReactNode {
  const { t } = useLingui();
  const id = useId();
  const cancelled = useRef(false);
  const isOpen = value.trim() === "";
  const [fieldState, setFieldState] = useState({
    storedValue: value,
    draft: value,
  });
  const { draft, storedValue } = fieldState;
  if (storedValue !== value) {
    // Keep the outgoing text during collapse. Undo starts from the restored
    // value.
    setFieldState({ storedValue: value, draft: isOpen ? value : draft });
  }

  return (
    <Collapse
      animateOpacity={false}
      expanded={isOpen}
      keepMounted={false}
      transitionDuration={COLLAPSE_DURATION_MS}
    >
      <div className={css.description}>
        <input
          aria-label={t`Describe this picture`}
          aria-describedby={id}
          data-picture-description={isOpen ? "" : undefined}
          placeholder={t`Describe this picture`}
          value={draft}
          onChange={(event) => {
            setFieldState({
              storedValue: value,
              draft: event.currentTarget.value,
            });
          }}
          onBlur={() => {
            if (isOpen && !cancelled.current) {
              onSave(draft);
            }
            cancelled.current = false;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              const field = event.currentTarget;
              const row = field.closest("[data-page-row]");
              const fields = row
                ? [
                    ...row.querySelectorAll<HTMLInputElement>(
                      "[data-picture-description]",
                    ),
                  ].filter((item) => {
                    return item.closest("[data-page-row]") === row;
                  })
                : [];
              const nextField = fields[fields.indexOf(field) + 1];
              cancelled.current = true;
              onSave(draft);
              if (nextField) {
                nextField.focus();
              } else {
                field.blur();
              }
            }
            if (event.key === "Escape") {
              cancelled.current = true;
              setFieldState({ storedValue: value, draft: value });
              event.currentTarget.blur();
              event.stopPropagation();
              onEscape?.();
            }
          }}
        />
        <span id={id}>
          <Trans>People who cannot see it will hear this.</Trans>
        </span>
      </div>
    </Collapse>
  );
}
