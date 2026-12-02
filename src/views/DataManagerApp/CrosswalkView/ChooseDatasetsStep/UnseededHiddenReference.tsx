import { Callout } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";

/** Why Next is unavailable: the hidden reference has no columns yet. */
export function UnseededHiddenReference(): ReactNode {
  const { t } = useLingui();
  return (
    <Callout
      color="warning"
      titleOrder={3}
      titleSize="sm"
      messageSize="sm"
      title={t`The reference layout isn't set up yet`}
      message={t`The reference layout holds only datasets you can't open, and its columns haven't been set up. Ask someone who can open them to continue this crosswalk.`}
    />
  );
}
