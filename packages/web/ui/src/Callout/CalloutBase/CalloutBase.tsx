import { Alert, Stack, Text, Title } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import { clsx } from "clsx";
import css from "./CalloutBase.module.css";
import type { CalloutProps as Props } from "../Callout.types";
import type { AlertProps } from "@mantine/core";

function _getCalloutClassNames(
  alertProps: AlertProps,
): AlertProps["classNames"] {
  const { classNames } = alertProps;
  if (Object.hasOwn(alertProps, "styles")) {
    return classNames;
  }

  return (theme, props, context) => {
    const resolvedClassNames =
      typeof classNames === "function"
        ? classNames(theme, props, context)
        : classNames;
    return {
      ...resolvedClassNames,
      icon: clsx(css.calloutBaseIcon, resolvedClassNames?.icon),
    };
  };
}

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
      children={contents}
      {...moreAlertProps}
      classNames={_getCalloutClassNames(moreAlertProps)}
    />
  );
}
