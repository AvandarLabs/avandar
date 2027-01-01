import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useEditorState } from "@tiptap/react";
import { useRef } from "react";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { applyTemplate } from "@/views/DataPageView/page/BlankPageChoices/applyTemplate/applyTemplate";
import css from "@/views/DataPageView/page/BlankPageChoices/BlankPageChoices.module.css";
import { isBlankPage } from "@/views/DataPageView/page/BlankPageChoices/isBlankPage/isBlankPage";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import { DataPageTemplates } from "@/views/DataPageView/templates/DataPageTemplates/DataPageTemplates";
import { TemplateChoice } from "./TemplateChoice";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageTemplate } from "@/views/DataPageView/templates/DataPageTemplates/DataPageTemplates";
import type { I18n } from "@lingui/core";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

function _canChooseTemplate({
  editor,
  isReadOnly,
  saving,
}: DataPageEditorSession): boolean {
  const status = saving?.getSnapshot().status;
  return (
    !editor.isDestroyed &&
    editor.isEditable &&
    !isReadOnly &&
    status !== "stale" &&
    status !== "refused" &&
    isBlankPage(editor.state.doc)
  );
}

function _chooseTemplate({
  template,
  session,
  container,
  i18n,
}: {
  template: DataPageTemplate;
  session: DataPageEditorSession;
  container: HTMLDivElement | undefined;
  i18n: I18n;
}): void {
  if (!_canChooseTemplate(session)) {
    return;
  }
  const { editor } = session;
  const title = getDataPageAttribute(editor.state, "header").title;
  const frame =
    container?.closest("[data-page-width]") ??
    container?.parentElement ??
    undefined;
  if (template.type !== "blank") {
    applyTemplate(editor, {
      template,
      translate: (message) => {
        return i18n._(message);
      },
    });
    const label = i18n._(getLabelFromDataPageType(template.type));
    session.interactions.announce(
      i18n._(
        msg`${label} added. Fill each spot, and delete what you do not need.`,
      ),
    );
  }
  frame?.scrollIntoView?.({ block: "start" });
  _focusTemplateStart({
    editor,
    frame,
    focusTitle: !title || template.type === "blank",
  });
}

function _focusTemplateStart({
  editor,
  frame,
  focusTitle,
}: {
  editor: Editor;
  frame: Element | undefined;
  focusTitle: boolean;
}): void {
  if (focusTitle) {
    const titleField =
      frame?.querySelector<HTMLTextAreaElement>("[data-page-title]");
    if (titleField) {
      titleField.focus({ preventScroll: true });
    } else {
      focusDataPage(editor);
    }
  } else {
    focusDataPage(editor);
  }
}

/** Offers starting templates until the page has body content. */
export function BlankPageChoices(): ReactNode {
  const { i18n, t } = useLingui();
  const session = useDataPageEditorSession();
  const { editor, isReadOnly } = session;
  const container = useRef<HTMLDivElement>(null);
  const isEmpty = useEditorState({
    editor,
    selector: ({ editor: active }) => {
      return isBlankPage(active.state.doc);
    },
  });
  if (!isEmpty || isReadOnly) {
    return null;
  }

  return (
    <div ref={container} className={css.blankPageChoices}>
      <p
        className={css.blankPageChoicesIntro}
      >{t`This page is blank. Start typing, or pick a template.`}</p>
      <div
        role="group"
        aria-label={t`Start with`}
        className={css.blankPageChoicesGroup}
      >
        {DataPageTemplates.map((template) => {
          return (
            <TemplateChoice
              key={template.type}
              template={template}
              onChoose={() => {
                _chooseTemplate({
                  template,
                  session,
                  container: container.current ?? undefined,
                  i18n,
                });
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
