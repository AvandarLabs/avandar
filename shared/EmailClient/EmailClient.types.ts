import type { SendBroadcastEmailOptions } from "$/EmailClient/sendBroadcastEmail.ts";
import type { SendTransactionalEmailOptions } from "$/EmailClient/sendTransactionalEmail.ts";
import type {
  CreateEmailResponseSuccess,
  SendBroadcastResponseSuccess,
} from "resend";
import type { Simplify } from "type-fest";

/** Notification templates supported by the shared email client. */
export type NotificationEmailType = "workspace_invite";

type BaseNotificationEmailOptions = {
  /** The email address of the recipient to send the email to. */
  recipientEmail: string;

  /**
   * By default, if the NODE_ENV is "development" then we the
   * `DEV_EMAIL_OVERRIDE` environment variable will be used as the recipient's
   * address, regardless of which `to` address was passed. This is to avoid
   * accidentally sending real emails during development.
   *
   * To disable this behavior, set this option to `true`. This should only be
   * disabled when manually running email scripts locally, so we can send
   * real emails from our local environment.
   *
   * @default false
   */
  disableDevEmailOverride?: boolean;
};

/** Options required to send one workspace invitation notification. */
export type WorkspaceInviteNotificationEmailOptions =
  BaseNotificationEmailOptions & {
    type: "workspace_invite";
    workspaceSlug: string;
    workspaceName: string;
    inviteId: string;
  };

/** Public type for i email client. */
export type IEmailClient = {
  /**
   * Sends a notification email to a single recipient using Resend.
   * You can only specify a notification type here. The metadata will be
   * determined by the notification type, and taken from your EmailConfig.
   *
   * To have complete control over the email content, use
   * `sendTransactionalEmail` instead.
   */
  sendNotificationEmail: (
    options: Readonly<WorkspaceInviteNotificationEmailOptions>,
  ) => Promise<Simplify<CreateEmailResponseSuccess>>;

  /**
   * Sends an email broadcast to a Resend audience. This uses Resend's
   * broadcast API. This sends an email to an entire audience at once. To send
   * to individual recipients, use `sendTransactionalEmail` or
   * `sendNotificationEmail` instead.
   *
   * **NOTE:** this method should only be used via command line scripts, and not
   * triggered through the website.
   */
  sendBroadcastEmail: (
    options: SendBroadcastEmailOptions,
  ) => Promise<SendBroadcastResponseSuccess>;

  /**
   * Sends a transactional email to a single recipient using Resend. This uses
   * Resend's transactional email API. If you want to broadcast an email to an
   * entire audience at once, use `sendBroadcastEmail` or `sendBlogBroadcast`
   * instead.
   *
   * **NOTE:** Avoid using this method directly. It is better to use
   * `sendNotificationEmail` to send a pre-defined email type.
   */
  sendTransactionalEmail: (
    options: SendTransactionalEmailOptions & {
      from: {
        email: `${string}@notifications.avandarlabs.com`;
        name: string;
      };
    },
  ) => Promise<CreateEmailResponseSuccess>;
};
