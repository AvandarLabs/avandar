import type { ReactNode } from "react";

type Props = {
  className: string;
  hasFitError: boolean;
  hasFontError: boolean;
};

/**
 * The placeholder a card shows while its preview is paused, because the text
 * does not fit the motion or a font failed to load.
 */
export function FitBlockedCardGraphic({
  className,
  hasFitError,
  hasFontError,
}: Readonly<Props>): ReactNode {
  return (
    <span
      className={className}
      data-card-fit-error={hasFitError ? "true" : undefined}
      data-card-font-error={hasFontError ? "true" : undefined}
    >
      {hasFitError
        ? "Preview paused: text doesn't fit"
        : "Preview paused: font unavailable"}
    </span>
  );
}
