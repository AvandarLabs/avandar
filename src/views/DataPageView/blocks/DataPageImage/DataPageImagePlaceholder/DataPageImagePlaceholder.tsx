import { useLingui } from "@lingui/react/macro";
import cx from "clsx";
import css from "./DataPageImagePlaceholder.module.css";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  alt: string;
  className?: string;
  style: CSSProperties;
  isMissing: boolean;
  isOptional: boolean;
  onMissingClick?: () => void;
};

/** Reserves space or shows the fallback description for DataPageImage. */
export function DataPageImagePlaceholder({
  alt,
  className,
  style,
  isMissing,
  isOptional,
  onMissingClick,
}: Props): ReactNode {
  const { t } = useLingui();
  const hasDescription = alt.trim() !== "";
  if (isMissing && !hasDescription && isOptional) {
    return null;
  }
  const text = hasDescription ? alt : t`Picture without a description`;
  if (isMissing && !hasDescription && onMissingClick) {
    return (
      <button
        type="button"
        data-page-picture-placeholder=""
        className={cx(css.dataPageImagePlaceholder, className)}
        style={style}
        onClick={onMissingClick}
      >
        {text}
      </button>
    );
  }
  return (
    <div
      data-page-picture-placeholder=""
      className={cx(css.dataPageImagePlaceholder, className)}
      style={style}
      aria-busy={!isMissing}
      role={isMissing ? "img" : undefined}
      aria-label={isMissing ? text : undefined}
    >
      {isMissing ? text : null}
    </div>
  );
}
