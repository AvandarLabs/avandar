import { msg } from "@lingui/core/macro";

/**
 * What a publisher reads when locations for the data a dashboard uses could
 * not be read, so nothing was published.
 */
export const INCOMPLETE_LOCATION_SOURCES_MESSAGE = msg`Nothing new was published because locations for some of the data this dashboard uses could not be read. Check your internet connection, then publish again. If it still fails, check the location settings for that data.`;
