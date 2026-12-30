import { describe, expect, it, vi } from "vitest";
import { DataPageConfigs } from "$/models/DataPage/DataPageConfig/DataPageConfigs";
import { fireEvent, render, screen } from "@/test-utils";
import { ExportPdfModal } from "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/ExportPdfModal";
import type { DataPage } from "$/models/DataPage/DataPage";

vi.mock(
  "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig",
  () => {
    return {
      useDataPagePuckConfig: () => {
        return {};
      },
    };
  },
);

vi.mock(
  "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/HiddenDataPageRender",
  () => {
    return {
      HiddenDataPageRender: () => {
        return null;
      },
    };
  },
);

vi.mock(
  "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/PdfExportChoice",
  () => {
    return {
      PdfExportChoice: ({ onAnnotate }: { onAnnotate: () => void }) => {
        return (
          <button type="button" onClick={onAnnotate}>
            Annotate
          </button>
        );
      },
    };
  },
);

vi.mock(
  "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/PdfAnnotationStep",
  () => {
    return {
      PdfAnnotationStep: ({ filename }: { filename: string }) => {
        return <p data-testid="pdf-filename">{filename}</p>;
      },
    };
  },
);

describe("ExportPdfModal", () => {
  it.each(["", "???"])(
    "passes dashboard.pdf as the filename when the name %j gives no file name",
    (name) => {
      render(
        <ExportPdfModal
          dataPage={
            {
              id: "page-1",
              name,
              config: DataPageConfigs.makeEmpty(),
            } as DataPage.T
          }
          onClose={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Annotate" }));

      expect(screen.getByTestId("pdf-filename")).toHaveTextContent(
        "dashboard.pdf",
      );
    },
  );
});
