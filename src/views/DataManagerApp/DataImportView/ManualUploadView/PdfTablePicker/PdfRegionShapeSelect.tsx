import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import type { PdfRegionShape } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  shape: PdfRegionShape;
  onChange: (shape: PdfRegionShape) => void;
};

/** "Read as" shape selector for a PDF region card. */
export function PdfRegionShapeSelect({ shape, onChange }: Props): ReactNode {
  const { t } = useLingui();
  const shapeOptions = [
    { value: "grid_table", label: t`Table` },
    {
      value: "labelled_graphic",
      label: t`Labelled graphic (map, chart, tiles)`,
    },
    { value: "repeating_blocks", label: t`Repeating labelled blocks` },
    { value: "prose_measures", label: t`Numbers in prose` },
  ];

  return (
    <Select
      size="xs"
      label={t`Read as`}
      data={shapeOptions}
      value={shape}
      allowDeselect={false}
      onChange={(value) => {
        if (value) {
          onChange(value as PdfRegionShape);
        }
      }}
    />
  );
}
