import { useLingui } from "@lingui/react/macro";
import { getDataPageTypeLabel } from "@/views/DataPageView/pageTypes/getDataPageTypeLabel/getDataPageTypeLabel";
import { TemplateDrawing } from "@/views/DataPageView/templates/TemplateDrawing";
import css from "./BlankPageChoices.module.css";
import type { DataPageTemplate } from "@/views/DataPageView/templates/DataPageTemplates";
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
      className={css.choice}
      aria-pressed={template.type === "blank"}
      onClick={onChoose}
    >
      <span className={css.drawing}>
        <TemplateDrawing
          document={template.makeDocument((message) => {
            return i18n._(message);
          })}
        />
      </span>
      <span className={css.label}>
        {i18n._(getDataPageTypeLabel(template.type))}
      </span>
      <span className={css.description}>{i18n._(template.description)}</span>
    </button>
  );
}
