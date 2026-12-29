import { Heading } from "@react-email/components";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  children: ReactNode;
  order?: 1 | 2 | 3 | 4 | 5 | 6;
  style?: CSSProperties;
};

/** Renders email heading. */
export function EmailHeading({
  children,
  order = 2,
  style,
}: Props): React.JSX.Element {
  return (
    <Heading
      as={`h${order}`}
      style={{
        ...styles.heading,
        ...style,
      }}
    >
      {children}
    </Heading>
  );
}

const styles = {
  heading: {
    textAlign: "center" as const,
  },
};
