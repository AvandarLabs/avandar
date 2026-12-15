import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { IconArrowsLeftRight } from "@tabler/icons-react";
import css from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodeListEditor.module.css";
import { CodePairOptions } from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairOptions";
import type {
  CodePairIssue,
  CodePairRowProps,
} from "@/views/DataManagerApp/DataDictionaryView/CodeListEditor/CodePairRow/CodePairRow.types";
import type { ReactNode } from "react";

type Props = Pick<
  CodePairRowProps,
  "pair" | "canEdit" | "onChange" | "onRemove"
> & {
  rowNumber: number;
  valueName: string;
  issue: CodePairIssue | undefined;
};

/** Which input a pair issue is about. */
function _isIssueOnInput(
  options: Readonly<{
    issue: CodePairIssue | undefined;
    input: "code" | "label";
  }>,
): boolean {
  const { issue, input } = options;
  if (issue?.severity !== "error") {
    return false;
  }
  if (input === "code") {
    return (
      issue.type === "code_not_unique" || issue.type === "code_pair_incomplete"
    );
  }
  return issue.type === "label_not_unique";
}

/** Whether a pair issue is a warning about the label input. */
function _isWarningOnLabel(
  options: Readonly<{
    issue: CodePairIssue | undefined;
    input: "code" | "label";
  }>,
): boolean {
  return options.issue?.severity === "warning" && options.input === "label";
}

type BuildIssuePropsResult = {
  error: string | undefined;
  errorProps: { className?: string };
  description: string | undefined;
  descriptionProps: { className?: string };
};

/**
 * Mantine owns aria-invalid and aria-describedby on its inputs. Passing the
 * message as `error` sets both, and the element it renders is hidden because
 * the row shows the same message on its own issue line. A warning is not an
 * error, so it goes in as the input's description instead, hidden the same
 * way, and the label input still reads it without being marked invalid.
 */
function _buildIssueProps(
  options: Readonly<{
    issue: CodePairIssue | undefined;
    input: "code" | "label";
  }>,
): BuildIssuePropsResult {
  return {
    error: _isIssueOnInput(options) ? options.issue?.message : undefined,
    errorProps: { className: css.codeListEditorIssueDescription },
    description: _isWarningOnLabel(options)
      ? options.issue?.message
      : undefined,
    descriptionProps: { className: css.codeListEditorIssueDescription },
  };
}

/** Source, target, and option inputs rendered inside `CodePairRowBody`. */
export function CodePairFields(props: Readonly<Props>): ReactNode {
  const { pair, canEdit, onChange, issue } = props;
  const { t } = useLingui();
  const rowNumber = props.rowNumber;

  return (
    <>
      <TextInput
        aria-label={t`Source value ${rowNumber}`}
        {..._buildIssueProps({ issue, input: "code" })}
        value={pair.code}
        disabled={!canEdit}
        className={css.codeListEditorCode}
        onChange={(event) => {
          onChange({ ...pair, code: event.currentTarget.value });
        }}
      />
      <IconArrowsLeftRight
        size={14}
        aria-hidden
        className={css.codeListEditorArrow}
      />
      <TextInput
        aria-label={t`Target value ${rowNumber}`}
        {..._buildIssueProps({ issue, input: "label" })}
        value={pair.label}
        disabled={!canEdit}
        onChange={(event) => {
          onChange({ ...pair, label: event.currentTarget.value });
        }}
      />
      <CodePairOptions
        pair={pair}
        canEdit={canEdit}
        onChange={onChange}
        onRemove={props.onRemove}
        rowNumber={rowNumber}
        valueName={props.valueName}
      />
    </>
  );
}
