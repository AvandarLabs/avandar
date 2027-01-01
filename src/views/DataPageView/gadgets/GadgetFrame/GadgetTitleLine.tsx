import { useLingui } from "@lingui/react/macro";
import { Text, Textarea } from "@mantine/core";
import css from "./GadgetTitleLine.module.css";
import type { ReactNode } from "react";

type Props = {
  title: string;
  name?: string;
  hidden?: boolean;
  mode: "edit" | "read" | "print";
  isNumber: boolean;
  /** Absent when the name cannot be changed. */
  onName?: (name: string) => void;
  children?: ReactNode;
};

/** Shows the block title and editor controls on one line. */
export function GadgetTitleLine({
  title,
  name,
  hidden,
  mode,
  isNumber,
  onName,
  children,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <div className={css.line}>
      {!hidden &&
        (mode === "edit" && onName ? (
          <Textarea
            autosize
            minRows={1}
            className={`${css.input} ${isNumber ? css.numberInput : ""}`}
            aria-label={t`Title`}
            placeholder={title}
            value={name ?? ""}
            onChange={(event) => {
              return onName(event.currentTarget.value);
            }}
          />
        ) : name || title ? (
          <Text component="span" className={isNumber ? css.number : css.title}>
            {name || title}
          </Text>
        ) : null)}
      {children}
    </div>
  );
}
