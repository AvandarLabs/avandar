import { Callout } from "@avandar/ui";
import { IconAlertCircle, IconAlertTriangle } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = Readonly<{
  title: string;
  message: string;

  /** For something to weigh before going on, rather than a failure. */
  isWarning?: boolean;

  /** A button that fixes the problem, when there is one. */
  children?: ReactNode;
}>;

/**
 * A problem or a warning on a page of Find locations, announced as an alert
 * and sized to fit the window.
 */
export function FindLocationsCallout(props: Props): JSX.Element {
  const { children, isWarning = false, message, title } = props;
  const Icon = isWarning ? IconAlertTriangle : IconAlertCircle;
  return (
    <Callout
      color={isWarning ? "warning" : "danger"}
      icon={<Icon size={20} aria-hidden />}
      title={title}
      // Order 4 nests the callout under the page's order 3 heading.
      titleOrder={4}
      titleSize="sm"
      message={message}
      messageSize="sm"
    >
      {children}
    </Callout>
  );
}
