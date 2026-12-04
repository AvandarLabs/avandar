import { useMemo } from "react";
import {
  TextFitCollectorContext,
  useTextFitCollector,
} from "../useTextFitCollector";
import type { TextFitCollector } from "../textFit.types";
import type { ReactNode } from "react";

function _createHiddenCollector(parent: TextFitCollector): TextFitCollector {
  return {
    ...parent,
    reportObstacle: () => {
      return undefined;
    },
    withObstacles: () => {
      return _createHiddenCollector(parent.withObstacles());
    },
  };
}

type Props = { isVisible: boolean; children: ReactNode };

/**
 * Tells the text-fit collector whether the shapes inside are visible at this
 * frame. A shape that is mostly transparent, such as one still arriving, does
 * not hide text, so its boxes are not obstacles. Text inside is still checked.
 */
export function TextFitVisible({
  isVisible,
  children,
}: Readonly<Props>): ReactNode {
  const parent = useTextFitCollector();
  const scoped = useMemo(() => {
    return parent && !isVisible ? _createHiddenCollector(parent) : parent;
  }, [parent, isVisible]);
  return (
    <TextFitCollectorContext.Provider value={scoped}>
      {children}
    </TextFitCollectorContext.Provider>
  );
}
