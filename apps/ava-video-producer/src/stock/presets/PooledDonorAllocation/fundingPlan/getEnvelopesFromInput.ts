import { ENVELOPE } from "../fundingStage.constants";
import type { Input } from "../PooledDonorAllocation.schema";

/** The place of one request's envelope. */
export type EnvelopePlace = {
  x: number;
  width: number;
  /** Its upper edge, which the credits stand over. */
  top: number;
};

/** The envelopes of all requests, fanned out or in one line. */
export function getEnvelopesFromInput({
  requests,
  envelopeArrangement,
}: Readonly<Pick<Input, "requests" | "envelopeArrangement">>): EnvelopePlace[] {
  const pitch = ENVELOPE.span / requests.length;
  return requests.map((_, index) => {
    const steps = Math.abs(index - (requests.length - 1) / 2);
    const drop = envelopeArrangement === "fan" ? steps * ENVELOPE.fanStep : 0;
    return {
      x: ENVELOPE.left + index * pitch,
      width: pitch - ENVELOPE.gap,
      top: ENVELOPE.top + drop,
    };
  });
}
