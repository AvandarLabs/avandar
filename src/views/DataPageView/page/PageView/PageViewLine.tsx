import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconEye } from "@tabler/icons-react";
import classes from "./PageViewLine.module.css";
import type { ReactNode } from "react";

type Props = {
  text: ReactNode;
  children?: ReactNode;
  onBack?: () => void;
  variant?: "draft";
};

/** A quiet line above the reader, with room for its caller's actions. */
export function PageViewLine({
  text,
  children,
  onBack,
  variant,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <div className={classes.pageViewLine} data-variant={variant}>
      <span>
        {variant === "draft" ? <IconEye aria-hidden size={14} /> : null}
        {text}
      </span>
      {children}
      {onBack ? (
        <Button
          color="neutral"
          variant="subtle"
          size="compact-sm"
          classNames={{
            root: classes.pageViewLineBack,
            label: classes.pageViewLineBackLabel,
          }}
          onClick={onBack}
        >{t`Back to editing`}</Button>
      ) : null}
    </div>
  );
}
