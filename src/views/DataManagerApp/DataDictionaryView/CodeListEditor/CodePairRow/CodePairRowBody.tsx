import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import css from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodeListEditor.module.css";
import { CodePairFields } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairFields";
import type { CodePairRowProps } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairRow.types";
import type { ReactNode, Ref } from "react";

type Props = CodePairRowProps & {
  liRef?: Ref<HTMLLIElement>;
  isDragging: boolean;
  hasHandle: boolean;
  renderHandle: (valueName: string) => ReactNode;
};

/** List item layout shared by plain and sortable rows inside `CodePairRow`. */
export function CodePairRowBody(props: Readonly<Props>): ReactNode {
  const { pair, index, canEdit, issue, liRef, isDragging } = props;
  const { t } = useLingui();
  const rowNumber = index + 1;
  const fallbackName = t`value ${rowNumber}`;
  const valueName = pair.label.trim() || pair.code.trim() || fallbackName;

  return (
    <li
      ref={liRef}
      className={css.codeListEditorRow}
      data-dragging={isDragging}
      data-has-handle={props.hasHandle}
      aria-label={valueName}
    >
      {props.renderHandle(valueName)}
      <CodePairFields
        pair={pair}
        canEdit={canEdit}
        onChange={props.onChange}
        onRemove={props.onRemove}
        rowNumber={rowNumber}
        valueName={valueName}
        issue={issue}
      />
      {issue ? (
        // The issue is also an input's accessible description, so its line
        // is hidden from assistive tech.
        <Text
          size="xs"
          aria-hidden
          c={issue.severity === "error" ? "danger" : "dimmed"}
          className={css.codeListEditorRowIssue}
        >
          {issue.message}
        </Text>
      ) : null}
    </li>
  );
}
