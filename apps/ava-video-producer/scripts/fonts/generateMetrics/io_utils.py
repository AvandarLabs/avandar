"""Canonical serialization, hashing, assertions and filesystem output."""

import hashlib
import json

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
