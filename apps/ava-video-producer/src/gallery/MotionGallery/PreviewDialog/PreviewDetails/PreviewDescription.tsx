import css from "./PreviewDetails.module.css";
import type { Preset } from "../../Preset.types";
import type { ReactNode } from "react";

type Props = {
  preset: Preset;
};

/** The motion's description, the first text in its details column. */
export function PreviewDescription({ preset }: Readonly<Props>): ReactNode {
  return (
    <p className={css.previewDetailsDialogDescription} id="dialog-description">
      {preset.description}
    </p>
  );
}
