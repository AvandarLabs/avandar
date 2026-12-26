import css from "@/views/DataPageView/page/DataPageFrame/DataPageFrame.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { KeyboardEventHandler, ReactNode } from "react";

type Props = {
  style: DataPageDocument.Style;
  children: ReactNode;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
};

/**
 * The sheet a page is on: how wide it is and how big its text is. The editor
 * and published pages both use it. What is inside follows the width of the
 * sheet, not of the window.
 */
export function DataPageFrame(props: Props): ReactNode {
  const { style, children, onKeyDown } = props;
  return (
    <div
      className={css.frame}
      data-page-width={style.width}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  );
}
