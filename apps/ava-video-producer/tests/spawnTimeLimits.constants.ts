/**
 * Time limits on child processes producer tests start and wait for. A test
 * that waits with `spawnSync` blocks its own process, so the runner's per-test
 * timeout cannot stop a hung child, and these limits are the only guard. They
 * are hang guards, not speed assertions: a full parallel run loads the
 * machine enough that a cold start takes several times longer than on an idle
 * one.
 *
 * Use them for any child a test waits on, for example a licence refusal check
 * or a help-output check.
 */
export const SPAWN_TIME_LIMITS = {
  /**
   * For a spawned script that does no build, such as one expected to exit
   * early on missing licence keys, `--help`, invalid options or missing
   * inputs, or a short probe that runs a snippet and prints its result. Under
   * a full parallel run a script with a large module graph took up to about
   * 52 seconds to reach its guard. Ninety seconds leaves about 1.7 times that.
   */
  spawnedScriptMs: 90_000,
  /**
   * For a child that builds the product and every showcase page before it
   * can exit, such as the showcase server on an occupied port. That build
   * took up to about 190 seconds under a full parallel run. Three hundred and
   * sixty seconds leaves about 1.9 times that.
   */
  showcaseBuildMs: 360_000,
} as const;
