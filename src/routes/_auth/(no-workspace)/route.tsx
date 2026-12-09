import { createFileRoute } from "@tanstack/react-router";
import { RootLayout } from "@/components/layouts/RootLayout/RootLayout";

function RouteComponent() {
  return <RootLayout mode="no-workspace" />;
}

export const Route = createFileRoute("/_auth/(no-workspace)")({
  component: RouteComponent,
});
