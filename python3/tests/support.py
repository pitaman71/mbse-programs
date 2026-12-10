"""Shared helpers for the test notebooks. Each notebook runs in its own kernel, so registries start empty."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from mbse.Expressions.Framework import Objects, Terms
from mbse.Schemas.Framework import Plain


@contextmanager
def raises(*errors: type[BaseException], match: str | None = None) -> Iterator[None]:
    """Asserts that the block raises one of `errors`, optionally with `match` in the message."""
    try:
        yield
    except errors as error:
        if match is not None and match not in str(error):
            raise AssertionError(f"expected {match!r} in {str(error)!r}") from error
        return
    raise AssertionError(f"expected one of {[e.__name__ for e in errors]}")


def assigned(store: Any, journal: Any) -> dict[str, dict[str, Any]]:
    """What a frame assigns, given its journal, a `Changes.Transaction` of `store`'s, which the frame is (mbse-schemas'
    [CAP-318: support for decoupled code](mbse:mbse-basis/docs/capabilities/README.md#CAP-318)): each property the
    journal sets, read through the visitors, by the symbol of the object that holds it, each value as the built-in
    serialization writes the change that sets it, marked with its schema."""
    found: dict[str, dict[str, Any]] = {}
    for change in Objects.properties(journal)["changes"].values:
        kind, action = Terms.kind_of(change)
        verb, record = Terms.kind_of(action)
        if (kind, verb) == ("property", "set"):
            held = Objects.properties(record)
            found.setdefault(held["holder"], {})[held["name"]] = Plain.ToPlain(store)(record.as_schema(), record)["value"]
    return found
