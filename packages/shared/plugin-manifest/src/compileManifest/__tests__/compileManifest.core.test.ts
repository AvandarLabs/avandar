import {
  compileTestManifest,
  getCompileIssues,
  LOCALES,
  VALID_YAML,
} from "@plugin-manifest/compileManifest/__tests__/compileManifest.fixtures.ts";
import { PluginManifestError } from "@plugin-manifest/compileManifest/PluginManifestError/PluginManifestError.ts";
import { describe, expect, it } from "vitest";
import type { PluginLocaleMessages } from "@plugin-manifest/strings/getLocalizedTextFromManifestStrings.ts";

/**
 * Locale files come from `JSON.parse`, so at runtime they can hold anything.
 * This builds the malformed shapes the type system otherwise forbids.
 */
function _asLocales(value: unknown): PluginLocaleMessages {
  return value as PluginLocaleMessages;
}

describe("compileManifest", () => {
  it("returns the manifest and only the strings it references", () => {
    const { manifest, strings } = compileTestManifest(VALID_YAML);
    expect(manifest.id).toBe("avandar.epidemiology");
    expect(strings.en).toEqual({
      "plugin.name": "Epidemiology",
      "plugin.description": "Statistical tools.",
      "regression.linear.title": "Linear regression",
    });
    expect(strings.es).toEqual({ "plugin.name": "Epidemiología" });
  });

  it("rejects an unquoted version that YAML parses as a number", () => {
    expect(() => {
      return compileTestManifest(
        VALID_YAML.replace('version: "0.1.0"', "version: 1.10"),
      );
    }).toThrow(/quoted semver/);
  });

  it("keeps a NO country code as a string under YAML 1.2", () => {
    const yamlText = VALID_YAML.replace("license: MIT", "license: NO");
    expect(compileTestManifest(yamlText).manifest.license).toBe("NO");
  });

  it("rejects YAML aliases before schema validation", () => {
    // The alias sits in an otherwise valid manifest, so only the alias guard
    // can make this throw. The message names aliasing, not a schema issue.
    const yamlText = VALID_YAML.replace(
      'engines:\n  avandar: "^1"',
      'engines:\n  avandar: &range "^1"',
    ).replace("license: MIT", "license: *range");
    expect(() => {
      return compileTestManifest(yamlText);
    }).toThrow(/alias/i);
  });

  it("reports a missing English string", () => {
    expect(() => {
      return compileTestManifest(VALID_YAML, {
        en: { "plugin.name": "Epidemiology" },
      });
    }).toThrow(
      /"plugin.description" is referenced but missing from locales\/en.json/,
    );
  });

  it("requires locales/en.json", () => {
    expect(() => {
      return compileTestManifest(VALID_YAML, { es: LOCALES.es });
    }).toThrow(/locales\/en.json is required/);
  });

  it("lists every schema issue with its path", () => {
    try {
      compileTestManifest(
        VALID_YAML.replace("id: avandar.epidemiology", "id: Bad"),
      );
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(PluginManifestError);
      expect((error as PluginManifestError).issues[0]).toMatch(/^id: /);
    }
  });

  describe("locale values", () => {
    it("rejects a non-string value for a referenced key in en", () => {
      const locales = _asLocales({ en: { ...LOCALES.en, "plugin.name": 42 } });
      expect(
        getCompileIssues(() => {
          return compileTestManifest(VALID_YAML, locales);
        }),
      ).toEqual(['"plugin.name" in locales/en.json must be a string']);
    });

    it("rejects a non-string value for a referenced key in another locale", () => {
      const locales = _asLocales({ en: LOCALES.en, es: { "plugin.name": 42 } });
      expect(
        getCompileIssues(() => {
          return compileTestManifest(VALID_YAML, locales);
        }),
      ).toEqual(['"plugin.name" in locales/es.json must be a string']);
    });

    it("ignores a non-string value for a key nothing references", () => {
      const locales = _asLocales({
        en: { ...LOCALES.en, "regression.unused": 42 },
      });
      expect(
        compileTestManifest(VALID_YAML, locales).strings.en,
      ).not.toHaveProperty("regression.unused");
    });

    it("rejects a null en as an error, not a TypeError", () => {
      expect(
        getCompileIssues(() => {
          return compileTestManifest(VALID_YAML, _asLocales({ en: null }));
        }),
      ).toEqual([
        "locales/en.json must be a JSON object of message keys to strings",
      ]);
    });

    it.each([
      ["an array", []],
      ["a string", "Epidemiology"],
      ["a number", 7],
    ])("rejects an en that is %s", (_label, en) => {
      expect(
        getCompileIssues(() => {
          return compileTestManifest(VALID_YAML, _asLocales({ en }));
        }),
      ).toEqual([
        "locales/en.json must be a JSON object of message keys to strings",
      ]);
    });

    it("rejects another locale that is not an object", () => {
      const locales = _asLocales({ en: LOCALES.en, es: null });
      expect(
        getCompileIssues(() => {
          return compileTestManifest(VALID_YAML, locales);
        }),
      ).toEqual([
        "locales/es.json must be a JSON object of message keys to strings",
      ]);
    });

    it("reports every locale problem together", () => {
      const locales = _asLocales({
        en: { ...LOCALES.en, "plugin.name": 42 },
        es: null,
        fr: { "plugin.description": false },
      });
      expect(
        getCompileIssues(() => {
          return compileTestManifest(VALID_YAML, locales);
        }),
      ).toEqual([
        "locales/es.json must be a JSON object of message keys to strings",
        '"plugin.name" in locales/en.json must be a string',
        '"plugin.description" in locales/fr.json must be a string',
      ]);
    });

    it("does not treat an inherited property as a present key", () => {
      const yamlText = VALID_YAML.replace(
        'description: "%plugin.description%"',
        'description: "%toString%"',
      );
      expect(
        getCompileIssues(() => {
          return compileTestManifest(yamlText);
        }),
      ).toEqual(['"toString" is referenced but missing from locales/en.json']);
    });
  });

  it("reports a key referenced twice only once", () => {
    const yamlText = VALID_YAML.replace(
      'description: "%plugin.description%"',
      'description: "%plugin.name%"',
    );
    expect(
      getCompileIssues(() => {
        return compileTestManifest(yamlText, {
          en: { "regression.linear.title": "x" },
        });
      }),
    ).toEqual(['"plugin.name" is referenced but missing from locales/en.json']);
  });

  it("treats a YAML warning as an error", () => {
    const issues = getCompileIssues(() => {
      return compileTestManifest(
        VALID_YAML.replace("license: MIT", "license: !foo MIT"),
      );
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/Unresolved tag/);
  });

  it.each([
    ["an empty file", ""],
    ["only a comment", "# nothing here\n"],
  ])("rejects %s", (_label, yamlText) => {
    expect(
      getCompileIssues(() => {
        return compileTestManifest(yamlText);
      }),
    ).toEqual(["ava.yaml is empty"]);
  });
});
