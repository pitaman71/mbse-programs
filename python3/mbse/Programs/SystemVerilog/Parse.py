"""Parse: SystemVerilog source text as the transaction that writes its source text, delegating to slang.

`parse(text, path)` reads `text` at once, keeping what does not parse as invalid syntax, and gives the transaction's
callback, which a caller executes, `store.transaction(parse(text, path))`, or builds to write it,
`Plain.ToPlain(store).Transaction(store.Mutations.OfTransaction(parse(text, path, store)))`. Executed in a store holding
the installs (`SystemVerilog.INSTALLS`: mbse-expressions' `Framework` and its six SystemVerilog dialects, then
`Programs.Framework.Model` and `Programs.SystemVerilog`), it is one upsert, `uid(path)`, whose symbols bind the
workspace (`ws`, its singleton `Programs.Framework.TheWorkspace`) and the source text (`unit`); its spec puts the source
text in the workspace's `files` by `path` and writes its tree, the source text's `items`, as one value: each item and
statement a branch of `Programs.SystemVerilog.Item` or `Statement`, holding its properties, its line and the items of
its blocks, nested (stage 3's design, "the whole tree as values"). Its frame binds the source text, and assigns it its
tree. `include_paths` are searched for `` `include `` files, and `defines` (`NAME` or `NAME=value`) are predefined
macros, as 0.3's reader took them.

As the port decided ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../../docs/proposals/port/README.md#stage-5-systemverilog)),
the whole tree is values: items and statements are `Programs.SystemVerilog`'s kinds (`Statements`), value objects
nested in the source text's `items`; expressions, data types, patterns, sequences and properties, constraints and
directives are the terms of mbse-expressions' SystemVerilog family, nested values too, written through the builders
with their concrete syntax as far as the dialects keep it: parentheses written in the source (`parenthesizedexpression`,
`parenthesizedpattern`), and a literal's spelling (`text`) with what it encodes (`base`, `signed`, `separators`,
`unit`, `triple`). Reading SystemVerilog's expressions is this module's, as mbse-expressions leaves its `FromText` to
mbse-programs (mbse-basis [CAP-226: complete expression dialects](mbse:mbse-basis/docs/capabilities/CAP-226.md#decided)).

slang 12.0.0, through `pyslang`, reads the text as IEEE 1800-2023, as the user decided (stage 5, "3(a)"): a Verilog text
selects Verilog's keywords with `` `begin_keywords ``, which slang honors. slang preprocesses as the standard does: it
resolves `` `include `` (which must be found, on the include paths given), expands macros and evaluates conditional
compilation, keeping directives, comments and skipped branches as trivia, the text attached to the tokens that follow
them. `_Reader` rewrites slang's syntax tree into the kinds and terms, one syntax kind at a time, reused from mbse-programs
0.3 (`Verilog/_Reader.py`) but for how a node is built:

- Directives and comments are read from the trivia of the tokens that start the items and statements of a list, and
  of the token that closes the list. Conditional compilation becomes a `Preprocessor` conditional, each branch after it
  the one before's `alternative`, as C Preprocessor's conditionals nest them: among a constraint block's items, its
  branches' constraints its `items`; among items or statements, a `Directive` holding it, each branch's items and
  statements its `group`, a `Programs.SystemVerilog.Group`, as C's `Parse` reads a conditional's. A branch the
  preprocessor skipped keeps its text, the `Preprocessor`'s `disabledtext`, a `Directive` holding it among items or
  statements.
- A macro use that expands to a whole expression is the `Preprocessor`'s `macrousage`.
- What an included file contributes is not part of the including file's tree, as the user decided (stage 5, "6(a)").
- Positions are counted in characters (code points), never bytes, so that every implementation reports the same line.

**Where slang 12.0.0 departs from IEEE 1800.** slang is SystemVerilog's reference front end, and needs no pre-pass. Each
place where it reads otherwise than IEEE 1800-2023 is listed here, with how `parse` handles it:

1. **Forms slang accepts that IEEE 1800 does not**, such as a repetition (`[*2]`) where an expression stands rather than
   a sequence: kept as invalid syntax, an `error` term where an expression stands.
2. **A `ParenthesizedPropertyExpr` holding a match list**, `(p, x = 1)`, which IEEE 1800 allows only of a sequence:
   kept as invalid syntax.
3. **`#1step` as a statement's delay**, `#1step ;`, which IEEE 1800 allows only of a clocking skew: kept as invalid
   syntax, an `Error` where the statement stands.

Decided here *(agent, for review)*:

- **Schemas, resolved through the transaction or the store**, as C's `Parse`: `parse(text, path, store)` for a bare
  builder.
- **What is absent is absent.** A property slang's tree gives no value, an empty list, or a flag that is false is not
  written.
- **A literal's value** is what IEEE 1800 reads its spelling as: an unsized integer (decimal, or based without `x`, `z`
  or `?`) a `literal` of its int; a sized integer, or an unsized one with `x`, `z` or `?`, a `constant` of its bits, MSB
  first, `?` as `z`, a sized one's digits extended (by `x` or `z` where its first digit is one, else by `0`) or
  truncated to its size; a real a `literal` of its float; a time a `literal` of its magnitude, a float, and its `unit`;
  a string a `literal` of its characters, its escapes decoded (5.9.1); `'0`, `'1`, `'x` and `'z` a `constant`'s `fill`;
  `null` a `constant`'s `singleton`. Each keeps its spelling, `text`.
- **`#1step`**, a clocking skew's delay of one time step (14.4), which no term holds, is a `DelayControl` whose `step`
  is set, with no `value`.
- **Positions**: each item's, statement's, clause's, row's, directive's, comment's and error's line is written as its
  `line`; a part and a term have none.

Invalid syntax is kept, never raised, as the user decided for every language, as far as slang's recovery allows:

- **Where an item or a statement stands**, an `Error` (`Programs.SystemVerilog.Error`), with its line: slang reported
  an error within it that no inner item, statement or term holds (a missing token, as in `if (a begin`, tokens it
  skipped, or a diagnostic), or it is a construct the reader cannot hold (a macro use that is no whole expression, a
  conditional directive that splits a construct, or one among a configuration's rules or a primitive's entries, which
  no group holds). Its `text` is as written; its `body`, the items and statements read within it, each block's among
  them, flattened. Tokens slang skipped between items are an `Error` of their own.
- **Within an expression**, the dialect's `error` term, the innermost that holds an error: its `text` as written, its
  `terms` the expressions read within it; where slang expected a name and found none, the dialect's `missing` term,
  its `kind` slang's syntax kind.
- **Within a constraint block**, whose items are `Constraints` terms, the framework's `error` term stands for an item.
- **`ParseError`** is raised only for text that is no text, a lone surrogate, which no encoding writes.
"""

from __future__ import annotations

import bisect
import re
from collections.abc import Callable, Iterator, Sequence
from typing import Any, cast

import pyslang
from pyslang import parsing, syntax

from mbse.Expressions.SystemVerilog.Assertions import Expressions as SVAssertions
from mbse.Expressions.SystemVerilog.Constraints import Expressions as SVConstraints
from mbse.Expressions.SystemVerilog.Patterns import Expressions as SVPatterns
from mbse.Expressions.SystemVerilog.Preprocessor import Expressions as SVPreprocessor
from mbse.Expressions.SystemVerilog.Types import Expressions as SVTypes
from mbse.Schemas.Framework import Schemas

from ..Framework.Errors import ParseError
from .Statements import KINDS, LANGUAGE

__all__ = ["parse"]

_LINED = {kind.lower() for kind in KINDS} | {"error"}
"""The tags of the kinds that have a line: items, statements, clauses, rows, directives, comments and errors."""

_CONDITIONALS = {"IfDefDirective": "if", "IfNDefDirective": "if", "ElsIfDirective": "elsif", "ElseDirective": "else",
                 "EndIfDirective": "endif"}
_ASSIGNMENTS = {
    "AssignmentExpression", "AddAssignmentExpression", "SubtractAssignmentExpression", "MultiplyAssignmentExpression",
    "DivideAssignmentExpression", "ModAssignmentExpression", "AndAssignmentExpression", "OrAssignmentExpression",
    "XorAssignmentExpression", "LogicalLeftShiftAssignmentExpression", "LogicalRightShiftAssignmentExpression",
    "ArithmeticLeftShiftAssignmentExpression", "ArithmeticRightShiftAssignmentExpression",
}  # and "NonblockingAssignmentExpression", which slang reads only as a statement
_VECTORS = {"bit", "logic", "reg"}
_ATOMS = {"byte", "shortint", "int", "longint", "integer", "time"}
_REALS = {"shortreal", "real", "realtime"}
_GATES = {"and", "nand", "or", "nor", "xor", "xnor", "buf", "not", "bufif0", "bufif1", "notif0", "notif1", "nmos",
          "pmos", "rnmos", "rpmos", "cmos", "rcmos", "tran", "rtran", "tranif0", "tranif1", "rtranif0", "rtranif1",
          "pullup", "pulldown"}
_SKIPPED = ("SkippedTokens", "SkippedSyntax")
_ENVIRONMENT = frozenset(("DiagCode(CouldNotOpenIncludeFile)",))
"""What slang reports of what the text names but the reading does not hold, no invalid syntax: an included file the
include paths do not hold, its directive kept as written."""
_BASED = re.compile(r"([0-9][0-9_]*)?\s*'\s*([sS]?)([bBoOdDhH])\s*([0-9a-fA-FxXzZ?_]+)")
_DIGITS = {"b": 1, "o": 3, "h": 4}
_ESCAPES = {"n": "\n", "t": "\t", "\\": "\\", '"': '"', "v": "\v", "f": "\f", "a": "\a"}


_TERM = "Expressions.Framework.Term"
_DIALECTS = {**dict.fromkeys(SVTypes.TAGS, "systemverilog_types"), **dict.fromkeys(SVPatterns.TAGS, "systemverilog_patterns"),
             **dict.fromkeys(SVAssertions.TAGS, "systemverilog_assertions"),
             **dict.fromkeys(SVConstraints.TAGS, "systemverilog_constraints"),
             **dict.fromkeys(SVPreprocessor.TAGS, "systemverilog_preprocessor")}
"""The branch of the framework's union of dialects a term is written to, by its tag, where it is not `Expressions`'."""


class _Invalid(Exception):
    """What the reader cannot hold, or what slang recovered shaped as no grammar rule is: the item, statement or
    expression that holds it is invalid syntax."""


class _Source:
    """The text, with conversions from slang's byte offsets to character offsets and to lines."""

    def __init__(self, text: str):
        self.text = text
        data = text.encode("utf-8")
        self._chars: list[int] | None = None
        if len(data) != len(text):
            self._chars = []
            for i, ch in enumerate(text):
                self._chars.extend([i] * len(ch.encode("utf-8")))
            self._chars.append(len(text))
        self._lines = [i for i, ch in enumerate(text) if ch == "\n"]

    def offset(self, byte: int) -> int:
        return byte if self._chars is None else self._chars[min(byte, len(self._chars) - 1)]

    def line(self, offset: int) -> int:
        return bisect.bisect_left(self._lines, offset) + 1


def _tokens(node: Any) -> Iterator[parsing.Token]:
    if isinstance(node, parsing.Token):
        yield node
        return
    if node is None:
        return
    for i in range(len(node)):
        yield from _tokens(node[i])


def _nodes(items: Any) -> list[Any]:
    """The syntax nodes of a list, without its separators."""
    if items is None:
        return []
    return [items[i] for i in range(len(items)) if not isinstance(items[i], parsing.Token) and items[i] is not None]


def _is_type(kind: str) -> bool:
    """Whether a syntax kind where an expression or a type may be is a type: a named one reads as an expression."""
    return kind.endswith("Type") and kind != "NamedType" or kind == "TypeReference"


def _text(token: parsing.Token | None) -> str:
    return "" if token is None else token.rawText


def _unescape(text: str) -> str:
    """The characters a string literal writes, its escapes decoded (5.9.1)."""
    out, i = [], 0
    while i < len(text):
        c = text[i]
        if c != "\\" or i + 1 == len(text):
            out.append(c)
            i += 1
            continue
        e = text[i + 1]
        if e in _ESCAPES:
            out.append(_ESCAPES[e])
            i += 2
        elif e in "01234567":
            digits = re.match(r"[0-7]{1,3}", text[i + 1:]).group(0)  # type: ignore[union-attr]
            out.append(chr(int(digits, 8)))
            i += 1 + len(digits)
        elif e == "x" and re.match(r"[0-9a-fA-F]{1,2}", text[i + 2:]):
            digits = re.match(r"[0-9a-fA-F]{1,2}", text[i + 2:]).group(0)  # type: ignore[union-attr]
            out.append(chr(int(digits, 16)))
            i += 2 + len(digits)
        elif e == "\n":  # a line continued
            i += 2
        elif e == "\r" and text[i + 2:i + 3] == "\n":
            i += 3
        else:  # an escape of no character: the character itself
            out.append(e)
            i += 2
    return "".join(out)


def _scalar(value: Any) -> Callable[[Any], Any]:
    """The writer of a literal's value, a scalar."""
    return lambda p: p.as_scalar(value)


def _vector(text: str) -> _Node:
    """A based integer's term, from its spelling: an unsized one without `x`, `z` or `?` a `literal`, any other a
    `constant` of its bits."""
    match = cast(re.Match[str], _BASED.fullmatch(text))  # slang reads no other spelling of a vector
    size_text, signed, base, digits = match.group(1), bool(match.group(2)), match.group(3).lower(), match.group(4)
    separators = "_" in text
    digits = digits.replace("_", "").lower().replace("?", "z")
    unknown = any(d in "xz" for d in digits)
    if size_text is None and not unknown:
        value = int(digits, {"b": 2, "o": 8, "d": 10, "h": 16}[base])
        return _Node("literal", value=_scalar(value), text=text, base=base, signed=signed, separators=separators)
    if base == "d":
        if unknown:
            if len(digits) != 1:
                raise _Invalid(text)
            bits = digits
        else:
            bits = format(int(digits), "b")
    else:
        bits = "".join(d * _DIGITS[base] if d in "xz" else format(int(d, 16), "b").zfill(_DIGITS[base])
                       for d in digits)
    if size_text is None:
        return _Node("constant", bits=bits, signed=signed, base=base, text=text)
    size = int(size_text.replace("_", ""))
    if size == 0:
        raise _Invalid(text)
    if base == "d" and unknown:
        bits = bits * size
    fill = bits[0] if bits[0] in "xz" else "0"
    bits = (fill * size + bits)[-size:]  # extended or truncated to its size
    return _Node("constant", bits=bits, size=size, signed=signed, base=base, text=text)


# --- The tree, as written ---


class _Node:
    """A node of the tree, as the transaction writes it: the tag of its kind's branch (`binaryexpression`,
    `ifstatement`), and its properties, read and set as attributes, absent ones read as None."""

    __slots__ = ("branch", "fields")

    def __init__(self, branch: str, /, **fields: Any):
        object.__setattr__(self, "branch", branch)
        object.__setattr__(self, "fields", fields)

    def __getattr__(self, name: str) -> Any:
        return self.fields.get(name)

    def __setattr__(self, name: str, value: Any) -> None:
        self.fields[name] = value


class _Branch:
    """A branch of a union that names what it holds rather than its kind: a connection's `expression`."""

    __slots__ = ("tag", "node")

    def __init__(self, tag: str, node: _Node):
        self.tag, self.node = tag, node


def _write(value: Any) -> Any:
    """The writer of what a property holds: a node, written to a union as its branch and to a value object's
    property as its properties; a list of nodes; a branch; or a scalar, or a scalar's writer, as it is."""
    if isinstance(value, list):
        return [_write(v) for v in value]
    if isinstance(value, _Branch):
        tag, inner = value.tag, _write(value.node)
        return lambda union: getattr(union, tag)(inner)
    if not isinstance(value, _Node):
        return value
    given = {name: _write(v) for name, v in value.fields.items() if v is not None and v != [] and v is not False}
    tag = value.branch

    def record(r: Any) -> Any:
        for name, v in given.items():
            getattr(r, name)(v)
        return r

    def write(visitor: Any) -> Any:
        schema = visitor.as_schema()
        if isinstance(schema, Schemas.OfProperty.Data):  # a property: its value's visitor writes it
            return visitor.as_value(write)
        if not isinstance(schema, Schemas.OfUnion.Data):
            return record(visitor)
        if schema.name == _TERM:  # the framework's union of dialects (an `error` term's terms): the tag's dialect's branch
            return getattr(visitor, _DIALECTS.get(tag, "systemverilog"))(write)
        return getattr(visitor, tag)(record)

    return write


# --- The reader ---


class _Reader:
    """Rewrites a slang syntax tree into items, statements and terms."""

    def __init__(self, tree: syntax.SyntaxTree, source: _Source):
        self.tree, self.source = tree, source
        self.manager = tree.sourceManager
        first = tree.root.getFirstToken()
        self.buffer = first.location.buffer
        self.start = first.location
        self.listed: set[int] = set()  # tokens whose trivia were read as a list's comments and directives
        self.macros: set[int] = set()  # tokens read as part of a macro use
        self.expansions: dict[int, int] = {}  # the number of tokens of each macro use, by its offset
        for token in _tokens(tree.root):
            if self.manager.isMacroLoc(token.location):
                offset = self.location(token).offset
                self.expansions[offset] = self.expansions.get(offset, 0) + 1
        # what slang found wrong, by offset in the text: its errors, the tokens it found missing but names (where a
        # name is missing, the name is read as invalid, and an optional one, a default clocking block's, is no error),
        # and the tokens it skipped
        problems: set[int] = set()
        self.spans: dict[tuple[int, int], list[tuple[int, int]]] = {}  # each skipped trivia's tokens, where written
        for diagnostic in tree.diagnostics:
            location = diagnostic.location
            if diagnostic.isError() and location.buffer == self.buffer and str(diagnostic.code) not in _ENVIRONMENT:
                problems.add(source.offset(location.offset))
        written = 0  # where the last token written ends: a missing token is placed there, within what misses it
        for token in _tokens(tree.root):
            if token.isMissing and token.kind.name != "Identifier":
                problems.add(written)
            elif token.rawText and not self.manager.isMacroLoc(token.location) and self.main(token.location):
                written = self.offset_of(token) + len(token.rawText)
            for i, trivia in enumerate(token.trivia):
                if trivia.kind.name in _SKIPPED:  # read now: pyslang's skipped tokens do not outlive their reading
                    spans = [(self.offset_of(t), self.offset_of(t) + len(t.rawText)) for t in self.skipped_tokens(trivia)]
                    self.spans[(self.offset_of(token), i)] = spans
                    problems.update(start for start, _ in spans)
        self.problems = sorted(problems)
        self.consumed: set[int] = set()
        self.cursor = 0  # where the comments the next trivia hold are looked for: after the last one read
        self.frames: list[list[Any]] = [[]]  # the items and statements read within each item being read

    # Positions

    def location(self, token: parsing.Token) -> Any:
        location = token.location
        while self.manager.isMacroLoc(location):
            location = self.manager.getExpansionLoc(location)
        return location

    def offset_of(self, token: parsing.Token) -> int:
        return self.source.offset(self.location(token).offset)

    def at(self, node: Any) -> int:
        return self.offset_of(node if isinstance(node, parsing.Token) else node.getFirstToken())

    def end(self, node: Any) -> int:
        """Where a node's text ends, past its last token written in the text (a missing token, or a placeholder, is
        written nowhere)."""
        end = self.at(node)
        for token in _tokens(node):
            if token.rawText and not token.isMissing and self.location(token).buffer == self.buffer:
                end = max(end, self.offset_of(token) + (len(token.rawText) if not self.manager.isMacroLoc(
                    token.location) else 0))
        return end

    def written(self, node: Any) -> str:
        return self.source.text[self.at(node):self.end(node)]

    def line(self, node: Any) -> int:
        return self.source.line(self.at(node))

    def new(self, at: Any, branch: str, **fields: Any) -> _Node:
        """A node of the kind `branch`, with the line where `at` starts if its kind has one."""
        return _Node(branch, line=self.line(at), **fields)

    def main(self, location: Any) -> bool:
        return location.buffer == self.buffer

    # Invalid syntax

    def unconsumed(self, start: int, end: int, inclusive: bool) -> bool:
        """Whether slang found something wrong between `start` and `end` that nothing read holds."""
        i = bisect.bisect_left(self.problems, start)
        while i < len(self.problems) and (self.problems[i] < end or inclusive and self.problems[i] == end):
            if self.problems[i] not in self.consumed:
                return True
            i += 1
        return False

    def consume(self, start: int, end: int) -> None:
        i = bisect.bisect_left(self.problems, start)
        while i < len(self.problems) and self.problems[i] <= end:
            self.consumed.add(self.problems[i])
            i += 1

    def guarded(self, node: Any, convert: Callable[[Any], Any], terms: bool = False) -> Any:
        """What `convert` makes of `node`, an item or a statement, or, where it is invalid syntax, an `Error`, with the
        items and statements read within it; with `terms`, of a constraint block, the framework's `error` term."""
        start, end = self.at(node), self.end(node)
        self.frames.append([])
        try:
            made = convert(node)
        except (Exception if self.unconsumed(start, end, True) else _Invalid):
            made = None
        frame = self.frames.pop()
        if made is not None and not self.unconsumed(start, end, True):
            return made
        self.consume(start, end)
        text = self.source.text[start:end].rstrip()
        if terms:
            return _Node("error", text=text, terms=[])
        return self.new(node, "error", text=text, body=frame)

    def recovered_terms(self, node: Any) -> list[_Node]:
        out: list[_Node] = []
        for i in range(len(node)):
            child = node[i]
            if child is None or isinstance(child, parsing.Token):
                continue
            if isinstance(child, syntax.ExpressionSyntax):
                out.append(self.expression(child))
            else:
                out += self.recovered_terms(child)
        return out

    def invalid(self, node: Any) -> _Node:
        """An expression that is invalid syntax as a whole: an `error` term, its text as written, and the terms read
        within it."""
        start, end = self.at(node), self.end(node)
        terms = self.recovered_terms(node)
        self.consume(start, end)
        return _Node("error", text=self.source.text[start:end], terms=terms)

    # Tokens

    def token_text(self, token: parsing.Token) -> str:
        """A token's text; a token a macro expanded is invalid syntax unless a macro use took it."""
        if self.manager.isMacroLoc(token.location) and id(token) not in self.macros:
            raise _Invalid("a macro use that is not a whole expression")
        return token.rawText

    def spelling(self, node: Any) -> str:
        """The text of a node's tokens as written, with the whitespace between them."""
        out: list[str] = []
        for i, token in enumerate(_tokens(node)):
            if i:
                out.append("".join(t.getRawText() for t in token.trivia))
            out.append(self.token_text(token))
        return "".join(out)

    def identifier(self, token: parsing.Token) -> _Node:
        if token.isMissing:
            raise _Invalid("a missing name")
        return _Node("identifier", spelling=self.token_text(token))

    # Lists of items and statements

    def leading(self, token: parsing.Token, terms: bool) -> list[tuple[str, Any, Any]]:
        """The comments, directives and skipped tokens in a token's trivia, in source order, as (role, syntax,
        converted): role 'item' for a comment, a directive or an error, or a conditional's role. A comment is trailing
        when no line ends between the token before it and the comment."""
        self.listed.add(id(token))
        out: list[tuple[str, Any, Any]] = []
        line_ended = [token.location == self.start]  # the file's first token follows no token

        def scan(trivia_list: Any, at_token: parsing.Token) -> None:
            for index, trivia in enumerate(trivia_list):
                kind = trivia.kind.name
                raw = trivia.getRawText()
                if kind == "EndOfLine":
                    line_ended[0] = True
                elif kind in ("LineComment", "BlockComment"):
                    found = self.source.text.find(raw, self.cursor)  # trivia carry no place: the text's next one
                    self.cursor = found + len(raw)
                    out.append(("item", at_token, self.comment(raw, found, not line_ended[0], terms)))
                elif kind == "Directive":
                    directive = trivia.syntax()
                    first = directive.getFirstToken()
                    if not self.main(first.location):
                        continue
                    scan(first.trivia, first)
                    self.cursor = max(self.cursor, self.end(directive))
                    name = directive.kind.name
                    if name in _CONDITIONALS:
                        out.append((_CONDITIONALS[name], directive, None))
                    else:
                        out.append(("item", directive, self.listed_directive(directive, terms)))
                    line_ended[0] = True  # a directive ends its line
                elif kind in _SKIPPED:
                    out.append(("item", at_token, self.skipped(self.spans[(self.offset_of(at_token), index)], terms)))

        scan(token.trivia, token)
        return out

    @staticmethod
    def skipped_tokens(trivia: Any) -> list[parsing.Token]:
        """The tokens slang skipped, which a trivia holds, of tokens or of a syntax node."""
        return list(trivia.getSkippedTokens())

    def skipped(self, spans: list[tuple[int, int]], terms: bool) -> _Node:
        """Tokens slang skipped where an item, a statement or a constraint stands, each where it is written: invalid
        syntax of their own, as written."""
        start, stop = spans[0][0], max(end for _, end in spans)
        self.consume(start, stop)
        text = self.source.text[start:stop].rstrip()
        if terms:
            return _Node("error", text=text, terms=[])
        return _Node("error", line=self.source.line(start), text=text, body=[])

    def comment(self, text: str, offset: int, trailing: bool, terms: bool) -> _Node:
        block = text.startswith("/*")
        fields = {"block": block, "text": text[2:-2] if block else text[2:].rstrip("\r"), "trailing": trailing}
        if terms:
            return _Node("comment", **fields)
        return _Node("comment", line=self.source.line(offset), **fields)

    def listed_directive(self, directive: Any, terms: bool) -> _Node:
        """A directive where items, statements or constraints are listed: an item or a statement holding the
        `Preprocessor`'s term, or, among constraints, the term itself."""
        start, end = self.at(directive), self.end(directive)
        if self.unconsumed(start, end, True):  # what slang reports of a directive, an `ifdef`'s missing name
            self.consume(start, end)
            text = self.source.text[start:end]
            return _Node("error", text=text, terms=[]) if terms else self.new(directive, "error", text=text, body=[])
        term = self.directive(directive)
        if terms:
            return term
        if term.branch == "macrousage":
            return self.new(directive, "error", text=self.written(directive), body=[])
        return self.new(directive, "directive", directive=term)

    def items(self, members: Sequence[Any], closer: parsing.Token, convert: Callable[[Any], Any] | None = None,
              terms: bool = False, rows: bool = False) -> list[Any]:
        """The items (with `convert`, what it converts each member to) of a list, with the comments and directives
        before each and before `closer`, conditional compilation grouped into trees; with `terms`, a constraint
        block's, whose comments and directives are terms; with `rows`, a configuration's rules or a primitive's
        entries, which no group holds."""
        flat: list[tuple[str, Any, Any]] = []
        for member in members:
            flat.extend(self.leading(member.getFirstToken(), terms))
            if self.main(member.getFirstToken().location):  # not what an included file contributes
                converted = self.guarded(member, convert or self.item, terms)
                flat.append(("item", member, converted))
        flat.extend(self.leading(closer, terms))
        out = self.group(flat, 0, len(flat), None, terms, rows)[0]
        self.frames[-1].extend(out)
        return out

    def group(self, flat: list[tuple[str, Any, Any]], i: int, end: int, opener: Any,
              terms: bool, rows: bool) -> tuple[list[Any], int]:
        out: list[Any] = []
        while i < end:
            role, at, converted = flat[i]
            if role == "item":
                out.append(converted)
                i += 1
            elif role == "if":
                node, i = self.ifdef(flat, i, end, terms, rows)
                out.append(node)
            elif opener is None:  # a closing or continuing line where none is open
                out.append(self.lone(at, terms))
                i += 1
            else:
                return out, i
        if opener is not None:
            raise _Invalid("expected `endif")
        return out, i

    def lone(self, directive: Any, terms: bool) -> _Node:
        """A conditional's closing or continuing line where none is open: invalid syntax."""
        start, end = self.at(directive), self.end(directive)
        self.consume(start, end)
        text = self.source.text[start:end].strip()
        if terms:
            return _Node("error", text=text, terms=[])
        return self.new(directive, "error", text=text, body=[])

    def ifdef(self, flat: list[tuple[str, Any, Any]], i: int, end: int, terms: bool,
              rows: bool) -> tuple[_Node, int]:
        """A conditional directive and the branches after it, each the one before's `alternative`, as C
        Preprocessor's conditionals nest them: among a constraint block's items, the `Constraints` term; among items or
        statements, a `Directive` holding it, each branch's lines its `group`; among rules or entries, which no group
        holds, invalid syntax, its text as written."""
        opener = flat[i][1]
        node = self.condition(opener, _Node("ifdefdirective", negated=opener.kind.name == "IfNDefDirective"))
        try:
            i = self.governed(node, opener, flat, i + 1, end, terms, rows)
            last = node
            while i < end and flat[i][0] == "elsif":
                directive = flat[i][1]
                last.alternative = last = self.condition(directive, _Node("elsifdirective"))
                i = self.governed(last, directive, flat, i + 1, end, terms, rows)
            if i < end and flat[i][0] == "else":
                last.alternative = last = _Node("elsedirective")
                i = self.governed(last, flat[i][1], flat, i + 1, end, terms, rows)
        except _Invalid:  # no `endif: the conditional, as written, to the end of the list
            start = self.at(opener)
            self.consume(start, len(self.source.text))
            text = self.source.text[start:self.end(flat[end - 1][1]) if end > i else self.end(opener)].strip()
            made = _Node("error", text=text, terms=[]) if terms else self.new(opener, "error", text=text, body=[])
            return made, end
        if terms:
            return node, i + 1  # past its `endif
        if not rows:
            return self.new(opener, "directive", directive=node), i + 1
        # among rules or entries, which are no items, no group holds its lines, nor an `Error`'s body *(agent)*
        start = self.at(opener)
        stop = self.end(flat[i][1]) if i < end else self.end(opener)
        text = self.source.text[start:stop]
        self.consume(start, stop)
        return self.new(opener, "error", text=text, body=[]), i + 1

    def governed(self, out: _Node, directive: Any, flat: list[tuple[str, Any, Any]], i: int, end: int, terms: bool,
                 rows: bool) -> int:
        """Where the lines a conditional's branch governs end, set on `out`, its term: among a constraint block's
        items (or rows and entries), its `items`; among items or statements, its `group`, a `Group` holding them, as
        C's conditionals hold theirs."""
        lines, i = self.branch(directive, flat, i, end, terms, rows)
        if terms or rows:
            out.items = lines
        else:
            out.group = _Node("group", items=lines)
        return i

    def branch(self, directive: Any, flat: list[tuple[str, Any, Any]], i: int, end: int,
               terms: bool, rows: bool) -> tuple[list[Any], int]:
        """A branch's lines, and the text the preprocessor skipped, as written, after them, where there is any: the
        `Preprocessor`'s `disabledtext`, a `Directive` holding it among items or statements."""
        items, i = self.group(flat, i, end, directive, terms, rows)
        disabled = list(directive.disabledTokens)
        text = "".join("".join(t.getRawText() for t in token.trivia) + token.rawText for token in disabled)
        if text.strip():  # an empty branch skipped is no text
            skipped = _Node("disabledtext", text=text.strip("\n").rstrip())
            if not (terms or rows):
                start = self.offset_of(disabled[0]) - len("".join(t.getRawText() for t in disabled[0].trivia))
                start += len(text) - len(text.lstrip("\n"))  # where the text, stripped, starts
                skipped = _Node("directive", line=self.source.line(start), directive=skipped)
            items = [*items, skipped]
        return items, i

    def condition(self, directive: Any, out: _Node) -> _Node:
        """`out` with a directive's macro name, or its condition in parentheses."""
        expression = directive.expr
        if expression.kind.name == "NamedConditionalDirectiveExpression":
            out.name = _Node("identifier", spelling=expression.name.rawText)
        else:
            out.condition = self.macro_condition(expression)
        return out

    def macro_condition(self, node: Any) -> _Node:
        """A condition of macros' names, `!`, `&&`, `||`, `->`, `<->` and parentheses."""
        kind = node.kind.name
        if kind == "NamedConditionalDirectiveExpression":
            return _Node("nameexpression", name=_Node("identifier", spelling=node.name.rawText))
        if kind == "ParenthesizedConditionalDirectiveExpression":
            return _Node("parenthesizedexpression", expression=self.macro_condition(node.operand))
        if kind == "UnaryConditionalDirectiveExpression":
            return _Node("unaryexpression", operator=node.op.rawText, operand=self.macro_condition(node.operand))
        return _Node("binaryexpression", left=self.macro_condition(node.left), operator=node.op.rawText,
                     right=self.macro_condition(node.right))  # a BinaryConditionalDirectiveExpression

    # Directives

    def directive(self, node: Any) -> _Node:
        name = node.kind.name
        if name == "IncludeDirective":
            path = node.fileName.rawText
            return _Node("includedirective", path=path[1:-1], system=path.startswith("<"))
        if name == "DefineDirective":
            out = _Node("definedirective", name=_Node("identifier", spelling=node.name.rawText),
                        body=self.macro_body(node))
            if node.formalArguments is not None:
                out.function_like = True
                out.parameters = [_Node("identifier", spelling=a.name.rawText)
                                  for a in _nodes(node.formalArguments.args)]
            return out
        if name == "UndefDirective":
            return _Node("undefdirective", name=_Node("identifier", spelling=node.name.rawText))
        if name == "TimeScaleDirective":
            return _Node("timescaledirective", unit=node.timeUnit.rawText, precision=node.timePrecision.rawText)
        if name == "DefaultNetTypeDirective":
            return _Node("defaultnettypedirective", net_type=node.netType.rawText)
        if name == "MacroUsage":
            return _Node("macrousage")  # a macro use where an item stands: invalid syntax (`listed_directive`)
        return _Node("otherdirective", text=self.directive_text(node))

    def macro_body(self, node: Any) -> str:
        out: list[str] = []
        for i, token in enumerate(node.body):
            if i:
                out.append("".join(t.getRawText() for t in token.trivia))
            out.append(token.rawText)
        return "".join(out)

    def directive_text(self, node: Any) -> str:
        out: list[str] = []
        for i, token in enumerate(_tokens(node)):
            if i:
                out.append("".join(t.getRawText() for t in token.trivia))
            out.append(token.rawText)
        return "".join(out).strip()

    # Design units

    def unit(self, node: Any) -> list[Any]:
        return self.items(_nodes(node.members), node.endOfFile)

    def item(self, node: Any) -> Any:
        """An item, with its attributes."""
        out = self.ITEMS[node.kind.name](self, node)  # where items are, slang reads no other syntax
        attributes = self.attributes(node)
        return self.new(node, "attributeditem", attributes=attributes, item=out) if attributes else out

    def attributes(self, node: Any) -> list[_Node]:
        """The attribute instances before a syntax node, `(* name = value, ... *)`."""
        out = []
        for instance in getattr(node, "attributes", None) or []:
            specs = []
            for spec in _nodes(instance.specs):
                item = _Node("attributespec", name=self.identifier(spec.name))
                if spec.value is not None:
                    item.value = self.expression(spec.value.expr)
                specs.append(item)
            out.append(_Node("attributeinstance", specs=specs))
        return out

    def design_unit(self, node: Any) -> _Node:
        out = self.unit_header(node, node.header)
        out.labeled = node.blockName is not None
        out.items = self.items(_nodes(node.members), node.endmodule)
        return out

    def extern_unit(self, node: Any) -> _Node:
        out = self.unit_header(node, node.header)
        out.extern = True
        return out

    def unit_header(self, node: Any, header: Any) -> _Node:
        """A design unit as its header declares it."""
        kind = header.kind.name
        if kind == "PackageHeader":
            out = self.new(node, "packagedeclaration")
        elif kind == "InterfaceHeader":
            out = self.new(node, "interfacedeclaration")
        elif kind == "ProgramHeader":
            out = self.new(node, "programdeclaration")
        else:
            out = self.new(node, "moduledeclaration", keyword=header.moduleKeyword.rawText)
        out.lifetime = _text(header.lifetime) or None
        out.name = self.identifier(header.name)
        if kind != "PackageHeader":
            out.imports = [self.new(i, "importdeclaration", **self.import_items(i)) for i in _nodes(header.imports)]
            if header.parameters is not None:
                out.parameters = self.parameter_ports(header.parameters)
            if header.ports is not None:
                out.ports = self.ports(header.ports)
        return out

    def parameter_ports(self, node: Any) -> list[_Node]:
        return [self.parameter(d) for d in _nodes(node.declarations)]

    def ports(self, node: Any) -> list[_Node]:
        if node.kind.name == "WildcardPortList":
            return [_Node("wildcardport")]
        out: list[_Node] = []
        for port in _nodes(node.ports):
            kind = port.kind.name
            if kind == "ImplicitAnsiPort":
                converted = self.ansi_port(port)
                attributes = self.attributes(port)
                out.append(_Node("attributedport", attributes=attributes, port=converted) if attributes else converted)
            elif kind == "ImplicitNonAnsiPort":
                out.append(self.port_expression(port.expr))
            elif kind == "ExplicitNonAnsiPort":
                value = self.port_expression(port.expr) if port.expr is not None else None
                out.append(_Node("explicitport", name=self.identifier(port.name), value=value))
            elif kind == "EmptyNonAnsiPort":
                out.append(_Node("emptyport"))
            else:  # an ExplicitAnsiPort
                value = self.expression(port.expr) if port.expr is not None else None
                converted = _Node("explicitansiport", direction=_text(port.direction) or None,
                                  name=self.identifier(port.name), value=value)
                attributes = self.attributes(port)
                out.append(_Node("attributedport", attributes=attributes, port=converted) if attributes else converted)
        return out

    def port_expression(self, node: Any) -> _Node:
        """A non-ANSI port's references: a name, a part of one, or a concatenation of them."""
        if node.kind.name == "PortConcatenation":
            return _Node("portconcatenation", references=[self.port_expression(r) for r in _nodes(node.references)])
        out = _Node("portreference", name=self.identifier(node.name))
        if node.select is not None:
            self.selection(out, node.select.selector)
        return out

    def ansi_port(self, port: Any) -> _Node:
        header = port.header
        declarator = port.declarator
        name = self.identifier(declarator.name)
        dimensions = [self.dimension(d) for d in _nodes(declarator.dimensions)]
        if header.kind.name == "InterfacePortHeader":
            interface = header.nameOrKeyword
            node = _Node("interfaceport", interface=None if interface.kind.name == "InterfaceKeyword"
                         else self.identifier(interface), name=name, dimensions=dimensions)
            if header.modport is not None:
                node.modport = self.identifier(header.modport.member)
            return node
        node = _Node("ansiport", name=name, dimensions=dimensions)
        if declarator.initializer is not None:
            node.value = self.expression(declarator.initializer.expr)
        node.direction = _text(header.direction) or None
        self.port_type(header, node)
        return node

    def port_type(self, header: Any, out: _Node) -> None:
        """The net type or `var`, and the data type, of a NetPortHeader or a VariablePortHeader (slang reads
        `interconnect` as a net type, and refuses `const` on a port of a design unit)."""
        if header.kind.name == "NetPortHeader":
            out.net_type = _text(header.netType) or None
        else:
            out.var = bool(header.varKeyword)
        out.type = self.data_type(header.dataType)

    def port_declaration(self, node: Any) -> _Node:
        header = node.header
        if header.kind.name == "InterfacePortHeader":  # `bus_if.source out;`
            return self.new(node, "interfaceportdeclaration", interface=self.identifier(header.nameOrKeyword),
                            modport=self.identifier(header.modport.member),
                            declarators=self.declarators(node.declarators))
        out = self.new(node, "portdeclaration", direction=_text(header.direction))
        self.port_type(header, out)
        out.declarators = self.declarators(node.declarators)
        return out

    # Parameters

    def parameter(self, node: Any) -> _Node:
        if node.kind.name == "ParameterDeclarationStatement":
            return self.parameter(node.parameter)
        keyword = _text(node.keyword) or None  # a header's entry may have none
        if node.kind.name == "TypeParameterDeclaration":
            assignments = []
            for declarator in _nodes(node.declarators):
                assignment = _Node("typeassignment", name=self.identifier(declarator.name))
                if declarator.assignment is not None:
                    assignment.type = self.data_type(declarator.assignment.type)
                assignments.append(assignment)
            return self.new(node, "typeparameterdeclaration", keyword=keyword,
                            restriction=self.restriction(node.typeRestriction), assignments=assignments)
        out = self.new(node, "parameterdeclaration", keyword=keyword, type=self.data_type(node.type))
        assignments = []
        for declarator in _nodes(node.declarators):
            assignment = _Node("paramassignment", name=self.identifier(declarator.name),
                               dimensions=[self.dimension(d) for d in _nodes(declarator.dimensions)])
            if declarator.initializer is not None:
                assignment.value = self.expression(declarator.initializer.expr)
            assignments.append(assignment)
        out.assignments = assignments
        return out

    # Data types

    def data_type(self, node: Any) -> _Node | None:
        if node is None:
            return None
        kind = node.kind.name
        if kind == "ImplicitType":
            dimensions = [self.dimension(d) for d in _nodes(node.dimensions)]
            signing = _text(node.signing) or None
            if signing is None and not dimensions:
                return None
            return _Node("implicittype", signing=signing, dimensions=dimensions)
        if hasattr(node, "keyword") and (kind.endswith("Type") or kind == "Untyped") \
                and kind not in ("EnumType", "StructType", "UnionType"):
            keyword = self.token_text(node.keyword)
            if keyword in _VECTORS:
                dimensions = [self.dimension(d) for d in _nodes(node.dimensions)]
                return _Node("integervectortype", keyword=keyword, signing=_text(node.signing) or None,
                             dimensions=dimensions)
            if keyword in _ATOMS:
                if _nodes(node.dimensions):
                    raise _Invalid(kind)
                return _Node("integeratomtype", keyword=keyword, signing=_text(node.signing) or None)
            if keyword in _REALS:
                return _Node("nonintegertype", keyword=keyword)
            return _Node("keywordtype", keyword=keyword)
        if kind == "TypeReference":
            return _Node("typereference", operand=self.expression_or_type(node.expr))
        if kind == "NamedType":
            return self.named_type(node)
        if kind == "VirtualInterfaceType":
            out = _Node("virtualinterfacetype", interface_keyword=bool(node.interfaceKeyword),
                        interface=self.identifier(node.name), parameters=self.parameter_values(node.parameters))
            if node.modport is not None:
                out.modport = self.identifier(node.modport.member)
            return out
        if kind in ("StructType", "UnionType"):
            members = []
            for member in _nodes(node.members):
                members.append(_Node("structmember", attributes=self.attributes(member),
                                     random=_text(member.randomQualifier) or None, type=self.data_type(member.type),
                                     declarators=self.declarators(member.declarators)))
            return _Node("structtype", keyword=node.keyword.rawText, qualifier=_text(node.taggedOrSoft) or None,
                         packed=bool(node.packed), signing=_text(node.signing) or None, members=members,
                         dimensions=[self.dimension(d) for d in _nodes(node.dimensions)])
        members = []  # an EnumType, the last of slang's data types
        for member in _nodes(node.members):
            enum = _Node("enummember", name=self.identifier(member.name))
            dimensions = _nodes(member.dimensions)
            if dimensions:  # `name[count]` or `name[left:right]`
                selector = getattr(dimensions[0].specifier, "selector", None) if len(dimensions) == 1 else None
                selected = getattr(selector, "kind", None)
                if selected is None or selected.name not in ("BitSelect", "SimpleRangeSelect"):
                    raise _Invalid(kind)
                if selected.name == "BitSelect":
                    enum.left = self.expression(selector.expr)
                else:
                    enum.left, enum.right = self.expression(selector.left), self.expression(selector.right)
            if member.initializer is not None:
                enum.value = self.expression(member.initializer.expr)
            members.append(enum)
        return _Node("enumtype", base=self.data_type(node.baseType), members=members,
                     dimensions=[self.dimension(d) for d in _nodes(node.dimensions)])

    def named_type(self, node: Any) -> _Node:
        name = node.name
        if name.kind.name == "ScopedName" and name.separator.rawText == "." \
                and name.left.kind.name == name.right.kind.name == "IdentifierName":  # an interface's type
            interface = _Node("interfacetypename", interface=self.identifier(name.left.identifier),
                              name=self.identifier(name.right.identifier))
            return _Node("namedtype", name=interface)
        return _Node("namedtype", name=self.name(node.name))

    def name(self, node: Any) -> _Node:
        """A name: an identifier, a parameterized class `c #(...)`, `new`, or `scope::name`, whose scopes, which slang
        nests to the left (`(p::c)::x`), nest to the right (`p::(c::x)`)."""
        kind = node.kind.name
        if kind == "IdentifierName":
            return self.identifier(node.identifier)
        if kind == "ClassName":
            return _Node("parameterizedname", name=self.identifier(node.identifier),
                         parameters=self.parameter_values(node.parameters))
        if kind == "ConstructorName":
            return _Node("identifier", spelling="new")
        if kind == "ScopedName" and node.left.kind.name == "LocalScope" and node.right.kind.name == "IdentifierName":
            return _Node("localname", name=self.identifier(node.right.identifier))
        if kind == "UnitScope":
            return _Node("unitname")
        if kind == "ScopedName" and node.separator.rawText == "::":
            steps = []  # the ScopedNames, innermost last
            while node.kind.name == "ScopedName" and node.separator.rawText == "::":
                steps.append(node)
                node = node.left
            out = self.name(steps[0].right)
            for scope in [*(s.right for s in steps[1:]), node]:
                if scope.kind.name not in ("IdentifierName", "ClassName", "UnitScope"):
                    raise _Invalid(scope.kind.name)
                out = _Node("scopedname", scope=self.name(scope), name=out)
            return out
        raise _Invalid(kind)

    def dimension(self, node: Any) -> _Node:
        specifier = node.specifier
        if specifier is None:
            return _Node("unsizeddimension")
        kind = specifier.kind.name
        if kind == "RangeDimensionSpecifier":
            selector = specifier.selector
            if selector.kind.name == "BitSelect":
                inner = selector.expr
                if _is_type(inner.kind.name):  # `[string]`: an index type
                    return _Node("associativedimension", type=self.data_type(inner))
                return _Node("sizedimension", size=self.expression(inner))
            if selector.kind.name == "SimpleRangeSelect":
                return _Node("rangedimension", left=self.expression(selector.left),
                             right=self.expression(selector.right))
            raise _Invalid(selector.kind.name)
        if kind == "WildcardDimensionSpecifier":
            return _Node("associativedimension")
        bound = specifier.maxSizeClause  # a QueueDimensionSpecifier: slang reads `[type]` as a BitSelect
        return _Node("queuedimension", bound=None if bound is None else self.expression(bound.expr))

    # Declarations

    def declarators(self, items: Any) -> list[_Node]:
        out = []
        for declarator in _nodes(items):
            node = _Node("variabledeclarator", name=self.identifier(declarator.name),
                         dimensions=[self.dimension(d) for d in _nodes(declarator.dimensions)])
            if declarator.initializer is not None:
                node.value = self.expression(declarator.initializer.expr)
            out.append(node)
        return out

    def data_declaration(self, node: Any) -> _Node:
        modifiers = [t.rawText for t in node.modifiers]
        out = self.new(node, "variabledeclaration", const="const" in modifiers, var="var" in modifiers)
        for modifier in modifiers:  # slang allows only these outside a class
            if modifier in ("static", "automatic"):
                out.lifetime = modifier
        out.type = self.data_type(node.type)
        out.declarators = self.declarators(node.declarators)
        return out

    def net_declaration(self, node: Any) -> _Node:
        out = self.new(node, "netdeclaration", net_type=node.netType.rawText, strength=self.strength(node.strength),
                       expansion=_text(node.expansionHint) or None, type=self.data_type(node.type))
        if node.delay is not None:
            out.delay = self.delay(node.delay)
        out.declarators = self.declarators(node.declarators)
        return out

    def strength(self, node: Any) -> _Node | None:
        if node is None:
            return None
        if node.kind.name == "ChargeStrength":
            return _Node("chargestrength", size=node.strength.rawText)
        if node.kind.name == "PullStrength":
            return _Node("pullstrength", strength=node.strength.rawText)
        return _Node("drivestrength", first=node.strength0.rawText, second=node.strength1.rawText)

    def net_type_declaration(self, node: Any) -> _Node:
        out = self.new(node, "nettypedeclaration", type=self.data_type(node.type), name=self.identifier(node.name))
        if node.withFunction is not None:
            out.function = self.name(node.withFunction.name)
        return out

    def export_declaration(self, node: Any) -> _Node:
        if node.kind.name == "PackageExportAllDeclaration":
            return self.new(node, "exportdeclaration", all=True)
        return self.new(node, "exportdeclaration", **self.import_items(node))

    def user_net(self, node: Any) -> _Node:
        """A net of a user-defined net type, which a delay tells from a variable."""
        return self.new(node, "netdeclaration", type=_Node("namedtype", name=self.identifier(node.netType)),
                        delay=self.delay(node.delay) if node.delay is not None else None,
                        declarators=self.declarators(node.declarators))

    def gate_instantiation(self, node: Any) -> _Node:
        """Gates, switches and pulls, or a user-defined primitive's instances without names."""
        kind = node.type.rawText
        out = self.new(node, "gateinstantiation", strength=self.strength(node.strength),
                       delay=self.delay(node.delay) if node.delay is not None else None)
        if kind in _GATES:
            out.keyword = kind
        else:
            out.primitive = self.identifier(node.type)
        instances = []
        for instance in _nodes(node.instances):
            gate = _Node("gateinstance", terminals=[self.expression(c.expr) for c in _nodes(instance.connections)])
            if instance.decl is not None:
                gate.name = self.identifier(instance.decl.name)
                gate.dimensions = [self.dimension(d) for d in _nodes(instance.decl.dimensions)]
            instances.append(gate)
        out.instances = instances
        return out

    def udp_ports(self, ports: Any) -> list[_Node]:
        if ports.kind.name == "WildcardUdpPortList":
            return [_Node("wildcardport")]
        return [self.identifier(p.identifier) if p.kind.name == "IdentifierName" else self.udp_port(p)
                for p in _nodes(ports.ports)]

    def extern_method(self, node: Any) -> _Node:
        """An interface's `extern` or `extern forkjoin` task, or `extern` function: its prototype (25.7.4)."""
        out = self.prototype(node.prototype, node)
        out.extern = True
        if node.forkJoin:
            out.forkjoin = True
        return out

    def extern_udp(self, node: Any) -> _Node:
        return self.new(node, "udpdeclaration", extern=True, name=self.identifier(node.name),
                        ports=self.udp_ports(node.portList))

    def udp_declaration(self, node: Any) -> _Node:
        body = node.body
        out = self.new(node, "udpdeclaration", name=self.identifier(node.name), labeled=node.endBlockName is not None,
                       ports=self.udp_ports(node.portList),
                       declarations=[self.udp_port(p) for p in _nodes(body.portDecls)],
                       entries=self.items(_nodes(body.entries), body.endtable, convert=self.udp_entry, rows=True))
        if body.initialStmt is not None:
            initial = body.initialStmt
            out.initial = _Node("udpinitial", name=self.identifier(initial.name), value=self.expression(initial.value))
        return out

    def udp_port(self, node: Any) -> _Node:
        if node.kind.name == "UdpInputPortDecl":
            return _Node("udpport", attributes=self.attributes(node), direction="input",
                         names=[self.identifier(n.identifier) for n in _nodes(node.names)])
        out = _Node("udpport", attributes=self.attributes(node), direction=_text(node.keyword) or None,
                    reg=bool(node.reg), names=[self.identifier(node.name)])  # a UdpOutputPortDecl, or `reg name;`
        if node.initializer is not None:
            out.value = self.expression(node.initializer.expr)
        return out

    def udp_entry(self, node: Any) -> _Node:
        out = self.new(node, "udpentry", inputs=" ".join(self.udp_field(f) for f in _nodes(node.inputs)),
                       output=self.udp_field(node.next))
        if node.current is not None:
            out.current = self.udp_field(node.current)
        return out

    @staticmethod
    def udp_field(node: Any) -> str:
        """A level, or an edge in parentheses: `(01)`."""
        if node.kind.name == "UdpEdgeField":
            return "(" + node.first.rawText + _text(node.second) + ")"
        return node.field.rawText

    def specify_block(self, node: Any) -> _Node:
        return self.new(node, "specifyblock", items=self.items(_nodes(node.items), node.endspecify))

    def specparam(self, node: Any) -> _Node:
        assignments = []
        for declarator in _nodes(node.declarators):
            assignment = _Node("specparamassignment", name=self.identifier(declarator.name),
                               value=self.expression(declarator.value1))
            if declarator.value2 is not None:
                assignment.limit = self.expression(declarator.value2)
            assignments.append(assignment)
        return self.new(node, "specparamdeclaration", type=self.data_type(node.type), assignments=assignments)

    def path(self, node: Any) -> _Node:
        """A module path, with its condition or `ifnone`."""
        kind = node.kind.name
        if kind != "PathDeclaration":
            out = self.path(node.path)
            if kind == "ConditionalPathDeclaration":
                out.condition = self.expression(node.predicate)
            else:  # an IfNonePathDeclaration
                out.ifnone = True
            return out
        description = node.desc
        operator, polarity = description.pathOperator.rawText, _text(description.polarityOperator)
        if polarity:  # slang reads `+=>` as `+=` and `>`, and `-*>` as `-` and `*>`
            operator = polarity[1:] + operator if operator == ">" else operator
            polarity = polarity[0]
        suffix = description.suffix
        out = self.new(node, "pathdeclaration", edge=_text(description.edgeIdentifier) or None,
                       inputs=[self.expression(i) for i in _nodes(description.inputs)], polarity=polarity or None,
                       operator=operator, outputs=[self.expression(o) for o in _nodes(suffix.outputs)],
                       delays=[self.expression(d) for d in _nodes(node.delays)])
        if suffix.kind.name == "EdgeSensitivePathSuffix":
            out.data_polarity = _text(suffix.polarityOperator) or _text(suffix.colon)
            out.data = self.expression(suffix.expr)
        return out

    def timing_check(self, node: Any) -> _Node:
        arguments: list[Any] = []
        for argument in _nodes(node.args):
            kind = argument.kind.name
            if kind == "ExpressionTimingCheckArg":
                arguments.append(_Branch("expression", self.expression(argument.expr)))
            elif kind == "EmptyTimingCheckArg":
                arguments.append(_Branch("expression", _Node("emptyargument")))
            else:  # a TimingCheckEventArg
                event = _Node("timingcheckevent", edge=_text(argument.edge) or None,
                              terminal=self.expression(argument.terminal))
                if argument.controlSpecifier is not None:
                    event.descriptors = ", ".join(_text(d.t1) + _text(d.t2)
                                                  for d in _nodes(argument.controlSpecifier.descriptors))
                if argument.condition is not None:
                    event.condition = self.expression(argument.condition.expr)
                arguments.append(event)
        return self.new(node, "timingcheck", name=node.name.rawText, arguments=arguments)

    def pulse_style(self, node: Any) -> _Node:
        return self.new(node, "pulsestyledeclaration", keyword=node.keyword.rawText,
                        outputs=[self.expression(o) for o in _nodes(node.inputs)])

    def config_declaration(self, node: Any) -> _Node:
        return self.new(node, "configdeclaration", name=self.identifier(node.name),
                        labeled=node.blockName is not None,
                        localparams=[self.parameter(p) for p in _nodes(node.localparams)],
                        design=[self.config_cell(c) for c in _nodes(node.topCells)],
                        rules=self.items(_nodes(node.rules), node.endconfig, convert=self.config_rule, rows=True))

    def config_cell(self, node: Any) -> _Node:
        return _Node("configcell", library=self.identifier(node.library) if node.library else None,
                     cell=self.identifier(node.cell))

    def config_rule(self, node: Any) -> _Node:
        kind = node.kind.name
        if kind == "DefaultConfigRule":
            return self.new(node, "configrule", keyword="default", clause=self.config_clause(node.liblist))
        if kind == "InstanceConfigRule":
            path = [self.identifier(node.topModule), *[self.identifier(i.name) for i in _nodes(node.instanceNames)]]
            return self.new(node, "configrule", keyword="instance", path=path,
                            clause=self.config_clause(node.ruleClause))
        return self.new(node, "configrule", keyword="cell", cell=self.config_cell(node.name),
                        clause=self.config_clause(node.ruleClause))  # a CellConfigRule

    def config_clause(self, node: Any) -> _Node:
        if node.kind.name == "ConfigLiblist":
            return _Node("configliblist", libraries=[self.identifier(lib) for lib in node.libraries])
        return _Node("configuse", cell=self.config_cell(node.name) if node.name is not None else None,
                     parameters=self.connections(self.parameter_values(node.paramAssignments)),
                     config=bool(node.config))

    def checker_declaration(self, node: Any) -> _Node:
        return self.new(node, "checkerdeclaration", name=self.identifier(node.name),
                        ports=self.assertion_ports(node.portList), items=self.items(_nodes(node.members), node.end),
                        labeled=node.endBlockName is not None)

    def checker_data(self, node: Any) -> _Node:
        """A checker's variable, `rand` when formal tools choose it."""
        out = self.data_declaration(node.data)
        out.random = _text(node.rand) or None
        return out

    def dpi_import(self, node: Any) -> _Node:
        out = self.new(node, "dpiimport", spec=node.specString.rawText[1:-1], property=_text(node.property) or None,
                       prototype=self.prototype(node.method, node.method))
        if node.c_identifier:
            out.c_name = _Node("identifier", spelling=node.c_identifier.rawText)
        return out

    def dpi_export(self, node: Any) -> _Node:
        out = self.new(node, "dpiexport", spec=node.specString.rawText[1:-1], keyword=node.functionOrTask.rawText,
                       name=self.identifier(node.name))
        if node.c_identifier:
            out.c_name = _Node("identifier", spelling=node.c_identifier.rawText)
        return out

    def bind(self, node: Any) -> _Node:
        return self.new(node, "binddirective", target=self.expression(node.target),
                        instances=[self.expression(i) for i in _nodes(node.targetInstances)],
                        instantiation=self.instantiation(node.instantiation))

    def elaboration_task(self, node: Any) -> _Node:
        out = self.new(node, "elaborationtask", name=node.name.rawText)
        if node.arguments is not None:
            arguments = self.arguments(node.arguments)
            for argument in arguments:  # a type, or a named argument, is no argument of an elaboration task
                if argument.branch == "namedconnection" or argument.branch.endswith("type"):
                    raise _Invalid(node.kind.name)
            out.arguments = arguments
        return out

    def empty_member(self, node: Any) -> _Node:
        return self.new(node, "emptyitem")

    def net_alias(self, node: Any) -> _Node:
        return self.new(node, "netalias", nets=[self.expression(n) for n in _nodes(node.nets)])

    def defparam(self, node: Any) -> _Node:
        return self.new(node, "defparam", assignments=[
            _Node("defparamassignment", target=self.expression(a.name), value=self.expression(a.setter.expr))
            for a in _nodes(node.assignments)])

    def time_units(self, node: Any) -> _Node:
        out = self.new(node, "timeunitsdeclaration", keyword=node.keyword.rawText, time=self.time(node.time))
        if node.divider is not None:
            out.precision = self.time(node.divider.value)
        return out

    def typedef(self, node: Any) -> _Node:
        return self.new(node, "typedefdeclaration", type=self.data_type(node.type), name=self.identifier(node.name),
                        dimensions=[self.dimension(d) for d in _nodes(node.dimensions)])

    def genvar(self, node: Any) -> _Node:
        return self.new(node, "genvardeclaration", names=[self.identifier(i.identifier)
                                                          for i in _nodes(node.identifiers)])

    def import_items(self, node: Any) -> dict[str, Any]:
        items = []
        for item in _nodes(node.items):
            name = None if item.item.rawText == "*" else self.identifier(item.item)
            items.append(_Node("importitem", package=self.identifier(item.package), name=name))
        return {"items": items}

    def import_declaration(self, node: Any) -> _Node:
        return self.new(node, "importdeclaration", **self.import_items(node))

    def modport(self, node: Any) -> _Node:
        items = []
        for item in _nodes(node.items):
            ports: list[_Node] = []
            for group in _nodes(item.ports.ports):
                kind = group.kind.name
                if kind == "ModportClockingPort":
                    ports.append(_Node("modportclocking", attributes=self.attributes(group),
                                       name=self.identifier(group.name)))
                elif kind == "ModportSubroutinePortList":
                    keyword = group.importExport.rawText
                    for port in _nodes(group.ports):
                        subroutine = _Node("modportsubroutine", attributes=self.attributes(group), keyword=keyword)
                        if port.kind.name == "ModportNamedPort":
                            subroutine.name = self.identifier(port.name)
                        else:  # a ModportSubroutinePort
                            subroutine.prototype = self.prototype(port.prototype, port.prototype)
                        ports.append(subroutine)
                else:  # a ModportSimplePortList
                    direction = group.direction.rawText
                    for port in _nodes(group.ports):
                        explicit = port.kind.name == "ModportExplicitPort"
                        modport_port = _Node("modportport", attributes=self.attributes(group), direction=direction,
                                             explicit=explicit, name=self.identifier(port.name))
                        if explicit and port.expr is not None:
                            modport_port.value = self.expression(port.expr)
                        ports.append(modport_port)
            items.append(_Node("modportitem", name=self.identifier(item.name), ports=ports))
        return self.new(node, "modportdeclaration", items=items)

    def continuous_assign(self, node: Any) -> _Node:
        out = self.new(node, "continuousassign", strength=self.strength(node.strength))
        if node.delay is not None:
            out.delay = self.delay(node.delay)
        out.assignments = [self.expression(a) for a in _nodes(node.assignments)]  # slang reads only assignments
        return out

    def procedural_block(self, node: Any) -> _Node:
        keyword = node.keyword.rawText
        body = self.statement(node.statement)
        if keyword == "initial":
            return self.new(node, "initialconstruct", body=body)
        if keyword == "final":
            return self.new(node, "finalconstruct", body=body)
        return self.new(node, "alwaysconstruct", keyword=keyword, body=body)

    def subroutine(self, node: Any) -> _Node:
        out = self.prototype(node.prototype, node)
        out.labeled = node.endBlockName is not None
        out.body = self.items(_nodes(node.items), node.end, convert=self.member)
        return out

    def prototype(self, prototype: Any, at: Any) -> _Node:
        """A function or a task as its prototype declares it, without a body."""
        task = prototype.keyword.rawText == "task"
        out = self.new(at, "taskdeclaration") if task else self.new(at, "functiondeclaration",
                                                                    type=self.data_type(prototype.returnType))
        self.specifiers(out, prototype.specifiers)
        out.lifetime = _text(prototype.lifetime) or None
        name = prototype.name
        if name.kind.name == "ScopedName" and name.separator.rawText == "." and name.left.kind.name == "IdentifierName":
            out.name = _Node("interfacemethodname", port=self.identifier(name.left.identifier),
                             name=self.identifier(name.right.identifier))
        else:
            out.name = self.name(name)
        if prototype.portList is not None:
            out.ports = [self.tf_port(p) for p in _nodes(prototype.portList.ports)]
        return out

    # Classes

    def class_declaration(self, node: Any) -> _Node:
        kind = _text(node.virtualOrInterface)
        out = self.new(node, "classdeclaration", virtual=kind == "virtual", interface=kind == "interface",
                       final=node.finalSpecifier is not None, name=self.identifier(node.name),
                       labeled=node.endBlockName is not None)
        if node.parameters is not None:
            out.parameters = self.parameter_ports(node.parameters)
        extends = node.extendsClause
        if extends is not None:
            out.defaulted = extends.defaultedArg is not None
            out.base = _Node("namedtype", name=self.name(extends.baseName))
            if extends.arguments is not None:
                out.arguments = self.arguments(extends.arguments)
        if node.implementsClause is not None:
            out.interfaces = [_Node("namedtype", name=self.name(i)) for i in _nodes(node.implementsClause.interfaces)]
        out.items = self.items(_nodes(node.items), node.endClass)
        return out

    @staticmethod
    def qualified(node: Any, out: _Node) -> _Node:
        """`out` with a class item's qualifiers, which slang has checked are those of a property or a method."""
        for qualifier in node.qualifiers:
            word = qualifier.rawText
            if word in ("local", "protected"):
                out.visibility = word
            elif word in ("rand", "randc"):
                out.random = word
            elif word == "const":
                out.const = True
            elif word == "static":
                if out.branch == "variabledeclaration":
                    out.lifetime = "static"
                else:
                    out.static = True
            else:  # pure, virtual, extern
                setattr(out, word, True)
        return out

    def class_property(self, node: Any) -> _Node:
        declaration = node.declaration
        if declaration.kind.name != "DataDeclaration":
            words = [q.rawText for q in node.qualifiers]
            if words and declaration.kind.name != "TypedefDeclaration":  # a qualified import or forward typedef
                raise _Invalid(node.kind.name)
            out = self.item(declaration)
            if words:  # `local` or `protected`, the only qualifier slang reads on a typedef
                out.visibility = words[0]
            return out
        out = self.qualified(node, self.data_declaration(declaration))
        out.line = self.line(node)
        return out

    def class_method(self, node: Any) -> _Node:
        out = self.qualified(node, self.subroutine(node.declaration))
        out.line = self.line(node)
        return out

    def class_prototype(self, node: Any) -> _Node:
        return self.qualified(node, self.prototype(node.prototype, node))

    # Constraints

    def constraint_declaration(self, node: Any) -> _Node:
        out = self.new(node, "constraintdeclaration", static=any(q.rawText == "static" for q in node.qualifiers),
                       name=self.name(node.name), items=self.constraint_items(node.block))
        return self.specifiers(out, node.specifiers)

    def constraint_prototype(self, node: Any) -> _Node:
        words = [q.rawText for q in node.qualifiers]
        out = self.new(node, "constraintprototype", qualifier=next((w for w in words if w in ("extern", "pure")), None),
                       static="static" in words, name=self.identifier(node.name.identifier))
        return self.specifiers(out, node.specifiers)

    @staticmethod
    def specifiers(out: _Node, specifiers: Any) -> _Node:
        """`out` with a method's or a constraint's `:initial` or `:extends`, and `:final`."""
        for specifier in _nodes(specifiers):
            word = specifier.keyword.rawText
            if word == "final":
                out.final = True
            else:
                out.specifier = word
        return out

    def constraint_items(self, block: Any) -> list[Any]:
        """The constraints of `{ ... }`, with the comments and directives among them, each a `Constraints` term."""
        return self.items(_nodes(block.items), block.closeBrace, convert=self.constraint, terms=True)

    def constraint(self, node: Any) -> _Node:
        kind = node.kind.name
        if kind == "ConstraintBlock":
            return _Node("constraintblock", items=self.constraint_items(node))
        if kind == "ExpressionConstraint":
            return _Node("expressionconstraint", soft=bool(node.soft), expression=self.expression(node.expr))
        if kind == "ImplicationConstraint":
            return _Node("implicationconstraint", condition=self.expression(node.left),
                         body=self.constraint(node.constraints))
        if kind == "ConditionalConstraint":
            out = _Node("conditionalconstraint", condition=self.expression(node.condition),
                        consequence=self.constraint(node.constraints))
            if node.elseClause is not None:
                out.alternative = self.constraint(node.elseClause.constraints)
            return out
        if kind == "LoopConstraint":
            loop = node.loopList
            return _Node("foreachconstraint", value=self.expression(loop.arrayName),
                         variables=self.loop_variables(loop), body=self.constraint(node.constraints))
        if kind == "SolveBeforeConstraint":
            return _Node("solvebeforeconstraint", solve=[self.expression(e) for e in _nodes(node.beforeExpr)],
                         before=[self.expression(e) for e in _nodes(node.afterExpr)])
        if kind == "DisableConstraint":
            return _Node("disablesoftconstraint", target=self.expression(node.name))
        return _Node("uniqueconstraint", set=[self.range_or_expression(r) for r in _nodes(node.ranges.valueRanges)])

    def dist(self, node: Any) -> _Node:
        items = []
        for item in _nodes(node.distribution.items):
            default = item.kind.name == "DefaultDistItem"
            dist = _Node("distitem", value=None if default else self.range_or_expression(item.range))
            if item.weight is not None:
                dist.operator = item.weight.op.rawText + _text(item.weight.extraOp)
                dist.weight = self.expression(item.weight.expr)
            items.append(dist)
        return _Node("distexpression", value=self.expression(node.expr), items=items)

    def with_clause(self, node: Any) -> _Node:
        """`call with (...)`: with constraints, a `randomize` (whose parentheses list variables); without, an array
        method (whose parentheses hold an expression)."""
        call = self.expression(node.method)
        arguments = [] if node.args is None else _nodes(node.args.expressions)
        if node.constraints is None:
            return _Node("arraymethodwithexpression", value=call, body=self.expression(arguments[0]))
        variables = []
        for argument in arguments:
            if argument.kind.name != "IdentifierName":
                raise _Invalid(argument.kind.name)
            variables.append(self.identifier(argument.identifier))
        return _Node("randomizewithexpression", call=call, restricted=node.args is not None, variables=variables,
                     items=self.constraint_items(node.constraints))

    def forward_typedef(self, node: Any) -> _Node:
        return self.new(node, "forwardtypedefdeclaration", keyword=self.restriction(node.typeRestriction),
                        name=self.identifier(node.name))

    @staticmethod
    def restriction(node: Any) -> str | None:
        """`enum`, `struct`, `union`, `class` or `interface class`, what a forward type or a type parameter is."""
        return None if node is None else " ".join(t.rawText for t in (node.keyword1, node.keyword2) if t)

    def tf_port(self, node: Any) -> _Node:
        declarator = node.declarator
        out = _Node("tfport", attributes=self.attributes(node), const=bool(node.constKeyword),
                    direction=_text(node.direction) or None, static=bool(node.staticKeyword),
                    var=bool(node.varKeyword), type=self.data_type(node.dataType),
                    name=self.identifier(declarator.name),
                    dimensions=[self.dimension(d) for d in _nodes(declarator.dimensions)])
        if declarator.initializer is not None:
            out.value = self.expression(declarator.initializer.expr)
        return out

    # Generate constructs

    def generate_region(self, node: Any) -> _Node:
        return self.new(node, "generateregion", items=self.items(_nodes(node.members), node.endgenerate))

    def generate_body(self, node: Any) -> Any:
        return self.guarded(node, self.item)

    def generate_block(self, node: Any) -> _Node:
        out = self.new(node, "generateblock")
        if node.label is not None:
            out.name = self.identifier(node.label.name)
        elif node.beginName is not None:
            out.name = self.identifier(node.beginName.name)
        out.labeled = node.endName is not None
        out.items = self.items(_nodes(node.members), node.end)
        return out

    def loop_generate(self, node: Any) -> _Node:
        return self.new(node, "generatefor", genvar=bool(node.genvar), name=self.identifier(node.identifier),
                        start=self.expression(node.initialExpr), condition=self.expression(node.stopExpr),
                        step=self.expression(node.iterationExpr), body=self.generate_body(node.block))

    def if_generate(self, node: Any) -> _Node:
        out = self.new(node, "generateif", condition=self.expression(node.condition),
                       consequence=self.generate_body(node.block))
        if node.elseClause is not None:
            out.alternative = self.generate_body(node.elseClause.clause)
        return out

    def case_generate(self, node: Any) -> _Node:
        items = []
        for item in _nodes(node.items):
            if item.kind.name == "DefaultCaseItem":
                items.append(self.new(item, "caseitem", body=self.generate_body(item.clause)))
            else:
                values = [self.expression(e) for e in _nodes(item.expressions)]
                items.append(self.new(item, "caseitem", expressions=values, body=self.generate_body(item.clause)))
        return self.new(node, "generatecase", expression=self.expression(node.condition), items=items)

    # Instantiation

    def parameter_values(self, node: Any) -> list[_Node]:
        """The values of `#(...)`: ordered expressions or types, or `namedconnection`s; none without it."""
        out: list[_Node] = []
        if node is None:
            return out
        for assignment in _nodes(node.parameters):
            if assignment.kind.name == "OrderedParamAssignment":
                out.append(self.expression_or_type(assignment.expr))
            elif assignment.expr is not None and _is_type(self.unwrapped(assignment.expr).kind.name):
                # a data type, which a named connection's value, of `Assertions`, cannot hold: invalid syntax, as
                # written, until mbse-expressions' family holds it (reported)
                start, end = self.at(assignment), self.end(assignment)
                self.consume(start, end)
                out.append(_Node("error", text=self.source.text[start:end], terms=[]))
            else:
                connection = _Node("namedconnection", name=self.identifier(assignment.name))
                if assignment.expr is not None:
                    connection.value = self.expression(assignment.expr)
                out.append(connection)
        return out

    @staticmethod
    def unwrapped(node: Any) -> Any:
        """What slang reads as a property, then a sequence, where one may be: the expression or type it holds."""
        while node.kind.name in ("SimplePropertyExpr", "SimpleSequenceExpr") \
                and getattr(node, "repetition", None) is None:
            node = node.expr
        return node

    @staticmethod
    def connections(values: list[_Node]) -> list[_Branch]:
        """Terms where a `Connection` stands: each its `expression`."""
        return [_Branch("expression", value) for value in values]

    def instantiation(self, node: Any) -> _Node:
        # a checker's type is a name, which a package may qualify
        module = self.identifier(node.type) if isinstance(node.type, parsing.Token) else self.name(node.type)
        out = self.new(node, "moduleinstantiation", module=module,
                       parameters=self.connections(self.parameter_values(node.parameters)))
        instances = []
        for instance in _nodes(node.instances):
            declaration = instance.decl
            item = _Node("instance", name=self.identifier(declaration.name),
                         dimensions=[self.dimension(d) for d in _nodes(declaration.dimensions)])
            connections: list[Any] = []
            for connection in _nodes(instance.connections):
                kind = connection.kind.name
                if kind == "OrderedPortConnection":  # an empty one is an EmptyPortConnection
                    converted: Any = _Branch("expression", self.expression(connection.expr))
                elif kind == "NamedPortConnection":
                    named = _Node("namedconnection", name=self.identifier(connection.name),
                                  implicit=not connection.openParen)
                    if connection.expr is not None:
                        named.value = self.expression(connection.expr)
                    converted = _Branch("expression", named)
                elif kind == "WildcardPortConnection":
                    converted = _Node("wildcardconnection")
                else:  # an EmptyPortConnection: slang has no other connection
                    converted = _Branch("expression", _Node("emptyargument"))
                attributes = self.attributes(connection)
                connections.append(_Node("attributedconnection", attributes=attributes, connection=converted)
                                   if attributes else converted)
            item.connections = connections
            instances.append(item)
        out.instances = instances
        return out

    def expression_or_type(self, node: Any) -> _Node | None:
        node = self.unwrapped(node)
        if _is_type(node.kind.name):
            return self.data_type(node)
        return self.expression(node)

    # Statements

    def member(self, node: Any) -> Any:
        """A member of a block, a function's or a task's body or a randsequence's code: an item or a statement."""
        if node.kind.name in self.ITEMS:
            return self.item(node)
        return self.statement(node)

    def statement(self, node: Any) -> Any:
        """A statement, read where one stands alone (an `if`'s, a loop's): invalid syntax an `Error`."""
        return self.guarded(node, self.read_statement)

    def read_statement(self, node: Any) -> _Node:
        label = getattr(node, "label", None)
        out = self.STATEMENTS[node.kind.name](self, node)  # where statements are, slang reads no other syntax
        out.line = self.line(node)
        attributes = self.attributes(node)
        if attributes:
            out = self.new(node, "attributedstatement", attributes=attributes, statement=out)
        if label is not None:
            if out.branch in ("seqblock", "parblock") and out.name is None:  # `x: begin` is `begin : x`
                out.name = self.identifier(label.name)
            else:
                out = self.new(node, "labeledstatement", label=self.identifier(label.name), statement=out)
        return out

    def optional_statement(self, node: Any) -> Any:
        if node is None or node.kind.name == "EmptyStatement" and getattr(node, "label", None) is None \
                and not getattr(node, "attributes", None):
            return None
        return self.statement(node)

    def expression_statement(self, node: Any) -> _Node:
        expression = node.expr
        if expression.kind.name in _ASSIGNMENTS or expression.kind.name == "NonblockingAssignmentExpression":
            out = self.new(node, "assignmentstatement", target=self.expression(expression.left),
                           operator=self.token_text(expression.operatorToken))
            value = expression.right
            if value.kind.name == "TimingControlExpression":
                out.timing = self.timing(value.timing)
                value = value.expr
            out.value = self.expression(value)
            return out
        return self.new(node, "expressionstatement", expression=self.expression(expression))

    def empty(self, node: Any) -> _Node:
        return self.new(node, "nullstatement")

    def block(self, node: Any) -> _Node:
        if node.kind.name == "SequentialBlockStatement":
            out = self.new(node, "seqblock")
        else:
            out = self.new(node, "parblock", join=node.end.rawText)
        if node.blockName is not None:
            out.name = self.identifier(node.blockName.name)
        out.labeled = node.endBlockName is not None
        out.items = self.items(_nodes(node.items), node.end, convert=self.member)
        return out

    def conditional(self, node: Any) -> _Node:
        out = self.new(node, "ifstatement", qualifier=_text(node.uniqueOrPriority) or None,
                       condition=self.predicate(node.predicate), consequence=self.statement(node.statement))
        if node.elseClause is not None:
            out.alternative = self.statement(node.elseClause.clause)
        return out

    def predicate(self, node: Any) -> _Node:
        """An `if`'s or a `?:`'s condition: an expression, `value matches pattern`, or several of them joined by
        `&&&`."""
        conditions = []
        for condition in _nodes(node.conditions):
            value = self.expression(condition.expr)
            if condition.matchesClause is not None:
                value = _Node("matchesexpression", value=value,
                              pattern=self.match_pattern(condition.matchesClause.pattern))
            conditions.append(value)
        return conditions[0] if len(conditions) == 1 else _Node("predicateexpression", conditions=conditions)

    def match_pattern(self, node: Any) -> _Node:
        kind = node.kind.name
        if kind == "ParenthesizedPattern":
            return _Node("parenthesizedpattern", pattern=self.match_pattern(node.pattern))
        if kind == "ExpressionPattern":
            return self.expression(node.expr)
        if kind == "VariablePattern":
            return _Node("variablepattern", name=self.identifier(node.variableName))
        if kind == "WildcardPattern":
            return _Node("wildcardpattern")
        if kind == "TaggedPattern":
            return _Node("taggedpattern", member=self.identifier(node.memberName),
                         pattern=self.match_pattern(node.pattern) if node.pattern is not None else None)
        items = []  # a StructurePattern
        for member in _nodes(node.members):
            if member.kind.name == "NamedStructurePatternMember":
                items.append(_Node("patternmember", name=self.identifier(member.name),
                                   pattern=self.match_pattern(member.pattern)))
            else:
                items.append(self.match_pattern(member.pattern))
        return _Node("structurepattern", items=items)

    def case(self, node: Any) -> _Node:
        inside = _text(node.matchesOrInside)
        items = []
        for item in _nodes(node.items):
            if item.kind.name == "DefaultCaseItem":
                items.append(self.new(item, "caseitem", body=self.statement(item.clause)))
            elif item.kind.name == "PatternCaseItem":
                guard = self.expression(item.expr) if item.expr is not None else None
                items.append(self.new(item, "patterncaseitem", pattern=self.match_pattern(item.pattern), guard=guard,
                                      body=self.statement(item.statement)))
            else:  # a StandardCaseItem
                values = [self.range_or_expression(e) for e in _nodes(item.expressions)]
                items.append(self.new(item, "caseitem", expressions=values, body=self.statement(item.clause)))
        return self.new(node, "casestatement", qualifier=_text(node.uniqueOrPriority) or None,
                        keyword=node.caseKeyword.rawText, expression=self.expression(node.expr),
                        inside=inside == "inside", matches=inside == "matches", items=items)

    def loop(self, node: Any) -> _Node:
        if node.repeatOrWhile.rawText == "repeat":
            return self.new(node, "repeatstatement", count=self.expression(node.expr),
                            body=self.statement(node.statement))
        return self.new(node, "whilestatement", condition=self.expression(node.expr),
                        body=self.statement(node.statement))

    def do_while(self, node: Any) -> _Node:
        return self.new(node, "dowhilestatement", body=self.statement(node.statement),
                        condition=self.expression(node.expr))

    def forever(self, node: Any) -> _Node:
        return self.new(node, "foreverstatement", body=self.statement(node.statement))

    def for_loop(self, node: Any) -> _Node:
        out = self.new(node, "forstatement", body=self.statement(node.statement))
        initializers: list[Any] = []
        for initializer in _nodes(node.initializers):
            if initializer.kind.name == "ForVariableDeclaration":
                declarator = initializer.declarator
                item = _Node("variabledeclarator", name=self.identifier(declarator.name))
                if declarator.initializer is not None:
                    item.value = self.expression(declarator.initializer.expr)
                initializers.append(self.new(initializer, "variabledeclaration", var=bool(initializer.varKeyword),
                                             type=self.data_type(initializer.type), declarators=[item]))
            else:  # slang reads only assignments
                initializers.append(_Branch("expression", self.expression(initializer)))
        out.initializers = initializers
        if node.stopExpr is not None:
            out.condition = self.expression(node.stopExpr)
        out.steps = [self.expression(s) for s in _nodes(node.steps)]
        return out

    def loop_variables(self, loop: Any) -> list[_Node]:
        """The index variables of `foreach (array[variables])`, a skipped one an `emptyargument`."""
        variables: list[_Node] = []
        for variable in _nodes(loop.loopVariables):
            if variable.kind.name == "EmptyIdentifierName":
                variables.append(_Node("emptyargument"))
                continue
            token = variable.identifier if hasattr(variable, "identifier") else variable.name
            variables.append(self.identifier(token))
        return variables

    def foreach(self, node: Any) -> _Node:
        loop = node.loopList
        return self.new(node, "foreachstatement", array=self.expression(loop.arrayName),
                        variables=self.loop_variables(loop), body=self.statement(node.statement))

    def void_call(self, node: Any) -> _Node:
        """`void'(call);`: a function's result, discarded, as an expression statement of the cast."""
        cast = _Node("castexpression", type=_Node("keywordtype", keyword="void"), value=self.expression(node.expr))
        return self.new(node, "expressionstatement", expression=cast)

    def randcase(self, node: Any) -> _Node:
        return self.new(node, "randcasestatement", items=[
            self.new(i, "randcaseitem", weight=self.expression(i.expr), body=self.statement(i.statement))
            for i in _nodes(node.items)])

    def jump(self, node: Any) -> _Node:
        return self.new(node, "breakstatement" if node.breakOrContinue.rawText == "break" else "continuestatement")

    def return_statement(self, node: Any) -> _Node:
        return self.new(node, "returnstatement",
                        value=None if node.returnValue is None else self.expression(node.returnValue))

    def timing_statement(self, node: Any) -> _Node:
        return self.new(node, "timedstatement", timing=self.timing(node.timingControl),
                        body=self.optional_statement(node.statement))

    def wait(self, node: Any) -> _Node:
        return self.new(node, "waitstatement", condition=self.expression(node.expr),
                        body=self.optional_statement(node.statement))

    def trigger(self, node: Any) -> _Node:
        return self.new(node, "eventtrigger", nonblocking=node.trigger.rawText == "->>",
                        timing=self.timing(node.timing) if node.timing is not None else None,
                        event=self.expression(node.name))

    def force(self, node: Any) -> _Node:
        assignment = node.expr  # slang reads only an assignment
        return self.new(node, "forcestatement", keyword=node.keyword.rawText, target=self.expression(assignment.left),
                        value=self.expression(assignment.right))

    def release(self, node: Any) -> _Node:
        return self.new(node, "releasestatement", keyword=node.keyword.rawText,
                        target=self.expression(node.variable))

    def randsequence(self, node: Any) -> _Node:
        first = self.identifier(node.firstProduction) if node.firstProduction else None
        return self.new(node, "randsequencestatement", first=first,
                        productions=[self.production(p) for p in _nodes(node.productions)])

    def production(self, node: Any) -> _Node:
        out = self.new(node, "production", type=self.data_type(node.dataType), name=self.identifier(node.name))
        if node.portList is not None:
            out.ports = [self.tf_port(p) for p in _nodes(node.portList.ports)]
        rules = []
        for rule in _nodes(node.rules):
            converted = _Node("productionrule", items=[self.production_item(i) for i in _nodes(rule.prods)])
            if rule.randJoin is not None:
                converted.rand_join = True
                if rule.randJoin.expr is not None:  # its parentheses are the clause's own
                    converted.bias = self.expression(rule.randJoin.expr.expression)
            if rule.weightClause is not None:
                converted.weight = self.expression(rule.weightClause.weight)
                if rule.weightClause.codeBlock is not None:
                    converted.code = self.production_item(rule.weightClause.codeBlock)
            rules.append(converted)
        out.rules = rules
        return out

    def production_item(self, node: Any) -> _Node:
        kind = node.kind.name
        if kind == "RsProdItem":
            return _Node("productioncall", name=self.identifier(node.name),
                         arguments=self.arguments(node.argList) if node.argList is not None else [])
        if kind == "RsCodeBlock":
            return _Node("productioncode", items=self.items(_nodes(node.items), node.closeBrace, convert=self.member))
        if kind == "RsIfElse":
            out = _Node("productionif", condition=self.expression(node.condition),
                        consequence=self.production_item(node.ifItem))
            if node.elseClause is not None:
                out.alternative = self.production_item(node.elseClause.item)
            return out
        if kind == "RsRepeat":
            return _Node("productionrepeat", count=self.expression(node.expr), item=self.production_item(node.item))
        items = []  # an RsCase
        for item in _nodes(node.items):
            values = [self.expression(v) for v in _nodes(getattr(item, "expressions", None))]
            items.append(_Node("productioncaseitem", values=values, item=self.production_item(item.item)))
        return _Node("productioncase", expression=self.expression(node.expr), items=items)

    def checker_statement(self, node: Any) -> _Node:
        return self.new(node, "checkerstatement", instantiation=self.instantiation(node.instance))

    def wait_fork(self, node: Any) -> _Node:
        return self.new(node, "waitforkstatement")

    def wait_order(self, node: Any) -> _Node:
        return self.actions(node.action, self.new(node, "waitorderstatement",
                                                  events=[self.expression(n) for n in _nodes(node.names)]))

    def disable(self, node: Any) -> _Node:
        return self.new(node, "disablestatement", target=self.expression(node.name))

    def disable_fork(self, node: Any) -> _Node:
        return self.new(node, "disablestatement")

    def assertion(self, node: Any) -> _Node:
        expression = node.expr.expression  # its parentheses are the statement's own
        out = self.new(node, "immediateassertion", keyword=node.keyword.rawText,
                       expression=self.expression(expression))
        if node.delay is not None:
            out.deferral = "final" if bool(node.delay.finalKeyword) else "#0"
        return self.actions(node.action, out)

    # Assertions

    def actions(self, node: Any, out: _Node) -> _Node:
        """`out` with the actions of an action block: what passes, and after `else` what fails."""
        out.pass_action = self.optional_statement(node.statement)  # at least `;`
        if node.elseClause is not None:
            out.fail_action = self.optional_statement(node.elseClause.clause)
        return out

    def concurrent(self, node: Any) -> _Node:
        return self.actions(node.action, self.new(
            node, "concurrentassertion", keyword=node.keyword.rawText,
            sequence=node.propertyOrSequence.rawText == "sequence", spec=self.property_spec(node.propertySpec)))

    def expect(self, node: Any) -> _Node:
        return self.actions(node.action, self.new(node, "expectstatement", spec=self.property_spec(node.propertySpec)))

    def assertion_item(self, node: Any) -> _Node:
        """A concurrent or a deferred immediate assertion among items, with its label."""
        statement = node.statement
        convert = self.assertion if node.kind.name == "ImmediateAssertionMember" else self.concurrent
        out = self.new(node, "assertionitem", assertion=convert(statement))
        if statement.label is not None:
            out.label = self.identifier(statement.label.name)
        return out

    def property_spec(self, node: Any) -> _Node:
        out = _Node("propertyspec", property=self.property(node.expr))
        if node.clocking is not None:
            out.clock = self.event_control(node.clocking)
        if node.disable is not None:
            out.disable = self.expression(node.disable.expr)  # its parentheses are the clause's own
        return out

    def assertion_ports(self, node: Any) -> list[_Node]:
        out = []
        for port in [] if node is None else _nodes(node.ports):
            item = _Node("assertionport", local=bool(port.local), direction=_text(port.direction) or None,
                         type=self.data_type(port.type), name=self.identifier(port.name),
                         dimensions=[self.dimension(d) for d in _nodes(port.dimensions)])
            if port.defaultValue is not None:
                item.value = self.property(port.defaultValue.expr)
            out.append(item)
        return out

    def local_variables(self, node: Any) -> list[_Node]:
        return [self.new(v, "variabledeclaration", var=bool(v.var), type=self.data_type(v.type),
                         declarators=self.declarators(v.declarators)) for v in _nodes(node.variables)]

    def property_declaration(self, node: Any) -> _Node:
        return self.new(node, "propertydeclaration", name=self.identifier(node.name),
                        ports=self.assertion_ports(node.portList), variables=self.local_variables(node),
                        spec=self.property_spec(node.propertySpec), labeled=node.endBlockName is not None)

    def sequence_declaration(self, node: Any) -> _Node:
        return self.new(node, "sequencedeclaration", name=self.identifier(node.name),
                        ports=self.assertion_ports(node.portList), variables=self.local_variables(node),
                        sequence=self.sequence(node.seqExpr), labeled=node.endBlockName is not None)

    def let_declaration(self, node: Any) -> _Node:
        return self.new(node, "letdeclaration", name=self.identifier(node.identifier),
                        ports=self.assertion_ports(node.portList), value=self.expression(node.expr))

    def cycle_range(self, node: Any) -> _Node:
        """A number of ticks or repetitions, `[n]`, or a range of them, `[low:high]`."""
        if node.kind.name == "BitSelect":
            return self.expression(node.expr)
        return _Node("cyclerange", low=self.expression(node.left), high=self.expression(node.right))

    @staticmethod
    def unbounded(low: int) -> _Node:
        """`[low:$]`, which `[*]` and `[+]` stand for."""
        return _Node("cyclerange", low=_Node("literal", value=_scalar(low), text=str(low)), high=_Node("dollarexpression"))

    def sequence(self, node: Any) -> _Node:
        """A sequence, or an expression where the sequence is one."""
        kind = node.kind.name
        if kind == "SimplePropertyExpr":
            return self.sequence(node.expr)
        if kind == "SimpleSequenceExpr":
            return self.repeated(node, self.expression(node.expr))
        if kind == "DelayedSequenceExpr":
            steps = []
            for element in _nodes(node.elements):
                if element.delayVal is not None:
                    delay = self.expression(element.delayVal)
                elif element.range is not None:
                    delay = self.cycle_range(element.range)
                else:  # `##[*]`, `##[+]`
                    delay = self.unbounded(0 if element.op.rawText == "*" else 1)
                steps.append(_Node("delaystep", delay=delay, sequence=self.sequence(element.expr)))
            return _Node("delaysequence", first=None if node.first is None else self.sequence(node.first),
                         steps=steps)
        if kind in ("AndSequenceExpr", "OrSequenceExpr", "IntersectSequenceExpr", "WithinSequenceExpr",
                    "ThroughoutSequenceExpr"):
            return _Node("binarysequence", left=self.sequence(node.left), operator=node.op.rawText,
                         right=self.sequence(node.right))
        if kind == "ParenthesizedSequenceExpr":
            out = _Node("parenthesizedsequence", sequence=self.sequence(node.expr),
                        items=self.match_items(node.matchList))
            return self.repeated(node, out)
        if kind == "FirstMatchSequenceExpr":
            return _Node("firstmatchsequence", sequence=self.sequence(node.expr), items=self.match_items(node.matchList))
        return _Node("clockedsequence", clock=self.event_control(node.event), sequence=self.sequence(node.expr))

    def repeated(self, node: Any, out: _Node) -> _Node:
        """`out` with the repetition `node` gives it, if any: `[*n]`, `[->n]`, `[=n]`, `[*]` or `[+]`."""
        repetition = node.repetition
        if repetition is None:
            return out
        operator = repetition.op.rawText
        if repetition.selector is not None:
            count = self.cycle_range(repetition.selector)
        else:
            count = self.unbounded(0 if operator == "*" else 1)
            operator = "*"
        return _Node("repetitionsequence", sequence=out, operator=operator, count=count)

    def match_items(self, node: Any) -> list[_Node]:
        return [] if node is None else [self.expression(i) for i in _nodes(node.items)]

    def property(self, node: Any) -> _Node:
        """A property, or a sequence or an expression where the property is one (in a SimplePropertyExpr)."""
        kind = node.kind.name
        if kind == "SimplePropertyExpr":
            return self.sequence(node.expr)
        if kind in ("ImplicationPropertyExpr", "FollowedByPropertyExpr"):
            return _Node("implicationproperty", antecedent=self.sequence(node.left), operator=node.op.rawText,
                         consequent=self.property(node.right))
        if node.__class__.__name__ == "BinaryPropertyExprSyntax":
            return _Node("binaryproperty", left=self.property(node.left), operator=node.op.rawText,
                         right=self.property(node.right))
        if kind == "UnaryPropertyExpr":
            return _Node("unaryproperty", operator=node.op.rawText, operand=self.property(node.expr))
        if kind == "UnarySelectPropertyExpr":
            return _Node("unaryproperty", operator=node.op.rawText, operand=self.property(node.expr),
                         range=None if node.selector is None else self.cycle_range(node.selector))
        if kind == "StrongWeakPropertyExpr":
            return _Node("strengthproperty", keyword=node.keyword.rawText, sequence=self.sequence(node.expr))
        if kind == "AcceptOnPropertyExpr":
            return _Node("abortproperty", keyword=node.keyword.rawText, condition=self.expression(node.condition),
                         operand=self.property(node.expr))
        if kind == "ConditionalPropertyExpr":
            out = _Node("conditionalproperty", condition=self.expression(node.condition),
                        consequence=self.property(node.expr))
            if node.elseClause is not None:
                out.alternative = self.property(node.elseClause.expr)
            return out
        if kind == "CasePropertyExpr":
            items = []
            for item in _nodes(node.items):
                expressions = [] if item.kind.name == "DefaultPropertyCaseItem" else [
                    self.expression(e) for e in _nodes(item.expressions)]
                items.append(_Node("propertycaseitem", expressions=expressions, body=self.property(item.expr)))
            return _Node("caseproperty", expression=self.expression(node.expr), items=items)
        if kind == "ParenthesizedPropertyExpr":
            if node.matchList is not None:  # IEEE 1800 allows a match list of a sequence only (its departure 2)
                raise _Invalid(kind)
            return _Node("parenthesizedproperty", property=self.property(node.expr))
        return _Node("clockedproperty", clock=self.event_control(node.event), property=self.property(node.expr))

    # Coverage

    def covergroup(self, node: Any) -> _Node:
        out = self.new(node, "covergroupdeclaration", extends=bool(node.extends), name=self.identifier(node.name),
                       labeled=node.endBlockName is not None)
        if node.portList is not None:
            out.ports = [self.tf_port(p) for p in _nodes(node.portList.ports)]
        event = node.event
        if event is not None:
            if event.kind.name == "WithFunctionSample":
                ports = [] if event.portList is None else [self.tf_port(p) for p in _nodes(event.portList.ports)]
                out.sample = _Node("samplefunction", ports=ports)
            elif event.kind.name == "BlockCoverageEvent":  # `@@(begin f or end g)`
                out.clock = _Node("blockeventcontrol", events=self.block_events(event.expr))
            else:
                out.clock = self.timing(event)
        out.items = self.items(_nodes(node.members), node.endgroup, convert=self.coverage_item)
        return out

    def block_events(self, node: Any) -> list[_Node]:
        if node.kind.name == "BinaryBlockEventExpression":
            return self.block_events(node.left) + self.block_events(node.right)
        return [_Node("blockevent", keyword=node.keyword.rawText, name=self.expression(node.name))]

    def coverage_item(self, node: Any) -> _Node:
        """An item of a covergroup, a coverpoint or a cross: an option, a coverpoint, a cross, a bin, or a function."""
        kind = node.kind.name
        if kind == "CoverageOption":
            out = self.new(node, "coverageoption", target=self.expression(node.expr.left),
                           value=self.expression(node.expr.right))
        elif kind == "Coverpoint":
            out = self.new(node, "coverpoint", type=self.data_type(node.type), expression=self.expression(node.expr),
                           condition=self.coverage_condition(node.iff))
            if node.label is not None:
                out.label = self.identifier(node.label.name)
            if not node.emptySemi:
                out.items = self.items(_nodes(node.members), node.closeBrace, convert=self.coverage_item)
        elif kind == "CoverageBins":
            out = self.new(node, "coveragebins", wildcard=bool(node.wildcard), keyword=node.keyword.rawText,
                           name=self.identifier(node.name), array=node.size is not None,
                           initializer=self.bins_initializer(node.initializer),
                           condition=self.coverage_condition(node.iff))
            if node.size is not None and node.size.expr is not None:
                out.size = self.expression(node.size.expr)
        elif kind == "CoverCross":
            out = self.new(node, "covercross", items=[self.expression(i) for i in _nodes(node.items)],
                           condition=self.coverage_condition(node.iff))
            if node.label is not None:
                out.label = self.identifier(node.label.name)
            if not node.emptySemi:
                out.body = self.items(_nodes(node.members), node.closeBrace, convert=self.coverage_item)
        elif kind == "BinsSelection":
            out = self.new(node, "binsselection", keyword=node.keyword.rawText, name=self.identifier(node.name),
                           select=self.bins_select(node.expr), condition=self.coverage_condition(node.iff))
        else:  # a function in a cross
            return self.item(node)
        attributes = self.attributes(node)
        return self.new(node, "attributeditem", attributes=attributes, item=out) if attributes else out

    def coverage_condition(self, node: Any) -> _Node | None:
        return None if node is None else self.expression(node.expr)  # `iff (condition)`: its parentheses are its own

    def with_filter(self, node: Any) -> _Node | None:
        return None if node is None else self.expression(node.expr)

    def bins_initializer(self, node: Any) -> _Node:
        kind = node.kind.name
        if kind == "RangeCoverageBinInitializer":
            return _Node("binsvalues", values=[self.range_or_expression(r) for r in _nodes(node.ranges.valueRanges)],
                         filter=self.with_filter(node.withClause))
        if kind == "DefaultCoverageBinInitializer":
            return _Node("binsdefault", sequence=bool(node.sequenceKeyword))
        if kind == "IdWithExprCoverageBinInitializer":
            name = _Node("nameexpression", name=self.identifier(node.id))
            return _Node("binsexpression", expression=name, filter=self.with_filter(node.withClause))
        if kind == "ExpressionCoverageBinInitializer":
            return _Node("binsexpression", expression=self.expression(node.expr))
        sequences = []  # a TransListCoverageBinInitializer: slang has no other initializer
        for transition in _nodes(node.sets):
            steps = []
            for step in _nodes(transition.ranges):
                item = _Node("transitionstep", values=[self.range_or_expression(v) for v in _nodes(step.items)])
                if step.repeat is not None:
                    item.operator = step.repeat.specifier.rawText
                    item.count = self.cycle_range(step.repeat.selector)
                steps.append(item)
            sequences.append(_Node("transitionsequence", steps=steps))
        return _Node("binstransitions", sequences=sequences)

    def bins_select(self, node: Any) -> Any:
        """A select expression, or the expression it is."""
        kind = node.kind.name
        if kind == "SimpleBinsSelectExpr":
            name = self.expression(node.expr)
            if node.matchesClause is None:
                return _Branch("expression", name)
            return _Node("matchesbinsselect", select=_Branch("expression", name),
                         count=self.expression(node.matchesClause.pattern.expr))
        if kind == "BinsSelectConditionExpr":
            out = _Node("binsof", target=self.expression(node.name))
            if node.intersects is not None:
                out.intersect = [self.range_or_expression(r) for r in _nodes(node.intersects.ranges.valueRanges)]
            return out
        if kind == "BinaryBinsSelectExpr":
            return _Node("binarybinsselect", left=self.bins_select(node.left), operator=node.op.rawText,
                         right=self.bins_select(node.right))
        if kind == "UnaryBinsSelectExpr":
            return _Node("notbinsselect", operand=self.bins_select(node.expr))
        if kind == "ParenthesizedBinsSelectExpr":
            return _Node("parenthesizedbinsselect", select=self.bins_select(node.expr))
        out = _Node("filteredbinsselect", select=self.bins_select(node.expr), filter=self.expression(node.filter))
        if node.matchesClause is not None:  # `with (filter) matches count`
            out = _Node("matchesbinsselect", select=out, count=self.expression(node.matchesClause.pattern.expr))
        return out

    # Clocking blocks

    def clocking_declaration(self, node: Any) -> _Node:
        out = self.new(node, "clockingdeclaration", scope=_text(node.globalOrDefault) or None,
                       labeled=node.endBlockName is not None,
                       clock=_Node("eventcontrol", events=self.events(node.event)))
        if node.blockName.rawText:  # a default clocking block may have no name
            out.name = self.identifier(node.blockName)
        out.items = self.items(_nodes(node.items), node.endClocking, convert=self.clocking_item)
        return out

    def clocking_item(self, node: Any) -> _Node:
        kind = node.kind.name
        if kind == "DefaultSkewItem":
            direction = node.direction
            out = self.new(node, "defaultskew", input=self.skew(direction.inputSkew),
                           output=self.skew(direction.outputSkew))
        elif kind == "ClockingItem":
            direction = node.direction
            words = [t.rawText for t in (direction.input, direction.output) if t]
            signals = []
            for declaration in _nodes(node.decls):
                signal = _Node("clockingsignal", name=self.identifier(declaration.name))
                if declaration.value is not None:
                    signal.value = self.expression(declaration.value.expr)
                signals.append(signal)
            out = self.new(node, "clockingsignals", direction=" ".join(words),
                           input_skew=self.skew(direction.inputSkew), output_skew=self.skew(direction.outputSkew),
                           signals=signals)
        else:  # an assertion declaration
            return self.item(node)
        attributes = self.attributes(node)
        return self.new(node, "attributeditem", attributes=attributes, item=out) if attributes else out

    def skew(self, node: Any) -> _Node | None:
        if node is None:
            return None
        out = _Node("clockingskew", edge=_text(node.edge) or None)
        delay = node.delay
        if delay is not None:
            out.delay = _Node("delaycontrol", step=True) if delay.kind.name == "OneStepDelay" \
                else _Node("delaycontrol", value=self.expression(delay.delayValue))
        return out

    def default_clocking(self, node: Any) -> _Node:
        return self.new(node, "defaultclocking", name=self.identifier(node.name))

    def default_disable(self, node: Any) -> _Node:
        return self.new(node, "defaultdisable", condition=self.expression(node.expr))

    # Timing controls

    def timing(self, node: Any) -> _Node:
        kind = node.kind.name
        if kind in ("DelayControl", "Delay3"):
            return self.delay(node)
        if kind in ("EventControl", "EventControlWithExpression", "ImplicitEventControl"):
            return self.event_control(node)
        if kind == "CycleDelay":
            return _Node("cycledelay", value=self.expression(node.delayValue))
        if kind == "RepeatedEventControl":
            return _Node("repeateventcontrol", count=self.expression(node.expr),
                         event=self.event_control(node.eventControl))
        raise _Invalid(kind)

    def event_control(self, node: Any) -> _Node:
        """`@name`, `@(events)` or `@(*)`: the `Assertions` helper `eventcontrol`."""
        kind = node.kind.name
        if kind == "EventControl":
            return _Node("eventcontrol", events=[_Node("eventexpression", expression=self.expression(node.eventName))])
        if kind == "EventControlWithExpression":
            return _Node("eventcontrol", events=self.events(node.expr))
        return _Node("eventcontrol")  # an ImplicitEventControl, `@*`

    def delay(self, node: Any) -> _Node:
        if node.kind.name == "Delay3":  # a net's, an assignment's or a gate's `#(value)` or `#(rise, fall, turnoff)`
            if node.delay2 is None:
                return _Node("delaycontrol", value=_Node("parenthesizedexpression",
                                                         expression=self.expression(node.delay1)))
            turnoff = None if node.delay3 is None else self.expression(node.delay3)
            return _Node("delaycontrol", value=self.expression(node.delay1), fall=self.expression(node.delay2),
                         turnoff=turnoff)
        return _Node("delaycontrol", value=self.expression(node.delayValue))

    def events(self, node: Any) -> list[_Node]:
        kind = node.kind.name
        if kind == "BinaryEventExpression":
            return self.events(node.left) + self.events(node.right)
        if kind == "ParenthesizedEventExpression":
            return self.events(node.expr)
        out = _Node("eventexpression", edge=_text(node.edge) or None, expression=self.expression(node.expr))
        if node.iffClause is not None:
            out.condition = self.expression(node.iffClause.expr)
        return [out]

    # Expressions

    def expression(self, node: Any) -> _Node:
        """The term of an expression: the macro use it is, a `missing` term where slang expected a name and found
        none, an `error` term where it holds what slang found wrong and nothing within it holds, else its kind's."""
        macro = self.macro_use(node)
        if macro is not None:
            return macro
        kind = node.kind.name
        if kind == "IdentifierName" and node.identifier.isMissing:
            self.consumed.add(self.offset_of(node.identifier))
            return _Node("missing", kind=kind)
        start, end = self.at(node), self.end(node)
        try:
            made = self.read_expression(node, kind)
        except (Exception if self.unconsumed(start, end, False) else _Invalid):
            return self.invalid(node)
        return self.invalid(node) if self.unconsumed(start, end, False) else made

    def read_expression(self, node: Any, kind: str) -> _Node:
        if kind in ("SimplePropertyExpr", "SimpleSequenceExpr"):
            if getattr(node, "repetition", None) is not None:  # slang's departure 1
                raise _Invalid(kind)
            return self.expression(node.expr)
        method = self.EXPRESSIONS.get(kind)
        if method is None:
            if kind in _ASSIGNMENTS:
                method = _Reader.assignment
            elif node.__class__.__name__ == "BinaryExpressionSyntax":
                method = _Reader.binary
            elif node.__class__.__name__ == "LiteralExpressionSyntax":
                method = _Reader.literal
            elif node.__class__.__name__ == "PrefixUnaryExpressionSyntax":
                method = _Reader.prefix
            elif node.__class__.__name__ == "PostfixUnaryExpressionSyntax":
                method = _Reader.postfix
            else:
                raise _Invalid(kind)
        return method(self, node)

    def macro_use(self, node: Any) -> _Node | None:
        """A `macrousage` for an expression whose tokens all come from one macro expansion."""
        tokens = list(_tokens(node))
        first = tokens[0]
        usage = next((t.syntax() for t in first.trivia if t.kind.name == "Directive"
                      and t.syntax().kind.name == "MacroUsage"), None)
        if usage is None or not self.manager.isMacroLoc(first.location):
            return None
        site = self.location(first)
        if any(not self.manager.isMacroLoc(t.location) or self.location(t) != site for t in tokens) \
                or len(tokens) != self.expansions.get(site.offset, 0):  # the whole expansion, not a part of it
            return None
        for token in tokens:
            self.macros.add(id(token))
        out = _Node("macrousage", name=_Node("identifier", spelling=usage.directive.rawText[1:]))
        if usage.args is not None:
            out.arguments = self.directive_text(usage.args)[1:-1]
        return out

    def binary(self, node: Any) -> _Node:
        return _Node("binaryexpression", left=self.expression(node.left),
                     operator=self.token_text(node.operatorToken), attributes=self.attributes(node),
                     right=self.expression(node.right))

    def assignment(self, node: Any) -> _Node:
        return _Node("assignmentexpression", target=self.expression(node.left),
                     operator=self.token_text(node.operatorToken), value=self.expression(node.right))

    def prefix(self, node: Any) -> _Node:
        operator = self.token_text(node.operatorToken)
        if operator in ("++", "--"):
            return _Node("incrementexpression", operator=operator, operand=self.expression(node.operand),
                         attributes=self.attributes(node))
        return _Node("unaryexpression", operator=operator, attributes=self.attributes(node),
                     operand=self.expression(node.operand))

    def postfix(self, node: Any) -> _Node:
        return _Node("incrementexpression", operator=self.token_text(node.operatorToken), postfix=True,
                     operand=self.expression(node.operand), attributes=self.attributes(node))

    def literal(self, node: Any) -> _Node:
        kind = node.kind.name
        text = self.token_text(node.literal)
        if kind == "IntegerLiteralExpression":  # a decimal: a based one is an IntegerVectorExpression
            return _Node("literal", value=_scalar(int(text.replace("_", ""))), text=text, separators="_" in text)
        if kind == "RealLiteralExpression":
            return _Node("literal", value=_scalar(float(text.replace("_", ""))), text=text, separators="_" in text)
        if kind == "TimeLiteralExpression":
            return self.time(node.literal)
        if kind == "UnbasedUnsizedLiteralExpression":
            return _Node("constant", fill=text[1:].lower(), text=text)
        if kind == "StringLiteralExpression":
            if text.startswith('"""'):
                return _Node("literal", value=_scalar(_unescape(text[3:-3])), text=text, triple=True)
            return _Node("literal", value=_scalar(_unescape(text[1:-1])), text=text)
        return _Node("dollarexpression")  # a WildcardLiteralExpression, `$`: the literals' last kind

    def time(self, token: parsing.Token) -> _Node:
        text = self.token_text(token)
        match = cast(re.Match[str], re.fullmatch(r"([0-9][0-9_]*(?:\.[0-9_]+)?)(s|ms|us|ns|ps|fs)", text))
        return _Node("literal", value=_scalar(float(match.group(1).replace("_", ""))), text=text,
                     unit=match.group(2), separators="_" in match.group(1))

    def vector(self, node: Any) -> _Node:
        return _vector(self.spelling(node))

    def identifier_name(self, node: Any) -> _Node:
        return _Node("nameexpression", name=self.identifier(node.identifier))

    def identifier_select(self, node: Any) -> _Node:
        value = _Node("nameexpression", name=self.identifier(node.identifier))
        for select in _nodes(node.selectors):
            value = self.select(select, value)
        return value

    def select(self, node: Any, value: _Node) -> _Node:
        selector = node.selector
        kind = selector.kind.name
        if kind == "BitSelect":
            return _Node("indexexpression", value=value, index=self.expression(selector.expr))
        operator = {"SimpleRangeSelect": ":", "AscendingRangeSelect": "+:", "DescendingRangeSelect": "-:"}[kind]
        return _Node("rangeselect", value=value, left=self.expression(selector.left), operator=operator,
                     right=self.expression(selector.right))

    def element_select(self, node: Any) -> _Node:
        return self.select(node.select, self.expression(node.left))

    def scoped(self, node: Any) -> _Node:
        if node.separator.rawText == "::":
            return _Node("nameexpression", name=self.name(node))
        right = node.right
        value = self.expression(node.left)
        if right.kind.name == "IdentifierName":
            return _Node("memberexpression", value=value, member=self.identifier(right.identifier))
        if right.kind.name == "IdentifierSelectName":
            out = _Node("memberexpression", value=value, member=self.identifier(right.identifier))
            for select in _nodes(right.selectors):
                out = self.select(select, out)
            return out
        if right.kind.name in ("ArrayAndMethod", "ArrayOrMethod", "ArrayXorMethod", "ArrayUniqueMethod"):
            return _Node("memberexpression", value=value, member=self.identifier(right.keyword))  # `q.and()`
        raise _Invalid(right.kind.name)

    def member_access(self, node: Any) -> _Node:
        return _Node("memberexpression", value=self.expression(node.left), member=self.identifier(node.name))

    def conditional_expression(self, node: Any) -> _Node:
        return _Node("conditionalexpression", condition=self.predicate(node.predicate),
                     attributes=self.attributes(node), consequence=self.expression(node.left),
                     alternative=self.expression(node.right))

    def inside(self, node: Any) -> _Node:
        return _Node("insideexpression", value=self.expression(node.expr),
                     set=[self.range_or_expression(r) for r in _nodes(node.ranges.valueRanges)])

    def range_or_expression(self, node: Any) -> _Node:
        if node.kind.name == "ValueRangeExpression":
            operator = node.op.rawText
            return _Node("valuerange", left=self.expression(node.left), right=self.expression(node.right),
                         operator=None if operator == ":" else operator)
        return self.expression(node)

    def concatenation(self, node: Any) -> _Node:
        return _Node("concatenation", items=[self.expression(e) for e in _nodes(node.expressions)])

    def replication(self, node: Any) -> _Node:
        return _Node("replication", count=self.expression(node.expression),
                     items=[self.expression(e) for e in _nodes(node.concatenation.expressions)])

    def pattern(self, node: Any) -> _Node:
        out = _Node("assignmentpattern", type=None if node.type is None else self.data_type(node.type))
        pattern = node.pattern
        kind = pattern.kind.name
        if kind == "SimpleAssignmentPattern":
            out.items = [self.expression(e) for e in _nodes(pattern.items)]
        elif kind == "ReplicatedAssignmentPattern":
            out.count = self.expression(pattern.countExpr)
            out.items = [self.expression(e) for e in _nodes(pattern.items)]
        else:  # a StructuredAssignmentPattern: slang has no other pattern
            items = []
            for item in _nodes(pattern.items):
                key = item.key
                entry = _Node("patternitem", value=self.expression(item.expr))
                if key.kind.name != "DefaultPatternKeyExpression":
                    entry.key = self.data_type(key) if _is_type(key.kind.name) else self.expression(key)
                items.append(entry)
            out.items = items
        return out

    def invocation(self, node: Any) -> _Node:
        left = node.left
        system = left.kind.name == "SystemName"  # a system call's arguments are expressions and types
        arguments = [] if node.arguments is None else self.arguments(node.arguments, properties=not system)
        if system:
            return _Node("systemcall", name=self.token_text(left.systemIdentifier), attributes=self.attributes(node),
                         arguments=arguments)
        return _Node("callexpression", callee=self.expression(left), attributes=self.attributes(node),
                     arguments=arguments)

    def argument(self, node: Any) -> _Node:
        """An argument: an expression or a type, or, of an instance of a property or a sequence, a property or a
        sequence."""
        inner = node
        while inner.kind.name in ("SimplePropertyExpr", "SimpleSequenceExpr") \
                and getattr(inner, "repetition", None) is None:
            inner = inner.expr
        if inner.kind.name.endswith(("PropertyExpr", "SequenceExpr")):
            return self.property(node)
        return self.expression_or_type(node)

    def arguments(self, node: Any, properties: bool = False) -> list[_Node]:
        """Ordered and named arguments, which may be properties and sequences where `properties`: in a call, which may
        be an instance of a property or a sequence."""
        out: list[_Node] = []
        for argument in _nodes(node.parameters):
            kind = argument.kind.name
            if kind == "OrderedArgument":
                out.append(self.argument(argument.expr) if properties else self.expression_or_type(argument.expr))
            elif kind == "NamedArgument":
                named = _Node("namedconnection", name=self.identifier(argument.name))
                if argument.expr is not None:
                    named.value = self.argument(argument.expr) if properties else self.expression(argument.expr)
                out.append(named)
            else:  # an EmptyArgument
                out.append(_Node("emptyargument"))
        return out

    def system_name(self, node: Any) -> _Node:
        return _Node("systemcall", name=self.token_text(node.systemIdentifier))

    def cast(self, node: Any) -> _Node:
        target = node.left
        value = node.right.expression  # a cast's parentheses are its own
        cast_type = self.data_type(target) if _is_type(target.kind.name) else self.expression(target)
        return _Node("castexpression", type=cast_type, value=self.expression(value))

    def signed_cast(self, node: Any) -> _Node:
        return _Node("castexpression", type=_Node("implicittype", signing=node.signing.rawText),
                     value=self.expression(node.inner.expression))

    def new_class(self, node: Any) -> _Node:
        out = _Node("newexpression", arguments=[] if node.argList is None else self.arguments(node.argList))
        scoped = node.scopedNew
        if scoped.kind.name == "ScopedName":  # `super.new` or `c::new`
            left = scoped.left
            out.scope = _Node("superexpression") if left.kind.name == "SuperHandle" else self.name(left)
        return out

    def super_new_default(self, node: Any) -> _Node:
        """`super.new(default)`: the base class's constructor, given the constructor's own arguments."""
        return _Node("newexpression", scope=_Node("superexpression"), defaulted=True)

    def copy_class(self, node: Any) -> _Node:
        return _Node("newcopyexpression", value=self.expression(node.expr))

    def new_array(self, node: Any) -> _Node:
        out = _Node("newarrayexpression", size=self.expression(node.sizeExpr))
        if node.initializer is not None:
            out.value = self.expression(node.initializer.expression)  # its parentheses are the expression's own
        return out

    def null(self, node: Any) -> _Node:
        return _Node("constant", singleton="null", text="null")

    def this(self, node: Any) -> _Node:
        return _Node("thisexpression")

    def super_handle(self, node: Any) -> _Node:
        return _Node("superexpression")

    def streaming(self, node: Any) -> _Node:
        out = _Node("streamingconcatenation", operator=node.operatorToken.rawText)
        if node.sliceSize is not None:
            out.slice = self.expression_or_type(node.sliceSize)
        items = []
        for stream in _nodes(node.expressions):
            item = _Node("streamitem", expression=self.expression(stream.expression))
            if stream.withRange is not None:
                self.selection(item, stream.withRange.range.selector)
            items.append(item)
        out.items = items
        return out

    def selection(self, out: _Node, selector: Any) -> None:
        """Sets the `left`, `operator` and `right` of `out` from `[left]` or `[left operator right]`."""
        if selector.kind.name == "BitSelect":
            out.left = self.expression(selector.expr)
        else:
            out.left = self.expression(selector.left)
            out.operator = selector.range.rawText
            out.right = self.expression(selector.right)

    def min_typ_max(self, node: Any) -> _Node:
        return _Node("mintypmaxexpression", min=self.expression(node.min), typ=self.expression(node.typ),
                     max=self.expression(node.max))

    def root(self, node: Any) -> _Node:
        return _Node("rootexpression")

    def tagged(self, node: Any) -> _Node:
        return _Node("taggedexpression", member=self.identifier(node.member),
                     value=self.expression(node.expr) if node.expr is not None else None)

    def empty_queue(self, node: Any) -> _Node:
        return _Node("emptyqueue")

    def parenthesized(self, node: Any) -> _Node:
        return _Node("parenthesizedexpression", expression=self.expression(node.expression))

    # Dispatch

    ITEMS = {
        "ModuleDeclaration": design_unit, "InterfaceDeclaration": design_unit, "ProgramDeclaration": design_unit,
        "PackageDeclaration": design_unit, "ParameterDeclarationStatement": parameter,
        "TypeParameterDeclaration": parameter, "ParameterDeclaration": parameter,
        "DataDeclaration": data_declaration, "NetDeclaration": net_declaration, "TypedefDeclaration": typedef,
        "GenvarDeclaration": genvar, "PackageImportDeclaration": import_declaration, "ModportDeclaration": modport,
        "ContinuousAssign": continuous_assign, "AlwaysBlock": procedural_block, "AlwaysCombBlock": procedural_block,
        "AlwaysFFBlock": procedural_block, "AlwaysLatchBlock": procedural_block, "InitialBlock": procedural_block,
        "FinalBlock": procedural_block, "FunctionDeclaration": subroutine, "TaskDeclaration": subroutine,
        "GenerateRegion": generate_region, "GenerateBlock": generate_block, "LoopGenerate": loop_generate,
        "IfGenerate": if_generate, "CaseGenerate": case_generate, "HierarchyInstantiation": instantiation,
        "CheckerInstantiation": instantiation,
        "PortDeclaration": port_declaration, "ClassDeclaration": class_declaration,
        "ClassPropertyDeclaration": class_property, "ClassMethodDeclaration": class_method,
        "ClassMethodPrototype": class_prototype, "ForwardTypedefDeclaration": forward_typedef,
        "ConstraintDeclaration": constraint_declaration, "ConstraintPrototype": constraint_prototype,
        "ConcurrentAssertionMember": assertion_item, "ImmediateAssertionMember": assertion_item,
        "PropertyDeclaration": property_declaration, "SequenceDeclaration": sequence_declaration,
        "LetDeclaration": let_declaration, "ClockingDeclaration": clocking_declaration,
        "DefaultClockingReference": default_clocking, "DefaultDisableDeclaration": default_disable,
        "CovergroupDeclaration": covergroup, "NetTypeDeclaration": net_type_declaration, "NetAlias": net_alias,
        "DefParam": defparam, "TimeUnitsDeclaration": time_units, "EmptyMember": empty_member,
        "ElabSystemTask": elaboration_task, "ExternModuleDecl": extern_unit, "DPIImport": dpi_import,
        "DPIExport": dpi_export, "BindDirective": bind,
        "CheckerDeclaration": checker_declaration, "CheckerDataDeclaration": checker_data,
        "PackageExportDeclaration": export_declaration, "PackageExportAllDeclaration": export_declaration,
        "UserDefinedNetDeclaration": user_net, "PrimitiveInstantiation": gate_instantiation,
        "UdpDeclaration": udp_declaration, "ExternUdpDecl": extern_udp, "ExternInterfaceMethod": extern_method,
        "ConfigDeclaration": config_declaration,
        "SpecifyBlock": specify_block, "SpecparamDeclaration": specparam,
        "PathDeclaration": path, "ConditionalPathDeclaration": path, "IfNonePathDeclaration": path,
        "SystemTimingCheck": timing_check, "PulseStyleDeclaration": pulse_style,
        "AnonymousProgram": lambda self, node: self.anonymous_program(node),
    }
    STATEMENTS = {
        "ExpressionStatement": expression_statement, "EmptyStatement": empty,
        "SequentialBlockStatement": block, "ParallelBlockStatement": block, "ConditionalStatement": conditional,
        "CaseStatement": case, "LoopStatement": loop, "DoWhileStatement": do_while, "ForeverStatement": forever,
        "ForLoopStatement": for_loop, "ForeachLoopStatement": foreach, "RandCaseStatement": randcase,
        "AssertPropertyStatement": concurrent, "AssumePropertyStatement": concurrent,
        "CoverPropertyStatement": concurrent, "CoverSequenceStatement": concurrent,
        "RestrictPropertyStatement": concurrent, "ExpectPropertyStatement": expect,
        "VoidCastedCallStatement": void_call, "JumpStatement": jump,
        "ReturnStatement": return_statement, "TimingControlStatement": timing_statement, "WaitStatement": wait,
        "BlockingEventTriggerStatement": trigger, "NonblockingEventTriggerStatement": trigger,
        "DisableStatement": disable, "DisableForkStatement": disable_fork, "ImmediateAssertStatement": assertion,
        "ImmediateAssumeStatement": assertion, "ImmediateCoverStatement": assertion,
        "ProceduralForceStatement": force, "ProceduralAssignStatement": force, "ProceduralReleaseStatement": release,
        "ProceduralDeassignStatement": release, "WaitForkStatement": wait_fork, "WaitOrderStatement": wait_order,
        "RandSequenceStatement": randsequence, "CheckerInstanceStatement": checker_statement,
    }
    EXPRESSIONS = {
        "IdentifierName": identifier_name, "IdentifierSelectName": identifier_select, "ScopedName": scoped,
        "ElementSelectExpression": element_select, "MemberAccessExpression": member_access,
        "IntegerVectorExpression": vector, "ConditionalExpression": conditional_expression,
        "InsideExpression": inside, "ConcatenationExpression": concatenation,
        "MultipleConcatenationExpression": replication, "AssignmentPatternExpression": pattern,
        "InvocationExpression": invocation, "SystemName": system_name,
        "CastExpression": cast, "SignedCastExpression": signed_cast, "ParenthesizedExpression": parenthesized,
        "NewClassExpression": new_class, "CopyClassExpression": copy_class, "NewArrayExpression": new_array,
        "NullLiteralExpression": null, "ThisHandle": this, "SuperHandle": super_handle, "ExpressionOrDist": dist,
        "StreamingConcatenationExpression": streaming, "MinTypMaxExpression": min_typ_max, "RootScope": root,
        "EmptyQueueExpression": empty_queue, "TaggedUnionExpression": tagged,
        "SuperNewDefaultedArgsExpression": super_new_default,
        "ArrayOrRandomizeMethodExpression": with_clause,
    }

    def anonymous_program(self, node: Any) -> _Node:
        """`program; items endprogram`, a program without a name, in a package or at the top (24.8): a program
        declaration without one."""
        return self.new(node, "programdeclaration", items=self.items(_nodes(node.members), node.endkeyword))


# --- The transaction ---


def _tree(text: str, include_paths: Sequence[str], defines: Sequence[str]) -> tuple[syntax.SyntaxTree, _Source]:
    """`text` read by slang, as IEEE 1800-2023."""
    source = _Source(text)
    manager = pyslang.SourceManager()
    options = parsing.PreprocessorOptions()
    options.additionalIncludePaths = list(include_paths)
    options.predefines = list(defines)
    lexer, parser = parsing.LexerOptions(), parsing.ParserOptions()
    for each in (options, lexer, parser):  # the whole language: `Check` says what each edition lacks
        each.languageVersion = pyslang.LanguageVersion.v1800_2023
    tree = syntax.SyntaxTree.fromFileInMemory(text, manager, "source", "", pyslang.Bag([options, lexer, parser]))
    return tree, source


def parse(text: str, path: str, store: Any = None, include_paths: Sequence[str] = (),
          defines: Sequence[str] = ()) -> Callable[[Any], Any]:
    """The callback of the transaction that writes `text`, SystemVerilog source, as the source text at `path` in the
    workspace: given to `store.transaction`, or, with `store`, to `store.Mutations.OfTransaction`. `include_paths` are
    searched for `` `include `` files, and `defines` (`NAME` or `NAME=value`) are predefined macros. Raises `ParseError`
    only for text that is no text, a lone surrogate (which no encoding writes), now, before any transaction: invalid
    syntax is kept (`Programs.SystemVerilog.Error`, the dialects' `error` and `missing`)."""
    try:
        text.encode("utf-8")
    except UnicodeEncodeError as error:  # a lone surrogate
        at = error.start
        line, column = text.count("\n", 0, at) + 1, at - (text.rfind("\n", 0, at) + 1) + 1
        raise ParseError("not text: a lone surrogate", line, column) from None
    tree, source = _tree(text, include_paths, defines)
    items = _write(_Reader(tree, source).unit(tree.root))

    def transaction(txn: Any) -> Any:
        symbols = {"ws": store.registered("Programs.Framework.Workspace") if store is not None else
                   txn.Programs.Framework.Workspace,
                   "unit": store.registered(f"{LANGUAGE}.SourceText") if store is not None else
                   txn.Programs.SystemVerilog.SourceText}
        return txn.uid(path).mutations([lambda mu: mu.upsert(lambda u: u.exists([lambda p: p
            .symbols(symbols)
            .spec([
                lambda _: _.ws.files({path: lambda e: e.file(_.unit)}),
                lambda _: _.unit.items(items),
            ])]))])

    return transaction

