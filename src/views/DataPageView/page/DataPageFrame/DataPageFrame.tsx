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
 * and published pages both use it. Its contents follow the selected width.
 */
export function DataPageFrame({
  style,
  children,
  onKeyDown,
}: Props): ReactNode {
  return (
    <div
      className={css.dataPageFrame}
      data-page-width={style.width}
      data-page-theme={style.theme}
      data-page-typography={style.typography}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  );
}
