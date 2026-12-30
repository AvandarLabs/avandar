import css from "./FitSaveWarning.module.css";
import type { ReactNode } from "react";

type Props = {
  message: string;
};

/** The warning under the fit report that a save will keep the fit problem. */
export function FitSaveWarning({ message }: Readonly<Props>): ReactNode {
  return (
    <p
      className={css.fitSaveWarningBanner}
      role="status"
      data-fit-save-warning="true"
    >
      {message}
    </p>
  );
}
