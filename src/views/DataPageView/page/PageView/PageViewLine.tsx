import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import classes from "./PageView.module.css";
import type { ReactNode } from "react";

type Props = {
  text: ReactNode;
  children?: ReactNode;
  onBack?: () => void;
};

/** A quiet line above the reader, with room for its caller's actions. */
export function PageViewLine({ text, children, onBack }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <div className={classes.line}>
      <span>{text}</span>
      {children}
      {onBack ? (
        <Button
          color="neutral"
          variant="subtle"
          size="compact-sm"
          classNames={{ root: classes.back, label: classes.backLabel }}
          onClick={onBack}
        >{t`Back to editing`}</Button>
      ) : null}
    </div>
  );
}
