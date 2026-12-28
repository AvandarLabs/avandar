/** Ava HTTP error used by shared. */
export class AvaHTTPError extends Error {
  constructor(
    public override readonly message: string,
    public readonly httpCode: number,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}
