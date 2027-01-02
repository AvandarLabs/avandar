import { useMergedRef } from "@mantine/hooks";
import { useLayoutEffect, useRef, useState } from "react";
import { ResponsiveContainer } from "recharts";
import type { ComponentPropsWithRef, ReactNode } from "react";

/**
 * Gives a data page plot the dimensions of its own root. It retains the last
 * positive size while the editor is hidden behind a preview.
 */
export function MeasuredPlotRoot({
  children,
  ref,
  ...props
}: ComponentPropsWithRef<"div">): ReactNode {
  const plotArea = useRef<HTMLDivElement>(null);
  const rootRef = useMergedRef(plotArea, ref);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(function measurePlotArea() {
    const element = plotArea.current;
    if (!element) {
      return undefined;
    }
    const applySize = (
      bounds: Readonly<Pick<DOMRect, "width" | "height">>,
    ): void => {
      const width = Math.round(bounds.width);
      const height = Math.round(bounds.height);
      if (width > 0 && height > 0) {
        setSize((previous) => {
          return previous.width === width && previous.height === height
            ? previous
            : { width, height };
        });
      }
    };
    applySize(element.getBoundingClientRect());
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        applySize(entry.contentRect);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div {...props} ref={rootRef}>
      <ResponsiveContainer width={size.width} height={size.height}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}
