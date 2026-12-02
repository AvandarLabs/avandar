import { CalloutBase } from "./CalloutBase";
import type { CalloutProps } from "./Callout.types";

type Props = Omit<CalloutProps, "color">;

/** Renders an informational variant of `Callout`. */
export function CalloutInfo(props: Props): JSX.Element {
  return <CalloutBase color="info" {...props} />;
}
