import { useLingui } from "@lingui/react/macro";
import { useRef } from "react";
import { PageByline as ReaderByline } from "@/views/DataPageView/blocks/PageByline/PageByline";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import css from "./PageByline.module.css";
import { PageBylineDetails } from "./PageBylineDetails";
import { PageBylineField } from "./PageBylineField";
import type { ReactNode } from "react";

type Field = "subtitle" | "author" | "date";

function useBylineFields(onEnterBody: () => void) {
  const { editor } = useDataPageEditorSession();
  const header = useDataPageAttribute("header");
  const subtitle = useRef<HTMLTextAreaElement>(null);
  const author = useRef<HTMLTextAreaElement>(null);
  const date = useRef<HTMLTextAreaElement>(null);
  const advance = (field: Field) => {
    if (field === "subtitle" && header.author !== undefined) {
      author.current?.focus();
    } else if (field !== "date" && header.date !== undefined) {
      date.current?.focus();
    } else {
      onEnterBody();
    }
  };
  const controlsFor = (field: Field) => {
    const onChange = (value: string) => {
      setDataPageAttribute(editor, {
        name: "header",
        value: {
          ...getDataPageAttribute(editor.state, "header"),
          [field]: value,
        },
        burst: field,
      });
    };
    const onAdvance = () => {
      advance(field);
    };
    return {
      onChange,
      onAdvance,
      input: { subtitle, author, date }[field],
      onUse: (value: string) => {
        onChange(value);
        onAdvance();
      },
    };
  };
  return { header, controlsFor };
}

/** Edits the byline in place, or shows its filled parts in read-only pages. */
export function PageByline({
  onEnterBody,
}: {
  onEnterBody: () => void;
}): ReactNode {
  const { t } = useLingui();
  const { isReadOnly } = useDataPageEditorSession();
  const { header, controlsFor } = useBylineFields(onEnterBody);
  if (isReadOnly) {
    return <ReaderByline header={header} />;
  }
  const author = controlsFor("author");
  const date = controlsFor("date");
  return (
    <>
      {header.subtitle !== undefined ? (
        <div className={css.pageBylineSubtitle}>
          <PageBylineField
            {...controlsFor("subtitle")}
            className={css.pageBylineSubtitleField}
            label={t`Subtitle`}
            value={header.subtitle}
          />
        </div>
      ) : null}
      <PageBylineDetails header={header} author={author} date={date} />
    </>
  );
}
