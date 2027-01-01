import { DesktopUnfinishedSignOutAlert } from "./DesktopUnfinishedSignOutAlert";
import type { ReactNode } from "react";

type Props = Readonly<{
  hasSignOutError: boolean;
  /** The alert of the session part offers no Retry button. */
  isRetryRefused: boolean;
}>;

/**
 * Says only whether a sign-out is unfinished.
 *
 * Rendered by `DesktopAccountSection`.
 */
export function DesktopLockedStoreNotice({
  hasSignOutError,
  isRetryRefused,
}: Props): ReactNode {
  return hasSignOutError ? (
    <DesktopUnfinishedSignOutAlert isRetryRefused={isRetryRefused} />
  ) : null;
}
