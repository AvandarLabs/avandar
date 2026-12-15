import { registry } from "@avandar/utils";
import type { NotificationEmailType } from "$/EmailClient/EmailClient.types.ts";

/** Notification email from available to email client callers. */
export const NOTIFICATION_EMAIL_FROM = {
  /** Email exposed by `NOTIFICATION_EMAIL_FROM`. */
  email: "avandar@notifications.avandarlabs.com",
  /** Name exposed by `NOTIFICATION_EMAIL_FROM`. */
  name: "Avandar Team",
} as const;

/** Registry of notification template identifiers accepted by EmailClient. */
export const NOTIFICATION_EMAIL_TYPES =
  registry<NotificationEmailType>().keys("workspace_invite");
