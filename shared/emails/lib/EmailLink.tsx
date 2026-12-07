import { Link } from "@react-email/components";
import { buildAppPageURL } from "$/utils/urls/buildAppPageURL.ts";
import type { AvaRoutePaths } from "$/config/AvaRoutePaths.types.ts";
import type { CSSProperties, ReactNode } from "react";

/** Inputs accepted by props. */
type Props = {
  children: ReactNode;
  style?: CSSProperties;
} & (
  | {
      /** Absolute URL of the link */
      href: string;
      /** The path to the page, relative to the domain */
      path?: undefined;
    }
  | {
      /** Absolute URL of the link */
      href?: undefined;

      /** The path to the page, relative to the domain */
      path: AvaRoutePaths;
    }
);

export type { Props as EmailLinkProps };

/** Renders email link. */
export function EmailLink({
  children,
  href,
  path,
  style,
}: Props): React.JSX.Element {
  return (
    <Link href={href ?? buildAppPageURL({ path })} style={style}>
      {children}
    </Link>
  );
}
