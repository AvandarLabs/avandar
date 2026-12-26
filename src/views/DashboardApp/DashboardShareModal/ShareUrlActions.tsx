import { ActionIcon } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Group } from "@mantine/core";
import { IconQrcode } from "@tabler/icons-react";
import { useState } from "react";
import { CopyShareUrlButton } from "@/views/DashboardApp/DashboardShareModal/CopyShareUrlButton";
import { ShareUrlQrModal } from "@/views/DashboardApp/DashboardShareModal/ShareUrlQrModal";
import type { ReactNode } from "react";

type Props = {
  url: string;
};

/**
 * Renders copy and QR actions for a published share URL.
 * Use it, for example, when offering a dashboard's published URL for sharing.
 */
export function ShareUrlActions({ url }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [isQrOpened, setIsQrOpened] = useState(false);

  return (
    <>
      <Group gap="xs" wrap="nowrap">
        <CopyShareUrlButton url={url} />
        <ActionIcon
          tooltip={t`Show QR code`}
          variant="light"
          color="neutral"
          size="lg"
          aria-label={t`Show QR code`}
          onClick={() => {
            setIsQrOpened(true);
          }}
        >
          <IconQrcode size={18} />
        </ActionIcon>
      </Group>
      <ShareUrlQrModal
        url={url}
        isOpened={isQrOpened}
        onClose={() => {
          setIsQrOpened(false);
        }}
      />
    </>
  );
}
