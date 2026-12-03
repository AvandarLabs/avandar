import { FontHostContext } from "./FontHostContext";
import type { FontHostConfig } from "./fontReadiness.types";
import type { ReactNode } from "react";

type Props = {
  config: Readonly<FontHostConfig>;
  children: ReactNode;
};

/**
 * Installs explicit font-host configuration for a Remotion entry or browser
 * preview document so compositions load their exact font dependencies through
 * the host's asset URLs and readiness lifecycle.
 */
export function FontHostProvider({
  config,
  children,
}: Readonly<Props>): ReactNode {
  return (
    <FontHostContext.Provider value={config}>
      {children}
    </FontHostContext.Provider>
  );
}
