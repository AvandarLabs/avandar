import { useState } from "react";
import { PluginErrorBoundary } from "@/lib/plugins/PluginErrorBoundary/PluginErrorBoundary";
import { GadgetStateMessage } from "./GadgetStateMessage";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { ReactNode } from "react";

/** Lets a gadget retry rendering after an error. */
export function ResettableGadgetBoundary({
  kind,
  mode,
  retry,
  children,
}: Readonly<{
  kind: string;
  mode: GadgetFrameProps["mode"];
  retry: () => void;
  children: ReactNode;
}>): ReactNode {
  const [attempt, setAttempt] = useState(0);
  const tryAgain = () => {
    retry();
    setAttempt((value) => {
      return value + 1;
    });
  };
  const fallback = (
    <GadgetStateMessage
      state={{ kind: "unavailable", reason: "failed" }}
      mode={mode}
      isMap={kind === "map"}
      retry={tryAgain}
      choose={() => {}}
    />
  );
  return (
    <PluginErrorBoundary key={attempt} pluginName={kind} fallback={fallback}>
      {children}
    </PluginErrorBoundary>
  );
}
