import { Text } from "@mantine/core";
import { Fragment } from "react";
import css from "@/components/layouts/AppView/AppViewHeader/AppViewHeader.module.css";
import type { ReactNode } from "react";

type Props = {
  facts: readonly ReactNode[];
};

/** Renders middot-separated record facts in an app view header. */
export function AppViewHeaderFacts({ facts }: Readonly<Props>): ReactNode {
  return (
    <Text
      component="p"
      size="sm"
      c="dimmed"
      className={css.appViewHeaderFacts}
    >
      {facts.map((fact, index) => {
        return (
          // The facts are a fixed, ordered list built by the view, so the
          // index is a stable identity for them.
          <Fragment key={index}>
            {index > 0 ? (
              <span aria-hidden className={css.appViewHeaderFactSeparator}>
                ·
              </span>
            ) : null}
            {fact}
          </Fragment>
        );
      })}
    </Text>
  );
}
