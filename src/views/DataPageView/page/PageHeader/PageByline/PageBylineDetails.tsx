import { useLingui } from "@lingui/react/macro";
import { AuthorSuggestion } from "./AuthorSuggestion";
import { DateSuggestion } from "./DateSuggestion";
import css from "./PageBylineDetails.module.css";
import { PageBylineField } from "./PageBylineField";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ComponentProps, ReactNode } from "react";

type FieldControls = Omit<
  ComponentProps<typeof PageBylineField>,
  "label" | "value"
> & {
  onUse: (value: string) => void;
};

/** Shows the enabled author and date fields and their suggested values. */
export function PageBylineDetails({
  header,
  author,
  date,
}: {
  header: DataPageDocument.Header;
  author: FieldControls;
  date: FieldControls;
}): ReactNode {
  const { t } = useLingui();
  return header.author !== undefined || header.date !== undefined ? (
    <div className={css.pageBylineDetails}>
      {header.author !== undefined ? (
        <div className={css.pageBylineDetailsField}>
          <PageBylineField
            {...author}
            label={t`Author`}
            value={header.author}
          />
          {!header.author ? <AuthorSuggestion onUse={author.onUse} /> : null}
        </div>
      ) : null}
      {header.date !== undefined ? (
        <div className={css.pageBylineDetailsField}>
          <PageBylineField {...date} label={t`Date`} value={header.date} />
          {!header.date ? <DateSuggestion onUse={date.onUse} /> : null}
        </div>
      ) : null}
    </div>
  ) : null;
}
