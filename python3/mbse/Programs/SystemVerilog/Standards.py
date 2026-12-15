"""Standards: the editions of Verilog and SystemVerilog the language `Programs.SystemVerilog` covers, as data, the kinds
each has, and the grammar clauses each allows.

As the user decided for the port ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../../../docs/proposals/port/README.md#stage-5-systemverilog),
stage 5, "2(a)(ii)"), the language covers mbse-expressions' eight editions: IEEE Std 1364-1995, 2001 and 2005
(Verilog-1995 to Verilog-2005) and IEEE Std 1800-2005, 2009, 2012, 2017 and 2023 (SystemVerilog-2005 to
SystemVerilog-2023), and records them as mbse-expressions records its dialects' (mbse-basis
[CAP-268: standards as tagged data](mbse:mbse-basis/docs/capabilities/CAP-268.md#decided)), as C's `Standards` does:

- `install` extends `Programs.SystemVerilog.Language` with the adjacencies `standards`, through
  `Expressions.Framework.Covers`, and `grammar_clauses`, through `Expressions.Framework.Specifies`, and adds it to the
  framework's union of dialects, `Expressions.Framework.Dialect`, as the branch `programs_systemverilog`. Run after
  `Programs.SystemVerilog`'s install, in a transaction of its own; run again, it writes nothing.
- `define` writes the singleton `Programs.SystemVerilog` covering the eight editions, each by its designation (`IEEE
  Std 1800-2023`), an `Expressions.Framework.Standard` with its body (`org.ieee`), its number (`1364` or `1800`), its
  revision's year and its common name (`SystemVerilog-2023`), as mbse-expressions' six SystemVerilog dialects write
  theirs, and holding the kinds and parts it has (`Expressions.Framework.HasStandard`), by membership: each in every
  edition but those `ONLY` lists, in its editions alone, each family's oldest entries flagged `before` and its newest
  `after` (`Framework.Standards.editions_spec`, over the two families, IEEE 1364's and IEEE 1800's). And it writes the
  language's grammar clauses by name (`GRAMMAR_CLAUSES`), each allowed or forbidden by each edition. Run after
  `install`, in a transaction of its own; run again, it writes nothing. Its frame binds the language (`dialect`), each
  edition by its common name spelled as an identifier (`SystemVerilog_2023`) and each grammar clause by its index
  (`grammar_clause_0`).
- `prepare(store)` runs, each in a transaction of its own, the installs mbse-expressions' `SystemVerilog` defines its
  domains with (`IEEE 754`), mbse-expressions' `define`s for its six dialects, then `install` and `define`; it gives the
  store back. `Check` reads them.

A kind's availability is read as mbse-expressions' are (`Expressions.Framework.Standards`): a kind is available in an
edition where some dialect's standard of that designation lists it. What an edition changes within a kind is a grammar
clause, an alternative within a production of the grammar, which an edition allows or forbids.

Decided by the agent, each *(agent)*:

- **The editions' kinds and grammar clauses are 0.3's**, from `Verilog/Syntax.py`: each kind's and part's `SINCE`, as
  membership (`SINCE`, below, the first edition that has it: Verilog's from that one on and every SystemVerilog's, or
  SystemVerilog's from that one on), and each `FEATURES` entry, as a grammar clause of the same name, `<kind>.<property>`
  for a property set and `<kind>.<property> '<word>'` for a word, allowed by the editions from the first that has it.
  0.3's two features of code, a `for` loop's declarations or several initializers and `disable fork`, are grammar
  clauses too: `ForStatement.initializers holding a variabledeclaration`, `ForStatement with several initializers` and
  `DisableStatement without a target`.
- **Parts are tagged as kinds are**, as their `SINCE` says: a wildcard connection, a cycle delay, a block event control,
  a bins selection's selects and the like each have their editions, unlike C's parts, which every edition has.
- **The language owns its own standards and its own grammar clauses**, and **schema extension, here, for now**, as C's
  `Standards` decided.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from mbse.Expressions.Framework import Standards as FS
from mbse.Expressions.IEEE754 import Expressions as IEEE754
from mbse.Expressions.SystemVerilog.Assertions import Expressions as SVAssertions
from mbse.Expressions.SystemVerilog.Constraints import Expressions as SVConstraints
from mbse.Expressions.SystemVerilog.Expressions import Domains as SVDomains, Expressions as SVExpressions
from mbse.Expressions.SystemVerilog.Patterns import Expressions as SVPatterns
from mbse.Expressions.SystemVerilog.Preprocessor import Expressions as SVPreprocessor
from mbse.Expressions.SystemVerilog.Types import Expressions as SVTypes

from .Statements import KINDS, LANGUAGE, PARTS

__all__ = ["install", "define", "prepare", "EDITIONS", "SINCE", "ONLY", "FEATURES", "DIALECTS", "GRAMMAR_CLAUSES"]

SYMBOLS: tuple[str, ...] = SVDomains.SYMBOLS
"""The editions, oldest first, each by its common name spelled as an identifier, as mbse-expressions' family binds
them."""

EDITIONS = {symbol: (f"IEEE Std {1364 if symbol.startswith('Verilog') else 1800}-{symbol[-4:]}",
                     symbol.replace("_", "-"), 1364 if symbol.startswith("Verilog") else 1800, int(symbol[-4:]))
            for symbol in SYMBOLS}
"""The editions the language covers, by frame symbol, in order: each its designation, its common name, its standard's
number and its revision's year."""

VERILOG, SYSTEMVERILOG = SYMBOLS[:3], SYMBOLS[3:]
"""The two families of editions, IEEE 1364's and IEEE 1800's."""

DIALECTS = (LANGUAGE, "Expressions.SystemVerilog.Expressions", "Expressions.SystemVerilog.Types",
            "Expressions.SystemVerilog.Patterns", "Expressions.SystemVerilog.Assertions",
            "Expressions.SystemVerilog.Constraints", "Expressions.SystemVerilog.Preprocessor")
"""The singletons whose standards say which kinds and grammar clauses a source text may hold: the language's own, for
its items and statements, then mbse-expressions' dialects, for the terms they hold."""


def _from(first: str) -> tuple[str, ...]:
    """The editions from `first` on: of Verilog's, every SystemVerilog's after them."""
    return SYMBOLS[SYMBOLS.index(first):] if first in VERILOG else SYSTEMVERILOG[SYSTEMVERILOG.index(first):]


V2001, V2005, SV2005, SV2009, SV2012, SV2023 = (
    "Verilog_2001", "Verilog_2005", "SystemVerilog_2005", "SystemVerilog_2009", "SystemVerilog_2012",
    "SystemVerilog_2023")

SINCE: dict[str, str] = {
    **dict.fromkeys(("AttributedItem", "AttributedStatement", "AttributedPort", "ConfigDeclaration", "ConfigRule",
                     "ConfigLiblist", "ConfigUse", "AnsiPort", "GenvarDeclaration", "TfPort", "GenerateRegion",
                     "GenerateFor", "GenerateIf", "GenerateCase", "GenerateBlock", "PulseStyleDeclaration",
                     "AttributedConnection"), V2001),
    **dict.fromkeys(("InterfaceDeclaration", "ProgramDeclaration", "PackageDeclaration", "InterfacePort", "WildcardPort",
                     "ExplicitAnsiPort", "InterfacePortDeclaration", "TypeParameterDeclaration",
                     "ForwardTypedefDeclaration", "TypedefDeclaration", "EmptyItem", "DpiImport", "DpiExport",
                     "BindDirective", "ImportDeclaration", "NetAlias", "TimeUnitsDeclaration", "ModportDeclaration",
                     "FinalConstruct", "ClassDeclaration", "ConstraintDeclaration", "ConstraintPrototype",
                     "WildcardConnection", "PatternCaseItem", "DoWhileStatement", "ForeachStatement", "BreakStatement",
                     "ContinueStatement", "ReturnStatement", "WaitForkStatement", "WaitOrderStatement",
                     "RandCaseStatement", "RandCaseItem", "RandSequenceStatement", "Production", "ProductionRule",
                     "ProductionCall", "ProductionCode", "ProductionIf", "ProductionRepeat", "ProductionCase",
                     "ProductionCaseItem", "LabeledStatement", "ImmediateAssertion", "ConcurrentAssertion",
                     "ExpectStatement", "AssertionItem", "PropertyDeclaration", "SequenceDeclaration", "AssertionPort",
                     "ClockingDeclaration", "DefaultSkew", "ClockingSignals", "ClockingSignal", "ClockingSkew",
                     "DefaultClocking", "CovergroupDeclaration", "CoverageOption", "Coverpoint", "CoverageBins",
                     "BinsValues", "BinsTransitions", "TransitionSequence", "TransitionStep", "BinsDefault",
                     "CoverCross", "BinsSelection", "BinsOf", "BinaryBinsSelect", "NotBinsSelect",
                     "ParenthesizedBinsSelect", "CycleDelay", "BlockEventControl", "BlockEvent"), SV2005),
    **dict.fromkeys(("CheckerDeclaration", "ElaborationTask", "ExportDeclaration", "CheckerStatement", "LetDeclaration",
                     "DefaultDisable", "SampleFunction"), SV2009),
    **dict.fromkeys(("NetTypeDeclaration", "BinsExpression", "MatchesBinsSelect", "FilteredBinsSelect"), SV2012),
}
"""The kinds and parts that are not in every edition, each with the first edition that has it, as 0.3's `SINCE` has it:
`verilog(year)` that year's Verilog, `sv(year)` that year's SystemVerilog."""

ONLY: dict[str, tuple[str, ...]] = {kind: _from(first) for kind, first in SINCE.items()}
"""The kinds and parts that are not in every edition, each with the editions that have it: membership."""

_ASSIGNMENTS = ("+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>=", "<<<=", ">>>=")
_METHOD = {"lifetime": {True: V2001}, "labeled": {True: SV2005}, "extern": {True: SV2005}, "pure": {True: SV2005},
           "virtual": {True: SV2005}, "visibility": {True: SV2005}, "static": {True: SV2005},
           "specifier": {True: SV2023}, "final": {True: SV2023}}

FEATURES: dict[str, dict[str, dict[Any, str]]] = {
    "ModuleDeclaration": {"lifetime": {True: V2001}, "imports": {True: SV2009}, "labeled": {True: SV2005},
                          "extern": {True: SV2005}},
    "InterfaceDeclaration": {"imports": {True: SV2009}},
    "ProgramDeclaration": {"imports": {True: SV2009}},
    "ConfigDeclaration": {"localparams": {True: SV2009}},
    "ConfigUse": {"parameters": {True: SV2009}},
    "AnsiPort": {"var": {True: SV2005}, "value": {True: SV2005}, "direction": {"ref": SV2005}},
    "PortDeclaration": {"var": {True: SV2005}, "direction": {"ref": SV2005}},
    "ParameterDeclaration": {"keyword": {"localparam": V2001}},
    "TypeParameterDeclaration": {"restriction": {True: SV2023}},
    "NetDeclaration": {"net_type": {"uwire": V2005, "interconnect": SV2012}},
    "VariableDeclaration": {"const": {True: SV2005}, "var": {True: SV2005}, "lifetime": {True: SV2005},
                            "visibility": {True: SV2005}, "random": {True: SV2005}},
    "ForwardTypedefDeclaration": {"keyword": {"interface class": SV2012}},
    "DpiImport": {"spec": {"DPI-C": SV2009}},
    "DpiExport": {"spec": {"DPI-C": SV2009}},
    "TimeUnitsDeclaration": {"precision": {True: SV2009}},
    "AlwaysConstruct": {"keyword": dict.fromkeys(("always_comb", "always_ff", "always_latch"), SV2005)},
    "FunctionDeclaration": _METHOD,
    "TaskDeclaration": {**_METHOD, "forkjoin": {True: SV2005}},
    "TfPort": {"var": {True: SV2005}, "value": {True: SV2005}, "direction": {"ref": SV2005},
               "const": {True: SV2005}, "static": {True: SV2023}},
    "ClassDeclaration": {"interface": {True: SV2012}, "interfaces": {True: SV2012}, "final": {True: SV2023},
                         "defaulted": {True: SV2023}},
    "ConstraintDeclaration": {"specifier": {True: SV2023}, "final": {True: SV2023}},
    "ConstraintPrototype": {"qualifier": {"pure": SV2012}, "specifier": {True: SV2023}, "final": {True: SV2023}},
    "GenerateFor": {"genvar": {True: V2005}},
    "GenerateBlock": {"labeled": {True: SV2005}},
    "UdpDeclaration": {"labeled": {True: SV2005}, "extern": {True: SV2005}},
    "AssignmentStatement": {"operator": dict.fromkeys(_ASSIGNMENTS, SV2005)},
    "SeqBlock": {"labeled": {True: SV2005}},
    "ParBlock": {"join": {"join_any": SV2005, "join_none": SV2005}, "labeled": {True: SV2005}},
    "IfStatement": {"qualifier": {"unique": SV2005, "priority": SV2005, "unique0": SV2009}},
    "CaseStatement": {"qualifier": {"unique": SV2005, "priority": SV2005, "unique0": SV2009},
                      "inside": {True: SV2005}, "matches": {True: SV2005}},
    "EventTrigger": {"nonblocking": {True: SV2005}},
    "ImmediateAssertion": {"deferral": {"#0": SV2009, "final": SV2012}},
    "ConcurrentAssertion": {"keyword": {"restrict": SV2009}},
    "AssertionPort": {"local": {True: SV2009}},
    "ClockingDeclaration": {"scope": {"global": SV2009}},
    "CovergroupDeclaration": {"extends": {True: SV2023}},
    "Coverpoint": {"type": {True: SV2012}},
    "BinsValues": {"filter": {True: SV2012}},
}
"""0.3's features: by kind and property, a word (or `True`, the property set) and the first edition that has it."""

FLAGS = frozenset(("labeled", "extern", "pure", "virtual", "static", "final", "var", "const", "forkjoin", "interface",
                   "defaulted", "genvar", "inside", "matches", "nonblocking", "local", "extends"))
"""The properties among `FEATURES` that are flags, set where true: their grammar clause is the value `True`."""


def _clause(kind: str, prop: str, word: Any, first: str) -> FS.GrammarClause:
    if word is not True:
        return FS.values(f"{kind}.{prop} {word!r}", kind, prop, (word,), _from(first))
    if prop in FLAGS:
        return FS.values(f"{kind}.{prop}", kind, prop, (True,), _from(first))
    return FS.present(f"{kind}.{prop}", kind, prop, _from(first))


GRAMMAR_CLAUSES = (
    *(_clause(kind, prop, word, first) for kind, features in FEATURES.items() for prop, words in features.items()
      for word, first in words.items()),
    FS.kinds_of("ForStatement.initializers holding a variabledeclaration", "ForStatement", "initializers",
                ("variabledeclaration",), (), SYSTEMVERILOG),
    FS.at_least(2, FS.present("ForStatement with several initializers", "ForStatement", "initializers",
                              SYSTEMVERILOG)),
    FS.absent("DisableStatement without a target", "DisableStatement", "target", SYSTEMVERILOG),
)
"""The language's grammar clauses, each with the editions that allow it, by their frame symbols, every other
forbidding it, named as `Check` names the language feature."""


def install(txn: Any) -> Any:
    """`Programs.SystemVerilog.Language` given the adjacencies `standards` (`Expressions.Framework.Covers`) and
    `grammar_clauses` (`Expressions.Framework.Specifies`), and made a branch of `Expressions.Framework.Dialect`, by schema
    extension: run after `Programs.SystemVerilog`'s install, in a transaction of its own; run again, it writes
    nothing."""
    S, Framework = txn.Schemas, txn.Expressions.Framework
    return txn.uid("mbse.Programs.SystemVerilog.Standards/1").mutations([lambda mu: mu.upsert(lambda u: u.exists([
        lambda p: p
        .symbols({"Language": S.OfObject, "Dialects": S.OfUnion})
        .spec([
            lambda _: _.Language.name(f"{LANGUAGE}.Language").adjacencies({
                "standards": lambda a: a.relation([Framework.Covers]).me("dialect"),
                "grammar_clauses": lambda a: a.relation([Framework.Specifies]).me("dialect")}),
            lambda _: _.Dialects.name("Expressions.Framework.Dialect").branches([
                lambda t: t.name("programs_systemverilog").schema([_.Language])]),
        ])]))])


def define(txn: Any) -> Any:
    """The editions the singleton `Programs.SystemVerilog` covers, by designation (`standards`), each with its formal
    reference's parts, its common name and the kinds and parts it has (`ONLY`), and its grammar clauses by name
    (`grammar_clauses`), each allowed or forbidden by each edition (`GRAMMAR_CLAUSES`). Run after `install`, in a
    transaction of its own; run again, it writes nothing."""
    Language, Standard = txn.Programs.SystemVerilog.Language, txn.Expressions.Framework.Standard
    every = {kind: getattr(txn.Programs.SystemVerilog, kind).as_schema() for kind in KINDS + PARTS}
    editions = [list(VERILOG), list(SYSTEMVERILOG)]
    tagged = {**every, **{kind.lower(): schema for kind, schema in every.items()}}  # a held kind by its branch's tag
    clauses, specs = FS.grammar_clauses_spec(txn, "dialect", GRAMMAR_CLAUSES, tagged, editions)

    def edition(symbol: str) -> Callable[[Any], Any]:
        _designation, name, number, year = EDITIONS[symbol]
        return lambda _: getattr(_, symbol).bodies(["org.ieee"]).number(str(number)).revision(
            lambda r: r.year(year)).names([name])

    kinds = {symbol: [schema for kind, schema in every.items() if symbol in ONLY.get(kind, SYMBOLS)]
             for symbol in SYMBOLS}

    return txn.uid("mbse.Programs.SystemVerilog.define/1").mutations([lambda mu: mu.upsert(lambda u: u.exists([
        lambda p: p
        .symbols({"dialect": Language, **{symbol: Standard for symbol in SYMBOLS}, **clauses})
        .spec([
            lambda _: _.dialect.standards({designation: lambda e, symbol=symbol: e.standard(getattr(_, symbol))
                                           for symbol, (designation, *_rest) in EDITIONS.items()}),
            *(edition(symbol) for symbol in SYMBOLS),
            # the kinds each edition has, each entry flagged by what is true beyond it
            *FS.editions_spec(editions, kinds),
            *specs,
        ])]))])


def prepare(store: Any) -> Any:
    """`store`, holding `SystemVerilog.INSTALLS`, given the data `Check` reads: the install of `IEEE 754`,
    mbse-expressions' `define`s for its six SystemVerilog dialects, then `install` and `define`, each in a transaction
    of its own. Run again, it writes nothing."""
    for each in (IEEE754.install, SVExpressions.define, SVTypes.define, SVPatterns.define, SVAssertions.define,
                 SVConstraints.define, SVPreprocessor.define, install, define):
        store.transaction(each)
    return store
