import { useMemo } from "react";
import {
  TextFitCollectorContext,
  useTextFitCollector,
} from "../useTextFitCollector";
import type { ReactNode } from "react";

type Props = { children: ReactNode };

/**
 * Opts the shapes inside into the text-fit obstacle check. Use it where every
 * shape is drawn in the preset's own coordinates, or inside scopes that mirror
 * each transform with `TextFitTranslate`.
 */
export function TextFitObstacles({ children }: Readonly<Props>): ReactNode {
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
