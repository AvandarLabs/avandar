type LogMethod = (
  details: Readonly<Record<string, unknown>>,
  message: string,
) => void;

/**
 * The logger the work loop and handlers write to. Fastify's `app.log`
 * satisfies it. Details hold ids, types, statuses, counts, and durations,
 * never a payload, an address, a key, or an error message.
 */
export type JobServerLogger = {
  info: LogMethod;
  warn: LogMethod;
  error: LogMethod;
};
