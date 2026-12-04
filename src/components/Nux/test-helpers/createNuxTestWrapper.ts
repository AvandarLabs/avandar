import { createElement, Fragment } from "react";
import { NuxStateManager } from "@/components/Nux/NuxStateManager/NuxStateManager";
import type { NuxAppState } from "@/components/Nux/NuxStateManager/NuxAppState.types";
import type { ComponentType, ReactNode } from "react";

type WrapperProps = {
  children: ReactNode;
};

/**
 * Builds a React Testing Library wrapper around `NuxStateManager.Provider`.
 *
 * Keeping the wrapper factory in a `.ts` module avoids declaring extra
 * components inside test files.
 */
export function createNuxTestWrapper(
  initialStateOverrides: NuxAppState,
  extra?: ReactNode,
): ComponentType<WrapperProps> {
  return ({ children }: WrapperProps): ReactNode => {
    return createElement(NuxStateManager.Provider, {
      initialStateOverrides,
      children: createElement(Fragment, null, extra ?? null, children),
    });
  };
}
