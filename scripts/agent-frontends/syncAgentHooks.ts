/**
 * Command line entry point for `pnpm agent-hooks:sync`. Renders the canonical
 * hooks in `agent-hooks.json` into every supported frontend's hook config,
 * keeping entries that other tools (such as the impeccable installer) own.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Acclimate } from "@avandar/acclimate";
// Node strips types without resolving extensionless paths, so the explicit
// extension is required when this file runs directly.
// oxlint-disable-next-line import/extensions
import { AgentFrontends } from "./AgentFrontends.ts";
// oxlint-disable-next-line import/extensions
import { AgentHooksSync } from "./AgentHooksSync.ts";
import type { AgentFrontend, CanonicalHooks } from "./AgentFrontends";

const REPO_ROOT = join(import.meta.dirname, "..", "..");
const SYNC_COMMAND = "pnpm agent-hooks:sync";

type FrontendHookPlan = {
  frontend: AgentFrontend;
  absolutePath: string;
  desired: Record<string, unknown>;
  isInSync: boolean;
};

function _readText(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

function _parseExisting({
  text,
  path,
}: {
  text: string | undefined;
  path: string;
}): unknown {
  if (text === undefined) {
    return {};
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${path} is not valid JSON. Fix or delete it and rerun.`);
  }
}

function _planFrontend({
  frontend,
  canonical,
}: {
  frontend: AgentFrontend;
  canonical: CanonicalHooks;
}): FrontendHookPlan {
  const absolutePath = join(REPO_ROOT, frontend.hooks.configPath);
  const currentText = _readText(absolutePath);
  const desired = AgentHooksSync.mergeHooksConfig({
    existing: _parseExisting({
      text: currentText,
      path: frontend.hooks.configPath,
    }),
    frontend,
    canonical,
  });
  return {
    frontend,
    absolutePath,
    desired,
    isInSync: AgentHooksSync.isInSync(currentText, desired),
  };
}

function _writePlan(plan: FrontendHookPlan): void {
  mkdirSync(dirname(plan.absolutePath), { recursive: true });
  writeFileSync(
    plan.absolutePath,
    AgentHooksSync.serializeConfig(plan.desired),
  );
  Acclimate.printSuccess(
    `Wrote ${plan.frontend.hooks.configPath} (${plan.frontend.displayName})`,
  );
}

function _run(isCheckOnly: boolean): void {
  const frontends = AgentFrontends.load(REPO_ROOT);
  const canonical = AgentFrontends.loadCanonicalHooks(REPO_ROOT);
  Acclimate.printInfo(
    `Checking hook configs for ${frontends.length} frontend(s)...`,
  );
  const outOfSync = frontends
    .map((frontend) => {
      return _planFrontend({ frontend, canonical });
    })
    .filter((plan) => {
      return !plan.isInSync;
    });
  if (isCheckOnly && outOfSync.length > 0) {
    outOfSync.forEach((plan) => {
      Acclimate.printWarn(
        `${plan.frontend.hooks.configPath} (${plan.frontend.displayName}) is out of sync`,
      );
    });
    Acclimate.printError("Agent hook configs are out of sync.", {
      hint: `Run ${SYNC_COMMAND} and commit the result.`,
    });
    process.exitCode = 1;
    return;
  }
  outOfSync.forEach(_writePlan);
  Acclimate.printSuccess(
    `All ${frontends.length} frontend hook config(s) are in sync.`,
  );
}

const cli = Acclimate.createCli("agent-hooks:sync")
  .description(
    "Generates or verifies every agent frontend's hook config from agent-hooks.json.",
  )
  .addOption({
    name: "--check",
    description:
      "Only verify the configs and exit 1 when any is out of sync. Writes nothing.",
    required: false,
    type: "boolean",
    defaultValue: false,
    askIfEmpty: { message: "Check only, without writing any hook config?" },
  })
  .addExample("pnpm agent-hooks:sync --check")
  .addExample("pnpm agent-hooks:sync --check=false")
  .action((args) => {
    _run(args.check);
  });

Acclimate.run(cli);
