/**
 * Standards: the versions of TypeScript 5 the language `Programs.TypeScript5` covers, as data, the statement kinds
 * each has, and its statements' grammar clauses, which each allows or forbids.
 *
 * As the user decided for the port ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#decided),
 * question 4), each language is a singleton by name, owning its statement kinds, "its standards recorded as data, as for
 * C and C++"; and on which: "Use Typescript 5.0-5.9 to version the typescript5 standards." This records them as
 * mbse-expressions records its dialects' (mbse-basis [CAP-268: standards as tagged data](mbse:mbse-basis/docs/capabilities/CAP-268.md#decided)),
 * and what changes from one version to the next within a kind as grammar clauses (mbse-basis [grammar clauses by
 * version](mbse:mbse-basis/proposals/GRAMMAR-CLAUSES.md)):
 *
 * - `install` extends `Programs.TypeScript5.Language` with the adjacencies `standards`, through
 *   `Expressions.Framework.Covers`, and `grammar_clauses`, through `Expressions.Framework.Specifies`, and adds it to the
 *   framework's union of dialects, `Expressions.Framework.Dialect`, as the branch `programs_typescript5`, which both
 *   relations link. Run after `Programs.TypeScript5`'s install, in a transaction of its own; run again, it writes nothing.
 * - `define` writes the singleton `Programs.TypeScript5` covering TypeScript 5.0 to 5.9, each by its published name
 *   (`TypeScript 5.9`), an `Expressions.Framework.Standard` with its body (`com.microsoft`) and its version, and holding
 *   the statement, clause and member kinds it has (`Expressions.Framework.HasStandard`), by membership (`ONLY`), 5.0's
 *   entries flagged `before` and 5.9's `after` (`Framework.Standards.editions_spec`), so that TypeScript 5.10, which the
 *   data does not represent, is guessed to have what 5.9 has; and owning its grammar clauses by name (`GRAMMAR_CLAUSES`),
 *   each allowed or forbidden by each version, written by mbse-expressions' writer
 *   (`Framework.Standards.grammar_clauses_spec`). Run after `install`, in a transaction of its own; run again, it writes
 *   nothing. Its frame binds the language (`dialect`, the symbol it gives the writer), each version by its name spelled as
 *   an identifier (`TypeScript_5_9`) and each grammar clause by its index (`grammar_clause_0`).
 * - `prepare(store)` runs, each in a transaction of its own, mbse-expressions' `define`s for `TypeScript5`, `TypeScript
 *   Types` and `TypeScript Patterns` (which record the expression, type and pattern kinds each version has, and their
 *   terms' grammar clauses, and which `TypeScript5.store()` does not run), then `install` and `define`; it gives the
 *   store back. `Check` reads them.
 *
 * A kind's availability is then read as mbse-expressions' are (`Expressions.Framework.Standards`): `kinds(standard)`
 * lists a version's, and a kind is available in a version where some dialect's standard of that name lists it, or,
 * where a dialect does not represent the version, where its neighbours' flagged entries guess it is (`edition_has`);
 * a grammar clause, where `allows(standard, clause)` says so.
 *
 * The grammar clauses, each named as `Check` reports it, as the 0.3 language had them within TypeScript 5
 * (`TypeScript/Syntax.py`, `FEATURES`): `VariableDeclaration.declarationKind`'s `'using'` and `'await using'` (5.2),
 * `ImportDeclaration`'s, `ExportNamedDeclaration`'s and `ExportAllDeclaration`'s `attributes` (5.3), and
 * `ImportDeclaration.phase 'defer'` (5.9); and, beyond 0.3's data, a module's name as a string,
 * `ImportSpecifier.imported`, `ExportSpecifier.local` and `.exported` and `ExportAllDeclaration.exported` holding a
 * `literal` (`import { "a-b" as x }`, `export { x as "a-b" }`, `export * as "a-b" from`), which TypeScript 5.6 accepts
 * *(agent)*. TypeScript 5.0 to 5.9 removed nothing a statement holds: import assertions, `assert { ... }`, which
 * `--module nodenext` refuses from 5.8, are a compiler option's, and the tree holds attributes without their keyword, as
 * `Parse` reads them *(agent)*.
 *
 * Decided by the agent, each *(agent)*:
 *
 * - **The language owns its own standards and grammar clauses**, as each of mbse-expressions' dialects owns its own
 *   (`TypeScript Types` and `TypeScript Patterns` each own a "TypeScript 5.9", apart from `TypeScript5`'s), rather than
 *   tagging statement kinds with `Expressions.TypeScript.TypeScript5`'s; so each dialect's data stays its own, and they
 *   agree by designation.
 * - **Schema extension, here, for now**: `Programs.TypeScript5.Language` in `Statements` has neither adjacency and is
 *   not a branch of `Expressions.Framework.Dialect`, which `Covers` and `Specifies` require of what owns a standard or a
 *   grammar clause; `install` adds them by extension, as Python3's `Standards` does. Folding them into
 *   `Statements.install`, and `install`, `define` and the expression `define`s into `TypeScript5.INSTALLS`, is a change
 *   asked of the model.
 * - **Statement, clause and member kinds are tagged**, every one in every version: each is older than TypeScript 5.0
 *   (mbse-programs 0.3's `TypeScript/Syntax.py`: `accessor` 4.9, a static block 4.4), as mbse-expressions' TypeScript
 *   family finds of its own. So `ONLY` is empty, kept so that the membership is read as Python3's is. A program
 *   (`Programs.TypeScript5.Program`) is in every version, and the parts that hold no statement (a declarator, a
 *   specifier, a class's body) are parts of the statements that hold them; a part's grammar clauses are the language's
 *   (`ImportSpecifier.imported as a string`).
 * - **`TypeScript RegExp` is not read**: it covers editions of ECMA-262, not versions of TypeScript, and the user
 *   decided that the versions are TypeScript's alone ("no ECMAScript editions").
 */

import { Standards as FS } from "@mbse/expressions/Framework";
import * as TypeScriptPatterns from "@mbse/expressions/TypeScript/Patterns";
import * as TypeScriptExpressions from "@mbse/expressions/TypeScript/TypeScript5";
import * as TypeScriptTypes from "@mbse/expressions/TypeScript/Types";

import { KINDS, LANGUAGE, PARTS } from "./Statements.js";

/** The minor versions of TypeScript 5 the language covers: 5.0 to 5.9. */
export const MINORS: readonly number[] = Array.from({ length: 10 }, (_, minor) => minor);

/** The versions of TypeScript 5 it covers, oldest first, each by its name spelled as an identifier, as `define`'s frame
 * binds it (`TypeScript_5_9`). */
export const VERSIONS: readonly string[] = MINORS.map((minor) => `TypeScript_5_${minor}`);

/** The statement, clause and member kinds that are not in every version, each with the versions that have it, from
 * which `define` writes the kinds each version has: none, every kind being older than TypeScript 5.0. */
export const ONLY: ReadonlyMap<string, readonly string[]> = new Map();

/** Its statements' and parts' grammar clauses, each with the versions that allow it, every other forbidding it, named
 * as `Check` reports them: what a property's value makes available within a kind, keyed by its kind's name, a term's
 * kind by its tag in `TypeScript5` (`literal`). */
export const GRAMMAR_CLAUSES: readonly FS.GrammarClause[] = [
  ...["using", "await using"].map((word) => FS.values(`VariableDeclaration.declarationKind '${word}'`,
    "VariableDeclaration", "declarationKind", [word], VERSIONS.slice(2))),
  ...["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration"].map((kind) =>
    FS.present(`${kind}.attributes`, kind, "attributes", VERSIONS.slice(3))),
  FS.values("ImportDeclaration.phase 'defer'", "ImportDeclaration", "phase", ["defer"], VERSIONS.slice(9)),
  ...([["ImportSpecifier", "imported"], ["ExportSpecifier", "local"], ["ExportSpecifier", "exported"],
    ["ExportAllDeclaration", "exported"]] as const).map(([kind, name]) =>
    FS.kindsOf(`${kind}.${name} as a string`, kind, name, ["literal"], [], VERSIONS.slice(6))),
];

/** The singletons whose standards say which kinds and grammar clauses a TypeScript 5 program may hold: the language's
 * own, for its statements, then mbse-expressions' dialects, for the terms its statements hold. */
export const DIALECTS: readonly string[] = [LANGUAGE, "Expressions.TypeScript.TypeScript5",
  "Expressions.TypeScript.Types", "Expressions.TypeScript.Patterns"];

/** A version's published name, by which each dialect covers it: `TypeScript 5.9`. */
export function designation(minor: number): string {
  return `TypeScript 5.${minor}`;
}

/** `Programs.TypeScript5.Language` given the adjacencies `standards` (`Expressions.Framework.Covers`) and
 * `grammar_clauses` (`Expressions.Framework.Specifies`), and made a branch of `Expressions.Framework.Dialect`, by
 * schema extension: run after `Programs.TypeScript5`'s install, in a transaction of its own; run again, it writes
 * nothing. */
export function install(txn: any): any {
  const S = txn.Schemas, Framework = txn.Expressions.Framework;
  return txn.uid("mbse.Programs.TypeScript5.Standards/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([
    (p: any) => p
      .symbols({ Language: S.OfObject, Dialects: S.OfUnion })
      .spec([
        (_: any) => _.Language.name(`${LANGUAGE}.Language`).adjacencies({
          standards: (a: any) => a.relation([Framework.Covers]).me("dialect"),
          grammar_clauses: (a: any) => a.relation([Framework.Specifies]).me("dialect") }),
        (_: any) => _.Dialects.name("Expressions.Framework.Dialect").branches([
          (t: any) => t.name("programs_typescript5").schema([_.Language])]),
      ])]))]);
}

/** The versions of TypeScript 5 the singleton `Programs.TypeScript5` covers, by their published names (`standards`),
 * 5.0 to 5.9, each with its body, its version and the statement, clause and member kinds it has (`ONLY`), and its
 * grammar clauses by name (`grammar_clauses`), each allowed or forbidden by each version (`GRAMMAR_CLAUSES`). Run after
 * `install`, in a transaction of its own; run again, it writes nothing. */
export function define(txn: any): any {
  const Language = txn.Programs.TypeScript5.Language, Standard = txn.Expressions.Framework.Standard;
  const every = new Map<string, unknown>(KINDS.map((kind) => [kind, txn.Programs.TypeScript5[kind].as_schema()]));
  const parts = new Map<string, unknown>(PARTS.map((kind) => [kind, txn.Programs.TypeScript5[kind].as_schema()]));
  const terms = (txn.Expressions.TypeScript.TypeScript5.Term.as_schema().branches as { name: string; schema: unknown }[])
    .map((branch) => [branch.name, branch.schema] as [string, unknown]);
  const [clauses, specs] = FS.grammarClausesSpec(txn, "dialect", GRAMMAR_CLAUSES, new Map([...every, ...parts, ...terms]),
    [VERSIONS]);

  const version = (minor: number) => (_: any): any => _[VERSIONS[minor]!].bodies(["com.microsoft"]).revision(
    (r: any) => r.version(`5.${minor}`));

  const kinds = new Map(MINORS.map((minor) => [VERSIONS[minor]!, [...every].filter(
    ([kind]) => (ONLY.get(kind) ?? VERSIONS).includes(VERSIONS[minor]!)).map(([, schema]) => schema)]));

  return txn.uid("mbse.Programs.TypeScript5.define/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([
    (p: any) => p
      .symbols({ dialect: Language, ...Object.fromEntries(VERSIONS.map((version) => [version, Standard])), ...clauses })
      .spec([
        (_: any) => _.dialect.standards(Object.fromEntries(MINORS.map((minor) => [designation(minor),
          (e: any) => e.standard(_[VERSIONS[minor]!])]))),
        ...MINORS.map(version),
        // the kinds each version has, each entry flagged by what is true beyond it
        ...FS.editionsSpec([VERSIONS], kinds),
        // its statements' and parts' grammar clauses, each allowed or forbidden by each version
        ...specs,
      ])]))]);
}

/** `store`, holding `TypeScript5.INSTALLS`, given the data `Check` reads: mbse-expressions' `define`s for `TypeScript5`,
 * `TypeScript Types` and `TypeScript Patterns`, then `install` and `define`, each in a transaction of its own. Run
 * again, it writes nothing. */
export function prepare(store: any): any {
  for (const each of [TypeScriptExpressions.define, TypeScriptTypes.define, TypeScriptPatterns.define, install, define]) {
    store.transaction(each);
  }
  return store;
}
