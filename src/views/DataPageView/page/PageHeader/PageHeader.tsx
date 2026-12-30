import { PageByline } from "@/views/DataPageView/page/PageHeader/PageByline";
import { PageCover } from "@/views/DataPageView/page/PageHeader/PageCover";
import css from "@/views/DataPageView/page/PageHeader/PageHeader.module.css";
import { PageLogo } from "@/views/DataPageView/page/PageHeader/PageLogo";
import { PageTitle } from "@/views/DataPageView/page/PageHeader/PageTitle/PageTitle";
import type { ReactNode } from "react";

/** Everything over the first block of a page, in reading order. */
export function PageHeader(): ReactNode {
  return (
    <header className={css.pageHeader}>
      <PageCover />
      <PageLogo />
      <PageTitle />
      <PageByline />
    </header>
  );
}
