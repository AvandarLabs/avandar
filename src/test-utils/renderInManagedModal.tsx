import { modals, ModalsProvider } from "@mantine/modals";
import { act } from "@testing-library/react";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import { render } from "./render/render";
import type { ReactNode } from "react";

/**
 * Renders `children` inside a modal opened through the modals manager, the way
 * the app opens one. Use it, for example, to test that opening a confirmation
 * does not replace the modal it was opened from.
 *
 * The modal's content appears asynchronously, so wait for it with a `findBy`
 * query.
 */
export function renderInManagedModal({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>): void {
  render(
    <ModalsProvider modalProps={DEFAULT_MODAL_PROPS}>{null}</ModalsProvider>,
  );
  act(() => {
    modals.open({ title, children });
  });
}
