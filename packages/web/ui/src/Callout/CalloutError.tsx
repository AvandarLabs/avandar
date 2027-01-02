import { CalloutBase } from "./CalloutBase/CalloutBase";
import type { CalloutProps } from "./Callout.types";

type Props = Omit<CalloutProps, "color">;

/** Renders a danger/error variant of `Callout`. */
export function CalloutError({ ...calloutProps }: Props): JSX.Element {
  return <CalloutBase color="danger" {...calloutProps} />;
}
