import { IconAlertCircle } from "@tabler/icons-react";
import css from "./TokenRowFitIssue.module.css";
import type { TokenRowFitGuidance } from "../getFitIssuesForTokenRow";
import type { ReactNode } from "react";

type Props = Readonly<{
  guidance: TokenRowFitGuidance;
}>;

/**
 * Explains why a highlighted token row causes a text-fit failure and tells the
 * user what to change on this control to fix it.
 */
export function TokenRowFitIssue({ guidance }: Props): ReactNode {
  return (
    <div
      className={css.tokenRowFitIssue}
      role="alert"
      data-token-fit-guidance="true"
    >
      <IconAlertCircle
        className={css.tokenRowFitIssueIcon}
        size={16}
        aria-hidden="true"
      />
      <div className={css.tokenRowFitIssueBody}>
        <p className={css.tokenRowFitIssueText}>{guidance.summary}</p>
        <p className={css.tokenRowFitIssueText}>
          <strong>{"How to fix: "}</strong>
          {guidance.howToFix}
        </p>
      </div>
    </div>
  );
}
