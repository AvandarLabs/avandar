import { useLingui } from "@lingui/react/macro";
import { useEditorState } from "@tiptap/react";
import { useRef } from "react";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { applyTemplate } from "@/views/DataPageView/page/BlankPageChoices/applyTemplate";
import css from "@/views/DataPageView/page/BlankPageChoices/BlankPageChoices.module.css";
import { isBlankPage } from "@/views/DataPageView/page/BlankPageChoices/isBlankPage";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { getDataPageTypeLabel } from "@/views/DataPageView/pageTypes/getDataPageTypeLabel/getDataPageTypeLabel";
import { DataPageTemplates } from "@/views/DataPageView/templates/DataPageTemplates";
import { TemplateDrawing } from "@/views/DataPageView/templates/TemplateDrawing";
import type { DataPageTemplate } from "@/views/DataPageView/templates/DataPageTemplates";
import type { ReactNode } from "react";

/** Offers starting templates until the page has body content. */
export function BlankPageChoices(): ReactNode {
  const { i18n, t } = useLingui();
  const { editor, isReadOnly, interactions, saving } = useDataPageEditorSession();
  const container = useRef<HTMLDivElement>(null);
  const isEmpty = useEditorState({ editor, selector: ({ editor: active }) => isBlankPage(active.state.doc) });
  if (!isEmpty || isReadOnly) return null;
  const choose = (template: DataPageTemplate) => {
    const status = saving?.getSnapshot().status;
    if (editor.isDestroyed || !editor.isEditable || isReadOnly || status === "stale" || status === "refused" || !isBlankPage(editor.state.doc)) return;
    const title = getDataPageAttribute(editor.state, "header").title;
    const frame = container.current?.closest("[data-page-width]") ?? container.current?.parentElement;
    if (template.type !== "blank") {
      applyTemplate(editor, { template, translate: (message) => i18n._(message) });
      const label = i18n._(getDataPageTypeLabel(template.type));
      interactions.announce(t`${label} added. Fill each spot, and delete what you do not need.`);
    }
    frame?.scrollIntoView?.({ block: "start" });
    if (!title || template.type === "blank") {
      const titleField = frame?.querySelector<HTMLTextAreaElement>("[data-page-title]");
      if (titleField) titleField.focus({ preventScroll: true });
      else focusDataPage(editor);
    } else {
      focusDataPage(editor);
    }
  };
  return <div ref={container} className={css.choices}>
    <p className={css.intro}>{t`This page is blank. Start typing, or pick a template.`}</p>
    <div role="group" aria-label={t`Start with`} className={css.group}>
      {DataPageTemplates.map((template) => <button key={template.type} type="button" className={css.choice} aria-pressed={template.type === "blank"} onClick={() => choose(template)}>
        <span className={css.drawing}><TemplateDrawing document={template.makeDocument((message) => i18n._(message))} /></span>
        <span className={css.label}>{i18n._(getDataPageTypeLabel(template.type))}</span>
        <span className={css.description}>{i18n._(template.description)}</span>
      </button>)}
    </div>
  </div>;
}
