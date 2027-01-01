import { useLingui } from "@lingui/react/macro";
import { Button, Textarea } from "@mantine/core";
import { useRef } from "react";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { PageByline as ReaderByline } from "@/views/DataPageView/blocks/PageByline/PageByline";
import css from "@/views/DataPageView/blocks/PageByline/PageByline.module.css";
import { getDataPageAttribute, setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { useDataPageAttribute, useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { KeyboardEvent, ReactNode } from "react";

type Field = "subtitle" | "author" | "date";

function AuthorSuggestion({ onUse }: { onUse: (name: string) => void }): ReactNode {
  const { t } = useLingui();
  const [profile] = useCurrentUserProfile();
  const name = profile?.fullName;
  return name ? <Button variant="subtle" color="neutral" size="compact-xs" onClick={() => onUse(name)}>{t`Use "${name}"`}</Button> : null;
}

/** Edits the byline in place, or shows its filled parts in read-only pages. */
export function PageByline({ onEnterBody }: { onEnterBody: () => void }): ReactNode {
  const { t, i18n } = useLingui();
  const { editor, isReadOnly } = useDataPageEditorSession();
  const header = useDataPageAttribute("header");
  const subtitle = useRef<HTMLTextAreaElement>(null);
  const author = useRef<HTMLTextAreaElement>(null);
  const date = useRef<HTMLTextAreaElement>(null);
  if (isReadOnly) {
    return <ReaderByline header={header} />;
  }
  const setField = (field: Field, value: string) => {
    setDataPageAttribute(editor, { name: "header", value: { ...getDataPageAttribute(editor.state, "header"), [field]: value }, burst: field });
  };
  const advance = (field: Field) => {
    if (field === "subtitle" && header.author !== undefined) {
      author.current?.focus();
    } else if (field !== "date" && header.date !== undefined) {
      date.current?.focus();
    } else {
      onEnterBody();
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>, field: Field) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
      event.preventDefault();
      advance(field);
    }
  };
  return <>
    {header.subtitle !== undefined ? <div className={css.subtitle}><Textarea autosize minRows={1} variant="unstyled" data-page-byline-field ref={subtitle} className={css.control} classNames={{ input: css.input }} aria-label={t`Subtitle`} placeholder={t`Subtitle`} value={header.subtitle} onChange={(event) => setField("subtitle", event.currentTarget.value)} onKeyDown={(event) => onKeyDown(event, "subtitle")} /></div> : null}
    {header.author !== undefined || header.date !== undefined ? <div className={css.details}>
      {header.author !== undefined ? <div className={css.field}><Textarea autosize minRows={1} variant="unstyled" data-page-byline-field ref={author} className={css.control} classNames={{ input: css.input }} aria-label={t`Author`} placeholder={t`Author`} value={header.author} onChange={(event) => setField("author", event.currentTarget.value)} onKeyDown={(event) => onKeyDown(event, "author")} />{!header.author ? <AuthorSuggestion onUse={(name) => { setField("author", name); advance("author"); }} /> : null}</div> : null}
      {header.date !== undefined ? <div className={css.field}><Textarea autosize minRows={1} variant="unstyled" data-page-byline-field ref={date} className={css.control} classNames={{ input: css.input }} aria-label={t`Date`} placeholder={t`Date`} value={header.date} onChange={(event) => setField("date", event.currentTarget.value)} onKeyDown={(event) => onKeyDown(event, "date")} />{!header.date ? <Button variant="subtle" color="neutral" size="compact-xs" onClick={() => { setField("date", new Intl.DateTimeFormat(i18n.locale, { dateStyle: "long" }).format(new Date())); advance("date"); }}>{t`Use today`}</Button> : null}</div> : null}
    </div> : null}
  </>;
}
