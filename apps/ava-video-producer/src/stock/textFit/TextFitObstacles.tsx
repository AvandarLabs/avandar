import { useMemo } from "react";
import {
  TextFitCollectorContext,
  useTextFitCollector,
} from "./TextFitCollectorContext";
import type { ReactNode } from "react";

/**
 * Opts the shapes inside into the text-fit obstacle check. Use it where every
 * shape is drawn in the preset's own coordinates, or inside scopes that mirror
 * each transform with `TextFitTranslate`.
 */
export function TextFitObstacles({
  children,
}: Readonly<{ children: ReactNode }>): ReactNode {
  const parent = useTextFitCollector();
  const scoped = useMemo(() => {
    return parent?.withObstacles();
  }, [parent]);
  return (
    <TextFitCollectorContext.Provider value={scoped}>
      {children}
    </TextFitCollectorContext.Provider>
  );
}
