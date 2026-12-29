import { RouteLoadErrorView } from "@/components/RouteLoadErrorView/RouteLoadErrorView";
import type { MessageDescriptor } from "@lingui/core";
import type {
  ErrorComponentProps,
  ErrorRouteComponent,
} from "@tanstack/react-router";
import type { ComponentType, ReactNode } from "react";

type RouteLoadErrorOptions = {
  title: MessageDescriptor;
  message: MessageDescriptor;
  calloutMaxWidth?: number;
  centerStyle?: "pane" | "full";
  Wrapper?: ComponentType<{ children: ReactNode }>;
};

/**
 * Creates a TanStack Router `errorComponent` for a route loader failure.
 *
 * Keeps route files to a single React component while preserving route-specific
 * error copy and container framing.
 */
export function createRouteLoadErrorComponent(
  options: Readonly<RouteLoadErrorOptions>,
): ErrorRouteComponent {
  return ({ error }: ErrorComponentProps): ReactNode => {
    return (
      <RouteLoadErrorView
        error={error}
        title={options.title}
        message={options.message}
        calloutMaxWidth={options.calloutMaxWidth}
        centerStyle={options.centerStyle}
        Wrapper={options.Wrapper}
      />
    );
  };
}
