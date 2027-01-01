import css from "./PageByline.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

/** Shows the filled-in byline parts to a page reader. */
export function PageByline({
  header,
}: {
  header: DataPageDocument.Header;
}): ReactNode {
  const { subtitle, author, date } = header;
  return (
    <>
      {subtitle ? (
        <div className={css.pageBylineSubtitle}>{subtitle}</div>
      ) : null}
      {author || date ? (
        <div className={css.pageBylineDetails}>
          {author ? <span>{author}</span> : null}
          {date ? <span>{date}</span> : null}
        </div>
      ) : null}
    </>
  );
}
