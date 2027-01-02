import { useLingui } from "@lingui/react/macro";
import { getLabelFromDataPageType } from "@/views/DataPageView/pageTypes/getLabelFromDataPageType/getLabelFromDataPageType";
import { TemplateDrawing } from "@/views/DataPageView/templates/TemplateDrawing";
import css from "./TemplateChoice.module.css";
import type { DataPageTemplate } from "@/views/DataPageView/templates/DataPageTemplates/DataPageTemplates";
import type { ReactNode } from "react";

/** Shows the preview and label for one starting template. */
export function TemplateChoice({
  template,
  onChoose,
}: {
  template: DataPageTemplate;
  onChoose: () => void;
}): ReactNode {
  const { i18n } = useLingui();
  return (
    <button
      type="button"
      className={css.templateChoice}
      aria-pressed={template.type === "blank"}
      onClick={onChoose}
    >
      <span className={css.templateChoiceDrawing}>
        <TemplateDrawing
          document={template.makeDocument((message) => {
            return i18n._(message);
          })}
        />
      </span>
      <span className={css.templateChoiceLabel}>
        {i18n._(getLabelFromDataPageType(template.type))}
      </span>
      <span className={css.templateChoiceDescription}>
        {i18n._(template.description)}
      </span>
    </button>
  );
}
