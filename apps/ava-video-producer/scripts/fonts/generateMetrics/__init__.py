"""Static font metric generator helpers used by generateMetrics.py."""

from .io_utils import GENERATOR_VERSION, TIMESTAMP
from .manifest_io import generate

__all__ = ["GENERATOR_VERSION", "TIMESTAMP", "generate"]
