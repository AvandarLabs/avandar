import { SyncBindError } from "@avandar/sync";
import type { SyncBindErrorCode } from "@avandar/sync";

type SyncApplyErrorOptions = Readonly<{
  code: SyncBindErrorCode;
  reason: string;
  message: string;
  hint?: string;
  operationId: string;
  table: string;
}>;

/**
 * Says why a web save did not go through. Branch on `reason`, and on `hint`
 * for a database rule that has one.
 *
 * The `message` is a translated sentence for the reason. For a save that a
 * database rule refused, it is the text of that rule as the database wrote it:
 * in English, and sometimes too technical to show to a person.
 *
 * The `code` is the one that a save through a sync host would have, so a caller
 * that handles a `SyncBindError` needs no extra case for the web.
 */
export class SyncApplyError extends SyncBindError {
  /**
   * The server's reason for a refusal, for example `unavailable`. It is
   * `update_required` when the server no longer understands this page, and
   * `unconfirmed` when its answer does not hold the saved record.
   */
  readonly reason: string;
  readonly hint: string | undefined;

  constructor(options: SyncApplyErrorOptions) {
    super(options);
    this.name = "SyncApplyError";
    this.reason = options.reason;
    this.hint = options.hint;
  }
}
