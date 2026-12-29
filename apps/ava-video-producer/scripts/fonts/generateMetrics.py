"""Generate static WOFF2 instances and integer metrics from pinned local sources.

The worker performs no downloads. Every record is extracted after WOFF2 decoding.
"""

import argparse
import subprocess
import sys
from pathlib import Path

from generateMetrics.manifest_io import generate


def build_argument_parser():
    """Build the CLI parser for pinned font asset and metric generation."""
    parser = argparse.ArgumentParser(
        description=(
            "Build static font assets and metrics from pinned local inputs. "
            "No downloads."
        ),
        epilog=(
            "Examples: python generateMetrics.py --sources sources.json "
            "--source-root .inputs --output-root /tmp/fonts\n"
            "Use pnpm fonts:generate or pnpm fonts:verify for guarded "
            "maintenance."
        ),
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
    return parser


def main():
    """Parse help before dependency, license or input reads."""
    parser = build_argument_parser()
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
        print(
            f"❌ fonts: {error}\n"
            "  ⚠️ Check pinned inputs and requirements.lock, "
            "then retry pnpm fonts:generate --help.",
            file=sys.stderr,
        )
        raise SystemExit(1)
