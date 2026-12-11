/**
 * Model: the framework's schemas, which every language's syntax nodes are built on, independent of any language.
 *
 * As the user decided ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#stage-3-the-whole-tree-as-values)),
 * the whole tree is values: "the whole AST is value objects. It's lexically proportionate". A file is a reference object,
 * and holds its tree as one value, as a holder holds its root term; its statements, clauses and invalid syntax are value
 * objects nested within it, and expressions are mbse-expressions' terms, values too. `install` defines, in a store:
 *
 * - `Programs.Framework.Workspace`, a reference object whose singleton is `Programs.Framework.TheWorkspace`, owning its
 *   files by path through `Programs.Framework.Contains(workspace, path, file)`;
 * - `Programs.Framework.File`, a file or translation unit, owned by its workspace: each language's file refines it, with
 *   the property that holds its tree (`body`);
 * - `Programs.Framework.Provenance`, where a file came from (its name, path, repository and hash), owned by its file
 *   through `Programs.Framework.HasProvenance(file, provenance)`, one at most;
 * - `Programs.Framework.Statement`, a statement, a value object which each language's statement kinds refine;
 * - `Programs.Framework.Clause`, a clause: a part of a statement that its language's grammar allows only within that
 *   statement and that holds statements (Python's `except` and `case`), a value object which each language's clause kinds
 *   refine; never a statement, as the user decided: "I don't much like treating a clause as a statement when it can only
 *   appear in that place";
 * - `Programs.Framework.Error`, invalid syntax where a statement or a clause stands: the statement-level counterpart of
 *   mbse-expressions' `error` term, as the user decided that every language's parser keeps what it cannot read, never
 *   raising for it. It holds the source it spans, as written (`text`); each language's error refines it, with the
 *   statements its parser recovered within it (`body`) *(agent: the framework cannot name a language's statements)*.
 *
 * Each of `Statement`, `Clause` and `Error` has the line it begins on (`line`), 1-based, absent where it was built rather
 * than parsed. A node is found again by its place within its file's tree: nesting is ownership. Scopes are derived on
 * demand, as definitions are (`Definitions`), not stored.
 *
 * Run it in a transaction of its own (`store.transaction(install)`); run again, it writes nothing. A language's install
 * runs after it.
 */

export const WORKSPACE = "Programs.Framework.TheWorkspace";

/** The framework's schemas, upserted: run in a transaction of its own; run again, it writes nothing. */
export function install(txn: any): any {
  const S = txn.Schemas;
  return txn.uid("mbse.Programs.Framework/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
    .symbols({
      Workspace: S.OfObject, Contains: S.OfRelation, File: S.OfObject, Provenance: S.OfObject,
      HasProvenance: S.OfRelation, Statement: S.OfObject, Clause: S.OfObject, Error: S.OfObject })
    .spec([
      (_: any) => _.Workspace.name("Programs.Framework.Workspace").ref(true).singleton(WORKSPACE).adjacencies({
        files: (a: any) => a.relation([_.Contains]).me("workspace") }),
      (_: any) => _.Contains.name("Programs.Framework.Contains").links([
        (t: any) => t.name("workspace").schema([_.Workspace]), (t: any) => t.name("file").schema([_.File]),
      ]).properties({ path: S.OfStr }).uniques([["workspace", "path"], ["file"]]),
      (_: any) => _.File.name("Programs.Framework.File").ref(true).adjacencies({
        provenance: (a: any) => a.relation([_.HasProvenance]).me("file") }).adjacencies([
        (a: any) => a.name("workspace").relation([_.Contains]).me("file").owner(true)]),
      (_: any) => _.Provenance.name("Programs.Framework.Provenance").ref(true).properties({
        name: S.OfStr, path: S.OfStr, repository: S.OfStr, hash: S.OfStr }).adjacencies([
        (a: any) => a.name("file").relation([_.HasProvenance]).me("provenance").owner(true)]),
      (_: any) => _.HasProvenance.name("Programs.Framework.HasProvenance").links([
        (t: any) => t.name("file").schema([_.File]), (t: any) => t.name("provenance").schema([_.Provenance]),
      ]).uniques([["file"], ["provenance"]]),
      (_: any) => _.Statement.name("Programs.Framework.Statement").properties({ line: S.OfInt }),
      (_: any) => _.Clause.name("Programs.Framework.Clause").properties({ line: S.OfInt }),
      (_: any) => _.Error.name("Programs.Framework.Error").properties({ line: S.OfInt, text: S.OfStr }),
    ])]))]);
}
