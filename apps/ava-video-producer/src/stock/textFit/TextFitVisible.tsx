import { useMemo } from "react";
import {
  TextFitCollectorContext,
  useTextFitCollector,
} from "./TextFitCollectorContext";
import type { ReactNode } from "react";

/**
 * Tells the text-fit collector whether the shapes inside are visible at this
 * frame. A shape that is mostly transparent, such as one still arriving, does
 * not hide text, so its boxes are not obstacles. Text inside is still checked.
 */
export function TextFitVisible({
  isVisible,
  children,
}: Readonly<{ isVisible: boolean; children: ReactNode }>): ReactNode {
  const parent = useTextFitCollector();
  const scoped = useMemo(() => {
    return parent && !isVisible
      ? { ...parent, reportObstacle: () => undefined }
      : parent;
  }, [parent, isVisible]);
  return (
    <TextFitCollectorContext.Provider value={scoped}>
      {children}
    </TextFitCollectorContext.Provider>
  );
}
