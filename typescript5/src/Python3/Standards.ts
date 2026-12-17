/**
 * Standards: the versions of Python 3 the language `Programs.Python3` covers, as data, the statement kinds each has,
 * and its statements' grammar clauses, which each allows or forbids.
 *
 * As the user decided for the port ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#decided),
 * question 4), each language is a singleton by name, owning its statement kinds, "its standards recorded as data, as for
 * C and C++"; and a language "must correctly handle the closure of syntaxes across minor versions such as 3.11 - 3.14".
 * This records them as mbse-expressions records its dialects' (mbse-basis [CAP-268: standards as tagged data](mbse:mbse-basis/docs/capabilities/CAP-268.md#decided)),
 * and what changes from one version to the next within a kind as grammar clauses (mbse-basis [grammar clauses by
 * version](mbse:mbse-basis/proposals/GRAMMAR-CLAUSES.md), "No minimum versions": "PEP 614 removing a restriction is still
 * a conditional clause just with an opposite sense of version progression. That excludes having a "minimum version"
 * annotation which is hacky anyway"):
 *
 * - `install` extends `Programs.Python3.Language` with the adjacencies `standards`, through
 *   `Expressions.Framework.Covers`, and `grammar_clauses`, through `Expressions.Framework.Specifies`, and adds it to the
 *   framework's union of dialects, `Expressions.Framework.Dialect`, as the branch `programs_python3`, which both relations
 *   link. Run after `Programs.Python3`'s install, in a transaction of its own; run again, it writes nothing.
 * - `define` writes the singleton `Programs.Python3` covering Python 3.0 to 3.15, each by its published name (`Python
 *   3.12`), an `Expressions.Framework.Standard` with its body (`org.python`) and its version, and holding the statement
 *   and clause kinds it has (`Expressions.Framework.HasStandard`), by membership (`ONLY`), 3.0's entries flagged `before`
 *   and 3.15's `after` (`Framework.Standards.editions_spec`), so that Python 3.16, which the data does not represent, is
 *   guessed to have what 3.15 has; and owning its grammar clauses by name (`GRAMMAR_CLAUSES`), each allowed or forbidden
 *   by each version, written by mbse-expressions' writer (`Framework.Standards.grammar_clauses_spec`). Run after
 *   `install`, in a transaction of its own; run again, it writes nothing. Its frame binds the language (`dialect`, the
 *   symbol it gives the writer), each version by its name spelled as an identifier (`Python_3_12`) and each grammar clause
 *   by its index (`grammar_clause_0`).
 * - `prepare(store)` runs, each in a transaction of its own, mbse-expressions' `define`s for `Python3`, `Python Types`
 *   and `Python Patterns` (which record the expression, type and pattern kinds each version has, and their terms'
 *   grammar clauses, and which `Python3.store()` does not run), then `install` and `define`; it gives the store back.
 *   `Check` reads them.
 *
 * A kind's availability is then read as mbse-expressions' are (`Expressions.Framework.Standards`): `kinds(standard)`
 * lists a version's, and a kind is available in a version where some dialect's standard of that name lists it, or,
 * where a dialect does not represent the version, where its neighbours' flagged entries guess it is (`edition_has`);
 * a grammar clause, where `allows(standard, clause)` says so.
 *
 * The grammar clauses, each named as `Check` reports it: `Import.is_lazy` and `ImportFrom.is_lazy` (3.15), `AugAssign.op
 * '@'` (3.5), `FunctionDef`'s, `AsyncFunctionDef`'s and `ClassDef`'s `type_params` (3.12), and PEP 614's decorator,
 * nested, as the proposal has it: "Python 3.0 to 3.8 have "a decorator holds a dotted name, optionally called" (a `name`,
 * an `attribute` whose value is one, or a `call` whose function is one), Python 3.9 on "a decorator holds any term"". Each
 * of the three kinds has both, `<kind> with a decorator holding a dotted name, optionally called`, allowed by 3.0 to 3.8
 * and forbidden by 3.9 on, and `<kind> with a decorator holding any term`, forbidden by 3.0 to 3.8 and allowed by 3.9
 * on; the first holds a `variable`, or an `attribute` or a `call` taking the nested `attribute of a dotted name` or `call
 * of a dotted name`, which no version names. `Check` reads the two as alternatives of one production: a decorator is
 * fine in a version that allows either one it takes *(agent)*.
 *
 * And what Python 3.7 removed: the names `async` and `await`, which it reserved, where a statement declares them, a
 * definition's or an `except` clause's `name`, `global`'s and `nonlocal`'s `names` and an alias' `asname`
 * (`FunctionDef.name 'async' or 'await'`), allowed by 3.0 to 3.6, as mbse-expressions' `Python3` records them where a
 * term refers to them (`variable.name 'async' or 'await'`). An alias' `name` and a from-import's `module`, dotted names,
 * are not: a grammar clause says what a property's value is, not what a part of it is *(agent)*. Python 3.0 to 3.15
 * removed nothing else a statement holds; Python 2's `print` and `exec` statements were never Python 3's.
 *
 * Decided by the agent, each *(agent)*:
 *
 * - **The language owns its own standards and grammar clauses**, as each of mbse-expressions' dialects owns its own
 *   (`Python Types` and `Python Patterns` each own a "Python 3.12", apart from `Python3`'s), rather than tagging statement
 *   kinds with `Expressions.Python.Python3`'s; so each dialect's data stays its own, and they agree by designation. The
 *   nested grammar clauses of the decorator are the language's too, though their kinds (`attribute`, `call`) are
 *   `Python3`'s: a grammar clause is owned by the dialect whose grammar has the alternative.
 * - **Schema extension, here, for now**: `Programs.Python3.Language` in `Statements` has neither adjacency and is not a
 *   branch of `Expressions.Framework.Dialect`, which `Covers` and `Specifies` require of what owns a standard or a grammar
 *   clause; `install` adds them by extension, as mbse-expressions' dialects add theirs. Folding them into
 *   `Statements.install`, and `install`, `define` and the expression `define`s into `Python3.INSTALLS` (so that
 *   `Python3.store()` holds them), is a change asked of the model.
 * - **Only statement and clause kinds are tagged**: a module (`Programs.Python3.Module`) is in every version, and the
 *   value objects (`Alias`, `WithItem`) and named containers are parts of the statements that hold them.
 * - **A decorator holding any term** holds a term of any of `Python3`'s kinds but its extensions and invalid syntax
 *   (`ANY`).
 * - **An alias' grammar clauses are the language's**, `Programs.Python3.Alias` a part of the imports that hold it.
 */

import { Standards as FS, Terms } from "@mbse/expressions/Framework";
import * as PythonPatterns from "@mbse/expressions/Python/Patterns";
import * as PythonExpressions from "@mbse/expressions/Python/Python3";
import * as PythonTypes from "@mbse/expressions/Python/Types";

import { KINDS, LANGUAGE } from "./Statements.js";

/** The minor versions of Python 3 the language covers: 3.0 to 3.15. */
export const MINORS: readonly number[] = Array.from({ length: 16 }, (_, minor) => minor);

/** The versions of Python 3 it covers, oldest first, each by its name spelled as an identifier, as `define`'s frame
 * binds it (`Python_3_12`). */
export const VERSIONS: readonly string[] = MINORS.map((minor) => `Python_3_${minor}`);

/** The statement and clause kinds that are not in every version, each with the versions that have it, from which
 * `define` writes the kinds each version has: membership, no minimum version. */
export const ONLY: ReadonlyMap<string, readonly string[]> = new Map([
  ...["AsyncFor", "AsyncWith", "AsyncFunctionDef"].map((kind) => [kind, VERSIONS.slice(5)] as const),
  ["AnnAssign", VERSIONS.slice(6)], ["Match", VERSIONS.slice(10)], ["MatchCase", VERSIONS.slice(10)],
  ["TryStar", VERSIONS.slice(11)], ["TypeAlias", VERSIONS.slice(12)]]);

/** The kinds of term a decorator holding any term may hold: `Python3`'s, but its extensions and invalid syntax. */
export const ANY: readonly string[] = [...PythonExpressions.Expressions.DIALECT.kinds().keys()].filter(
  (tag) => !PythonExpressions.Expressions.EXTENSIONS.has(tag) && !Terms.INVALID_KINDS.has(tag));

const DEFINITIONS = ["FunctionDef", "AsyncFunctionDef", "ClassDef"];
const DOTTED = ["variable", "attribute"];
const RESERVED = ["async", "await"];
/** The names a statement or an alias declares, each by its kind and its property, an identifier or identifiers. */
const NAMED: readonly (readonly [string, string])[] = [
  ...[...DEFINITIONS, "ExceptHandler"].map((kind) => [kind, "name"] as const), ["Global", "names"], ["Nonlocal", "names"],
  ["Alias", "asname"]];

/** Its statements' grammar clauses, each with the versions that allow it, every other forbidding it, named as `Check`
 * reports them: what a property's value makes available within a statement kind, keyed by its kind's name, a nested
 * grammar clause's kind by its tag in `Python3` (`attribute`). */
export const GRAMMAR_CLAUSES: readonly FS.GrammarClause[] = [
  ...["Import", "ImportFrom"].map((kind) => FS.values(`${kind}.is_lazy`, kind, "is_lazy", [true], VERSIONS.slice(15))),
  FS.values("AugAssign.op '@'", "AugAssign", "op", ["@"], VERSIONS.slice(5)),
  ...DEFINITIONS.map((kind) => FS.present(`${kind}.type_params`, kind, "type_params", VERSIONS.slice(12))),
  // PEP 614: a restriction removed, a grammar clause 3.9 forbids and one it allows
  ...DEFINITIONS.map((kind) => FS.kindsOf(`${kind} with a decorator holding a dotted name, optionally called`, kind,
    "decorator_list", [...DOTTED, "call"], ["attribute of a dotted name", "call of a dotted name"], VERSIONS.slice(0, 9))),
  ...DEFINITIONS.map((kind) => FS.kindsOf(`${kind} with a decorator holding any term`, kind, "decorator_list", ANY, [],
    VERSIONS.slice(9))),
  // nested: no version names them
  FS.kindsOf("attribute of a dotted name", "attribute", "value", DOTTED, ["attribute of a dotted name"], null),
  FS.kindsOf("call of a dotted name", "call", "func", DOTTED, ["attribute of a dotted name"], null),
  // removed: the names `async` and `await`, which Python 3.7 reserved
  ...NAMED.map(([kind, name]) => FS.values(`${kind}.${name} 'async' or 'await'`, kind, name, RESERVED,
    VERSIONS.slice(0, 7))),
];

/** The singletons whose standards say which kinds and grammar clauses a Python 3 module may hold: the language's own,
 * for its statements, then mbse-expressions' dialects, for the terms its statements hold. */
export const DIALECTS: readonly string[] = [LANGUAGE, "Expressions.Python.Python3", "Expressions.Python.Types",
  "Expressions.Python.Patterns"];

/** A version's published name, by which each dialect covers it: `Python 3.12`. */
export function designation(minor: number): string {
  return `Python 3.${minor}`;
}

/** `Programs.Python3.Language` given the adjacencies `standards` (`Expressions.Framework.Covers`) and
 * `grammar_clauses` (`Expressions.Framework.Specifies`), and made a branch of `Expressions.Framework.Dialect`, by
 * schema extension: run after `Programs.Python3`'s install, in a transaction of its own; run again, it writes
 * nothing. */
export function install(txn: any): any {
  const S = txn.Schemas, Framework = txn.Expressions.Framework;
  return txn.uid("mbse.Programs.Python3.Standards/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
    .symbols({ Language: S.OfObject, Dialects: S.OfUnion })
    .spec([
      (_: any) => _.Language.name(`${LANGUAGE}.Language`).adjacencies({
        standards: (a: any) => a.relation([Framework.Covers]).me("dialect"),
        grammar_clauses: (a: any) => a.relation([Framework.Specifies]).me("dialect") }),
      (_: any) => _.Dialects.name("Expressions.Framework.Dialect").branches([
        (t: any) => t.name("programs_python3").schema([_.Language])]),
    ])]))]);
}

/** The versions of Python 3 the singleton `Programs.Python3` covers, by their published names (`standards`), 3.0
 * to 3.15, each with its body, its version and the statement and clause kinds it has (`ONLY`), and its grammar
 * clauses by name (`grammar_clauses`), each allowed or forbidden by each version (`GRAMMAR_CLAUSES`). Run after
 * `install`, in a transaction of its own; run again, it writes nothing. */
export function define(txn: any): any {
  const Language = txn.Programs.Python3.Language, Standard = txn.Expressions.Framework.Standard;
  const every = new Map<string, unknown>(KINDS.map((kind) => [kind, txn.Programs.Python3[kind].as_schema()]));
  const terms = (txn.Expressions.Python.Python3.Term.as_schema().branches as { name: string; schema: unknown }[])
    .map((branch) => [branch.name, branch.schema] as [string, unknown]);
  const [clauses, specs] = FS.grammarClausesSpec(txn, "dialect", GRAMMAR_CLAUSES,
    new Map([...every, ["Alias", txn.Programs.Python3.Alias.as_schema()], ...terms]), [VERSIONS]);

  const version = (minor: number) => (_: any): any => _[VERSIONS[minor]!].bodies(["org.python"]).revision(
    (r: any) => r.version(`3.${minor}`));

  const kinds = new Map(MINORS.map((minor) => [VERSIONS[minor]!, [...every].filter(
    ([kind]) => (ONLY.get(kind) ?? VERSIONS).includes(VERSIONS[minor]!)).map(([, schema]) => schema)]));

  return txn.uid("mbse.Programs.Python3.define/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
    .symbols({ dialect: Language, ...Object.fromEntries(VERSIONS.map((version) => [version, Standard])), ...clauses })
    .spec([
      (_: any) => _.dialect.standards(Object.fromEntries(MINORS.map((minor) => [designation(minor),
        (e: any) => e.standard(_[VERSIONS[minor]!])]))),
      ...MINORS.map(version),
      // the kinds each version has, each entry flagged by what is true beyond it
      ...FS.editionsSpec([VERSIONS], kinds),
      // its statements' grammar clauses, each allowed or forbidden by each version
      ...specs,
    ])]))]);
}

/** `store`, holding `Python3.INSTALLS`, given the data `Check` reads: mbse-expressions' `define`s for `Python3`,
 * `Python Types` and `Python Patterns`, then `install` and `define`, each in a transaction of its own. Run again, it
 * writes nothing. */
export function prepare(store: any): any {
  for (const each of [PythonExpressions.define, PythonTypes.define, PythonPatterns.define, install, define]) {
    store.transaction(each);
  }
  return store;
}
