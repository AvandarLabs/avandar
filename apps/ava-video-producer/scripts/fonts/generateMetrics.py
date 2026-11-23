"""Generate static WOFF2 instances and integer metrics from pinned local sources.

The worker performs no downloads. Every record is extracted after WOFF2 decoding.
"""

import argparse
import hashlib
import json
import math
import subprocess
from pathlib import Path

GENERATOR_VERSION = (
    "font-assets-v1/python-3.13.13/fonttools-4.60.2/brotli-1.2.0"
)
TIMESTAMP = 3406620153


def canonical(value):
    """Serialize the canonical metric/manifest representation."""
    return (
        json.dumps(
            value, sort_keys=True, separators=(",", ":"), ensure_ascii=True
        )
        + "\n"
    ).encode()


def digest(value):
    """Return the exact binary SHA-256 identity."""
    return hashlib.sha256(value).hexdigest()


def require(condition, message):
    """Reject incomplete generation with an actionable invariant name."""
    if not condition:
        raise ValueError(message)


def write(root, relative, content):
    """Write a producer-owned relative output path."""
    filename = root / relative
    filename.parent.mkdir(parents=True, exist_ok=True)
    filename.write_bytes(content)


def glyph_record(font, name):
    """Read advances and conservative control bounds from the emitted font."""
    from fontTools.pens.boundsPen import ControlBoundsPen

    glyphs = font.getGlyphSet()
    pen = ControlBoundsPen(glyphs)
    glyphs[name].draw(pen)
    bounds = None
    if pen.bounds:
        left, bottom, right, top = pen.bounds
        bounds = dict(
            xMin=math.floor(left),
            yMin=math.floor(bottom),
            xMax=math.ceil(right),
            yMax=math.ceil(top),
        )
    require(
        font.getGlyphID(name) > 0, "Required glyph maps to .notdef: " + name
    )
    return dict(
        glyphId=font.getGlyphID(name),
        advance=font["hmtx"][name][0],
        bounds=bounds,
    )


def numeric_variants(font, cmap):
    """Resolve digits and every emitted cmap tnum substitution."""
    normal = {
        str(point): glyph_record(font, cmap[point]) for point in range(48, 58)
    }
    mapping = {}
    tags = []
    if "GSUB" in font:
        table = font["GSUB"].table
        tags = sorted(
            {record.FeatureTag for record in table.FeatureList.FeatureRecord}
        )
        for record in table.FeatureList.FeatureRecord:
            if record.FeatureTag != "tnum":
                continue
            for index in record.Feature.LookupListIndex:
                lookup = table.LookupList.Lookup[index]
                for subtable in lookup.SubTable:
                    if lookup.LookupType == 7:
                        subtable = subtable.ExtSubTable
                    require(
                        hasattr(subtable, "mapping"),
                        "tnum requires supported single substitutions",
                    )
                    mapping.update(subtable.mapping)
    tabular = {
        str(point): glyph_record(font, mapping.get(name, name))
        for point, name in cmap.items()
        if 48 <= point <= 57 or name in mapping
    }
    widths = {tabular[str(point)]["advance"] for point in range(48, 58)}
    require(len(widths) == 1, "tabular digits do not have a single advance")
    return (
        dict(
            normal=dict(glyphs=normal),
            tabular=dict(
                mode="tnum" if mapping else "inherent", glyphs=tabular
            ),
        ),
        tags,
    )


def vertical_metrics(font):
    """Select OS/2 typographic metrics only when USE_TYPO_METRICS is set."""
    os2, hhea = font["OS/2"], font["hhea"]
    typo = dict(
        ascender=os2.sTypoAscender,
        descender=os2.sTypoDescender,
        lineGap=os2.sTypoLineGap,
    )
    horizontal = dict(
        ascender=hhea.ascent, descender=hhea.descent, lineGap=hhea.lineGap
    )
    use_typo = bool(os2.fsSelection & 128)
    selected = typo if use_typo else horizontal
    cmap = font.getBestCmap()
    cap = (
        getattr(os2, "sCapHeight", 0)
        or glyph_record(font, cmap[72])["bounds"]["yMax"]
    )
    xheight = (
        getattr(os2, "sxHeight", 0)
        or glyph_record(font, cmap[120])["bounds"]["yMax"]
    )
    return dict(
        unitsPerEm=font["head"].unitsPerEm,
        ascender=selected["ascender"],
        descender=-selected["descender"],
        lineGap=selected["lineGap"],
        capHeight=cap,
        xHeight=xheight,
        verticalMetricSource="OS/2" if use_typo else "hhea",
        verticalTables=dict(
            os2=dict(
                **typo,
                useTypoMetrics=use_typo,
                winAscent=os2.usWinAscent,
                winDescent=os2.usWinDescent,
            ),
            hhea=horizontal,
        ),
    )


def create_record_metadata(family, source, cmap):
    """Describe per-record coverage and the bundled source/license identity."""
    return dict(
        coverage=dict(
            repertoireVersion=source["repertoireVersion"],
            codepoints=sorted(cmap),
            excludedCodepoints=family["excludedCodepoints"],
            legacyOnlyCodepoints=source["legacyOnlyCodepoints"],
        ),
        license=dict(
            identifier=family.get("licenseIdentifier", "OFL-1.1"),
            noticePath="public/fonts/"
            + family["fontId"]
            + "/"
            + family.get("licenseOutputFile", "OFL.txt"),
            sourceSha256=family["licenseSha256"],
        ),
        provenance=dict(
            revision=family["revision"],
            sourceUrl=family["sourceUrl"],
            familyName=family["familyName"],
        ),
    )


def create_record(font, family, weight, asset_bytes, source):
    """Bind the inspected asset, explicit cmap and numeric modes to provenance."""
    cmap = font.getBestCmap()
    glyphs = {
        str(point): glyph_record(font, cmap[point]) for point in sorted(cmap)
    }
    numeric, tags = numeric_variants(font, cmap)
    record = dict(
        role=family.get("role", "primary"),
        schemaVersion=1,
        algorithmVersion="glyph-advances-v1",
        generatorVersion=GENERATOR_VERSION,
        fontId=family["fontId"],
        instanceId=str(weight),
        assetSha256=digest(asset_bytes),
        sourceSha256=family["sourceSha256"],
        weight=weight,
        style="normal",
        axes=dict(wght=weight, **family["fixedAxes"]),
        underline=dict(
            position=font["post"].underlinePosition,
            thickness=font["post"].underlineThickness,
        ),
        features=dict(
            kerning=False,
            ligatures=False,
            contextualAlternates=False,
            opticalSizing=False,
            tabular=True,
            gsub=tags,
        ),
        glyphs=glyphs,
        numericVariants=numeric,
        **create_record_metadata(family, source, cmap),
    )
    record.update(vertical_metrics(font))
    require(
        record["unitsPerEm"] > 0
        and record["ascender"] > 0
        and record["descender"] >= 0
        and record["capHeight"] > 0
        and record["xHeight"] > 0,
        "Invalid vertical metrics",
    )
    require(record["underline"]["thickness"] > 0, "Invalid underline thickness")
    return record


def prepare_font(source_path, family, weight):
    """Fix all axes, names, timestamps, glyph order and subset shaping closure."""
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    from fontTools import subset

    font = TTFont(source_path, recalcTimestamp=False)
    axes = dict(wght=weight, **family["fixedAxes"])
    if "fvar" in font:
        require(
            set(axes) == {axis.axisTag for axis in font["fvar"].axes},
            "All variable axes must be fixed",
        )
        font = instantiateVariableFont(font, axes, inplace=True, optimize=True)
    else:
        require(
            not family["fixedAxes"], "Static source has unexpected fixed axes"
        )
        require(
            font["OS/2"].usWeightClass == weight,
            "Static source does not supply the requested weight",
        )
    options = subset.Options()
    options.layout_features = ["tnum"]
    options.recalc_timestamp = False
    options.canonical_order = True
    options.notdef_outline = True
    options.name_IDs = ["*"]
    worker = subset.Subsetter(options=options)
    worker.populate(unicodes=family["codepoints"])
    worker.subset(font)
    rename_font(font, family, weight)
    font["OS/2"].usWeightClass = weight
    font["head"].created = font["head"].modified = TIMESTAMP
    font.flavor = "woff2"
    return font


def rename_font(font, family, weight):
    """Rename modified fonts to avoid upstream reserved font names."""
    family_name = family["familyName"]
    names = {
        1: family_name,
        2: str(weight),
        3: family_name + "-" + str(weight),
        4: family_name + " " + str(weight),
        6: family_name.replace(" ", "") + "-" + str(weight),
        16: family_name,
        17: str(weight),
    }
    for record in list(font["name"].names):
        if record.nameID in names:
            font["name"].setName(
                names[record.nameID],
                record.nameID,
                record.platformID,
                record.platEncID,
                record.langID,
            )


def validate_primary_coverage(source, family, weight, asset_path):
    """Require own glyphs or exactly one explicitly measured fallback per point."""
    if family.get("role", "primary") == "symbolFallback":
        return
    requested = set(family["codepoints"])
    for point in source["requiredCodepoints"]:
        routes = [
            row
            for row in source.get("fallbackBindings", [])
            if row["fontId"] == family["fontId"]
            and row["instanceId"] == str(weight)
            and row["codepoint"] == point
        ]
        require(
            (point in requested and not routes)
            or (point not in requested and len(routes) == 1),
            "%s missing required U+%04X in subset or unique fallback binding"
            % (asset_path, point),
        )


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


def generate_instance(root, source_root, source, family, weight):
    """Emit, decode and inspect one exact static instance before admitting it."""
    from fontTools.ttLib import TTFont

    asset_path = "public/fonts/%s/%s.woff2" % (family["fontId"], weight)
    requested = set(family["codepoints"])
    validate_primary_coverage(source, family, weight, asset_path)
    font = prepare_font(source_root / family["sourceFile"], family, weight)
    filename = root / asset_path
    filename.parent.mkdir(parents=True, exist_ok=True)
    font.save(filename, reorderTables=True)
    emitted = TTFont(filename, recalcTimestamp=False)
    require(
        "fvar" not in emitted and emitted["OS/2"].usWeightClass == weight,
        asset_path + " invalid static instance",
    )
    actual = set(emitted.getBestCmap())
    for point in requested:
        require(
            point in actual,
            "%s missing required U+%04X in emitted cmap" % (asset_path, point),
        )
    asset_bytes = filename.read_bytes()
    metrics = create_record(emitted, family, weight, asset_bytes, source)
    metrics_path = "src/textMetrics/data/%s/%s.json" % (
        family["fontId"],
        weight,
    )
    metric_bytes = canonical(metrics)
    write(root, metrics_path, metric_bytes)
    return dict(
        role=family.get("role", "primary"),
        fontId=family["fontId"],
        instanceId=str(weight),
        assetPath=asset_path,
        metricsPath=metrics_path,
        assetSha256=digest(asset_bytes),
        metricsSha256=digest(metric_bytes),
    )


def read_generation_inputs(args):
    """Reject unpinned tooling and input bytes before generating output."""
    import sys
    import fontTools
    import brotli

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
    write(
        root,
        base + family.get("licenseOutputFile", "OFL.txt"),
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
        modified="Static subset with renamed family. Upstream copyright and license retained in "
        + family.get("licenseOutputFile", "OFL.txt")
        + ".",
        generatorVersion=GENERATOR_VERSION,
    )
    write(root, base + "SOURCE.json", canonical(notice))
    return [
        base + family.get("licenseOutputFile", "OFL.txt"),
        base + "SOURCE.json",
    ]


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
    write(args.output_root, "scripts/fonts/manifest.json", canonical(manifest))
    write(args.output_root, "src/textMetrics/data/manifest.json", canonical(manifest))


def main():
    """Parse help before dependency, license or input reads."""
    parser = argparse.ArgumentParser(
        description="Build static font assets and metrics from pinned local inputs. No downloads.",
        epilog="Examples: python generateMetrics.py --sources sources.json --source-root .inputs --output-root /tmp/fonts\nUse pnpm fonts:generate or pnpm fonts:verify for guarded maintenance.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--sources",
        type=Path,
        required=True,
        help="Pinned source manifest JSON",
    )
    parser.add_argument(
        "--source-root",
        type=Path,
        required=True,
        help="Directory of exact original fonts and licenses",
    )
    parser.add_argument(
        "--output-root",
        type=Path,
        required=True,
        help="Fresh staging output root",
    )
    import sys

    if "--help" in sys.argv or "-h" in sys.argv:
        parser.print_help()
        return
    args = parser.parse_args()
    producer = Path(__file__).resolve().parents[2]
    subprocess.run(
        ["node", "--import", "tsx", "scripts/requireLicense.ts"],
        cwd=producer,
        check=True,
    )
    generate(args)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        import sys

        print(
            "❌ fonts: "
            + str(error)
            + "\n  ⚠️ Check pinned inputs and requirements.lock, then retry pnpm fonts:generate --help.",
            file=sys.stderr,
        )
        raise SystemExit(1)
