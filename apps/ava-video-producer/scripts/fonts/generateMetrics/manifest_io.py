"""Validate pinned inputs, bind fallbacks and write notices and manifests."""

import json

from .font_instances import generate_instance
from .io_utils import GENERATOR_VERSION, canonical, digest, require, write


def create_fallback_binding(root, row, primary, target):
    """Verify a target glyph and attach its exact emitted asset/metric digests."""
    metrics = json.loads((root / target["metricsPath"]).read_text())
    require(
        metrics["weight"] == row["fallbackWeight"],
        target["assetPath"]
        + " fallback weight differs from actual source weight",
    )
    require(
        str(row["codepoint"]) in metrics["glyphs"],
        "%s missing required U+%04X in fallback"
        % (target["assetPath"], row["codepoint"]),
    )
    primary_metrics = json.loads((root / primary["metricsPath"]).read_text())
    require(
        str(row["codepoint"]) not in primary_metrics["glyphs"],
        "Fallback replaces a present primary glyph",
    )
    return dict(
        **row,
        **{
            key: target[key]
            for key in [
                "assetPath",
                "metricsPath",
                "assetSha256",
                "metricsSha256",
            ]
        },
    )


def create_fallback_bindings(root, source, instances):
    """Bind missing primary points to inspected target assets and metric digests."""
    indexed = {(row["fontId"], row["instanceId"]): row for row in instances}
    result = []
    seen = set()
    for row in source.get("fallbackBindings", []):
        primary = indexed.get((row["fontId"], row["instanceId"]))
        target = indexed.get(
            (row["fallbackFontId"], row["fallbackInstanceId"])
        )
        require(
            primary and primary["role"] == "primary",
            "Fallback binding has an unknown primary instance",
        )
        require(
            target and target["role"] == "symbolFallback",
            "Fallback binding has an unknown symbol instance",
        )
        identity = (row["fontId"], row["instanceId"], row["codepoint"])
        require(
            identity not in seen
            and row["codepoint"] in source["requiredCodepoints"],
            "Duplicate or undeclared fallback code point",
        )
        seen.add(identity)
        result.append(create_fallback_binding(root, row, primary, target))
    return result


def read_generation_inputs(args):
    """Reject unpinned tooling and input bytes before generating output."""
    import brotli
    import fontTools
    import sys

    require(
        sys.version_info[:3] == (3, 13, 13),
        "Use the pinned CPython 3.13.13 interpreter",
    )
    require(
        fontTools.__version__ == "4.60.2" and brotli.__version__ == "1.2.0",
        "Install pinned scripts/fonts/requirements.lock",
    )
    source = json.loads(args.sources.read_text())
    require(source["schemaVersion"] == 1, "Unknown source schemaVersion")
    for family in source["families"]:
        for key, checksum in [
            ("sourceFile", "sourceSha256"),
            ("licenseFile", "licenseSha256"),
        ]:
            filename = args.source_root / family[key]
            require(
                digest(filename.read_bytes()) == family[checksum],
                family[key] + " source digest mismatch",
            )
    return source


def write_family_notice(root, source_root, family):
    """Preserve complete upstream license notices beside the renamed assets."""
    base = "public/fonts/" + family["fontId"] + "/"
    license_file = family.get("licenseOutputFile", "OFL.txt")
    write(
        root,
        base + license_file,
        (source_root / family["licenseFile"]).read_bytes(),
    )
    notice = dict(
        role=family.get("role", "primary"),
        licenseIdentifier=family.get("licenseIdentifier", "OFL-1.1"),
        sourceArchive=family.get("sourceArchive"),
        source=family["sourceUrl"],
        revision=family["revision"],
        originalSha256=family["sourceSha256"],
        licenseUrl=family["licenseUrl"],
        modified=(
            "Static subset with renamed family. Upstream copyright and "
            f"license retained in {license_file}."
        ),
        generatorVersion=GENERATOR_VERSION,
    )
    write(root, base + "SOURCE.json", canonical(notice))
    return [base + license_file, base + "SOURCE.json"]


def generate(args):
    """Validate every local input digest before producing the output manifest."""
    source = read_generation_inputs(args)
    instances, files = [], []
    for family in source["families"]:
        for weight in family["weights"]:
            instances.append(
                generate_instance(
                    args.output_root, args.source_root, source, family, weight
                )
            )
        files.extend(
            write_family_notice(args.output_root, args.source_root, family)
        )
    for instance in instances:
        files.extend([instance["assetPath"], instance["metricsPath"]])
    manifest = dict(
        schemaVersion=1,
        generatorVersion=GENERATOR_VERSION,
        sourcesSha256=digest(args.sources.read_bytes()),
        instances=instances,
        fallbackBindings=create_fallback_bindings(
            args.output_root, source, instances
        ),
        files={
            name: digest((args.output_root / name).read_bytes())
            for name in sorted(files)
        },
    )
    manifest_bytes = canonical(manifest)
    write(args.output_root, "scripts/fonts/manifest.json", manifest_bytes)
    write(args.output_root, "src/textMetrics/data/manifest.json", manifest_bytes)
