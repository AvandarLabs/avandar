/**
 * Source prefix neutralization for PROJ and GDAL so host build paths never
 * compile into static archives.
 */
import fs from "node:fs";
import path from "node:path";

function _replaceRequiredPatternsInFile(filePath, replacements) {
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Expected source file not found for prefix rewrite: ${filePath}`,
    );
  }
  const original = fs.readFileSync(filePath, "utf8");
  const updated = replacements.reduce((content, rule) => {
    if (!rule.pattern.test(content)) {
      throw new Error(
        `Expected pattern for ${rule.label} not found in ${filePath}`,
      );
    }
    return content.replace(rule.pattern, rule.replacement);
  }, original);
  fs.writeFileSync(filePath, updated, "utf8");
}

/**
 * Rewrites compiled-in PROJ and GDAL fallback prefix macros to static
 * `/duckdb-kit/...` placeholders without altering `CMAKE_INSTALL_PREFIX` or
 * generated pkg-config files, preventing host worktree paths from entering
 * static archives. Throws if an expected pattern is absent.
 */
export function neutralizeBuiltInPrefixPaths(extracted) {
  _replaceRequiredPatternsInFile(
    path.join(extracted.proj, "src", "lib_proj.cmake"),
    [
      {
        label: "PROJ_DATA",
        pattern: /-DPROJ_DATA="\$\{PROJ_DATA_PATH\}"/,
        replacement: '-DPROJ_DATA="/duckdb-kit/share/proj"',
      },
    ],
  );

  _replaceRequiredPatternsInFile(
    path.join(extracted.gdal, "cmake", "template", "cpl_config.h.in"),
    [
      {
        label: "GDAL_PREFIX",
        pattern: /^#cmakedefine GDAL_PREFIX "@GDAL_PREFIX@"$/m,
        replacement: '#define GDAL_PREFIX "/duckdb-kit"',
      },
    ],
  );

  _replaceRequiredPatternsInFile(
    path.join(extracted.gdal, "gcore", "CMakeLists.txt"),
    [
      {
        label: "INST_DATA",
        pattern: /INST_DATA="\$\{INST_DATA_PATH\}"/,
        replacement: 'INST_DATA="/duckdb-kit/share/gdal"',
      },
      {
        label: "INSTALL_PLUGIN_FULL_DIR",
        pattern: /INSTALL_PLUGIN_FULL_DIR="\$\{INSTALL_PLUGIN_FULL_DIR\}"/,
        replacement: 'INSTALL_PLUGIN_FULL_DIR="/duckdb-kit/lib/gdalplugins"',
      },
    ],
  );

  _replaceRequiredPatternsInFile(
    path.join(extracted.gdal, "port", "CMakeLists.txt"),
    [
      {
        label: "cpl INST_DATA",
        pattern: /INST_DATA="\$\{INST_DATA_PATH\}"/,
        replacement: 'INST_DATA="/duckdb-kit/share/gdal"',
      },
      {
        label: "cpl SYSCONFDIR",
        pattern: /SYSCONFDIR="\$\{CMAKE_INSTALL_FULL_SYSCONFDIR\}"/,
        replacement: 'SYSCONFDIR="/duckdb-kit/etc"',
      },
    ],
  );
}
