import { VaccinationSessionBalanceTestState } from "./VaccinationSessionBalanceTestState";
import type { Input } from "../../VaccinationSessionBalance.schema";

/** A total's group and the font size of its value, which is painted first. */
const TOTAL =
  /<g data-(?:equation|people-total)="[^"]*"><text [^>]*?font-size(?:="|:)([\d.]+)/g;

/** The painted font size of every settled total, the equation first. */
export function getTotalFontSizes(
  options: Readonly<{ input: Input; themeId: string }>,
): number[] {
  const markup = VaccinationSessionBalanceTestState.render({
    ...options,
    frame: 150,
  });
  return Array.from(markup.matchAll(TOTAL)).map(([, fontSize]) => {
    return Number(fontSize);
  });
}
