import { Callout } from "@avandar/ui";
import { List } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import type { ReactNode } from "react";

type MessageCalloutProps = {
  color: "error" | "warning";
  title: string;
  children: ReactNode;
};

/** An alert with a list of publication messages for the share dialog. */
export function MessageCallout({ color, title, children }: Readonly<MessageCalloutProps>): ReactNode {
  return (
    <Callout
      color={color}
      icon={<IconAlertTriangle size={20} aria-hidden />}
      title={title}
      titleOrder={5}
      titleSize="sm"
    >
      <List size="sm" spacing={4}>{children}</List>
    </Callout>
  );
}
