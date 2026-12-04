import { Icon } from "../Icon";
import css from "./MotionCardPreview.module.css";
import type { ReactNode } from "react";

type Props = {
  /** Referenced by the card button's `aria-describedby`. */
  id: string;
};

/** Marks a motion card whose built-in examples have a text fit error. */
export function CatalogErrorBadge({ id }: Readonly<Props>): ReactNode {
  return (
    <span
      className={css.motionCardPreviewCatalogError}
      id={id}
      title="A built-in example has a text fit error"
    >
      <Icon name="close" size={16} />
      <span className="sr-only">A built-in example has a text fit error</span>
    </span>
  );
}
