/**
 * Check: which editions of Verilog and SystemVerilog have the constructs a stored source text uses, and whether it is a
 * valid one.
 *
 * A source text is a `Programs.SystemVerilog.SourceText` that `Programs.Framework.TheWorkspace` owns by its path, as
 * `Parse` writes it. Both functions read it within a transaction of their own, so called with none open on `store`, and
 * write nothing; each throws LookupError where the workspace holds no file at `path`. `check_file` and `validate_file`
 * read a source text's visitor within the caller's transaction, as C's `Check` does.
 *
 * - `check(store, path, edition)`: the problems of the constructs the source text uses that `edition` lacks, in source
 *   order, each once. As the user decided for the port ([Porting to the stabilized mbse-schemas and
 *   mbse-expressions](../../../docs/proposals/port/README.md#stage-5-systemverilog), stage 5, "2(a)(ii)"), the
 *   editions are mbse-expressions' eight, IEEE Std 1364-1995, 2001 and 2005 and IEEE Std 1800-2005, 2009, 2012, 2017 and
 *   2023, and `edition` names one by its common name (`"SystemVerilog-2023"`, `"Verilog-2005"`), by its designation
 *   (`"IEEE Std 1800-2023"`), or by the pair of its standard's number and its revision's year (`[1800, 2023]`);
 *   LookupError where the language covers none such. The store must hold the standards (`Standards.prepare`).
 * - `validate(store, path)`: the source text's problems as a tree, in source order, each once: each kind's own rules,
 *   ported from the `check()` methods of 0.3's kinds (`Verilog/Syntax.py`), and its terms' problems, as their dialects
 *   validate them.
 *
 * No ABI is named: no ABI dialect covers SystemVerilog, whose dialect defines its domains as IEEE 1800's built-in data
 * types, so `validate` has no `validate_for`, unlike C's. A cast to a built-in type (`int'(x)`) reads its domain from the
 * store, which `Standards.prepare` writes (mbse-expressions' `SystemVerilog.Expressions.define`); in a store without it,
 * the dialect reports the type as one SystemVerilog does not define *(agent: `validate` does not prepare the store, as C's
 * does not)*.
 *
 * Each problem is located by its place in the source text's value, its steps joined by `.` as C's `Check` joins them: an
 * item's, a statement's, a clause's or a row's, the property of what holds it, with its index where that holds a list,
 * from the source text's `items` (`items[2]`, `items[0].items[3].body`, `items[1].items[0].body.items[2]`); a part's that
 * holds no statement, what holds it then its property (`items[0].ports[1]`, `items[3].instances[0].connections[2]`); a
 * term's, helper's or kind's record of mbse-expressions' family, the place of the outermost one that holds it, within its
 * item, statement or part (`items[0].items[1].body.condition`, `items[2].directive`, `items[0].ports[0].type`). So:
 * `items[0].items[1]: AlwaysConstruct.keyword 'always_ff' needs SystemVerilog-2005`, `items[0]: PackageDeclaration needs
 * SystemVerilog-2005`. SystemVerilog's expression grammar holds no statement but in one place, the crossover: a
 * conditional directive's group (`Programs.SystemVerilog.Group`), the items and statements it governs where it stands
 * among items or statements, which are checked and validated as items and statements, located through the term's place
 * (`items[3].directive.group.items[0]`, `items[3].directive.alternative.group.items[0]`), as C's `Check` locates a
 * group's statements. This module reads
 * records as C's `Check` does (`Objects.properties`, `Terms.kind_of`), and reuses its reading (`_walk`, `_branch`,
 * `_terms`) and its checking of kinds and grammar clauses (`_check`), as C++'s `Check` reuses them.
 *
 * What an edition has is read from data, as mbse-expressions records it (mbse-basis [CAP-268: standards as tagged
 * data](mbse:mbse-basis/docs/capabilities/CAP-268.md#decided)): an item, statement, clause, row or part is available where
 * a standard of that edition's designation that `Programs.SystemVerilog` covers lists its schema (`Standards.ONLY`, from
 * 0.3's `SINCE`); a term's kind, or a helper's, where one of the six dialects' does (`Standards.DIALECTS`); and, where a
 * dialect does not represent the edition, as its neighbours' flagged entries guess (`Framework.Standards.edition_has`),
 * as C's `Check` reads a kind, as the user decided. A kind no standard lists is not checked: invalid syntax, a
 * `Programs.SystemVerilog.Error` and an `error` or `missing` term, which `validate` reports. A kind's problem is
 * `<kind> needs <the first edition that has it>`, an item's or a statement's kind by its name (`PackageDeclaration`), a
 * term's by its tag (`streamingconcatenation`). The editions the language covers
 * are placed by their standard's number, then their revision, as mbse-expressions places an edition among its
 * standard's (`Framework.Standards.edition_allows`), so IEEE 1364's before IEEE 1800's, and not by year alone, which IEEE
 * Std 1364-2005 and IEEE Std 1800-2005 share *(agent)*: so `SystemVerilog-2005` is the first edition after
 * `Verilog-2005`, and the first that has what Verilog lacks. An edition the store's language covers and
 * `Standards.EDITIONS` does not list (a hand-written IEEE Std 1800-2029) is placed so too, as C's `Check` places one, as
 * the user decided (stage 5, Decided, 10).
 *
 * What an edition changes within a kind is read from data too, its grammar clauses (mbse-basis [grammar clauses by
 * version](mbse:mbse-basis/proposals/GRAMMAR-CLAUSES.md#decided)), each an edition allows or forbids: for each item,
 * statement, part, term and helper, the grammar clauses it takes, of the dialect whose kind it is
 * (`Framework.Standards.takes`): the language's for its own (`Standards.GRAMMAR_CLAUSES`, from 0.3's `FEATURES`: a
 * property set, `ModuleDeclaration.labeled`, or a word, `IfStatement.qualifier 'unique0'`; a `for` loop's declarations
 * and several initializers, and `disable fork`), and the dialects' for their terms and helpers; and whether the target
 * allows each, by each dialect's edition of the target's designation (`Framework.Standards.edition_allows`). A grammar
 * clause's problem is `<its name> needs <the edition nearest the target that allows it>`, the first after it, else the
 * last before it, as C's `Check` names one, or `<its name> is in no edition`, where none does. Where a dialect does not
 * represent an edition, whether it allows a grammar clause is guessed from the dialect's flagged neighbours by revision
 * (`Framework.Standards.edition_allows`), as C's `Check` reads one.
 *
 * `validate`'s rules, each 0.3's where one stands, located at the item, statement, clause, row or part:
 *
 * - what a kind needs: each property 0.3's validation required, being neither optional, a list nor a flag (`an
 *   IfStatement needs a condition`, `a GenerateFor needs a step`), and, beyond 0.3's, a `Directive` its `directive`, as
 *   C's `Check` requires it; a `DelayControl` whose `step` is set (`#1step`) needs no `value` *(agent: `Statements`' model
 *   of `#1step`)*;
 * - the words a kind's property may hold (`Statements.CHOICES`, 0.3's choices): `AlwaysConstruct.keyword cannot be
 *   'always_whenever'`;
 * - where an item may stand, as the user decided (stage 5, "5(a)": "where an item may stand is a rule of `validate`
 *   wherever 0.3's kinds check it"): one union, `Programs.SystemVerilog.Item`, holds items, statements, directives and
 *   comments, and where 0.3 took fewer, `validate` reports what stands there in 0.3's words, located where it stands, as
 *   0.3 located it: `ModuleDeclaration.items must be an Item or a Directive or a Comment, got an IfStatement`. A source
 *   text's, a design unit's, a package's, a class's, a generate region's or block's and a specify block's items take no
 *   statement; a clocking block's, a covergroup's, a coverpoint's and a cross's items take the kinds 0.3 listed; an
 *   attributed item, a generate `for`'s body and a generate `if`'s branches take an item; a `case` item's body takes an
 *   item or a statement, no directive or comment. A function's, a task's, a block's and a randsequence's code take any.
 *   Where 0.3 took an `AssignmentExpression` alone, a continuous assignment's assignments and a `for` loop's
 *   initializers, a term of another kind is reported so too *(agent: 0.3's category, which the dialect's `Term` no
 *   longer narrows)*. Invalid syntax, an `Error`, may stand wherever an item or a statement may;
 * - each kind's own rules, 0.3's `check()` methods of the kinds this language keeps, each giving its first problem as
 *   0.3's did: a design unit's (`an extern ModuleDeclaration has no items`, `a ProgramDeclaration's .* is its only
 *   port`), a method's (`a pure FunctionDeclaration is virtual`), a configuration's rules and clauses, ports, nets and
 *   strengths, DPI imports, exports, aliases, time units, modports, task and function ports, classes, gates, primitives
 *   and their tables, module paths, timing checks, `case` statements (`a CaseStatement with PatternCaseItems matches`),
 *   event triggers, productions, covergroups, coverpoints, bins, transitions and delays. The rules of 0.3's kinds that
 *   are now mbse-expressions' (an identifier's spelling, a system name, a struct's qualifier, an enumeration's range, a
 *   distribution's item, a repeated assignment pattern, `super.new(default)`, a predicate, a structure pattern, a stream's
 *   `with` and a conditional directive's condition) are the dialects' and reported as they validate them;
 * - the dangling `else`, as C's `Check` has it, which 0.3 had not, as the user decided (stage 5, Decided, 8): an `if`
 *   without `else` ending the consequence of an `if` with one, through the statements that end with a statement of
 *   their own (a loop's, a timed or a `wait` statement's body, a label's or attributes' statement), since `Print` writes
 *   it without `begin` and `end`, and the `else` read again would be the inner `if`'s;
 * - invalid syntax, as the user decided that a parse keeps it and validation reports it: each
 *   `Programs.SystemVerilog.Error`, `invalid syntax '<its text>'`, as mbse-expressions words an `error` term's
 *   (`Terms.invalid_problems`), located at the error, the items and statements recovered in its `body` each checked and
 *   validated as one; an `error` or `missing` term as its dialect validates it, below;
 * - terms: each term an item, a statement or a part holds, as its dialect validates it (`DIALECT.validate` of
 *   `Expressions`, `Types`, `Patterns`, `Assertions`, `Constraints` or `Preprocessor`, by the union that holds it, each
 *   reading the others); a helper, or a kind's record, held alone (an identifier, a name, attributes, a declarator, a
 *   dimension, an event control, a property's spec, a named type, a loop variable), by its dialect's own checks (its
 *   `problems`: an identifier's spelling, a word among its choices) and its terms as their dialect validates them. The
 *   names a term refers to are taken as bound, as C's `Check` takes them *(agent)*: binding them is the source text's,
 *   which `Definitions` resolves, not a term's.
 *
 * Dropped, as the model now holds them: a property's type and a child's category where the union is no wider than 0.3's
 * category (a statement's single statement, a port, a connection), which the schemas check on write, and a syntax node
 * shared or in a cycle, which a value cannot be.
 */

import { Objects, Standards as ExpressionStandards, Terms } from "@mbse/expressions/Framework";
import { Expressions as SVAssertions } from "@mbse/expressions/SystemVerilog/Assertions";
import { Expressions as SVConstraints } from "@mbse/expressions/SystemVerilog/Constraints";
import { Expressions as SVExpressions } from "@mbse/expressions/SystemVerilog/Expressions";
import { Expressions as SVPatterns } from "@mbse/expressions/SystemVerilog/Patterns";
import { Expressions as SVPreprocessor } from "@mbse/expressions/SystemVerilog/Preprocessor";
import { Expressions as SVTypes } from "@mbse/expressions/SystemVerilog/Types";
import { Errors, Repr } from "@mbse/schemas/Framework";

import { _a, _bound, _branch, _check, _kind, _read, _terms, _unique, _walk, type Walked } from "../C/Check.js";
import { DIALECTS } from "./Standards.js";
import { CHOICES, ITEMS, KINDS, LANGUAGE, STATEMENTS } from "./Statements.js";

const { LookupError } = Errors;
const { repr } = Repr;

/** An edition by the pair of its standard's number and its revision's year, as Python's tuple: `[1800, 2023]`. */
export type Edition = readonly number[];

/** The schemas that have an item's or a statement's place: items, statements, clauses, rows, directives, comments,
 * invalid syntax and a conditional directive's group, which holds items and statements. */
const _HOLDERS: ReadonlySet<string> = new Set([...KINDS, "Error", "Group"].map((kind) => `${LANGUAGE}.${kind}`));
/** The family's dialects, by the name their schemas' names hold (`Expressions.SystemVerilog.Types.NamedType`). */
const _FAMILY: ReadonlyMap<string, { problems(node: any): string[]; DIALECT: any }> = new Map<string, any>([
  ["Expressions", SVExpressions], ["Types", SVTypes], ["Patterns", SVPatterns], ["Assertions", SVAssertions],
  ["Constraints", SVConstraints], ["Preprocessor", SVPreprocessor]]);
/** The dialect that validates a term, by the union that holds it. */
const _DIALECTS: ReadonlyMap<string, any> = new Map([..._FAMILY].map(
  ([name, module]) => [`Expressions.SystemVerilog.${name}.Term`, module.DIALECT]));

/** Every record of a source text's tree, as C's `_walk` gives it, from its `items`. */
function _records(unit: any): Generator<Walked> {
  return _walk(Objects.properties(unit).get("items"), "items", null, _HOLDERS);
}

// --- Editions ---

/** Where an edition the language covers stands: by its standard's number, then its revision, as mbse-expressions places
 * an edition among its standard's, so IEEE 1364's before IEEE 1800's, which share a year (IEEE Std 1364-2005 and IEEE
 * Std 1800-2005) *(agent)*. */
function _place(standard: any): [string, bigint] {
  const found = ExpressionStandards.properties(standard);
  return [found.get("number") as string, (found.get("revision") as [string, bigint])[1]];
}

/** What the store's standards say of the target edition, as C's `Check` reads them, the editions the language covers
 * placed by their standard's number, then their revision, oldest first (`_place`), an edition that `Standards.EDITIONS`
 * does not list among them: each kind a standard lists, by its schema's name, with its schema and the dialects whose
 * standards list it; and each grammar clause the target forbids, by its kind's schema's name, with its dialect and its
 * problem. A kind and a grammar clause are each read against its dialect's edition of each edition's designation, or,
 * where its dialect does not represent it, guessed from the dialect's flagged neighbours by revision
 * (`Framework.Standards.edition_has`, `Framework.Standards.edition_allows`), as C's `Check` reads them. */
class _Availability {
  readonly order: string[];
  readonly names: string[];
  readonly revisions: [string, unknown][];
  readonly target: number;
  readonly listed = new Map<string, [unknown, Map<string, any>]>();
  readonly having = new Map<string, number[]>();
  readonly clauses = new Map<string, Map<string, [any, Map<string, string>]>>();

  constructor(store: any, edition: string) {
    const language = store.singleton(LANGUAGE);
    const target = ExpressionStandards.find(language, edition);
    if (target === null) {
      throw new LookupError(`${LANGUAGE} covers no edition ${repr(edition)}: run Standards.prepare on the store`);
    }
    const covered = ExpressionStandards.standards(language);
    const placed = new Map([...covered].map(([designation, standard]) => [designation, _place(standard)]));
    this.order = [...covered.keys()].sort((a, b) => {
      const [[x, i], [y, j]] = [placed.get(a)!, placed.get(b)!];
      return x.localeCompare(y) || Number(i - j);
    });
    this.names = this.order.map((designation) => ExpressionStandards.tags(covered.get(designation)!).at(-1)!);
    this.revisions = this.order.map((designation) =>
      ExpressionStandards.properties(covered.get(designation)!).get("revision") as [string, unknown]);
    this.target = this.order.indexOf(ExpressionStandards.designationOf(target)!);
    for (const dialect of DIALECTS) {
      const singleton = store.singleton(dialect);
      const standards = ExpressionStandards.standards(singleton);
      if (standards.size === 0) throw new LookupError(`${dialect} covers no edition: run Standards.prepare on the store`);
      for (const designation of this.order) {
        const standard = standards.get(designation);
        if (standard === undefined) continue; // a dialect of IEEE 1800's alone: `Assertions`, `Constraints`, ...
        for (const kind of ExpressionStandards.kinds(standard) as { name: string }[]) {
          if (!this.listed.has(kind.name)) this.listed.set(kind.name, [kind, new Map()]);
          this.listed.get(kind.name)![1].set(dialect, singleton);
        }
      }
      this._forbidden(dialect, singleton);
    }
  }

  /** Each grammar clause of a dialect that the target forbids, by its kind's schema's name, with its problem, read for
   * each edition by its designation and its revision (`Framework.Standards.edition_allows`). A problem names the
   * edition nearest the target that allows it, the first after it, else the last before it, as C's `Check` names
   * one. */
  _forbidden(dialect: string, singleton: any): void {
    for (const [name, clause] of ExpressionStandards.grammarClauses(singleton)) {
      const allowing = [...this.order.keys()].filter((index) => ExpressionStandards.editionAllows(
        singleton, this.order[index]!, this.revisions[index]!, clause));
      if (allowing.includes(this.target)) continue;
      const kind = (ExpressionStandards.grammarClause(clause).get("kind") as { name: string }).name;
      if (!this.clauses.has(kind)) this.clauses.set(kind, new Map());
      const byDialect = this.clauses.get(kind)!;
      if (!byDialect.has(dialect)) byDialect.set(dialect, [singleton, new Map()]);
      const problems = byDialect.get(dialect)![1];
      const later = allowing.filter((index) => index > this.target);
      const nearest = later.length > 0 ? later[0]! : allowing.length > 0 ? allowing.at(-1)! : null;
      problems.set(name, nearest === null ? `${name} is in no edition` : `${name} needs ${this.names[nearest]}`);
    }
  }

  /** The problem of a kind, by its schema's name, that the target lacks: none where it has it, or where no standard
   * lists it. Each edition has it where a dialect listing it has it in that edition, or, not representing that
   * edition, is guessed to (`Framework.Standards.edition_has`), as C's `Check` reads it; its problem names the first
   * that has it. */
  kind(schema: string, what: string): string[] {
    const listed = this.listed.get(schema);
    if (listed === undefined) return [];
    if (!this.having.has(schema)) {
      const [kind, singletons] = listed;
      this.having.set(schema, [...this.order.keys()].filter((index) => [...singletons.values()].some(
        (singleton) => ExpressionStandards.editionHas(singleton, this.order[index]!, this.revisions[index]!, kind))));
    }
    const having = this.having.get(schema)!;
    return having.includes(this.target) ? [] : [`${what} needs ${this.names[Math.min(...having)]}`];
  }

  /** The problems of the grammar clauses a record takes that the target forbids, in its dialect's order. */
  grammar_clauses(record: any): string[] {
    return [...(this.clauses.get(record.as_schema().name) ?? new Map()).values()].flatMap(([singleton, problems]) =>
      ExpressionStandards.takes(singleton, record).map(([clause]) => String(ExpressionStandards.grammarClauseName(clause)))
        .filter((name) => problems.has(name)).map((name) => problems.get(name)!));
  }
}

/** An edition's common name or designation, as given, or the designation the pair of its standard's number and its
 * revision's year gives (`[1800, 2023]`, `IEEE Std 1800-2023`); any other numbers shown as Python shows a tuple. */
function _edition(edition: Edition | string): string {
  if (typeof edition === "string") return edition;
  return edition.length === 2 ? `IEEE Std ${edition[0]}-${edition[1]}` : repr(new Repr.Tuple(edition.map(BigInt)));
}

/** The problems of the constructs the source text at `path` uses that `edition` lacks, in source order, each once and
 * located by its place: `items[0].items[1]: AlwaysConstruct.keyword 'always_ff' needs SystemVerilog-2005`.
 * `edition` is a common name (`"SystemVerilog-2023"`, `"Verilog-2005"`), a designation (`"IEEE Std 1800-2023"`), or
 * the pair of its standard's number and its revision's year (`[1800, 2023]`, `[1364, 2005]`). Throws LookupError
 * where the workspace holds no file at `path`, or the language covers no such edition (the store not prepared,
 * `Standards.prepare`, among them). */
export function check(store: any, path: string, edition: Edition | string): string[] {
  return _read(store, path, (unit) => check_file(store, unit, edition));
}

/** `check` of a source text's visitor, a `Programs.SystemVerilog.SourceText` of `store`, read within the caller's
 * transaction. */
export function check_file(store: any, unit: any, edition: Edition | string): string[] {
  return _check(new _Availability(store, _edition(edition)), _records(unit));
}

// --- Validity ---

/** The properties each kind needs set: those 0.3's validation required, being neither optional, a list nor a flag. */
const _NEEDS: ReadonlyMap<string, readonly string[]> = new Map([
  ["AttributedItem", ["item"]], ["ModuleDeclaration", ["keyword", "name"]], ["InterfaceDeclaration", ["name"]],
  ["ProgramDeclaration", ["name"]], ["CheckerDeclaration", ["name"]], ["ConfigDeclaration", ["name"]],
  ["PackageDeclaration", ["name"]], ["InterfacePortDeclaration", ["interface", "modport"]],
  ["PortDeclaration", ["direction"]], ["ForwardTypedefDeclaration", ["name"]], ["TypedefDeclaration", ["type", "name"]],
  ["DpiImport", ["spec", "prototype"]], ["DpiExport", ["spec", "keyword", "name"]],
  ["BindDirective", ["target", "instantiation"]], ["ElaborationTask", ["name"]], ["NetTypeDeclaration", ["type", "name"]],
  ["TimeUnitsDeclaration", ["keyword", "time"]], ["AlwaysConstruct", ["keyword", "body"]], ["InitialConstruct", ["body"]],
  ["FinalConstruct", ["body"]], ["FunctionDeclaration", ["name"]], ["TaskDeclaration", ["name"]],
  ["ClassDeclaration", ["name"]], ["ConstraintDeclaration", ["name"]], ["ConstraintPrototype", ["name"]],
  ["GenerateFor", ["name", "start", "condition", "step", "body"]], ["GenerateIf", ["condition", "consequence"]],
  ["GenerateCase", ["expression"]], ["UdpDeclaration", ["name"]], ["PathDeclaration", ["operator"]],
  ["TimingCheck", ["name"]], ["PulseStyleDeclaration", ["keyword"]], ["ModuleInstantiation", ["module"]],
  ["AssertionItem", ["assertion"]], ["PropertyDeclaration", ["name", "spec"]],
  ["SequenceDeclaration", ["name", "sequence"]], ["LetDeclaration", ["name", "value"]], ["ClockingDeclaration", ["clock"]],
  ["ClockingSignals", ["direction"]], ["DefaultClocking", ["name"]], ["DefaultDisable", ["condition"]],
  ["CovergroupDeclaration", ["name"]], ["CoverageOption", ["target", "value"]], ["Coverpoint", ["expression"]],
  ["CoverageBins", ["keyword", "name", "initializer"]], ["BinsSelection", ["keyword", "name", "select"]],
  ["AttributedStatement", ["statement"]], ["AssignmentStatement", ["target", "operator", "value"]],
  ["ExpressionStatement", ["expression"]], ["ParBlock", ["join"]], ["IfStatement", ["condition", "consequence"]],
  ["CaseStatement", ["keyword", "expression"]], ["ForStatement", ["body"]], ["WhileStatement", ["condition", "body"]],
  ["DoWhileStatement", ["body", "condition"]], ["RepeatStatement", ["count", "body"]], ["ForeverStatement", ["body"]],
  ["ForeachStatement", ["array", "body"]], ["TimedStatement", ["timing"]], ["WaitStatement", ["condition"]],
  ["EventTrigger", ["event"]], ["ForceStatement", ["keyword", "target", "value"]],
  ["ReleaseStatement", ["keyword", "target"]], ["CheckerStatement", ["instantiation"]],
  ["LabeledStatement", ["label", "statement"]], ["ImmediateAssertion", ["keyword", "expression"]],
  ["ConcurrentAssertion", ["keyword", "spec"]], ["ExpectStatement", ["spec"]], ["Comment", ["text"]],
  ["Directive", ["directive"]], ["CaseItem", ["body"]], ["PatternCaseItem", ["pattern", "body"]],
  ["RandCaseItem", ["weight", "body"]], ["Production", ["name"]], ["ConfigRule", ["keyword", "clause"]],
  ["UdpEntry", ["inputs", "output"]], ["AttributedPort", ["port"]], ["AnsiPort", ["name"]], ["InterfacePort", ["name"]],
  ["PortReference", ["name"]], ["ExplicitPort", ["name"]], ["ExplicitAnsiPort", ["name"]], ["ConfigCell", ["cell"]],
  ["ParamAssignment", ["name"]], ["TypeAssignment", ["name"]], ["DriveStrength", ["first", "second"]],
  ["ChargeStrength", ["size"]], ["PullStrength", ["strength"]], ["ImportItem", ["package"]],
  ["DefParamAssignment", ["target", "value"]], ["ModportItem", ["name"]], ["ModportPort", ["direction", "name"]],
  ["ModportSubroutine", ["keyword"]], ["ModportClocking", ["name"]], ["TfPort", ["name"]],
  ["UdpInitial", ["name", "value"]], ["SpecparamAssignment", ["name", "value"]], ["TimingCheckEvent", ["terminal"]],
  ["Instance", ["name"]], ["AttributedConnection", ["connection"]], ["ProductionCall", ["name"]],
  ["ProductionIf", ["condition", "consequence"]], ["ProductionRepeat", ["count", "item"]],
  ["ProductionCase", ["expression"]], ["ProductionCaseItem", ["item"]], ["AssertionPort", ["name"]],
  ["ClockingSignal", ["name"]], ["BinsExpression", ["expression"]], ["BinsOf", ["target"]],
  ["BinaryBinsSelect", ["left", "operator", "right"]], ["NotBinsSelect", ["operand"]],
  ["ParenthesizedBinsSelect", ["select"]], ["MatchesBinsSelect", ["select", "count"]],
  ["FilteredBinsSelect", ["select", "filter"]], ["DelayControl", ["value"]], ["CycleDelay", ["value"]],
  ["RepeatEventControl", ["count", "event"]], ["BlockEvent", ["keyword", "name"]],
]);

const _LIMITED: readonly [string, readonly string[]][] = [
  ["ClockingDeclaration", ["DefaultSkew", "ClockingSignals", "PropertyDeclaration", "SequenceDeclaration",
    "LetDeclaration", "AttributedItem", "Directive", "Comment"]],
  ["CovergroupDeclaration", ["CoverageOption", "Coverpoint", "CoverCross", "AttributedItem", "Directive", "Comment"]],
  ["Coverpoint", ["CoverageBins", "CoverageOption", "AttributedItem", "Directive", "Comment"]],
  ["CoverCross", ["BinsSelection", "CoverageOption", "FunctionDeclaration", "AttributedItem", "Directive", "Comment"]],
];
const _ITEMS = ["Item", "Directive", "Comment"];
/** Where 0.3 took fewer kinds than the union `Programs.SystemVerilog.Item` holds, by the kind and its property: what
 * 0.3 named, an `Item` (`Statements.ITEMS`), a `Statement` (`Statements.STATEMENTS`), a `Directive` or a `Comment`, or
 * the kinds it listed. Invalid syntax, an `Error`, may stand wherever an item or a statement may. */
type Place = readonly [readonly [string, string], readonly string[]];
const _PLACES: readonly Place[] = [
  ...["SourceText", "ModuleDeclaration", "InterfaceDeclaration", "ProgramDeclaration", "CheckerDeclaration",
    "PackageDeclaration", "ClassDeclaration", "GenerateRegion", "GenerateBlock", "SpecifyBlock"].map(
    (kind): Place => [[kind, "items"], _ITEMS]),
  ..._LIMITED.map(([kind, kinds]): Place => [[kind, kind === "CoverCross" ? "body" : "items"], kinds]),
  [["AttributedItem", "item"], ["Item"]], [["GenerateFor", "body"], ["Item"]],
  [["GenerateIf", "consequence"], ["Item"]], [["GenerateIf", "alternative"], ["Item"]],
  [["CaseItem", "body"], ["Statement", "Item"]],
];
const _CATEGORIES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["Item", new Set(ITEMS.map((kind) => kind.toLowerCase()))],
  ["Statement", new Set(STATEMENTS.map((kind) => kind.toLowerCase()))]]);

function _allowed(names: readonly string[]): ReadonlySet<string> {
  return new Set([...names.flatMap((name) => [...(_CATEGORIES.get(name) ?? [name.toLowerCase()])]), "error"]);
}

/** Where 0.3 took an `AssignmentExpression` alone where the dialect's `Term` holds any expression. */
const _ASSIGNMENTS: ReadonlyMap<string, string> = new Map([
  ["ContinuousAssign", "assignments"], ["ForStatement", "initializers"]]);

/** The tag of what a property holds, through unions: its term's or its branch's; null where it holds nothing. */
function _tag(value: any): string | null {
  return value === undefined ? null : _branch(value)[1];
}

/** What a list property holds, each element; none where it is not set. */
function _listed(held: ReadonlyMap<string, any>, name: string): any[] {
  return held.has(name) ? [...held.get(name).values] : [];
}

/** The problems of what stands where 0.3 took fewer kinds than the union holds: `ModuleDeclaration.items must be an
 * Item or a Directive or a Comment, got an IfStatement`, located at what stands there, as 0.3 located it. */
function _placed(kind: string, held: ReadonlyMap<string, any>, where: string): string[] {
  const problems: string[] = [];
  for (const [[owner, name], names] of _PLACES) {
    if (owner !== kind || !held.has(name)) continue;
    const allowed = _allowed(names), expected = names.map((n) => _a(n)).join(" or ");
    const value = held.get(name), at = where ? `${where}.${name}` : name;
    const elements: [string, any][] = value instanceof Objects.Listed
      ? value.values.map((e: any, i: number) => [`${at}[${i}]`, e]) : [[at, value]];
    problems.push(...elements.filter(([, e]) => !allowed.has(_tag(e)!)).map(
      ([at, e]) => `${at}: ${kind}.${name} must be ${expected}, got ${_a(_kind(_branch(e)[2]))}`));
  }
  const name = _ASSIGNMENTS.get(kind);
  if (name !== undefined) {
    for (const [i, element] of _listed(held, name).entries()) {
      const [term, tag] = _branch(element);
      if (Terms.isTerm(term) && !["assignmentexpression", "error", "missing"].includes(tag)) {
        problems.push(`${where}.${name}[${i}]: ${kind}.${name} must be an AssignmentExpression, got ${_a(tag)}`);
      }
    }
  }
  return problems;
}

/** An `extern` design unit is a header alone, and `.*` is a header's only port. */
function _unit_problems(kind: string, held: ReadonlyMap<string, any>): string[] {
  const ports = _listed(held, "ports").map(_tag);
  if (held.get("extern") === true && (_listed(held, "items").length > 0 || held.get("labeled") === true)) {
    return [`an extern ${kind} has no items`];
  }
  if (ports.includes("wildcardport") && ports.length > 1) return [`a ${kind}'s .* is its only port`];
  return [];
}

/** A `pure` method is `virtual`, and a prototype (`extern` or `pure`) has no body. */
function _method_problems(kind: string, held: ReadonlyMap<string, any>): string[] {
  if (held.get("pure") === true && held.get("virtual") !== true) return [`a pure ${kind} is virtual`];
  if ((held.get("extern") === true || held.get("pure") === true) && (_listed(held, "body").length > 0
    || held.get("labeled") === true)) {
    return [`an extern or pure ${kind} has no body`];
  }
  return [];
}

const _UDP_LEVELS: ReadonlySet<string> = new Set(["0", "1", "x", "X", "?", "b", "B"]);
const _UDP_INPUTS: ReadonlySet<string> = new Set([..._UDP_LEVELS, "r", "R", "f", "F", "p", "P", "n", "N", "*"]);

/** Whether a field of a table's row is an input's: a level or an edge, or two levels in parentheses. */
function _udp_input(field: string): boolean {
  const f = [...field]; // by code point, as Python reads a string
  return _UDP_INPUTS.has(field) || f.length === 4 && f[0]! + f[3]! === "()" && _UDP_LEVELS.has(f[1]!)
    && _UDP_LEVELS.has(f[2]!);
}

/** A kind's own rules, 0.3's `check()` methods, each giving its first problem, as 0.3's did. */
function _own(kind: string, held: ReadonlyMap<string, any>): string[] {
  const get = (name: string): any => held.get(name);
  if (["ModuleDeclaration", "InterfaceDeclaration", "ProgramDeclaration"].includes(kind)) {
    return _unit_problems(kind, held);
  }
  if (kind === "FunctionDeclaration" || kind === "TaskDeclaration") {
    if (kind === "TaskDeclaration" && get("forkjoin") === true && get("extern") !== true) {
      return ["a forkjoin TaskDeclaration is extern"];
    }
    return _method_problems(kind, held);
  }
  if (kind === "ConfigRule") {
    if ((get("keyword") === "instance") !== (_listed(held, "path").length > 0)
      || (get("keyword") === "cell") !== held.has("cell")) {
      return ["a ConfigRule has a path for an instance, a cell for a cell, and neither for the default"];
    }
    if (get("keyword") === "default" && _tag(get("clause")) === "configuse") {
      return ["a default ConfigRule has a liblist"];
    }
  }
  if (kind === "ConfigUse") {
    if (!held.has("cell") && _listed(held, "parameters").length === 0) return ["a ConfigUse has a cell or parameters"];
    if (get("config") === true && !held.has("cell")) return ["a ConfigUse of a configuration has its cell"];
  }
  if (kind === "PortReference" && (held.has("operator") !== held.has("right") || !held.has("left")
    && held.has("operator"))) {
    return ["a PortReference's select has a left, and an operator and a right, or neither"];
  }
  if (kind === "NetDeclaration") {
    if (_tag(get("strength")) === "chargestrength" && get("net_type") !== "trireg") {
      return ["a NetDeclaration with a charge strength is a trireg"];
    }
    if (!held.has("net_type") && (_tag(get("type")) !== "namedtype" || held.has("strength") || held.has("expansion"))) {
      return ["a NetDeclaration without a net type has a user-defined one, a NamedType, alone"];
    }
  }
  if (kind === "DriveStrength" && typeof get("first") === "string" && typeof get("second") === "string") {
    const first: string = get("first"), second: string = get("second");
    const ends = new Set([first.slice(-1), second.slice(-1)]);
    if (!(ends.size === 2 && ends.has("0") && ends.has("1"))) return ["a DriveStrength has a strength of 0 and one of 1"];
    if (first.startsWith("highz") && second.startsWith("highz")) return ["a DriveStrength is not highz for both"];
  }
  if (kind === "DpiImport" && get("property") === "pure" && _tag(get("prototype")) === "taskdeclaration") {
    return ["a pure DpiImport is a function"];
  }
  if (kind === "ExportDeclaration" && (get("all") === true) === (_listed(held, "items").length > 0)) {
    return ["an ExportDeclaration exports all or items"];
  }
  if (kind === "NetAlias" && _listed(held, "nets").length < 2) return ["a NetAlias has two nets or more"];
  if (kind === "TimeUnitsDeclaration" && held.has("precision") && get("keyword") === "timeprecision") {
    return ["a timeprecision TimeUnitsDeclaration has no precision"];
  }
  if (kind === "ModportPort" && held.has("value") && get("explicit") !== true) {
    return ["a ModportPort with a value is explicit"];
  }
  if (kind === "ModportSubroutine" && held.has("name") === held.has("prototype")) {
    return ["a ModportSubroutine has a name or a prototype"];
  }
  if (kind === "TfPort" && (get("const") === true || get("static") === true) && get("direction") !== "ref") {
    return ["a const or static TfPort is a ref"];
  }
  if (kind === "ClassDeclaration") {
    if (get("interface") === true && (get("virtual") === true || held.has("base")
      || _listed(held, "arguments").length > 0)) {
      return ["an interface ClassDeclaration has no virtual, base or arguments"];
    }
    if (_listed(held, "arguments").length > 0 && !held.has("base")) {
      return ["a ClassDeclaration with arguments has a base"];
    }
    if (get("defaulted") === true && (!held.has("base") || _listed(held, "arguments").length > 0)) {
      return ["a ClassDeclaration with default arguments has a base and no others"];
    }
  }
  if (kind === "GateInstantiation") {
    if (held.has("keyword") === held.has("primitive")) return ["a GateInstantiation is a gate's or a primitive's"];
    if (_tag(get("strength")) === "pullstrength" && !["pullup", "pulldown"].includes(get("keyword"))) {
      return ["a GateInstantiation with a pull strength is a pullup or a pulldown"];
    }
  }
  if (kind === "GateInstance" && _listed(held, "dimensions").length > 0 && !held.has("name")) {
    return ["a GateInstance with dimensions has a name"];
  }
  if (kind === "UdpDeclaration") {
    const ports = _listed(held, "ports").map(_tag);
    const wildcard = ports.includes("wildcardport");
    if (get("extern") === true && (_listed(held, "declarations").length > 0 || held.has("initial")
      || _listed(held, "entries").length > 0 || get("labeled") === true || wildcard)) {
      return ["an extern UdpDeclaration is a header alone, with its ports"];
    }
    if (wildcard && ports.length > 1) return ["a UdpDeclaration's .* is its only port"];
  }
  if (kind === "UdpPort") {
    if (get("direction") === "input" && (get("reg") === true || held.has("value"))) {
      return ["an input UdpPort has no reg and no value"];
    }
    if (!held.has("direction") && get("reg") !== true) return ["a UdpPort without a direction is a reg"];
    if (held.has("value") && (get("reg") !== true || _listed(held, "names").length !== 1)) {
      return ["a UdpPort with a value is one output reg"];
    }
  }
  if (kind === "UdpEntry" && typeof get("inputs") === "string" && typeof get("output") === "string") {
    if (!(get("inputs") as string).split(" ").every(_udp_input)) return ["a UdpEntry's inputs are levels and edges"];
    if (held.has("current") && !_UDP_LEVELS.has(get("current"))) return ["a UdpEntry's current state is a level"];
    if (!["0", "1", "x", "X"].includes(get("output")) && (get("output") !== "-" || !held.has("current"))) {
      return ["a UdpEntry's output is 0, 1 or x, or - with a current state"];
    }
  }
  if (kind === "PathDeclaration") {
    if (get("ifnone") === true && held.has("condition")) return ["an ifnone PathDeclaration has no condition"];
    if (held.has("data") !== held.has("data_polarity")) {
      return ["a PathDeclaration's data has a polarity, and a polarity data"];
    }
    if (get("operator") === "=>" && (_listed(held, "inputs").length !== 1 || _listed(held, "outputs").length !== 1)) {
      return ["a parallel PathDeclaration has one input and one output"];
    }
  }
  if (kind === "TimingCheckEvent" && held.has("descriptors") && get("edge") !== "edge") {
    return ["a TimingCheckEvent's descriptors are an edge's"];
  }
  if (kind === "CaseStatement") {
    const items = _listed(held, "items").map(_branch);
    const patterns = items.map(([, tag]) => tag === "patterncaseitem");
    if (get("inside") === true && get("matches") === true) return ["a CaseStatement is inside or matches, not both"];
    if (get("matches") !== true && patterns.some((p) => p)) return ["a CaseStatement with PatternCaseItems matches"];
    if (get("matches") === true && !patterns.every((p, i) =>
      p || _listed(Objects.properties(items[i]![2]), "expressions").length === 0)) {
      return ["a matching CaseStatement has PatternCaseItems and a default"];
    }
  }
  if (kind === "EventTrigger" && held.has("timing") && get("nonblocking") !== true) {
    return ["an EventTrigger with a timing is nonblocking"];
  }
  if (kind === "ProductionRule") {
    if (held.has("bias") && get("rand_join") !== true) return ["a ProductionRule with a bias is a rand join"];
    if (held.has("code") && !held.has("weight")) return ["a ProductionRule's code follows its weight"];
  }
  if (kind === "CovergroupDeclaration") {
    if (held.has("clock") && held.has("sample")) return ["a CovergroupDeclaration has a clock or a sample, not both"];
    if (get("extends") === true && _listed(held, "ports").length > 0) {
      return ["an extends CovergroupDeclaration has no ports"];
    }
  }
  if (kind === "Coverpoint" && held.has("type") && !held.has("label")) return ["a Coverpoint with a type has a label"];
  if (kind === "CoverageBins" && held.has("size") && get("array") !== true) {
    return ["a CoverageBins with a size is an array"];
  }
  if (kind === "TransitionStep" && held.has("operator") !== held.has("count")) {
    return ["a TransitionStep has both an operator and a count, or neither"];
  }
  if (kind === "DelayControl" && held.has("turnoff") && !held.has("fall")) {
    return ["a DelayControl with a turnoff has a fall"];
  }
  return [];
}

/** The statements that end with a statement of their own, by the property that holds it, as C's `Check` has them: an
 * `if`'s, its consequence (or its alternative, where it has one). */
const _DANGLING: ReadonlyMap<string, string> = new Map([
  ["IfStatement", "consequence"], ["ForStatement", "body"], ["WhileStatement", "body"], ["RepeatStatement", "body"],
  ["ForeverStatement", "body"], ["ForeachStatement", "body"], ["TimedStatement", "body"], ["WaitStatement", "body"],
  ["LabeledStatement", "statement"], ["AttributedStatement", "statement"]]);

/** Whether a statement ends with an `if` without `else`, which would take an `else` written after it. */
function _dangles(statement: any): boolean {
  while (statement !== undefined) {
    const [, , record] = _branch(statement);
    const kind = _kind(record), held = Objects.properties(record);
    if (!_DANGLING.has(kind)) return false;
    if (kind === "IfStatement" && !held.has("alternative")) return true;
    statement = held.get(kind === "IfStatement" ? "alternative" : _DANGLING.get(kind)!);
  }
  return false;
}

/** An item's, a statement's or a part's own problems, given its kind, its properties that are set and its place: what
 * it needs, its words, where it holds fewer kinds than its union, its own rules, and the dangling `else`. */
function _rules(kind: string, held: ReadonlyMap<string, any>, where: string): string[] {
  const needs = (_NEEDS.get(kind) ?? []).filter((name) => !held.has(name)
    && !(kind === "DelayControl" && held.get("step") === true)); // `#1step` has no value
  const problems = needs.map((name) => `${where}: ${_a(kind)} needs ${_a(name)}`);
  problems.push(...Object.entries(CHOICES[kind] ?? {}).filter(([name, words]) => held.has(name)
    && !words.includes(held.get(name))).map(([name]) => `${where}: ${kind}.${name} cannot be ${repr(held.get(name))}`));
  problems.push(..._placed(kind, held, where));
  problems.push(..._own(kind, held).map((problem) => `${where}: ${problem}`));
  if (kind === "IfStatement" && held.has("alternative") && _dangles(held.get("consequence"))) {
    problems.push(`${where}: an if without else ends the consequence, and would take the else`);
  }
  return problems;
}

/** A term's problems, as the dialect whose union holds it validates it. */
function _validated(term: any): string[] {
  return _DIALECTS.get(term.as_schema().name).validate(term, _bound(term));
}

/** The problems of the outermost term or helper of the family that an item, a statement or a part holds: a term's,
 * as its dialect validates it; a helper's, or a kind's record held alone, its dialect's checks of it, and its terms'
 * as their dialect validates them. */
function _term_problems(value: any, tag: string, record: any): string[] {
  if (Terms.isTerm(value)) return _validated(value);
  const own = _FAMILY.get((record.as_schema().name as string).split(".")[2]!)!.problems(Terms.node(tag, record));
  return [...own, ...[..._terms(record, _HOLDERS)].flatMap((term) => _validated(term))];
}

function _validate(unit: any): string[] {
  const problems = _placed("SourceText", Objects.properties(unit), "");
  for (const [where, root, value, tag, record] of _records(unit)) {
    if (root === null) {
      const kind = _kind(record), held = Objects.properties(record);
      if (kind === "Error") problems.push(...Terms.invalidProblems("error", held).map((p) => `${where}: ${p}`));
      problems.push(..._rules(kind, held, where));
    } else if (root === where) {
      problems.push(..._term_problems(value, tag, record).map((p) => `${where}: ${p}`));
    }
  }
  return _unique(problems);
}

/** The problems of the source text at `path` as a tree, in source order, each once and located by its place: its
 * kinds' own rules, and its terms' problems as their dialects validate them. Throws LookupError where the workspace
 * holds no file at `path`. */
export function validate(store: any, path: string): string[] {
  return _read(store, path, validate_file);
}

/** `validate` of a source text's visitor, read within the caller's transaction. */
export function validate_file(unit: any): string[] {
  return _validate(unit);
}
