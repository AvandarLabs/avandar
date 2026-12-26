import { Text } from "@react-email/components";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
};

/** Renders email paragraph. */
export function EmailParagraph({ children }: Props): React.JSX.Element {
  return <Text style={styles.paragraph}>{children}</Text>;
}

const styles = {
  paragraph: {
    fontSize: "16px",
    lineHeight: "26px",
  },
};
