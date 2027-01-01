/**
 * Source commit SHA embedded into edge functions during deployment packaging,
 * falling back to the unstamped sentinel in source checkouts. Read by edge
 * function routes and server loggers, such as health checks and analytics
 * event writers.
 */
export const BUILD_ID: string = "local-unknown";
