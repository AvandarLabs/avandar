import { Trans } from "@lingui/react/macro";
import { Text, Tooltip } from "@mantine/core";
import { CommentActionsMenu } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/CommentActionsMenu";
import classes from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/CommentCard.module.css";
import { CommentCardAuthor } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentCard/CommentCardAuthor";
import { useDateTimeFormatter } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useDateTimeFormatter";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { ReactNode } from "react";

const TIME_FORMAT: Intl.DateTimeFormatOptions = { timeStyle: "short" };

const FULL_TIMESTAMP_FORMAT: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
};

type Props = {
  comment: Comment.T;
  /** The author's name, or `undefined` while the members still load. */
  authorName: string | undefined;
  authorLabelId: string;
  /** Shows the edit and delete menu; only for your own live comment. */
  hasActions: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

type CommentTimestamps = {
  createdTime: string;
  createdFull: string;
  editedFull: string | undefined;
};

function useCommentTimestamps(comment: Comment.T): CommentTimestamps {
  const timeFormatter = useDateTimeFormatter(TIME_FORMAT);
  const fullFormatter = useDateTimeFormatter(FULL_TIMESTAMP_FORMAT);
  const isDeleted = comment.deletedAt !== undefined;
  const createdDate = new Date(comment.createdAt);

  return {
    createdTime: timeFormatter.format(createdDate),
    createdFull: fullFormatter.format(createdDate),
    editedFull:
      comment.editedAt && !isDeleted
        ? fullFormatter.format(new Date(comment.editedAt))
        : undefined,
  };
}

/** A comment's author, time, edited mark, and, for the author, its menu. */
export function CommentCardHeader(props: Props): ReactNode {
  const { comment, authorName, authorLabelId, hasActions, onEdit, onDelete } =
    props;
  const timestamps = useCommentTimestamps(comment);

  return (
    <div className={classes.header}>
      <CommentCardAuthor
        authorName={authorName}
        authorLabelId={authorLabelId}
      />
      <Tooltip label={timestamps.createdFull}>
        <Text
          size="xs"
          c="dimmed"
          component="time"
          dateTime={comment.createdAt}
        >
          {timestamps.createdTime}
        </Text>
      </Tooltip>
      {timestamps.editedFull ? (
        <Tooltip label={timestamps.editedFull}>
          <Text size="xs" c="dimmed">
            <Trans>edited</Trans>
          </Text>
        </Tooltip>
      ) : null}
      {hasActions ? (
        <span className={classes.actions}>
          <CommentActionsMenu
            comment={comment}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </span>
      ) : null}
    </div>
  );
}
