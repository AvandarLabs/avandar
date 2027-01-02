import { useEffect, useRef } from "react";
import classes from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlockPart.module.css";
import { AgentDashboardStatusMessage } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardStatusMessage";
import type { AgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { ReactNode } from "react";

/**
 * Where a card's outcome is announced. It holds only the message, so a
 * screen reader does not read the link or Retry. When the user's control
 * has just unmounted, focus moves here so keyboard users keep their place.
 */
export function AgentDashboardStatusRegion({
  status,
}: {
  status: AgentDashboardCardStatus | undefined;
}): ReactNode {
  const regionRef = useRef<HTMLDivElement>(null);
  const outcome = status?.status;
  const shownOutcome = useRef(outcome);
  useEffect(
    function focusUpdatedStatus() {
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
    },
    [outcome],
  );
  return (
    <div ref={regionRef} role="status" tabIndex={-1} className={classes.status}>
      {status ? <AgentDashboardStatusMessage status={status} /> : null}
    </div>
  );
}
