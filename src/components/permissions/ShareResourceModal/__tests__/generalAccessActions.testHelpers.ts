/**
 * What a test does in a share modal's General access control.
 *
 * Nothing here loads the app's modules, so a test can import it beside a helper
 * that registers mocks.
 */
import { fireEvent, screen } from "@/test-utils";

/** Opens the General access dropdown and picks an option by its label. */
export async function selectGeneralAccess(optionLabel: string): Promise<void> {
  const combobox = await screen.findByRole("combobox", {
    name: "General access",
  });
  fireEvent.click(combobox);
  fireEvent.click(
    await screen.findByRole("option", {
      hidden: true,
      name: optionLabel,
    }),
  );
}

/** Picks "Only me" and confirms it in the dialog that asks first. */
export async function chooseOnlyMeAccess(): Promise<void> {
  await selectGeneralAccess("Only me");
  fireEvent.click(await screen.findByRole("button", { name: "Make private" }));
}
