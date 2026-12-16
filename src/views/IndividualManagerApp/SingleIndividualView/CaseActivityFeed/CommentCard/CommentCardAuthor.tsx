import { Trans } from "@lingui/react/macro";
import { Skeleton, Text, VisuallyHidden } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  authorName: string | undefined;
  authorLabelId: string;
};

/** Renders the author name or loading skeleton in `CommentCardHeader`. */
export function CommentCardAuthor({
  authorName,
  authorLabelId,
}: Readonly<Props>): ReactNode {
  return (
    <Text id={authorLabelId} size="sm" fw={600}>
      {authorName === undefined ? (
        <>
          <Skeleton
            component="span"
            height={12}
            width={96}
            display="inline-block"
            aria-hidden
          />
          <VisuallyHidden>
            <Trans>Loading author</Trans>
          </VisuallyHidden>
        </>
      ) : (
        authorName
      )}
    </Text>
  );
}
