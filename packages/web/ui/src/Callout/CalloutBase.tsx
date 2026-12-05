import { Alert, Stack, Text, Title } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import type { CalloutProps as Props } from "./Callout.types";

/** Renders the base callout alert with optional heading and message text. */
export function CalloutBase({
  title,
  message,
  titleSize,
  titleOrder = 2,
  color = "danger",
  variant = "light",
  icon = <IconAlertCircle size={32} />,
  children,
  messageSize = "xl",
  ...moreAlertProps
}: Props): JSX.Element {
  const contents = (
    <Stack gap="xxs">
      {message ? <Text size={messageSize}>{message}</Text> : null}
      {children}
    </Stack>
  );

  return (
    <Alert
      color={color}
      variant={variant}
      title={
        title ? (
          <Title order={titleOrder} size={titleSize}>
            {title}
          </Title>
        ) : null
      }
      icon={icon}
      styles={{ icon: { width: "fit-content", height: "fit-content" } }}
      children={contents}
      {...moreAlertProps}
    />
  );
}
