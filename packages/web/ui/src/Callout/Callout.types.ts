import type { AlertProps, TextProps, TitleOrder } from "@mantine/core";

/**
 * Props accepted by `Callout` and its color variants, customizing heading
 * level, typography sizes, optional message text, and underlying Mantine
 * `AlertProps`.
 */
export type CalloutProps = {
  title?: string;
  titleSize?: TextProps["size"];

  /**
   * The title's heading level, so it fits the page's outline: for example
   * 5 under a rail group's `h4`. Defaults to 2.
   */
  titleOrder?: TitleOrder;

  /**
   * If a message is provided, it will be displayed in a Text component.
   * If children are provided, they will be displaced under the message.
   */
  message?: string;
  messageSize?: TextProps["size"];
} & AlertProps;
