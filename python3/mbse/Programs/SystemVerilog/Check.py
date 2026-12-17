"""Check: which editions of Verilog and SystemVerilog have the constructs a stored source text uses, and whether it is a
valid one.

A source text is a `Programs.SystemVerilog.SourceText` that `Programs.Framework.TheWorkspace` owns by its path, as
`Parse` writes it. Both functions read it within a transaction of their own, so called with none open on `store`, and
write nothing; each raises LookupError where the workspace holds no file at `path`. `check_file` and `validate_file`
read a source text's visitor within the caller's transaction, as C's `Check` does.

- `check(store, path, edition)`: the problems of the constructs the source text uses that `edition` lacks, in source
  order, each once. As the user decided for the port ([Porting to the stabilized mbse-schemas and
  mbse-expressions](../../../../docs/proposals/port/README.md#stage-5-systemverilog), stage 5, "2(a)(ii)"), the
  editions are mbse-expressions' eight, IEEE Std 1364-1995, 2001 and 2005 and IEEE Std 1800-2005, 2009, 2012, 2017 and
  2023, and `edition` names one by its common name (`"SystemVerilog-2023"`, `"Verilog-2005"`), by its designation
  (`"IEEE Std 1800-2023"`), or by the pair of its standard's number and its revision's year (`(1800, 2023)`);
  LookupError where the language covers none such. The store must hold the standards (`Standards.prepare`).
- `validate(store, path)`: the source text's problems as a tree, in source order, each once: each kind's own rules,
  ported from the `check()` methods of 0.3's kinds (`Verilog/Syntax.py`), and its terms' problems, as their dialects
  validate them.

No ABI is named: no ABI dialect covers SystemVerilog, whose dialect defines its domains as IEEE 1800's built-in data
types, so `validate` has no `validate_for`, unlike C's. A cast to a built-in type (`int'(x)`) reads its domain from the
store, which `Standards.prepare` writes (mbse-expressions' `SystemVerilog.Expressions.define`); in a store without it,
the dialect reports the type as one SystemVerilog does not define *(agent: `validate` does not prepare the store, as C's
does not)*.

Each problem is located by its place in the source text's value, its steps joined by `.` as C's `Check` joins them: an
item's, a statement's, a clause's or a row's, the property of what holds it, with its index where that holds a list,
from the source text's `items` (`items[2]`, `items[0].items[3].body`, `items[1].items[0].body.items[2]`); a part's that
holds no statement, what holds it then its property (`items[0].ports[1]`, `items[3].instances[0].connections[2]`); a
term's, helper's or kind's record of mbse-expressions' family, the place of the outermost one that holds it, within its
item, statement or part (`items[0].items[1].body.condition`, `items[2].directive`, `items[0].ports[0].type`). So:
`items[0].items[1]: AlwaysConstruct.keyword 'always_ff' needs SystemVerilog-2005`, `items[0]: PackageDeclaration needs
SystemVerilog-2005`. SystemVerilog's expression grammar holds no statement but in one place, the crossover: a
conditional directive's group (`Programs.SystemVerilog.Group`), the items and statements it governs where it stands
among items or statements, which are checked and validated as items and statements, located through the term's place
(`items[3].directive.group.items[0]`, `items[3].directive.alternative.group.items[0]`), as C's `Check` locates a
group's statements. This module reads
records as C's `Check` does (`Objects.properties`, `Terms.kind_of`), and reuses its reading (`_walk`, `_branch`,
`_terms`) and its checking of kinds and grammar clauses (`_check`), as C++'s `Check` reuses them.

What an edition has is read from data, as mbse-expressions records it (mbse-basis [CAP-268: standards as tagged
data](mbse:mbse-basis/docs/capabilities/CAP-268.md#decided)): an item, statement, clause, row or part is available where
a standard of that edition's designation that `Programs.SystemVerilog` covers lists its schema (`Standards.ONLY`, from
0.3's `SINCE`); a term's kind, or a helper's, where one of the six dialects' does (`Standards.DIALECTS`); and, where a
dialect does not represent the edition, as its neighbours' flagged entries guess (`Framework.Standards.edition_has`),
as C's `Check` reads a kind, as the user decided. A kind no standard lists is not checked: invalid syntax, a
`Programs.SystemVerilog.Error` and an `error` or `missing` term, which `validate` reports. A kind's problem is
`<kind> needs <the first edition that has it>`, an item's or a statement's kind by its name (`PackageDeclaration`), a
term's by its tag (`streamingconcatenation`). The editions the language covers
are placed by their standard's number, then their revision, as mbse-expressions places an edition among its
standard's (`Framework.Standards.edition_allows`), so IEEE 1364's before IEEE 1800's, and not by year alone, which IEEE
Std 1364-2005 and IEEE Std 1800-2005 share *(agent)*: so `SystemVerilog-2005` is the first edition after
`Verilog-2005`, and the first that has what Verilog lacks. An edition the store's language covers and
`Standards.EDITIONS` does not list (a hand-written IEEE Std 1800-2029) is placed so too, as C's `Check` places one, as
the user decided (stage 5, Decided, 10).

What an edition changes within a kind is read from data too, its grammar clauses (mbse-basis [grammar clauses by
version](mbse:mbse-basis/proposals/GRAMMAR-CLAUSES.md#decided)), each an edition allows or forbids: for each item,
statement, part, term and helper, the grammar clauses it takes, of the dialect whose kind it is
(`Framework.Standards.takes`): the language's for its own (`Standards.GRAMMAR_CLAUSES`, from 0.3's `FEATURES`: a
property set, `ModuleDeclaration.labeled`, or a word, `IfStatement.qualifier 'unique0'`; a `for` loop's declarations
and several initializers, and `disable fork`), and the dialects' for their terms and helpers; and whether the target
allows each, by each dialect's edition of the target's designation (`Framework.Standards.edition_allows`). A grammar
clause's problem is `<its name> needs <the edition nearest the target that allows it>`, the first after it, else the
last before it, as C's `Check` names one, or `<its name> is in no edition`, where none does. Where a dialect does not
represent an edition, whether it allows a grammar clause is guessed from the dialect's flagged neighbours by revision
(`Framework.Standards.edition_allows`), as C's `Check` reads one.

`validate`'s rules, each 0.3's where one stands, located at the item, statement, clause, row or part:

- what a kind needs: each property 0.3's validation required, being neither optional, a list nor a flag (`an
  IfStatement needs a condition`, `a GenerateFor needs a step`), and, beyond 0.3's, a `Directive` its `directive`, as
  C's `Check` requires it; a `DelayControl` whose `step` is set (`#1step`) needs no `value` *(agent: `Statements`' model
  of `#1step`)*;
- the words a kind's property may hold (`Statements.CHOICES`, 0.3's choices): `AlwaysConstruct.keyword cannot be
  'always_whenever'`;
- where an item may stand, as the user decided (stage 5, "5(a)": "where an item may stand is a rule of `validate`
  wherever 0.3's kinds check it"): one union, `Programs.SystemVerilog.Item`, holds items, statements, directives and
  comments, and where 0.3 took fewer, `validate` reports what stands there in 0.3's words, located where it stands, as
  0.3 located it: `ModuleDeclaration.items must be an Item or a Directive or a Comment, got an IfStatement`. A source
  text's, a design unit's, a package's, a class's, a generate region's or block's and a specify block's items take no
  statement; a clocking block's, a covergroup's, a coverpoint's and a cross's items take the kinds 0.3 listed; an
  attributed item, a generate `for`'s body and a generate `if`'s branches take an item; a `case` item's body takes an
  item or a statement, no directive or comment. A function's, a task's, a block's and a randsequence's code take any.
  Where 0.3 took an `AssignmentExpression` alone, a continuous assignment's assignments and a `for` loop's
  initializers, a term of another kind is reported so too *(agent: 0.3's category, which the dialect's `Term` no
  longer narrows)*. Invalid syntax, an `Error`, may stand wherever an item or a statement may;
- each kind's own rules, 0.3's `check()` methods of the kinds this language keeps, each giving its first problem as
  0.3's did: a design unit's (`an extern ModuleDeclaration has no items`, `a ProgramDeclaration's .* is its only
  port`), a method's (`a pure FunctionDeclaration is virtual`), a configuration's rules and clauses, ports, nets and
  strengths, DPI imports, exports, aliases, time units, modports, task and function ports, classes, gates, primitives
  and their tables, module paths, timing checks, `case` statements (`a CaseStatement with PatternCaseItems matches`),
  event triggers, productions, covergroups, coverpoints, bins, transitions and delays. The rules of 0.3's kinds that
  are now mbse-expressions' (an identifier's spelling, a system name, a struct's qualifier, an enumeration's range, a
  distribution's item, a repeated assignment pattern, `super.new(default)`, a predicate, a structure pattern, a stream's
  `with` and a conditional directive's condition) are the dialects' and reported as they validate them;
- the dangling `else`, as C's `Check` has it, which 0.3 had not, as the user decided (stage 5, Decided, 8): an `if`
  without `else` ending the consequence of an `if` with one, through the statements that end with a statement of
  their own (a loop's, a timed or a `wait` statement's body, a label's or attributes' statement), since `Print` writes
  it without `begin` and `end`, and the `else` read again would be the inner `if`'s;
- invalid syntax, as the user decided that a parse keeps it and validation reports it: each
  `Programs.SystemVerilog.Error`, `invalid syntax '<its text>'`, as mbse-expressions words an `error` term's
  (`Terms.invalid_problems`), located at the error, the items and statements recovered in its `body` each checked and
  validated as one; an `error` or `missing` term as its dialect validates it, below;
- terms: each term an item, a statement or a part holds, as its dialect validates it (`DIALECT.validate` of
  `Expressions`, `Types`, `Patterns`, `Assertions`, `Constraints` or `Preprocessor`, by the union that holds it, each
  reading the others); a helper, or a kind's record, held alone (an identifier, a name, attributes, a declarator, a
  dimension, an event control, a property's spec, a named type, a loop variable), by its dialect's own checks (its
  `problems`: an identifier's spelling, a word among its choices) and its terms as their dialect validates them. The
  names a term refers to are taken as bound, as C's `Check` takes them *(agent)*: binding them is the source text's,
  which `Definitions` resolves, not a term's.

Dropped, as the model now holds them: a property's type and a child's category where the union is no wider than 0.3's
category (a statement's single statement, a port, a connection), which the schemas check on write, and a syntax node
shared or in a cycle, which a value cannot be.
"""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

from mbse.Expressions.Framework import Objects, Standards as ExpressionStandards, Terms
from mbse.Expressions.SystemVerilog.Assertions import Expressions as SVAssertions
from mbse.Expressions.SystemVerilog.Constraints import Expressions as SVConstraints
from mbse.Expressions.SystemVerilog.Expressions import Expressions as SVExpressions
from mbse.Expressions.SystemVerilog.Patterns import Expressions as SVPatterns
from mbse.Expressions.SystemVerilog.Preprocessor import Expressions as SVPreprocessor
from mbse.Expressions.SystemVerilog.Types import Expressions as SVTypes

from ..C.Check import _a, _bound, _branch, _check, _kind, _read, _terms, _unique, _walk
from .Standards import DIALECTS
from .Statements import CHOICES, ITEMS, KINDS, LANGUAGE, STATEMENTS

__all__ = ["check", "check_file", "validate", "validate_file"]

Edition = tuple[int, int]

_HOLDERS = frozenset(f"{LANGUAGE}.{kind}" for kind in (*KINDS, "Error", "Group"))
"""The schemas that have an item's or a statement's place: items, statements, clauses, rows, directives, comments,
invalid syntax and a conditional directive's group, which holds items and statements."""
_FAMILY = {"Expressions": SVExpressions, "Types": SVTypes, "Patterns": SVPatterns, "Assertions": SVAssertions,
           "Constraints": SVConstraints, "Preprocessor": SVPreprocessor}
"""The family's dialects, by the name their schemas' names hold (`Expressions.SystemVerilog.Types.NamedType`)."""
_DIALECTS = {f"Expressions.SystemVerilog.{name}.Term": module.DIALECT for name, module in _FAMILY.items()}
"""The dialect that validates a term, by the union that holds it."""


def _records(unit: Any) -> Iterator[tuple[str, str | None, Any, str, Any]]:
    """Every record of a source text's tree, as C's `_walk` gives it, from its `items`."""
    return _walk(Objects.properties(unit).get("items"), "items", None, _HOLDERS)


# --- Editions ---


def _place(standard: Any) -> tuple[Any, ...]:
    """Where an edition the language covers stands: by its standard's number, then its revision, as mbse-expressions
    places an edition among its standard's, so IEEE 1364's before IEEE 1800's, which share a year (IEEE Std 1364-2005
    and IEEE Std 1800-2005) *(agent)*."""
    found = ExpressionStandards.properties(standard)
    return found["number"], found["revision"][1]  # type: ignore[index]


class _Availability:
    """What the store's standards say of the target edition, as C's `Check` reads them, the editions the language
    covers placed by their standard's number, then their revision, oldest first (`_place`), an edition that
    `Standards.EDITIONS` does not list among them: each kind a standard lists, by its schema's name, with its schema
    and the dialects whose standards list it; and each grammar clause the target forbids, by its kind's schema's name,
    with its dialect and its problem. A kind and a grammar clause are each read against its dialect's edition of each
    edition's designation, or, where its dialect does not represent it, guessed from the dialect's flagged neighbours
    by revision (`Framework.Standards.edition_has`, `Framework.Standards.edition_allows`), as C's `Check` reads
    them."""

    def __init__(self, store: Any, edition: str):
        language = store.singleton(LANGUAGE)
        target = ExpressionStandards.find(language, edition)
        if target is None:
            raise LookupError(f"{LANGUAGE} covers no edition {edition!r}: run Standards.prepare on the store")
        covered = ExpressionStandards.standards(language)
        self.order = sorted(covered, key=lambda designation: _place(covered[designation]))
        self.names = [ExpressionStandards.tags(covered[designation])[-1] for designation in self.order]
        self.revisions = [ExpressionStandards.properties(covered[designation])["revision"]
                          for designation in self.order]
        self.target = self.order.index(ExpressionStandards.designation_of(target))  # type: ignore[arg-type]
        self.listed: dict[str, tuple[Any, dict[str, Any]]] = {}
        self.having: dict[str, list[int]] = {}
        self.clauses: dict[str, dict[str, tuple[Any, dict[str, str]]]] = {}
        for dialect in DIALECTS:
            singleton = store.singleton(dialect)
            standards = ExpressionStandards.standards(singleton)
            if not standards:
                raise LookupError(f"{dialect} covers no edition: run Standards.prepare on the store")
            for designation in self.order:
                if designation not in standards:  # a dialect of IEEE 1800's alone: `Assertions`, `Constraints`, ...
                    continue
                for kind in ExpressionStandards.kinds(standards[designation]):
                    self.listed.setdefault(kind.name, (kind, {}))[1][dialect] = singleton
            self._forbidden(dialect, singleton)

    def _forbidden(self, dialect: str, singleton: Any) -> None:
        """Each grammar clause of a dialect that the target forbids, by its kind's schema's name, with its problem,
        read for each edition by its designation and its revision (`Framework.Standards.edition_allows`). A problem
        names the edition nearest the target that allows it, the first after it, else the last before it, as C's
        `Check` names one."""
        for name, clause in ExpressionStandards.grammar_clauses(singleton).items():
            allowing = [index for index, designation in enumerate(self.order) if ExpressionStandards.edition_allows(
                singleton, designation, self.revisions[index], clause)]  # type: ignore[arg-type]
            if self.target in allowing:
                continue
            kind = ExpressionStandards.grammar_clause(clause)["kind"].name
            problems = self.clauses.setdefault(kind, {}).setdefault(dialect, (singleton, {}))[1]
            later = [index for index in allowing if index > self.target]
            nearest = later[0] if later else allowing[-1] if allowing else None
            problems[name] = f"{name} is in no edition" if nearest is None else f"{name} needs {self.names[nearest]}"

    def kind(self, schema: str, what: str) -> list[str]:
        """The problem of a kind, by its schema's name, that the target lacks: none where it has it, or where no
        standard lists it. Each edition has it where a dialect listing it has it in that edition, or, not representing
        that edition, is guessed to (`Framework.Standards.edition_has`), as C's `Check` reads it; its problem names
        the first that has it."""
        if schema not in self.listed:
            return []
        if schema not in self.having:
            kind, singletons = self.listed[schema]
            self.having[schema] = [index for index, designation in enumerate(self.order) if any(
                ExpressionStandards.edition_has(singleton, designation, self.revisions[index],  # type: ignore[arg-type]
                                                kind) for singleton in singletons.values())]
        having = self.having[schema]
        return [] if self.target in having else [f"{what} needs {self.names[min(having)]}"]

    def grammar_clauses(self, record: Any) -> list[str]:
        """The problems of the grammar clauses a record takes that the target forbids, in its dialect's order."""
        return [problems[name] for singleton, problems in self.clauses.get(record.as_schema().name, {}).values()
                for clause, _ in ExpressionStandards.takes(singleton, record)
                if (name := str(ExpressionStandards.grammar_clause_name(clause))) in problems]


def _edition(edition: Edition | str) -> str:
    """An edition's common name or designation, as given, or the designation the pair of its standard's number and its
    revision's year gives (`(1800, 2023)`, `IEEE Std 1800-2023`)."""
    if isinstance(edition, tuple) and len(edition) == 2:
        return f"IEEE Std {edition[0]}-{edition[1]}"
    return str(edition)


def check(store: Any, path: str, edition: Edition | str) -> list[str]:
    """The problems of the constructs the source text at `path` uses that `edition` lacks, in source order, each once
    and located by its place: `items[0].items[1]: AlwaysConstruct.keyword 'always_ff' needs SystemVerilog-2005`.
    `edition` is a common name (`"SystemVerilog-2023"`, `"Verilog-2005"`), a designation (`"IEEE Std 1800-2023"`), or
    the pair of its standard's number and its revision's year (`(1800, 2023)`, `(1364, 2005)`). Raises LookupError
    where the workspace holds no file at `path`, or the language covers no such edition (the store not prepared,
    `Standards.prepare`, among them)."""
    return _read(store, path, lambda unit: check_file(store, unit, edition))


def check_file(store: Any, unit: Any, edition: Edition | str) -> list[str]:
    """`check` of a source text's visitor, a `Programs.SystemVerilog.SourceText` of `store`, read within the caller's
    transaction."""
    return _check(_Availability(store, _edition(edition)), _records(unit))


# --- Validity ---

_NEEDS: dict[str, tuple[str, ...]] = {
    "AttributedItem": ("item",), "ModuleDeclaration": ("keyword", "name"), "InterfaceDeclaration": ("name",),
    "ProgramDeclaration": ("name",), "CheckerDeclaration": ("name",), "ConfigDeclaration": ("name",),
    "PackageDeclaration": ("name",), "InterfacePortDeclaration": ("interface", "modport"),
    "PortDeclaration": ("direction",), "ForwardTypedefDeclaration": ("name",), "TypedefDeclaration": ("type", "name"),
    "DpiImport": ("spec", "prototype"), "DpiExport": ("spec", "keyword", "name"),
    "BindDirective": ("target", "instantiation"), "ElaborationTask": ("name",), "NetTypeDeclaration": ("type", "name"),
    "TimeUnitsDeclaration": ("keyword", "time"), "AlwaysConstruct": ("keyword", "body"), "InitialConstruct": ("body",),
    "FinalConstruct": ("body",), "FunctionDeclaration": ("name",), "TaskDeclaration": ("name",),
    "ClassDeclaration": ("name",), "ConstraintDeclaration": ("name",), "ConstraintPrototype": ("name",),
    "GenerateFor": ("name", "start", "condition", "step", "body"), "GenerateIf": ("condition", "consequence"),
    "GenerateCase": ("expression",), "UdpDeclaration": ("name",), "PathDeclaration": ("operator",),
    "TimingCheck": ("name",), "PulseStyleDeclaration": ("keyword",), "ModuleInstantiation": ("module",),
    "AssertionItem": ("assertion",), "PropertyDeclaration": ("name", "spec"),
    "SequenceDeclaration": ("name", "sequence"), "LetDeclaration": ("name", "value"), "ClockingDeclaration": ("clock",),
    "ClockingSignals": ("direction",), "DefaultClocking": ("name",), "DefaultDisable": ("condition",),
    "CovergroupDeclaration": ("name",), "CoverageOption": ("target", "value"), "Coverpoint": ("expression",),
    "CoverageBins": ("keyword", "name", "initializer"), "BinsSelection": ("keyword", "name", "select"),
    "AttributedStatement": ("statement",), "AssignmentStatement": ("target", "operator", "value"),
    "ExpressionStatement": ("expression",), "ParBlock": ("join",), "IfStatement": ("condition", "consequence"),
    "CaseStatement": ("keyword", "expression"), "ForStatement": ("body",), "WhileStatement": ("condition", "body"),
    "DoWhileStatement": ("body", "condition"), "RepeatStatement": ("count", "body"), "ForeverStatement": ("body",),
    "ForeachStatement": ("array", "body"), "TimedStatement": ("timing",), "WaitStatement": ("condition",),
    "EventTrigger": ("event",), "ForceStatement": ("keyword", "target", "value"),
    "ReleaseStatement": ("keyword", "target"), "CheckerStatement": ("instantiation",),
    "LabeledStatement": ("label", "statement"), "ImmediateAssertion": ("keyword", "expression"),
    "ConcurrentAssertion": ("keyword", "spec"), "ExpectStatement": ("spec",), "Comment": ("text",),
    "Directive": ("directive",), "CaseItem": ("body",), "PatternCaseItem": ("pattern", "body"),
    "RandCaseItem": ("weight", "body"), "Production": ("name",), "ConfigRule": ("keyword", "clause"),
    "UdpEntry": ("inputs", "output"), "AttributedPort": ("port",), "AnsiPort": ("name",), "InterfacePort": ("name",),
    "PortReference": ("name",), "ExplicitPort": ("name",), "ExplicitAnsiPort": ("name",), "ConfigCell": ("cell",),
    "ParamAssignment": ("name",), "TypeAssignment": ("name",), "DriveStrength": ("first", "second"),
    "ChargeStrength": ("size",), "PullStrength": ("strength",), "ImportItem": ("package",),
    "DefParamAssignment": ("target", "value"), "ModportItem": ("name",), "ModportPort": ("direction", "name"),
    "ModportSubroutine": ("keyword",), "ModportClocking": ("name",), "TfPort": ("name",),
    "UdpInitial": ("name", "value"), "SpecparamAssignment": ("name", "value"), "TimingCheckEvent": ("terminal",),
    "Instance": ("name",), "AttributedConnection": ("connection",), "ProductionCall": ("name",),
    "ProductionIf": ("condition", "consequence"), "ProductionRepeat": ("count", "item"),
    "ProductionCase": ("expression",), "ProductionCaseItem": ("item",), "AssertionPort": ("name",),
    "ClockingSignal": ("name",), "BinsExpression": ("expression",), "BinsOf": ("target",),
    "BinaryBinsSelect": ("left", "operator", "right"), "NotBinsSelect": ("operand",),
    "ParenthesizedBinsSelect": ("select",), "MatchesBinsSelect": ("select", "count"),
    "FilteredBinsSelect": ("select", "filter"), "DelayControl": ("value",), "CycleDelay": ("value",),
    "RepeatEventControl": ("count", "event"), "BlockEvent": ("keyword", "name"),
}
"""The properties each kind needs set: those 0.3's validation required, being neither optional, a list nor a flag."""

_LIMITED = {
    "ClockingDeclaration": ("DefaultSkew", "ClockingSignals", "PropertyDeclaration", "SequenceDeclaration",
                            "LetDeclaration", "AttributedItem", "Directive", "Comment"),
    "CovergroupDeclaration": ("CoverageOption", "Coverpoint", "CoverCross", "AttributedItem", "Directive", "Comment"),
    "Coverpoint": ("CoverageBins", "CoverageOption", "AttributedItem", "Directive", "Comment"),
    "CoverCross": ("BinsSelection", "CoverageOption", "FunctionDeclaration", "AttributedItem", "Directive", "Comment"),
}
_ITEMS = ("Item", "Directive", "Comment")
_PLACES: dict[tuple[str, str], tuple[str, ...]] = {
    **{(kind, "items"): _ITEMS for kind in (
        "SourceText", "ModuleDeclaration", "InterfaceDeclaration", "ProgramDeclaration", "CheckerDeclaration",
        "PackageDeclaration", "ClassDeclaration", "GenerateRegion", "GenerateBlock", "SpecifyBlock")},
    **{(kind, "body" if kind == "CoverCross" else "items"): kinds for kind, kinds in _LIMITED.items()},
    ("AttributedItem", "item"): ("Item",), ("GenerateFor", "body"): ("Item",),
    ("GenerateIf", "consequence"): ("Item",), ("GenerateIf", "alternative"): ("Item",),
    ("CaseItem", "body"): ("Statement", "Item"),
}
"""Where 0.3 took fewer kinds than the union `Programs.SystemVerilog.Item` holds, by the kind and its property: what
0.3 named, an `Item` (`Statements.ITEMS`), a `Statement` (`Statements.STATEMENTS`), a `Directive` or a `Comment`, or the
kinds it listed. Invalid syntax, an `Error`, may stand wherever an item or a statement may."""
_CATEGORIES = {"Item": frozenset(kind.lower() for kind in ITEMS),
               "Statement": frozenset(kind.lower() for kind in STATEMENTS)}


def _allowed(names: tuple[str, ...]) -> frozenset[str]:
    return frozenset().union(*(_CATEGORIES.get(name, {name.lower()}) for name in names), {"error"})


_ASSIGNMENTS = {"ContinuousAssign": "assignments", "ForStatement": "initializers"}
"""Where 0.3 took an `AssignmentExpression` alone where the dialect's `Term` holds any expression."""


def _tag(value: Any) -> str | None:
    """The tag of what a property holds, through unions: its term's or its branch's; None where it holds nothing."""
    return None if value is None else _branch(value)[1]


def _listed(held: dict[str, Any], name: str) -> list[Any]:
    """What a list property holds, each element; none where it is not set."""
    return list(held[name].values) if name in held else []


def _placed(kind: str, held: dict[str, Any], where: str) -> list[str]:
    """The problems of what stands where 0.3 took fewer kinds than the union holds: `ModuleDeclaration.items must be an
    Item or a Directive or a Comment, got an IfStatement`, located at what stands there, as 0.3 located it."""
    problems: list[str] = []
    for (owner, name), names in _PLACES.items():
        if owner != kind or name not in held:
            continue
        allowed, expected = _allowed(names), " or ".join(_a(n) for n in names)
        value, at = held[name], f"{where}.{name}" if where else name
        elements = [(f"{at}[{i}]", e) for i, e in enumerate(value.values)] \
            if isinstance(value, Objects.Listed) else [(at, value)]
        problems += [f"{at}: {kind}.{name} must be {expected}, got {_a(_kind(_branch(e)[2]))}"
                     for at, e in elements if _tag(e) not in allowed]
    if kind in _ASSIGNMENTS:
        name = _ASSIGNMENTS[kind]
        for i, element in enumerate(_listed(held, name)):
            term, tag, _ = _branch(element)
            if Terms.is_term(term) and tag not in ("assignmentexpression", "error", "missing"):
                problems.append(f"{where}.{name}[{i}]: {kind}.{name} must be an AssignmentExpression, got {_a(tag)}")
    return problems


def _unit_problems(kind: str, held: dict[str, Any]) -> list[str]:
    """An `extern` design unit is a header alone, and `.*` is a header's only port."""
    ports = [_tag(port) for port in _listed(held, "ports")]
    if held.get("extern") is True and ("items" in held and held["items"].values or held.get("labeled") is True):
        return [f"an extern {kind} has no items"]
    if "wildcardport" in ports and len(ports) > 1:
        return [f"a {kind}'s .* is its only port"]
    return []


def _method_problems(kind: str, held: dict[str, Any]) -> list[str]:
    """A `pure` method is `virtual`, and a prototype (`extern` or `pure`) has no body."""
    if held.get("pure") is True and held.get("virtual") is not True:
        return [f"a pure {kind} is virtual"]
    if (held.get("extern") is True or held.get("pure") is True) and (_listed(held, "body")
                                                                      or held.get("labeled") is True):
        return [f"an extern or pure {kind} has no body"]
    return []


_UDP_LEVELS = {"0", "1", "x", "X", "?", "b", "B"}
_UDP_INPUTS = _UDP_LEVELS | {"r", "R", "f", "F", "p", "P", "n", "N", "*"}


def _own(kind: str, held: dict[str, Any]) -> list[str]:
    """A kind's own rules, 0.3's `check()` methods, each giving its first problem, as 0.3's did."""
    get = held.get
    if kind in ("ModuleDeclaration", "InterfaceDeclaration", "ProgramDeclaration"):
        return _unit_problems(kind, held)
    if kind in ("FunctionDeclaration", "TaskDeclaration"):
        if kind == "TaskDeclaration" and get("forkjoin") is True and get("extern") is not True:
            return ["a forkjoin TaskDeclaration is extern"]
        return _method_problems(kind, held)
    if kind == "ConfigRule":
        if (get("keyword") == "instance") != bool(_listed(held, "path")) or (get("keyword") == "cell") != (
                "cell" in held):
            return ["a ConfigRule has a path for an instance, a cell for a cell, and neither for the default"]
        if get("keyword") == "default" and _tag(get("clause")) == "configuse":
            return ["a default ConfigRule has a liblist"]
    if kind == "ConfigUse":
        if "cell" not in held and not _listed(held, "parameters"):
            return ["a ConfigUse has a cell or parameters"]
        if get("config") is True and "cell" not in held:
            return ["a ConfigUse of a configuration has its cell"]
    if kind == "PortReference" and (("operator" in held) != ("right" in held) or "left" not in held
                                    and "operator" in held):
        return ["a PortReference's select has a left, and an operator and a right, or neither"]
    if kind == "NetDeclaration":
        if _tag(get("strength")) == "chargestrength" and get("net_type") != "trireg":
            return ["a NetDeclaration with a charge strength is a trireg"]
        if "net_type" not in held and (_tag(get("type")) != "namedtype" or "strength" in held or "expansion" in held):
            return ["a NetDeclaration without a net type has a user-defined one, a NamedType, alone"]
    if kind == "DriveStrength" and isinstance(get("first"), str) and isinstance(get("second"), str):
        if {held["first"][-1:], held["second"][-1:]} != {"0", "1"}:
            return ["a DriveStrength has a strength of 0 and one of 1"]
        if held["first"].startswith("highz") and held["second"].startswith("highz"):
            return ["a DriveStrength is not highz for both"]
    if kind == "DpiImport" and get("property") == "pure" and _tag(get("prototype")) == "taskdeclaration":
        return ["a pure DpiImport is a function"]
    if kind == "ExportDeclaration" and (get("all") is True) == bool(_listed(held, "items")):
        return ["an ExportDeclaration exports all or items"]
    if kind == "NetAlias" and len(_listed(held, "nets")) < 2:
        return ["a NetAlias has two nets or more"]
    if kind == "TimeUnitsDeclaration" and "precision" in held and get("keyword") == "timeprecision":
        return ["a timeprecision TimeUnitsDeclaration has no precision"]
    if kind == "ModportPort" and "value" in held and get("explicit") is not True:
        return ["a ModportPort with a value is explicit"]
    if kind == "ModportSubroutine" and ("name" in held) == ("prototype" in held):
        return ["a ModportSubroutine has a name or a prototype"]
    if kind == "TfPort" and (get("const") is True or get("static") is True) and get("direction") != "ref":
        return ["a const or static TfPort is a ref"]
    if kind == "ClassDeclaration":
        if get("interface") is True and (get("virtual") is True or "base" in held or _listed(held, "arguments")):
            return ["an interface ClassDeclaration has no virtual, base or arguments"]
        if _listed(held, "arguments") and "base" not in held:
            return ["a ClassDeclaration with arguments has a base"]
        if get("defaulted") is True and ("base" not in held or _listed(held, "arguments")):
            return ["a ClassDeclaration with default arguments has a base and no others"]
    if kind == "GateInstantiation":
        if ("keyword" in held) == ("primitive" in held):
            return ["a GateInstantiation is a gate's or a primitive's"]
        if _tag(get("strength")) == "pullstrength" and get("keyword") not in ("pullup", "pulldown"):
            return ["a GateInstantiation with a pull strength is a pullup or a pulldown"]
    if kind == "GateInstance" and _listed(held, "dimensions") and "name" not in held:
        return ["a GateInstance with dimensions has a name"]
    if kind == "UdpDeclaration":
        ports = [_tag(port) for port in _listed(held, "ports")]
        wildcard = "wildcardport" in ports
        if get("extern") is True and (_listed(held, "declarations") or "initial" in held or _listed(held, "entries")
                                      or get("labeled") is True or wildcard):
            return ["an extern UdpDeclaration is a header alone, with its ports"]
        if wildcard and len(ports) > 1:
            return ["a UdpDeclaration's .* is its only port"]
    if kind == "UdpPort":
        if get("direction") == "input" and (get("reg") is True or "value" in held):
            return ["an input UdpPort has no reg and no value"]
        if "direction" not in held and get("reg") is not True:
            return ["a UdpPort without a direction is a reg"]
        if "value" in held and (get("reg") is not True or len(_listed(held, "names")) != 1):
            return ["a UdpPort with a value is one output reg"]
    if kind == "UdpEntry" and isinstance(get("inputs"), str) and isinstance(get("output"), str):
        if not all(f in _UDP_INPUTS or len(f) == 4 and f[0] + f[3] == "()" and set(f[1:3]) <= _UDP_LEVELS
                   for f in held["inputs"].split(" ")):
            return ["a UdpEntry's inputs are levels and edges"]
        if "current" in held and held["current"] not in _UDP_LEVELS:
            return ["a UdpEntry's current state is a level"]
        if held["output"] not in ("0", "1", "x", "X") and (held["output"] != "-" or "current" not in held):
            return ["a UdpEntry's output is 0, 1 or x, or - with a current state"]
    if kind == "PathDeclaration":
        if get("ifnone") is True and "condition" in held:
            return ["an ifnone PathDeclaration has no condition"]
        if ("data" in held) != ("data_polarity" in held):
            return ["a PathDeclaration's data has a polarity, and a polarity data"]
        if get("operator") == "=>" and (len(_listed(held, "inputs")) != 1 or len(_listed(held, "outputs")) != 1):
            return ["a parallel PathDeclaration has one input and one output"]
    if kind == "TimingCheckEvent" and "descriptors" in held and get("edge") != "edge":
        return ["a TimingCheckEvent's descriptors are an edge's"]
    if kind == "CaseStatement":
        items = [_branch(item) for item in _listed(held, "items")]
        patterns = [tag == "patterncaseitem" for _, tag, _ in items]
        if get("inside") is True and get("matches") is True:
            return ["a CaseStatement is inside or matches, not both"]
        if get("matches") is not True and any(patterns):
            return ["a CaseStatement with PatternCaseItems matches"]
        if get("matches") is True and not all(p or not _listed(Objects.properties(record), "expressions")
                                              for p, (_, _, record) in zip(patterns, items)):
            return ["a matching CaseStatement has PatternCaseItems and a default"]
    if kind == "EventTrigger" and "timing" in held and get("nonblocking") is not True:
        return ["an EventTrigger with a timing is nonblocking"]
    if kind == "ProductionRule":
        if "bias" in held and get("rand_join") is not True:
            return ["a ProductionRule with a bias is a rand join"]
        if "code" in held and "weight" not in held:
            return ["a ProductionRule's code follows its weight"]
    if kind == "CovergroupDeclaration":
        if "clock" in held and "sample" in held:
            return ["a CovergroupDeclaration has a clock or a sample, not both"]
        if get("extends") is True and _listed(held, "ports"):
            return ["an extends CovergroupDeclaration has no ports"]
    if kind == "Coverpoint" and "type" in held and "label" not in held:
        return ["a Coverpoint with a type has a label"]
    if kind == "CoverageBins" and "size" in held and get("array") is not True:
        return ["a CoverageBins with a size is an array"]
    if kind == "TransitionStep" and ("operator" in held) != ("count" in held):
        return ["a TransitionStep has both an operator and a count, or neither"]
    if kind == "DelayControl" and "turnoff" in held and "fall" not in held:
        return ["a DelayControl with a turnoff has a fall"]
    return []


_DANGLING = {"IfStatement": "consequence", "ForStatement": "body", "WhileStatement": "body", "RepeatStatement": "body",
             "ForeverStatement": "body", "ForeachStatement": "body", "TimedStatement": "body", "WaitStatement": "body",
             "LabeledStatement": "statement", "AttributedStatement": "statement"}
"""The statements that end with a statement of their own, by the property that holds it, as C's `Check` has them: an
`if`'s, its consequence (or its alternative, where it has one)."""


def _dangles(statement: Any) -> bool:
    """Whether a statement ends with an `if` without `else`, which would take an `else` written after it."""
    while statement is not None:
        _, _, record = _branch(statement)
        kind, held = _kind(record), Objects.properties(record)
        if kind not in _DANGLING:
            return False
        if kind == "IfStatement" and "alternative" not in held:
            return True
        statement = held.get("alternative" if kind == "IfStatement" else _DANGLING[kind])
    return False


def _rules(kind: str, held: dict[str, Any], where: str) -> list[str]:
    """An item's, a statement's or a part's own problems, given its kind, its properties that are set and its place:
    what it needs, its words, where it holds fewer kinds than its union, its own rules, and the dangling `else`."""
    needs = [name for name in _NEEDS.get(kind, ()) if name not in held
             and not (kind == "DelayControl" and held.get("step") is True)]  # `#1step` has no value
    problems = [f"{where}: {_a(kind)} needs {_a(name)}" for name in needs]
    problems += [f"{where}: {kind}.{name} cannot be {held[name]!r}" for name, words in CHOICES.get(kind, {}).items()
                 if name in held and held[name] not in words]
    problems += _placed(kind, held, where)
    problems += [f"{where}: {problem}" for problem in _own(kind, held)]
    if kind == "IfStatement" and "alternative" in held and _dangles(held.get("consequence")):
        problems.append(f"{where}: an if without else ends the consequence, and would take the else")
    return problems


def _validated(term: Any) -> list[str]:
    """A term's problems, as the dialect whose union holds it validates it."""
    return _DIALECTS[term.as_schema().name].validate(term, _bound(term))


def _term_problems(value: Any, tag: str, record: Any) -> list[str]:
    """The problems of the outermost term or helper of the family that an item, a statement or a part holds: a term's,
    as its dialect validates it; a helper's, or a kind's record held alone, its dialect's checks of it, and its terms'
    as their dialect validates them."""
    if Terms.is_term(value):
        return _validated(value)
    own = _FAMILY[record.as_schema().name.split(".")[2]].problems(Terms.node(tag, record))
    return own + [problem for term in _terms(record, _HOLDERS) for problem in _validated(term)]


def _validate(unit: Any) -> list[str]:
    problems = _placed("SourceText", Objects.properties(unit), "")
    for where, root, value, tag, record in _records(unit):
        if root is None:
            kind, held = _kind(record), Objects.properties(record)
            if kind == "Error":
                problems += [f"{where}: {p}" for p in Terms.invalid_problems("error", held)]
            problems += _rules(kind, held, where)
        elif root == where:
            problems += [f"{where}: {p}" for p in _term_problems(value, tag, record)]
    return _unique(problems)


def validate(store: Any, path: str) -> list[str]:
    """The problems of the source text at `path` as a tree, in source order, each once and located by its place: its
    kinds' own rules, and its terms' problems as their dialects validate them. Raises LookupError where the workspace
    holds no file at `path`."""
    return _read(store, path, validate_file)


def validate_file(unit: Any) -> list[str]:
    """`validate` of a source text's visitor, read within the caller's transaction."""
    return _validate(unit)
