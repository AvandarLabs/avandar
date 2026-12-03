import { Text } from "@mantine/core";
import css from "@/views/GisApp/panels/FeatureListDrawer/FeatureListDrawer.module.css";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  isError?: boolean;
};

/** Status or error notice rendered inside the feature list drawer body. */
export function FeatureListMessage({
  children,
  isError = false,
}: Readonly<Props>): ReactNode {
  return (
    <Text
      size="sm"
      c={isError ? "danger" : "dimmed"}
      className={css.featureListMessage}
    >
      {children}
    </Text>
  );
}
