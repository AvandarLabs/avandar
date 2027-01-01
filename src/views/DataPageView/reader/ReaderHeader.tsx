import { useLingui } from "@lingui/react/macro";
import { VisuallyHidden } from "@mantine/core";
import cx from "clsx";
import { PageByline } from "../blocks/PageByline/PageByline";
import { PageCoverPicture } from "../blocks/PageCoverPicture/PageCoverPicture";
import { PageLogoPicture } from "../blocks/PageLogoPicture/PageLogoPicture";
import headerClasses from "../page/PageHeader/PageHeader.module.css";
import titleClasses from "../page/PageHeader/PageTitle/PageTitle.module.css";
import classes from "./Reader.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = {
  header: DataPageDocument.Header;
  titleId: string;
};

/** Draws the cover, logo, title and byline that introduce DataPageReader. */
export function ReaderHeader({ header, titleId }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { cover, logo, hideTitle } = header;
  const title = header.title.trim() ? header.title : t`Untitled page`;
  return (
    <header
      className={cx(headerClasses.pageHeader, classes.part)}
      data-page-header=""
    >
      {cover ? <PageCoverPicture picture={cover} /> : null}
      {logo ? <PageLogoPicture picture={logo} /> : null}
      {hideTitle ? (
        <VisuallyHidden component="h1" id={titleId}>
          {title}
        </VisuallyHidden>
      ) : (
        <div className={titleClasses.pageTitle}>
          <h1
            id={titleId}
            className={cx(titleClasses.pageTitleInput, classes.title)}
          >
            {title}
          </h1>
        </div>
      )}
      <PageByline header={header} />
      <div aria-hidden className={headerClasses.pageHeaderSpace} />
    </header>
  );
}
