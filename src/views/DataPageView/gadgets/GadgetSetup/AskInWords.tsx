import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { QuestionField } from "./QuestionField";
import type { ReactNode } from "react";

type Props = {
  question?: string;
  onChange: (answer: { sql: string; question: string }) => void;
  errorMessage?: string;
};

/** Lets an author ask a question, cancel it, or correct and retry it inline. */
export function AskInWords({
  onChange,
  ...questionProps
}: Readonly<Props>): ReactNode {
  const { id: workspaceId } = useCurrentWorkspace();
  return (
    <QuestionField
      key={workspaceId}
      workspaceId={workspaceId}
      onChange={onChange}
      {...questionProps}
    />
  );
}
