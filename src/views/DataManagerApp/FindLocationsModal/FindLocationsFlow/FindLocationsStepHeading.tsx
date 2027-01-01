import { Title } from "@mantine/core";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

type Props = Readonly<{ children: ReactNode }>;

/**
 * The heading of one page of Find locations. It takes focus when the page
 * opens, so keyboard and screen reader users land on the new page's title
 * after Next or Back.
 */
export function FindLocationsStepHeading({ children }: Props): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  return (
    // Order 3 nests the page under the modal's order 2 title.
    <Title ref={headingRef} order={3} size="h5" tabIndex={-1} data-autofocus>
      {children}
    </Title>
  );
}
