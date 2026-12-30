import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import css from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/CategoricalQueryError/CategoricalQueryError.module.css";
import type { ReactNode } from "react";

type Props = {
  onRetry: () => void;
};

/**
 * The message and retry button `CategoricalControls` shows when a column's
 * category values cannot be loaded.
 */
export function CategoricalQueryError({ onRetry }: Readonly<Props>): ReactNode {
  return (
    <div className={css.categoricalErrorRow}>
      <p className={css.categoricalCaption}>
        <Trans>Could not load category values.</Trans>
      </p>
      <Button size="compact-xs" variant="subtle" onClick={onRetry}>
        <Trans>Retry</Trans>
      </Button>
    </div>
  );
}
