import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import type { ReactNode } from "react";

/** Offers the current user's name for the byline. */
export function AuthorSuggestion({
  onUse,
}: {
  onUse: (name: string) => void;
}): ReactNode {
  const { t } = useLingui();
  const [profile] = useCurrentUserProfile();
  const name = profile?.fullName;
  return name ? (
    <Button
      variant="subtle"
      color="neutral"
      size="compact-xs"
      onClick={() => {
        return onUse(name);
      }}
    >{t`Use "${name}"`}</Button>
  ) : null;
}
