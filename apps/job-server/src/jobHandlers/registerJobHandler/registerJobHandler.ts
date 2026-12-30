import type {
  JobHandler,
  RegisteredJobHandler,
} from "@job-server/jobHandlers/JobHandler.types";

/**
 * Wraps a typed handler so handlers of every job type share one list. The
 * returned `prepare` parses the stored payload and state once, then runs the
 * handler with them and the context the work loop supplies.
 */
export function registerJobHandler<Payload, State>(
  handler: JobHandler<Payload, State>,
): RegisteredJobHandler {
  return {
    jobType: handler.jobType,
    prepare: (stored) => {
      const payload = handler.parsePayload(stored.payload);
      const state = handler.parseState(stored.state);
      return async (context) => {
        return await handler.run({ ...context, payload, state });
      };
    },
  };
}
