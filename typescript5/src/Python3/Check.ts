/**
 * Check: which versions of Python 3 have the constructs a stored module uses, and whether it is a valid one.
 *
 * A module is a `Programs.Python3.Module` that `Programs.Framework.TheWorkspace` owns by its path, as `Parse` writes it.
 * Both functions read it, within the transaction open on `store` or, where none is, within one of their own, and write
 * nothing; each raises LookupError where the workspace holds no file at `path`.
 *
 * - `check(store, path, version)`: the problems of the constructs the module uses that `version` lacks, in source order,
 *   each once. `version` is a version of Python 3, as `(3, 12)` or by the name the language covers it by (`"Python
 *   3.12"`); LookupError where the language covers none such. The store must hold the standards (`Standards.prepare`).
 * - `validate(store, path)`: the module's problems as a tree, in source order: each kind's own rules, ported from the 0.3
 *   language's `check()` methods, and its terms' problems, as their dialects validate them.
 *
 * Each problem is located by its path from the module: a statement's is the property of what holds it and its index
 * there, from the module's `body` (`body[2]`, `body[0].orelse[0]`, `body[1].handlers[0]`); a statement's
 * property's, the statement's then the property, with its index where it holds a list (`body[0].value`,
 * `body[3].decorator_list[0]`). So: `body[2]: TypeAlias needs Python 3.12`, `body[0].value: namedexpr needs Python 3.8`.
 *
 * What a version has is read from data, as mbse-expressions records it (mbse-basis [CAP-268: standards as tagged data](mbse:mbse-basis/docs/capabilities/CAP-268.md#decided)):
 * a statement or clause kind is available where a standard of that version's name, among those `Programs.Python3`
 * covers, lists its schema (`Standards`); a term's kind, where one of those of `Python3`, `Python Types` or `Python
 * Patterns` does (`Standards.DIALECTS`). Where a dialect does not represent a version the language covers
 * (`Python Patterns`, Python 3.0 to 3.9, or a Python 3.16 written by hand in the language), whether it has a kind is
 * guessed from the dialect's neighbours' flagged entries (`Framework.Standards.edition_has`), as a grammar clause is,
 * below, and as C's `Check` reads a kind, as the user decided (mbse-basis [grammar clauses by
 * version](mbse:mbse-basis/proposals/GRAMMAR-CLAUSES.md), "Decided in stage 3", 1). A kind no standard lists (an
 * extension, invalid syntax, a helper) is not checked: `check` skips invalid syntax, a
 * `Programs.Framework.Error` and an `error` or `missing` term, which `validate` reports *(agent)*.
 * A kind's problem is `<kind> needs <the first version that has it>`: a statement's kind by its name (`TypeAlias`), a
 * term's by its tag (`namedexpr`).
 *
 * What a property's value makes available within a kind is data too, grammar clauses (mbse-basis [grammar clauses by
 * version](mbse:mbse-basis/proposals/GRAMMAR-CLAUSES.md)), read as mbse-expressions reads them
 * (`Expressions.Framework.Standards`): those a statement or a clause takes of the language's own (`Standards`:
 * `Import.is_lazy`, `AugAssign.op '@'`, `FunctionDef.type_params`, PEP 614's decorator, the names `async` and `await`,
 * ...), located at the property that holds what it says (`body[0].is_lazy`), or, where that property holds a list and
 * the grammar clause says what an element holds, at each element that took it, as `Framework.Standards.takes` gives them
 * (`body[2].decorator_list[0]`, `body[1].names[0]`); those an alias takes, the language's too, and those a term or a
 * helper takes of its dialect's (`Python3`'s `binop.op '@'`, `Python Types`' `typevar.default_value`, ...), located as
 * its kind's problem is. A grammar clause the target does not allow is `<its name> needs <the nearest version that allows
 * it>`, the first after the target, else the last before it *(agent)*: `body[2].decorator_list[0]: FunctionDef with a
 * decorator holding any term needs Python 3.9`, `body[0].name: FunctionDef.name 'async' or 'await' needs Python 3.6`.
 * Each dialect's version of the target's designation decides, by its own entries, else its neighbours' flagged `before`
 * and `after`; where a dialect does not represent the target (`Python Patterns`, Python 3.0 to 3.9), its neighbours'
 * flagged entries guess, as for one no dialect represents (`Framework.Standards.edition_allows`); else a grammar clause
 * is allowed.
 *
 * The grammar clauses a syntax node or a term takes at one place are alternatives of one production: the place is fine
 * in a version that allows one of them, and otherwise each is a problem *(agent)*. So PEP 614, which removed a
 * restriction: a dotted name, optionally called, takes both of a definition's decorator grammar clauses, Python 3.0 to
 * 3.8 allowing the one and 3.9 on the other, and is fine in each; any other term takes the second alone.
 *
 * What no grammar clause can say would stay code: nothing, of Python 3's. Not checked: an `except` clause's types
 * unparenthesized (3.14), which the tree does not record (`Parse` writes a `tuple` either way, the dialect's tuple not
 * recording whether it was parenthesized: a gap, reported to mbse-expressions); a dotted name one of whose parts is
 * `async` or `await` (`import a.async`, 3.0 to 3.6), a string the language's grammar clauses cannot see into
 * (`Standards`); and those names where a term declares them, a parameter's, a keyword argument's or an attribute's,
 * which mbse-expressions' `Python3` does not record (a gap, reported to mbse-expressions).
 *
 * `validate`'s rules, each the 0.3 rule where one stands, located at the statement:
 *
 * - what a kind needs: a property (`an If needs a test`), a list that is not empty (`an Assign needs a target`, `a Match
 *   needs a case`), a block holding a statement other than a comment (`a For needs a statement in its body`, and in its
 *   `orelse` and `finalbody` where it has them), and what goes together (`a Raise with a cause needs an exc`, `an
 *   ImportFrom needs a module or a level`, `a Try needs a handler or a finalbody`, `a Try with an orelse needs a
 *   handler`); an `AugAssign`'s `op` a binary operator;
 * - names: a name a statement declares (a definition's `name`, an `except` clause's, `global` and `nonlocal`'s, an
 *   alias' `asname`) an identifier that is not a keyword; an alias' `name` and an `ImportFrom`'s `module` dotted names of
 *   them, `*` an `ImportFrom`'s alias' name;
 * - invalid syntax, as the user decided that a parse keeps it and validation reports it (2026-11-17): each
 *   `Programs.Framework.Error`, `invalid syntax '<its text>'`, as mbse-expressions words an `error` term's
 *   (`Terms.invalid_problems`) *(agent)*, located at the error (`body[2]: invalid syntax 'x = = 1'`); an `Error` an
 *   empty text, `invalid syntax ''`, where a newline was missing; an `error` or `missing` term as its dialect validates
 *   it, below (`body[0].value: invalid syntax '(1 + )'`, `body[0].target: missing identifier`). So a caller who needs a
 *   clean tree validates it. An `Error` may stand wherever a statement or a clause may, and holds statements in its
 *   `body`, each of which is checked as one *(agent)*;
 * - terms: each term a statement holds, as its dialect validates it (`Python3.DIALECT.validate`, which reads `Python
 *   Types` and `Python Patterns` too): a `matchor` of two patterns, a `set` of an element, a lambda's parameters without
 *   annotations, ... The names a term refers to are taken as bound *(agent)*: binding them is the program's, which
 *   `Definitions` resolves, not a term's.
 *
 * Dropped, as the model now holds them: a property's type (`Identifier.spelling must be a str`), a child's category and
 * where a statement or a clause may stand (a `try`'s `handlers` hold only `except` clauses, a block no clause), which the
 * schemas check on write; `DottedName` and `Identifier` as nodes (a name is a string); and every
 * rule on terms, which mbse-expressions' dialects own (`ConcatenatedString`, `Set`, comprehensions, `Compare`, `BoolOp`,
 * `Lambda`, `JoinedStr` and `TemplateStr` prefixes, `MatchMapping`, `MatchClass`, `MatchOr`).
 */

import { Objects, Standards as ExpressionStandards, Terms } from "@mbse/expressions/Framework";
import { Domains, Expressions as PythonExpressions } from "@mbse/expressions/Python/Python3";
import { Errors, Repr } from "@mbse/schemas/Framework";

import { WORKSPACE } from "../Framework/Model.js";
import { DIALECTS, designation } from "./Standards.js";
import { LANGUAGE } from "./Statements.js";

const { LookupError } = Errors;
const { repr } = Repr;

/** A version of Python 3, as Python's tuple: `[3, 12]`. */
export type Version = readonly number[];

// --- Reading ---

/** A statement's or a clause's kind: its schema's name, without its language's (`If`). */
function _kind(node: any): string {
  return (node.as_schema().name as string).split(".").pop()!;
}

/** The properties that hold statements, clauses or errors, in source order: a module's, a statement's, a clause's and an
 * error's. */
const _BLOCK: readonly string[] = ["body", "handlers", "orelse", "finalbody", "cases"];

/** The statements, clauses and errors a module, a statement, a clause or an error holds, each its property, its
 * index and its record, in source order. */
function _children(node: any): [string, number, any][] {
  const held = Objects.properties(node);
  return _BLOCK.filter((name) => held.has(name)).flatMap((name) => (held.get(name) as Objects.Listed).values.map(
    (element, index) => [name, index, Terms.kindOf(element)[1]] as [string, number, any]));
}

/** `read` of the module at `path`, within a transaction of its own, so called with none open on `store`, as the
 * user decided that whether one is open is no flag on the store (mbse-basis CAP-315). */
function _module(store: any, path: string, read: (module: any) => string[]): string[] {
  return store.transaction((_txn: any = null) =>
    read(store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}

/** Every statement and clause of a module, each its path, itself and its parent, parents first, in source order. */
function* _statements(module: any): Generator<[string, any, any]> {
  const stack: [string, any, any][] = _children(module).reverse().map(
    ([prop, index, child]) => [`${prop}[${index}]`, child, module]);
  while (stack.length > 0) {
    const [where, node, parent] = stack.pop()!;
    yield [where, node, parent];
    stack.push(..._children(node).reverse().map(
      ([prop, index, child]) => [`${where}.${prop}[${index}]`, child, node] as [string, any, any]));
  }
}

/** A statement's properties that are set, but its line and the statements it holds, each by its path from the
 * statement (`.value`, `.targets[1]`) and what it holds: a list's elements each by its index. */
function* _properties(node: any): Generator<[string, any]> {
  for (const [name, held] of Objects.properties(node)) {
    if (name === "line" || _BLOCK.includes(name)) continue;
    if (held instanceof Objects.Listed) {
      yield* held.values.map((element, i) => [`.${name}[${i}]`, element] as [string, any]);
    } else {
      yield [`.${name}`, held];
    }
  }
}

function _a(noun: string): string {
  return `${"aeiou".includes(noun[0]!.toLowerCase()) ? "an" : "a"} ${noun}`;
}

function _unique(problems: string[]): string[] {
  return [...new Set(problems)];
}

// --- Terms ---

/** Every term and helper within what a property holds, and every value object holding them (an `Arguments`, a
 * `Keyword`, an `Alias`, a `WithItem`), each its tag (a helper's, its schema's name's last part in lower case) and its
 * record, parents first, in order; none within a scalar. */
function* _records(value: any): Generator<[string, any]> {
  if (value instanceof Objects.Listed) {
    for (const element of value.values) yield* _records(element);
    return;
  }
  let tag: string, record: any;
  if (Terms.isTerm(value)) {
    [tag, record] = Terms.kindOf(value);
  } else if (Objects.isObject(value)) {
    [tag, record] = [(value.as_schema().name as string).split(".").pop()!.toLowerCase(), value];
  } else {
    return; // a scalar
  }
  yield [tag, record];
  for (const held of Objects.properties(record).values()) yield* _records(held);
}

// --- Versions ---

/** Python's ordering of tuples of integers. */
function _compare(a: Version, b: Version): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return a.length - b.length;
}

/** A stored standard's version, from its revision: [3, 12]. */
function _version(standard: any): Version {
  return String((ExpressionStandards.properties(standard).get("revision") as [string, unknown])[1]).split(".")
    .map((part) => Number.parseInt(part, 10));
}

/** Where within a syntax node or a term a grammar clause it takes holds what it says, as `takes` gives the elements
 * that took it: its property (`.op`), or each element that did (`.decorator_list[1]`). */
function _places(prop: string, indices: readonly number[] | null): string[] {
  return indices === null ? [`.${prop}`] : indices.map((i) => `.${prop}[${i}]`);
}

/** What the store's standards say: the target version, the versions the language covers, each kind a standard
 * lists, by its schema's name, with its schema and the dialects whose standards list it, and each dialect's grammar
 * clauses and its standard of the target's name. A kind and a grammar clause are each read against its dialect's
 * version of each version's name, or, where its dialect does not represent it, guessed from the dialect's flagged
 * neighbours by revision (`Framework.Standards.edition_has`, `Framework.Standards.edition_allows`), as C's `Check`
 * reads them: so a version the language covers and its dialects do not, a hand-written Python 3.16, has the
 * kinds its nearest neighbour has, as the user decided. */
class _Availability {
  readonly target: Version;
  readonly name: string;
  readonly revision: [string, unknown];
  readonly editions: [string, [string, unknown], Version][];
  readonly listed = new Map<string, [unknown, Map<string, any>]>();
  readonly having = new Map<string, Version[]>();
  readonly grammar = new Map<string, [any, Set<string>]>();

  constructor(store: any, version: Version | string) {
    const language = store.singleton(LANGUAGE);
    const shown = typeof version === "string" ? repr(version) : repr(new Repr.Tuple(version.map(BigInt)));
    const tag = typeof version !== "string" && version[0] === 3 ? designation(version[1]!)
      : typeof version === "string" ? version : shown;
    const target = ExpressionStandards.find(language, tag);
    if (target === null) {
      throw new LookupError(`${LANGUAGE} covers no version ${shown}: run Standards.prepare on the store`);
    }
    this.target = _version(target);
    this.name = String(ExpressionStandards.designationOf(target));
    this.revision = ExpressionStandards.properties(target).get("revision") as [string, unknown];
    this.editions = [...ExpressionStandards.standards(language)].map(([name, own]) =>
      [name, ExpressionStandards.properties(own).get("revision") as [string, unknown], _version(own)]);
    for (const dialect of DIALECTS) {
      const singleton = store.singleton(dialect);
      const standards = ExpressionStandards.standards(singleton);
      if (standards.size === 0) throw new LookupError(`${dialect} covers no version: run Standards.prepare on the store`);
      for (const standard of standards.values()) {
        for (const kind of ExpressionStandards.kinds(standard) as { name: string }[]) {
          if (!this.listed.has(kind.name)) this.listed.set(kind.name, [kind, new Map()]);
          this.listed.get(kind.name)![1].set(dialect, singleton);
        }
      }
      const kinds = new Set([...ExpressionStandards.grammarClauses(singleton).values()].map(
        (clause) => (ExpressionStandards.grammarClause(clause).get("kind") as { name: string }).name));
      this.grammar.set(dialect, [singleton, kinds]);
    }
  }

  /** The problem of a kind, by its schema's name, that the target lacks: none where it has it, or where no
   * standard lists it. Each version the language covers has it where a dialect listing it has it in that version,
   * or, not representing that version, is guessed to (`Framework.Standards.edition_has`), as C's `Check` reads it;
   * its problem names the first that has it. */
  kind(schema: string, what: string): string[] {
    const listed = this.listed.get(schema);
    if (listed === undefined) return [];
    if (!this.having.has(schema)) {
      const [kind, singletons] = listed;
      this.having.set(schema, this.editions.filter(([name, revision]) => [...singletons.values()].some(
        (singleton) => ExpressionStandards.editionHas(singleton, name, revision, kind)))
        .map(([, , version]) => version));
    }
    const having = this.having.get(schema)!;
    if (having.some((each) => _compare(each, this.target) === 0)) return [];
    const first = [...having].sort(_compare)[0]!; // Python's min
    return [`${what} needs Python ${first.join(".")}`];
  }

  /** The version nearest the target that allows a grammar clause: the first after it, else the last before it. */
  nearest(dialect: any, clause: any): string {
    const standards = ExpressionStandards.standards(dialect);
    const allowing = [...standards].filter(([, standard]) => ExpressionStandards.allows(standard, clause))
      .map(([name, standard]) => [_version(standard), name] as [Version, string])
      .sort(([a], [b]) => _compare(a, b));
    const later = allowing.filter(([at]) => _compare(at, this.target) > 0).map(([, name]) => name);
    return later.length > 0 ? later[0]! : allowing[allowing.length - 1]![1];
  }

  /** The problems of the grammar clauses of `dialect` that a syntax node or a term takes and the target lacks,
   * each with its place within it (`_places`): those taken at one place are alternatives, the place fine where
   * the target allows one of them. */
  clauses(dialect: string, record: any): [string, string][] {
    const [singleton, kinds] = this.grammar.get(dialect)!;
    if (!kinds.has(record.as_schema().name)) return [];
    const places = new Map<string, any[]>();
    for (const [clause, indices] of ExpressionStandards.takes(singleton, record)) {
      for (const place of _places(ExpressionStandards.grammarClause(clause).get("property") as string, indices)) {
        if (!places.has(place)) places.set(place, []);
        places.get(place)!.push(clause);
      }
    }
    return [...places].filter(([, taken]) => !taken.some((each) => this.allows(singleton, each))).flatMap(
      ([place, taken]) => taken.map((clause) => [place,
        `${ExpressionStandards.grammarClauseName(clause)} needs ${this.nearest(singleton, clause)}`] as [string, string]));
  }

  /** Whether the target allows a grammar clause of a dialect: by the dialect's own version of its designation,
   * or, where the dialect does not represent it, as its neighbours' flagged entries guess
   * (`Framework.Standards.edition_allows`). */
  allows(dialect: any, clause: any): boolean {
    return ExpressionStandards.editionAllows(dialect, this.name, this.revision, clause);
  }
}

function _check(available: _Availability, module: any): string[] {
  const problems: string[] = [];
  for (const [where, node] of _statements(module)) {
    problems.push(...available.kind(node.as_schema().name, _kind(node)).map((problem) => `${where}: ${problem}`));
    problems.push(...available.clauses(LANGUAGE, node).map(([place, problem]) => `${where}${place}: ${problem}`));
    for (const [at, held] of _properties(node)) {
      for (const [tag, record] of _records(held)) {
        const found = available.kind(record.as_schema().name, tag);
        found.push(...DIALECTS.flatMap((dialect) => available.clauses(dialect, record).map(([, problem]) => problem)));
        problems.push(...found.map((problem) => `${where}${at}: ${problem}`));
      }
    }
  }
  return _unique(problems);
}

/** The problems of the constructs the module at `path` uses that `version` lacks, in source order, each once and
 * located by its path: `body[2]: TypeAlias needs Python 3.12`. `version` is `[3, minor]` or a name the language
 * covers a version by (`"Python 3.12"`). Throws LookupError where the workspace holds no file at `path`, or the
 * language covers no such version (the store not prepared, `Standards.prepare`, among them). */
export function check(store: any, path: string, version: Version | string): string[] {
  return _module(store, path, (module) => check_file(store, module, version));
}

/** `check` of a module's visitor, a `Programs.Python3.Module` of `store`, read within the caller's transaction. */
export function check_file(store: any, module: any, version: Version | string): string[] {
  return _check(new _Availability(store, version), module);
}

// --- Validity ---

/** The blocks of statements each kind holds, the first of which needs a statement other than a comment, and the others,
 * where they hold any, too (a module's may be empty). */
const _BLOCKS: ReadonlyMap<string, readonly string[]> = new Map([
  ["If", ["body", "orelse"]], ["While", ["body", "orelse"]], ["For", ["body", "orelse"]],
  ["AsyncFor", ["body", "orelse"]], ["Try", ["body", "orelse", "finalbody"]],
  ["TryStar", ["body", "orelse", "finalbody"]], ["ExceptHandler", ["body"]], ["With", ["body"]],
  ["AsyncWith", ["body"]], ["MatchCase", ["body"]], ["FunctionDef", ["body"]], ["AsyncFunctionDef", ["body"]],
  ["ClassDef", ["body"]], ["Module", ["body"]]]);

/** The properties each kind needs set. */
const _NEEDS: ReadonlyMap<string, readonly string[]> = new Map([
  ["Expr", ["value"]], ["Assign", ["value"]], ["AugAssign", ["target", "op", "value"]],
  ["AnnAssign", ["target", "annotation"]], ["Assert", ["test"]], ["TypeAlias", ["name", "value"]], ["If", ["test"]],
  ["While", ["test"]], ["For", ["target", "iter"]], ["AsyncFor", ["target", "iter"]], ["Match", ["subject"]],
  ["MatchCase", ["pattern"]], ["FunctionDef", ["name", "args"]], ["AsyncFunctionDef", ["name", "args"]],
  ["ClassDef", ["name"]]]);

/** The list each kind needs not empty, and what it needs, by name. */
const _LISTS: ReadonlyMap<string, readonly [string, string]> = new Map([
  ["Assign", ["targets", "a target"]], ["Delete", ["targets", "a target"]], ["Import", ["names", "a name"]],
  ["ImportFrom", ["names", "a name"]], ["Global", ["names", "a name"]], ["Nonlocal", ["names", "a name"]],
  ["With", ["items", "an item"]], ["AsyncWith", ["items", "an item"]]]);

/** Python's keywords, `keyword.kwlist`: not identifiers. Its soft keywords are. */
const _KEYWORDS: ReadonlySet<string> = new Set([
  "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del",
  "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal",
  "not", "or", "pass", "raise", "return", "try", "while", "with", "yield"]);

function _identifier(name: string): string[] {
  if (!PythonExpressions.isIdentifier(name)) return [`${repr(name)} is not an identifier`];
  return _KEYWORDS.has(name) ? [`${repr(name)} is a keyword`] : [];
}

function _dotted_name(name: string): string[] {
  return name.split(".").flatMap(_identifier);
}

/** The problems of the names a statement declares, each by the path of the property that holds it. */
function _names(kind: string, held: ReadonlyMap<string, any>): [string, string][] {
  const found: [string, string][] = [];
  if (["FunctionDef", "AsyncFunctionDef", "ClassDef", "ExceptHandler"].includes(kind) && held.has("name")) {
    found.push(..._identifier(held.get("name")).map((p) => [".name", p] as [string, string]));
  }
  if (["Global", "Nonlocal"].includes(kind) && held.has("names")) {
    found.push(...(held.get("names") as Objects.Listed).values.flatMap((name, i) =>
      _identifier(name as string).map((p) => [`.names[${i}]`, p] as [string, string])));
  }
  if (["Import", "ImportFrom"].includes(kind) && held.has("names")) {
    for (const [i, alias] of (held.get("names") as Objects.Listed).values.entries()) {
      const parts = Objects.properties(alias);
      const name = parts.get("name") as string | undefined, asname = parts.get("asname") as string | undefined;
      if (name === undefined) {
        found.push([`.names[${i}]`, "an alias needs a name"]);
      } else if (!(kind === "ImportFrom" && name === "*")) {
        found.push(..._dotted_name(name).map((p) => [`.names[${i}]`, p] as [string, string]));
      }
      found.push(...(asname === undefined ? [] : _identifier(asname)).map((p) => [`.names[${i}]`, p] as [string, string]));
    }
  }
  if (kind === "ImportFrom" && held.has("module")) {
    found.push(..._dotted_name(held.get("module")).map((p) => [".module", p] as [string, string]));
  }
  return found;
}

/** A statement's own problems, given its kind, its properties that are set and its children by property. */
function _rules(kind: string, held: ReadonlyMap<string, any>, children: ReadonlyMap<string, any[]>): string[] {
  const problems = (_NEEDS.get(kind) ?? []).filter((name) => !held.has(name)).map(
    (name) => `${_a(kind)} needs ${_a(name)}`);
  const list = _LISTS.get(kind);
  if (list !== undefined && !held.has(list[0])) problems.push(`${_a(kind)} needs ${list[1]}`);
  if (kind === "AugAssign" && held.has("op") && !Domains.BINOP.has(held.get("op"))) {
    problems.push(`AugAssign.op cannot be ${repr(held.get("op"))}`);
  }
  if (kind === "Raise" && held.has("cause") && !held.has("exc")) problems.push("a Raise with a cause needs an exc");
  if (kind === "ImportFrom" && !held.has("module") && !held.get("level")) {
    problems.push("an ImportFrom needs a module or a level");
  }
  if (kind === "Match" && !children.get("cases")) problems.push("a Match needs a case");
  for (const [i, block] of (_BLOCKS.get(kind) ?? []).entries()) {
    const statements = children.get(block) ?? [];
    if ((i === 0 || statements.length > 0) && statements.every((s) => _kind(s) === "Comment")) {
      problems.push(`${_a(kind)} needs a statement in its ${block}`);
    }
  }
  if (kind === "Try" || kind === "TryStar") {
    if (!children.get("handlers") && !children.get("finalbody")) {
      problems.push(`${_a(kind)} needs a handler or a finalbody`);
    } else if (children.get("orelse") && !children.get("handlers")) {
      problems.push(`${_a(kind)} with an orelse needs a handler`);
    }
  }
  return problems;
}

/** The terms a property holds: itself, or a list's, or a value object's, in order. */
function* _terms(held: any): Generator<any> {
  if (held instanceof Objects.Listed) {
    for (const element of held.values) yield* _terms(element);
  } else if (Terms.isTerm(held)) {
    yield held;
  } else if (Objects.isObject(held)) {
    for (const value of Objects.properties(held).values()) yield* _terms(value);
  }
}

/** The names a term refers to or binds, taken as bound. */
function _bound(term: any): Set<string> {
  const found = new Set<string>();
  for (const t of Terms.walk(term)) {
    const name = Terms.nameOf(t);
    if (typeof name === "string") found.add(name);
  }
  return found;
}

function _validate(module: any): string[] {
  const problems: string[] = [];
  for (const [where, node] of _statements(module)) {
    const kind = _kind(node), held = Objects.properties(node);
    const children = new Map<string, any[]>();
    for (const [prop, , child] of _children(node)) {
      if (!children.has(prop)) children.set(prop, []);
      children.get(prop)!.push(child);
    }
    if (kind === "Error") problems.push(...Terms.invalidProblems("error", held).map((p) => `${where}: ${p}`));
    problems.push(..._rules(kind, held, children).map((p) => `${where}: ${p}`));
    problems.push(..._names(kind, held).map(([at, p]) => `${where}${at}: ${p}`));
    for (const [at, value] of _properties(node)) {
      for (const term of _terms(value)) {
        problems.push(...PythonExpressions.DIALECT.validate(term, _bound(term)).map((p) => `${where}${at}: ${p}`));
      }
    }
  }
  return problems;
}

/** The problems of the module at `path` as a tree, in source order, each located by its path: its kinds' own rules,
 * and its terms' problems as their dialects validate them. Throws LookupError where the workspace holds no file at
 * `path`. */
export function validate(store: any, path: string): string[] {
  return _module(store, path, validate_file);
}

/** `validate` of a module's visitor, read within the caller's transaction. */
export function validate_file(module: any): string[] {
  return _validate(module);
}
