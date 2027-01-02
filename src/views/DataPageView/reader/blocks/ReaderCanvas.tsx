import canvasClasses from "../../blocks/CanvasBlock.module.css";
import { CanvasGeometry } from "../../layout/CanvasGeometry/CanvasGeometry";
import { getReaderBlockProps } from "./getReaderBlockProps";
import { ReaderBlocks } from "./ReaderBlocks";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { CSSProperties, ReactNode } from "react";

type Props = { canvas: DataPageDocument.CanvasBlock; isOnPage?: boolean };

/**
 * Draws a canvas in reading order and preserves the overlap set by its author.
 */
export function ReaderCanvas({ canvas, isOnPage }: Readonly<Props>): ReactNode {
  return (
    <div
      {...getReaderBlockProps({
        block: canvas,
        isOnPage,
        className: canvasClasses.canvas,
      })}
    >
      <div className={canvasClasses.items}>
        {CanvasGeometry.getStackOrder(canvas.items).map((position) => {
          const { id, x, y, width, height, blocks } = canvas.items[position]!;
          const [firstBlock] = blocks;
          const isLoneDrawing =
            blocks.length === 1 &&
            (firstBlock?.type === "gadget" || firstBlock?.type === "image");
          const place = {
            "--canvas-item-x": x,
            "--canvas-item-y": `${y}px`,
            "--canvas-item-width": width,
            "--canvas-item-height": `${height}px`,
            zIndex: position,
          } as CSSProperties;
          return (
            <div
              key={id}
              className={canvasClasses.canvasItem}
              style={place}
              data-tile-id={id}
              data-lone-drawing={isLoneDrawing ? "" : undefined}
            >
              <div className={canvasClasses.content}>
                <ReaderBlocks blocks={blocks} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
