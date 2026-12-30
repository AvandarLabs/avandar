import { useEffect, useRef } from "react";
import classes from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlockPart.module.css";
import { AgentDataPageStatusMessage } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageStatusMessage";
import type { AgentDataPageCardStatus } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import type { ReactNode } from "react";

/**
 * Where a card's outcome is announced. It holds only the message, so a
 * screen reader does not read the link or Retry. When the user's control
 * has just unmounted, focus moves here so keyboard users keep their place.
 */
export function AgentDataPageStatusRegion({
  status,
}: {
  status: AgentDataPageCardStatus | undefined;
}): ReactNode {
  const regionRef = useRef<HTMLDivElement>(null);
  const outcome = status?.status;
  const shownOutcome = useRef(outcome);
  useEffect(() => {
    if (shownOutcome.current === outcome) {
      return;
    }
    shownOutcome.current = outcome;
    const region = regionRef.current;
    const focused = document.activeElement;
    if (
      region &&
      (focused === document.body || region.parentElement?.contains(focused))
    ) {
      region.focus();
    }
  }, [outcome]);
  return (
    <div ref={regionRef} role="status" tabIndex={-1} className={classes.status}>
      {status ? <AgentDataPageStatusMessage status={status} /> : null}
    </div>
  );
}
