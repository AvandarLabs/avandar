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
export const SpawnTimeLimits = {
  /**
   * For a spawned script expected to exit early, such as on missing licence
   * keys, `--help`, invalid options or missing inputs. Under a full parallel
   * run a script with a large module graph took up to about 40 seconds to
   * reach its guard. Ninety seconds leaves more than twice that.
   */
  spawnedScriptMs: 90_000,
  /**
   * For a child that builds the product and every showcase page before it
   * can exit, such as the showcase server on an occupied port. That build
   * took up to about 175 seconds under a full parallel run. Three hundred and
   * sixty seconds leaves more than twice that.
   */
  showcaseBuildMs: 360_000,
} as const;
