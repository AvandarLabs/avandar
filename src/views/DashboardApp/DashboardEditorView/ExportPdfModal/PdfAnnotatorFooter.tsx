import { Trans } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { IconFileExport } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  isExporting: boolean;
  onBack: () => void;
  onClose: () => void;
  onExportPdf: () => void;
};

/** Renders the Back, Cancel, and Export annotated PDF footer actions. */
export function PdfAnnotatorFooter({
  isExporting,
  onBack,
  onClose,
  onExportPdf,
}: Readonly<Props>): ReactNode {
  return (
    <Group justify="space-between" mt="xs">
      <Button variant="subtle" color="neutral" onClick={onBack}>
        <Trans>← Back</Trans>
      </Button>
      <Group gap="xs">
        <Button variant="subtle" color="neutral" onClick={onClose}>
          <Trans>Cancel</Trans>
        </Button>
        <Button
          loading={isExporting}
          leftSection={<IconFileExport size={16} />}
          onClick={onExportPdf}
        >
          <Trans>Export annotated PDF</Trans>
        </Button>
      </Group>
    </Group>
  );
}
