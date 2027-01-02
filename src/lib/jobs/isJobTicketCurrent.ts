import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";

/**
 * Whether the session a job operation started in is still the signed-in, ready
 * one. Check it after every await of work that reads, writes, or shows
 * something for that session, such as the refresh after a finished run.
 */
export function isJobTicketCurrent(ticket: Readonly<JobTicket>): boolean {
  return (
    !JobSession.isTransitioning() &&
    JobSession.getSnapshot().state === "ready" &&
    JobSession.isCurrent(ticket.scope, ticket.revision)
  );
}
