import { makeArrayWithLength } from "@avandar/utils";
import type {
  RefreshOutcome,
  RefreshPlan,
} from "../DisposableEmailDomains.types";

/** Builds `count` distinct plain domains that share a prefix. */
export function makeDomains(
  options: Readonly<{ prefix: string; count: number }>,
): string[] {
  return makeArrayWithLength(options.count).map((domainIndex) => {
    return `${options.prefix}${domainIndex}.example`;
  });
}

/** Writes domains as the text of a list file, one per line. */
export function makeListTextFromDomains(domains: readonly string[]): string {
  return `${domains.join("\n")}\n`;
}

/**
 * The plan from an outcome that must be ready. Fails the test, and names the
 * block, when the refresh was stopped instead.
 */
export function expectReadyPlan(
  outcome: Readonly<RefreshOutcome>,
): RefreshPlan {
  if (outcome.status === "blocked") {
    throw new Error(
      `Expected a ready plan, but the refresh was blocked: ${outcome.block.reason}`,
    );
  }
  return outcome.plan;
}
