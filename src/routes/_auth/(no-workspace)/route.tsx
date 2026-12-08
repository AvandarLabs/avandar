import { createFileRoute } from "@tanstack/react-router";
import { RootLayout } from "@/components/layouts/RootLayout/RootLayout";

/** Registers `/_auth/(no-workspace)` and renders its component. */
export const Route = createFileRoute("/_auth/(no-workspace)")({
  component: RouteComponent,
});

function RouteComponent() {
  return <RootLayout mode="no-workspace" />;
}
