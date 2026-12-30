import { Trans } from "@lingui/react/macro";
import { Button, Text } from "@mantine/core";
import type { ReactNode } from "react";

/** Summarizes the active SQL source and offers a return to the data picker. */
export function GadgetQuerySummary(props: {
  question?: string;
  onChoose: () => void;
}): ReactNode {
  return (
    <>
      <Text size="sm">
        {props.question ? (
          <Trans>Set by your question: ''{props.question}''</Trans>
        ) : (
          <Trans>Set in Advanced</Trans>
        )}
      </Text>
      <Button variant="default" onClick={props.onChoose}>
        <Trans>Choose data instead</Trans>
      </Button>
    </>
  );
}
