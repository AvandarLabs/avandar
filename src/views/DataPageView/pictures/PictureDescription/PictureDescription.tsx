import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useRef, useState } from "react";
import css from "./PictureDescription.module.css";
import type { ReactNode } from "react";

type Props = { value: string; onSave: (value: string) => void; onEscape?: () => void };

/** Lets an author describe an otherwise undescribed picture. */
export function PictureDescription({ value, onSave, onEscape }: Props): ReactNode {
  if (value.trim()) return null;
  return <DescriptionField key={value} value={value} onSave={onSave} onEscape={onEscape} />;
}

function DescriptionField({ value, onSave, onEscape }: Props): ReactNode {
  const { t } = useLingui();
  const id = useId();
  const cancelled = useRef(false);
  const [draft, setDraft] = useState(value);
  return <div className={css.description}>
    <input data-picture-description aria-label={t`Describe this picture`} aria-describedby={id} placeholder={t`Describe this picture`} value={draft} onChange={(event) => { setDraft(event.currentTarget.value); }} onBlur={() => { if (!cancelled.current) onSave(draft); cancelled.current = false; }} onKeyDown={(event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        const field = event.currentTarget;
        const row = field.closest("[data-page-row]");
        const fields = row ? [...row.querySelectorAll<HTMLInputElement>("[data-picture-description]")].filter((item) => item.closest("[data-page-row]") === row) : [];
        const next = fields[fields.indexOf(field) + 1];
        cancelled.current = true;
        onSave(draft);
        if (next) next.focus(); else field.blur();
      }
      if (event.key === "Escape") { cancelled.current = true; setDraft(value); event.currentTarget.blur(); event.stopPropagation(); onEscape?.(); }
    }} />
    <span id={id}><Trans>People who cannot see it will hear this.</Trans></span>
  </div>;
}
