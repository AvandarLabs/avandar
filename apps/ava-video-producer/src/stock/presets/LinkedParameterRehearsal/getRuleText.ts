import type { Input } from "./LinkedParameterRehearsal.schema";

/** An output's rule in full, with the source's own name. */
export function getRuleText({
  output: { multiplier, offset },
  source,
}: Readonly<{
  output: Input["outputs"][number];
  source: Input["source"];
}>): string {
  return `${multiplier} × ${source.label} + (${offset})`;
}
