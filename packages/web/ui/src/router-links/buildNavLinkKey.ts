import { objectEntries } from "@avandar/utils";
import type { NavLinkProps } from "./NavLink";

/** Generates a deterministic fallback React key for a router nav link. */
export function buildNavLinkKey(linkProps: NavLinkProps): string {
  const keyParts: string[] = [linkProps.to as string];
  if (linkProps.params && typeof linkProps.params === "object") {
    // Using `any` here but it's safe.
    /* oxlint-disable-next-line typescript/no-explicit-any --
       No-op cast: `objectEntries` already accepts these params */
    const paramKeyVals = objectEntries(linkProps.params as any).map(
      ([key, paramValue]: [string, unknown]) => {
        return `${key}=${String(paramValue)}`;
      },
    );
    keyParts.push(...paramKeyVals);
  }
  return keyParts.join("_");
}
