"""Reads SystemVerilog source text for the other implementation, since slang runs only here, as the user decided (stage 5,
"1(a)"): `python -m mbse.Programs.SystemVerilog.read` takes a request on standard input and writes the response on
standard output, both JSON.

The request is `{"text", "path", "include_paths", "defines"}`, as `Parse.parse` takes them. The response is
`{"transaction": plain}`, the transaction `Parse.parse` gives, built in a store holding `SystemVerilog.INSTALLS` and
written by mbse-schemas' `Plain.ToPlain(store).Transaction`, which the other implementation reads with
`Plain.FromPlain(store).Transaction` and executes in its store; or `{"error": message, "line": line, "column": column}`
for text that is no text, as `ParseError` locates it. A frame witnesses a program and does not rebuild it, so the
transaction, not its frame, is what crosses.
"""

from __future__ import annotations

import json
import sys

from mbse.Schemas.Framework import Plain

from ..Framework.Errors import ParseError
from . import Parse, store

__all__ = ["respond"]


def respond(request: str) -> str:
    """The response to a request."""
    fields = json.loads(request)
    made = store()
    try:
        callback = Parse.parse(fields["text"], fields["path"], made, include_paths=fields.get("include_paths", ()),
                               defines=fields.get("defines", ()))
    except ParseError as error:
        message = str(error).removeprefix(f"line {error.line}, column {error.column}: ")
        return json.dumps({"error": message, "line": error.line, "column": error.column}, ensure_ascii=False)
    transaction = Plain.ToPlain(made).Transaction(made.Mutations.OfTransaction(callback))
    return json.dumps({"transaction": transaction}, ensure_ascii=False)


if __name__ == "__main__":
    sys.stdout.buffer.write(respond(sys.stdin.buffer.read().decode("utf-8")).encode("utf-8"))
