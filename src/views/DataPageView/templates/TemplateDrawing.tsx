import { makeTemplateDrawingFromDataPageDocument } from "@/views/DataPageView/templates/makeTemplateDrawingFromDataPageDocument/makeTemplateDrawingFromDataPageDocument";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

/** Shows the structure of a template without repeating its accessible label. */
export function TemplateDrawing({
  document,
}: {
  document: DataPageDocument.T;
}): ReactNode {
  return (
    <svg viewBox="0 0 150 96" aria-hidden="true">
      {makeTemplateDrawingFromDataPageDocument(document).map((shape, index) => {
        return (
          <rect
            key={index}
            x={shape.x}
            y={shape.y}
            width={shape.width}
            height={shape.height}
            data-template-tone={shape.tone}
          />
        );
      })}
    </svg>
  );
}
