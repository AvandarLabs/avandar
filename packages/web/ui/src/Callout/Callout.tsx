import { CalloutBase } from "./CalloutBase/CalloutBase";
import { CalloutError } from "./CalloutError";
import { CalloutInfo } from "./CalloutInfo";

/** Callout alert component with `Info` and `Error` compound variants. */
export const Callout = Object.assign(CalloutBase, {
  Info: CalloutInfo,
  Error: CalloutError,
});
