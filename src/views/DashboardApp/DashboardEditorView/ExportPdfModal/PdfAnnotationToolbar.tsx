import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Divider, Group } from "@mantine/core";
import { IconArrowBack, IconClearAll } from "@tabler/icons-react";
import { PdfAnnotationStyleControls } from "./PdfAnnotationStyleControls";
import { PdfAnnotationToolPicker } from "./PdfAnnotationToolPicker";
import type { PdfAnnotationTool } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/PdfAnnotation";
import type { ReactNode } from "react";

type Props = {
  tool: PdfAnnotationTool;
  color: string;
  roughness: number;
  strokeWidth: number;
  hasStrokes: boolean;
  onToolChange: (tool: PdfAnnotationTool) => void;
  onColorChange: (color: string) => void;
  onRoughnessChange: (roughness: number) => void;
  onStrokeWidthChange: (strokeWidth: number) => void;
  onUndo: () => void;
  onClear: () => void;
};

/** Controls the active PDF annotation tool and drawing appearance. */
export function PdfAnnotationToolbar(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Group gap="md" wrap="wrap" align="end">
      <PdfAnnotationToolPicker
        tool={props.tool}
        onToolChange={props.onToolChange}
      />
      <PdfAnnotationStyleControls
        color={props.color}
        roughness={props.roughness}
        strokeWidth={props.strokeWidth}
        onColorChange={props.onColorChange}
        onRoughnessChange={props.onRoughnessChange}
        onStrokeWidthChange={props.onStrokeWidthChange}
      />
      <Divider orientation="vertical" />
      <Group gap={4}>
        <ActionIcon
          variant="subtle"
          onClick={props.onUndo}
          disabled={!props.hasStrokes}
          aria-label={t`Undo`}
        >
          <IconArrowBack size={16} />
        </ActionIcon>
        <ActionIcon
          variant="subtle"
          color="red"
          onClick={props.onClear}
          disabled={!props.hasStrokes}
          aria-label={t`Clear all`}
        >
          <IconClearAll size={16} />
        </ActionIcon>
      </Group>
    </Group>
  );
}
