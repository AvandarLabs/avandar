"""Instantiate, subset, rename and emit static WOFF2 font instances."""

from .glyph_records import create_record
from .io_utils import TIMESTAMP, canonical, digest, require, write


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


def _instantiate_source_font(source_path, family, weight):
    """Load a source font and pin variable axes or verify static weight."""
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont

    font = TTFont(source_path, recalcTimestamp=False)
    axes = dict(wght=weight, **family["fixedAxes"])
    if "fvar" in font:
        require(
            set(axes) == {axis.axisTag for axis in font["fvar"].axes},
            "All variable axes must be fixed",
        )
        return instantiateVariableFont(font, axes, inplace=True, optimize=True)
    require(not family["fixedAxes"], "Static source has unexpected fixed axes")
    require(
        font["OS/2"].usWeightClass == weight,
        "Static source does not supply the requested weight",
    )
    return font


def prepare_font(source_path, family, weight):
    """Fix all axes, names, timestamps, glyph order and subset shaping closure."""
    from fontTools import subset

    font = _instantiate_source_font(source_path, family, weight)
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


def _verify_emitted_font(emitted, requested, weight, asset_path):
    """Verify the decoded WOFF2 is static and covers every requested codepoint."""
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
    _verify_emitted_font(emitted, requested, weight, asset_path)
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
