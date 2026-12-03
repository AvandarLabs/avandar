import { Trans } from "@lingui/react/macro";
import { Group, SegmentedControl, Stack, Text } from "@mantine/core";
import {
  IconArrowRight,
  IconPencil,
  IconTypography,
} from "@tabler/icons-react";
import type { PdfAnnotationTool } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/PdfAnnotation";
import type { ReactNode } from "react";

type Props = {
  tool: PdfAnnotationTool;
  onToolChange: (tool: PdfAnnotationTool) => void;
};

/** Segmented tool selector for freehand, arrow, and text PDF annotations. */
export function PdfAnnotationToolPicker(props: Readonly<Props>): ReactNode {
  return (
    <Stack gap={2}>
      <Text size="xs" c="dimmed">
        <Trans>Tool</Trans>
      </Text>
      <SegmentedControl
        size="xs"
        value={props.tool}
        onChange={(selectedTool) => {
          props.onToolChange(selectedTool as PdfAnnotationTool);
        }}
        data={[
          {
            value: "freehand",
            label: (
              <Group gap={4}>
                <IconPencil size={14} />
                <Trans>Freehand</Trans>
              </Group>
            ),
          },
          {
            value: "arrow",
            label: (
              <Group gap={4}>
                <IconArrowRight size={14} />
                <Trans>Arrow</Trans>
              </Group>
            ),
          },
          {
            value: "text",
            label: (
              <Group gap={4}>
                <IconTypography size={14} />
                <Trans>Text</Trans>
              </Group>
            ),
          },
        ]}
      />
    </Stack>
  );
}
