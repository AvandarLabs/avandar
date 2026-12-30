import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  id: string;
  copyingId: string | undefined;
  onKeep: (id: string) => Promise<void>;
};

/** Lets the conflict band and held version rows copy the selected edit. */
export function KeepHeldVersionButton(props: Readonly<Props>): ReactNode {
  const { id, copyingId, onKeep } = props;
  const { t } = useLingui();
  return (
    <Button
      variant="default"
      size="compact-sm"
      loading={copyingId === id}
      disabled={copyingId !== undefined && copyingId !== id}
      onClick={() => {
        void onKeep(id);
      }}
    >{t`Keep mine as a copy`}</Button>
  );
}
