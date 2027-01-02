import { Trans, useLingui } from "@lingui/react/macro";
import { Collapse } from "@mantine/core";
import { useId } from "react";
import css from "./PictureDescription.module.css";
import { usePictureDescriptionField } from "./usePictureDescriptionField";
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
  const isOpen = value.trim() === "";
  const field = usePictureDescriptionField({ value, isOpen, onSave, onEscape });

  return (
    <Collapse
      animateOpacity={false}
      expanded={isOpen}
      keepMounted={false}
      transitionDuration={COLLAPSE_DURATION_MS}
    >
      <div className={css.pictureDescription}>
        <input
          aria-label={t`Describe this picture`}
          aria-describedby={id}
          data-picture-description={isOpen ? "" : undefined}
          placeholder={t`Describe this picture`}
          {...field}
        />
        <span id={id}>
          <Trans>People who cannot see it will hear this.</Trans>
        </span>
      </div>
    </Collapse>
  );
}
