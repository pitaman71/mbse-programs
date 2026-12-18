/**
 * Standards: the editions of Verilog and SystemVerilog the language `Programs.SystemVerilog` covers, as data, the kinds
 * each has, and the grammar clauses each allows.
 *
 * As the user decided for the port ([Porting to the stabilized mbse-schemas and
 * mbse-expressions](../../../docs/proposals/port/README.md#stage-5-systemverilog), stage 5, "2(a)(ii)"), the language
 * covers mbse-expressions' eight editions: IEEE Std 1364-1995, 2001 and 2005 (Verilog-1995 to Verilog-2005) and IEEE
 * Std 1800-2005, 2009, 2012, 2017 and 2023 (SystemVerilog-2005 to SystemVerilog-2023), and records them as
 * mbse-expressions records its dialects' (mbse-basis [CAP-268: standards as tagged
 * data](mbse:mbse-basis/docs/capabilities/CAP-268.md#decided)), as C's `Standards` does:
 *
 * - `install` extends `Programs.SystemVerilog.Language` with the adjacencies `standards`, through
 *   `Expressions.Framework.Covers`, and `grammar_clauses`, through `Expressions.Framework.Specifies`, and adds it to
 *   the framework's union of dialects, `Expressions.Framework.Dialect`, as the branch `programs_systemverilog`. Run
 *   after `Programs.SystemVerilog`'s install, in a transaction of its own; run again, it writes nothing.
 * - `define` writes the singleton `Programs.SystemVerilog` covering the eight editions, each by its designation (`IEEE
 *   Std 1800-2023`), an `Expressions.Framework.Standard` with its body (`org.ieee`), its number (`1364` or `1800`), its
 *   revision's year and its common name (`SystemVerilog-2023`), as mbse-expressions' six SystemVerilog dialects write
 *   theirs, and holding the kinds and parts it has (`Expressions.Framework.HasStandard`), by membership: each in every
 *   edition but those `ONLY` lists, in its editions alone, each family's oldest entries flagged `before` and its newest
 *   `after` (`Framework.Standards.editionsSpec`, over the two families, IEEE 1364's and IEEE 1800's). And it writes the
 *   language's grammar clauses by name (`GRAMMAR_CLAUSES`), each allowed or forbidden by each edition. Run after
 *   `install`, in a transaction of its own; run again, it writes nothing. Its frame binds the language (`dialect`),
 *   each edition by its common name spelled as an identifier (`SystemVerilog_2023`) and each grammar clause by its
 *   index (`grammar_clause_0`).
 * - `prepare(store)` runs, each in a transaction of its own, the installs mbse-expressions' `SystemVerilog` defines its
 *   domains with (`IEEE 754`), mbse-expressions' `define`s for its six dialects, then `install` and `define`; it gives
 *   the store back. `Check` reads them.
 *
 * A kind's availability is read as mbse-expressions' are (`Expressions.Framework.Standards`): a kind is available in an
 * edition where some dialect's standard of that designation lists it. What an edition changes within a kind is a
 * grammar clause, an alternative within a production of the grammar, which an edition allows or forbids.
 *
 * Decided by the agent, each *(agent)*:
 *
 * - **The editions' kinds and grammar clauses are 0.3's**, from `Verilog/Syntax.py`: each kind's and part's `SINCE`, as
 *   membership (`SINCE`, below, the first edition that has it: Verilog's from that one on and every SystemVerilog's, or
 *   SystemVerilog's from that one on), and each `FEATURES` entry, as a grammar clause of the same name,
 *   `<kind>.<property>` for a property set and `<kind>.<property> '<word>'` for a word, allowed by the editions from
 *   the first that has it. 0.3's two features of code, a `for` loop's declarations or several initializers and `disable
 *   fork`, are grammar clauses too: `ForStatement.initializers holding a variabledeclaration`, `ForStatement with
 *   several initializers` and `DisableStatement without a target`.
 * - **Parts are tagged as kinds are**, as their `SINCE` says: a wildcard connection, a cycle delay, a block event
 *   control, a bins selection's selects and the like each have their editions, unlike C's parts, which every edition
 *   has.
 * - **The language owns its own standards and its own grammar clauses**, and **schema extension, here, for now**, as
 *   C's `Standards` decided.
 */

import { Standards as FS } from "@mbse/expressions/Framework";
import * as IEEE754 from "@mbse/expressions/IEEE754/Expressions";
import * as SVAssertions from "@mbse/expressions/SystemVerilog/Assertions";
import * as SVConstraints from "@mbse/expressions/SystemVerilog/Constraints";
import * as SVExpressions from "@mbse/expressions/SystemVerilog/Expressions";
import * as SVPatterns from "@mbse/expressions/SystemVerilog/Patterns";
import * as SVPreprocessor from "@mbse/expressions/SystemVerilog/Preprocessor";
import * as SVTypes from "@mbse/expressions/SystemVerilog/Types";

import { KINDS, LANGUAGE, PARTS } from "./Statements.js";

/** The editions, oldest first, each by its common name spelled as an identifier, as mbse-expressions' family binds
 * them. */
export const SYMBOLS: readonly string[] = SVExpressions.Domains.SYMBOLS;

const _verilog = (symbol: string): boolean => symbol.startsWith("Verilog");

/** The editions the language covers, by frame symbol, in order: each its designation, its common name, its standard's
 * number and its revision's year. */
export const EDITIONS: ReadonlyMap<string, readonly [string, string, number, bigint]> = new Map(SYMBOLS.map((symbol) =>
  [symbol, [`IEEE Std ${_verilog(symbol) ? 1364 : 1800}-${symbol.slice(-4)}`, symbol.replace("_", "-"),
    _verilog(symbol) ? 1364 : 1800, BigInt(symbol.slice(-4))] as const]));

/** The two families of editions, IEEE 1364's and IEEE 1800's. */
export const VERILOG: readonly string[] = SYMBOLS.slice(0, 3);
export const SYSTEMVERILOG: readonly string[] = SYMBOLS.slice(3);

/** The singletons whose standards say which kinds and grammar clauses a source text may hold: the language's own, for
 * its items and statements, then mbse-expressions' dialects, for the terms they hold. */
export const DIALECTS: readonly string[] = [LANGUAGE, "Expressions.SystemVerilog.Expressions",
  "Expressions.SystemVerilog.Types", "Expressions.SystemVerilog.Patterns", "Expressions.SystemVerilog.Assertions",
  "Expressions.SystemVerilog.Constraints", "Expressions.SystemVerilog.Preprocessor"];

/** The editions from `first` on: of Verilog's, every SystemVerilog's after them. */
function _from(first: string): readonly string[] {
  return VERILOG.includes(first) ? SYMBOLS.slice(SYMBOLS.indexOf(first))
    : SYSTEMVERILOG.slice(SYSTEMVERILOG.indexOf(first));
}

const [V2001, V2005, SV2005, SV2009, SV2012, SV2023] = ["Verilog_2001", "Verilog_2005", "SystemVerilog_2005",
  "SystemVerilog_2009", "SystemVerilog_2012", "SystemVerilog_2023"] as const;

const _since = (kinds: readonly string[], first: string): [string, string][] => kinds.map((kind) => [kind, first]);

/** The kinds and parts that are not in every edition, each with the first edition that has it, as 0.3's `SINCE` has
 * it: `verilog(year)` that year's Verilog, `sv(year)` that year's SystemVerilog. */
export const SINCE: ReadonlyMap<string, string> = new Map([
  ..._since(["AttributedItem", "AttributedStatement", "AttributedPort", "ConfigDeclaration", "ConfigRule",
    "ConfigLiblist", "ConfigUse", "AnsiPort", "GenvarDeclaration", "TfPort", "GenerateRegion", "GenerateFor",
    "GenerateIf", "GenerateCase", "GenerateBlock", "PulseStyleDeclaration", "AttributedConnection"], V2001),
  ..._since(["InterfaceDeclaration", "ProgramDeclaration", "PackageDeclaration", "InterfacePort", "WildcardPort",
    "ExplicitAnsiPort", "InterfacePortDeclaration", "TypeParameterDeclaration", "ForwardTypedefDeclaration",
    "TypedefDeclaration", "EmptyItem", "DpiImport", "DpiExport", "BindDirective", "ImportDeclaration", "NetAlias",
    "TimeUnitsDeclaration", "ModportDeclaration", "FinalConstruct", "ClassDeclaration", "ConstraintDeclaration",
    "ConstraintPrototype", "WildcardConnection", "PatternCaseItem", "DoWhileStatement", "ForeachStatement",
    "BreakStatement", "ContinueStatement", "ReturnStatement", "WaitForkStatement", "WaitOrderStatement",
    "RandCaseStatement", "RandCaseItem", "RandSequenceStatement", "Production", "ProductionRule", "ProductionCall",
    "ProductionCode", "ProductionIf", "ProductionRepeat", "ProductionCase", "ProductionCaseItem", "LabeledStatement",
    "ImmediateAssertion", "ConcurrentAssertion", "ExpectStatement", "AssertionItem", "PropertyDeclaration",
    "SequenceDeclaration", "AssertionPort", "ClockingDeclaration", "DefaultSkew", "ClockingSignals", "ClockingSignal",
    "ClockingSkew", "DefaultClocking", "CovergroupDeclaration", "CoverageOption", "Coverpoint", "CoverageBins",
    "BinsValues", "BinsTransitions", "TransitionSequence", "TransitionStep", "BinsDefault", "CoverCross",
    "BinsSelection", "BinsOf", "BinaryBinsSelect", "NotBinsSelect", "ParenthesizedBinsSelect", "CycleDelay",
    "BlockEventControl", "BlockEvent"], SV2005),
  ..._since(["CheckerDeclaration", "ElaborationTask", "ExportDeclaration", "CheckerStatement", "LetDeclaration",
    "DefaultDisable", "SampleFunction"], SV2009),
  ..._since(["NetTypeDeclaration", "BinsExpression", "MatchesBinsSelect", "FilteredBinsSelect"], SV2012),
]);

/** The kinds and parts that are not in every edition, each with the editions that have it: membership. */
export const ONLY: ReadonlyMap<string, readonly string[]> = new Map([...SINCE].map(([kind, first]) =>
  [kind, _from(first)]));

/** A word (or `true`, the property set) and the first edition that has it. */
type Words = ReadonlyMap<string | true, string>;
const _set = (first: string): Words => new Map([[true, first]]);
const _words = (words: readonly string[], first: string): Words => new Map(words.map((word) => [word, first]));

const _ASSIGNMENTS = ["+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>=", "<<<=", ">>>="];
const _METHOD: [string, Words][] = [["lifetime", _set(V2001)], ["labeled", _set(SV2005)], ["extern", _set(SV2005)],
  ["pure", _set(SV2005)], ["virtual", _set(SV2005)], ["visibility", _set(SV2005)], ["static", _set(SV2005)],
  ["specifier", _set(SV2023)], ["final", _set(SV2023)]];
const _QUALIFIER = new Map([["unique", SV2005], ["priority", SV2005], ["unique0", SV2009]]);

/** 0.3's features: by kind and property, a word (or `true`, the property set) and the first edition that has it. */
export const FEATURES: ReadonlyMap<string, ReadonlyMap<string, Words>> = new Map(([
  ["ModuleDeclaration", [["lifetime", _set(V2001)], ["imports", _set(SV2009)], ["labeled", _set(SV2005)],
    ["extern", _set(SV2005)]]],
  ["InterfaceDeclaration", [["imports", _set(SV2009)]]],
  ["ProgramDeclaration", [["imports", _set(SV2009)]]],
  ["ConfigDeclaration", [["localparams", _set(SV2009)]]],
  ["ConfigUse", [["parameters", _set(SV2009)]]],
  ["AnsiPort", [["var", _set(SV2005)], ["value", _set(SV2005)], ["direction", _words(["ref"], SV2005)]]],
  ["PortDeclaration", [["var", _set(SV2005)], ["direction", _words(["ref"], SV2005)]]],
  ["ParameterDeclaration", [["keyword", _words(["localparam"], V2001)]]],
  ["TypeParameterDeclaration", [["restriction", _set(SV2023)]]],
  ["NetDeclaration", [["net_type", new Map([["uwire", V2005], ["interconnect", SV2012]])]]],
  ["VariableDeclaration", [["const", _set(SV2005)], ["var", _set(SV2005)], ["lifetime", _set(SV2005)],
    ["visibility", _set(SV2005)], ["random", _set(SV2005)]]],
  ["ForwardTypedefDeclaration", [["keyword", _words(["interface class"], SV2012)]]],
  ["DpiImport", [["spec", _words(["DPI-C"], SV2009)]]],
  ["DpiExport", [["spec", _words(["DPI-C"], SV2009)]]],
  ["TimeUnitsDeclaration", [["precision", _set(SV2009)]]],
  ["AlwaysConstruct", [["keyword", _words(["always_comb", "always_ff", "always_latch"], SV2005)]]],
  ["FunctionDeclaration", _METHOD],
  ["TaskDeclaration", [..._METHOD, ["forkjoin", _set(SV2005)]]],
  ["TfPort", [["var", _set(SV2005)], ["value", _set(SV2005)], ["direction", _words(["ref"], SV2005)],
    ["const", _set(SV2005)], ["static", _set(SV2023)]]],
  ["ClassDeclaration", [["interface", _set(SV2012)], ["interfaces", _set(SV2012)], ["final", _set(SV2023)],
    ["defaulted", _set(SV2023)]]],
  ["ConstraintDeclaration", [["specifier", _set(SV2023)], ["final", _set(SV2023)]]],
  ["ConstraintPrototype", [["qualifier", _words(["pure"], SV2012)], ["specifier", _set(SV2023)],
    ["final", _set(SV2023)]]],
  ["GenerateFor", [["genvar", _set(V2005)]]],
  ["GenerateBlock", [["labeled", _set(SV2005)]]],
  ["UdpDeclaration", [["labeled", _set(SV2005)], ["extern", _set(SV2005)]]],
  ["AssignmentStatement", [["operator", _words(_ASSIGNMENTS, SV2005)]]],
  ["SeqBlock", [["labeled", _set(SV2005)]]],
  ["ParBlock", [["join", _words(["join_any", "join_none"], SV2005)], ["labeled", _set(SV2005)]]],
  ["IfStatement", [["qualifier", _QUALIFIER]]],
  ["CaseStatement", [["qualifier", _QUALIFIER], ["inside", _set(SV2005)], ["matches", _set(SV2005)]]],
  ["EventTrigger", [["nonblocking", _set(SV2005)]]],
  ["ImmediateAssertion", [["deferral", new Map([["#0", SV2009], ["final", SV2012]])]]],
  ["ConcurrentAssertion", [["keyword", _words(["restrict"], SV2009)]]],
  ["AssertionPort", [["local", _set(SV2009)]]],
  ["ClockingDeclaration", [["scope", _words(["global"], SV2009)]]],
  ["CovergroupDeclaration", [["extends", _set(SV2023)]]],
  ["Coverpoint", [["type", _set(SV2012)]]],
  ["BinsValues", [["filter", _set(SV2012)]]],
] as [string, [string, Words][]][]).map(([kind, features]) => [kind, new Map(features)]));

/** The properties among `FEATURES` that are flags, set where true: their grammar clause is the value `true`. */
export const FLAGS: ReadonlySet<string> = new Set(["labeled", "extern", "pure", "virtual", "static", "final", "var",
  "const", "forkjoin", "interface", "defaulted", "genvar", "inside", "matches", "nonblocking", "local", "extends"]);

function _clause(kind: string, property: string, word: string | true, first: string): FS.GrammarClause {
  if (word !== true) return FS.values(`${kind}.${property} '${word}'`, kind, property, [word], _from(first));
  if (FLAGS.has(property)) return FS.values(`${kind}.${property}`, kind, property, [true], _from(first));
  return FS.present(`${kind}.${property}`, kind, property, _from(first));
}

/** The language's grammar clauses, each with the editions that allow it, by their frame symbols, every other
 * forbidding it, named as `Check` names the language feature. */
export const GRAMMAR_CLAUSES: readonly FS.GrammarClause[] = [
  ...[...FEATURES].flatMap(([kind, features]) => [...features].flatMap(([property, words]) => [...words].map(
    ([word, first]) => _clause(kind, property, word, first)))),
  FS.kindsOf("ForStatement.initializers holding a variabledeclaration", "ForStatement", "initializers",
    ["variabledeclaration"], [], SYSTEMVERILOG),
  FS.atLeast(2, FS.present("ForStatement with several initializers", "ForStatement", "initializers", SYSTEMVERILOG)),
  FS.absent("DisableStatement without a target", "DisableStatement", "target", SYSTEMVERILOG),
];

/** `Programs.SystemVerilog.Language` given the adjacencies `standards` (`Expressions.Framework.Covers`) and
 * `grammar_clauses` (`Expressions.Framework.Specifies`), and made a branch of `Expressions.Framework.Dialect`, by schema
 * extension: run after `Programs.SystemVerilog`'s install, in a transaction of its own; run again, it writes nothing. */
export function install(txn: any): any {
  const S = txn.Schemas, Framework = txn.Expressions.Framework;
  return txn.uid("mbse.Programs.SystemVerilog.Standards/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([
    (p: any) => p
      .symbols({ Language: S.OfObject, Dialects: S.OfUnion })
      .spec([
        (_: any) => _.Language.name(`${LANGUAGE}.Language`).adjacencies({
          standards: (a: any) => a.relation([Framework.Covers]).me("dialect"),
          grammar_clauses: (a: any) => a.relation([Framework.Specifies]).me("dialect") }),
        (_: any) => _.Dialects.name("Expressions.Framework.Dialect").branches([
          (t: any) => t.name("programs_systemverilog").schema([_.Language])]),
      ])]))]);
}

/** The editions the singleton `Programs.SystemVerilog` covers, by designation (`standards`), each with its formal
 * reference's parts, its common name and the kinds and parts it has (`ONLY`), and its grammar clauses by name
 * (`grammar_clauses`), each allowed or forbidden by each edition (`GRAMMAR_CLAUSES`). Run after `install`, in a
 * transaction of its own; run again, it writes nothing. */
export function define(txn: any): any {
  const Language = txn.Programs.SystemVerilog.Language, Standard = txn.Expressions.Framework.Standard;
  const every = new Map<string, unknown>([...KINDS, ...PARTS].map((kind) =>
    [kind, txn.Programs.SystemVerilog[kind].as_schema()]));
  const editions = [[...VERILOG], [...SYSTEMVERILOG]];
  // a held kind by its branch's tag too
  const tagged = new Map<string, unknown>([...every, ...[...every].map(([kind, schema]) =>
    [kind.toLowerCase(), schema] as [string, unknown])]);
  const [clauses, specs] = FS.grammarClausesSpec(txn, "dialect", GRAMMAR_CLAUSES, tagged, editions);

  const edition = (symbol: string) => (_: any): any => {
    const [, name, number, year] = EDITIONS.get(symbol)!;
    return _[symbol].bodies(["org.ieee"]).number(String(number)).revision((r: any) => r.year(year)).names([name]);
  };

  const kinds = new Map(SYMBOLS.map((symbol) => [symbol, [...every].filter(
    ([kind]) => (ONLY.get(kind) ?? SYMBOLS).includes(symbol)).map(([, schema]) => schema)]));

  return txn.uid("mbse.Programs.SystemVerilog.define/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([
    (p: any) => p
      .symbols({ dialect: Language, ...Object.fromEntries(SYMBOLS.map((symbol) => [symbol, Standard])), ...clauses })
      .spec([
        (_: any) => _.dialect.standards(Object.fromEntries([...EDITIONS].map(([symbol, [designation]]) =>
          [designation, (e: any) => e.standard(_[symbol])]))),
        ...SYMBOLS.map(edition),
        // the kinds each edition has, each entry flagged by what is true beyond it
        ...FS.editionsSpec(editions, kinds),
        ...specs,
      ])]))]);
}

/** `store`, holding `SystemVerilog.INSTALLS`, given the data `Check` reads: the install of `IEEE 754`,
 * mbse-expressions' `define`s for its six SystemVerilog dialects, then `install` and `define`, each in a transaction
 * of its own. Run again, it writes nothing. */
export function prepare(store: any): any {
  for (const each of [IEEE754.install, SVExpressions.define, SVTypes.define, SVPatterns.define, SVAssertions.define,
    SVConstraints.define, SVPreprocessor.define, install, define]) {
    store.transaction(each);
  }
  return store;
}
