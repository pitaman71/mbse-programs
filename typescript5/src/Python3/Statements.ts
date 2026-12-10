/**
 * Statements: Python 3's statement kinds, through 3.15, as value objects, as the user decided for the port
 * ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#stage-3-the-whole-tree-as-values)):
 * "the whole AST is value objects". A module, `Programs.Python3.Module`, is a `Programs.Framework.File`, a reference
 * object the workspace owns by its path, and holds its statements as one value, its `body`; each statement kind refines
 * `Programs.Framework.Statement`, and holds the statements of its blocks as its properties (`body`, `orelse`,
 * `finalbody`), its clauses too (`handlers`, `cases`). A list of statements is a `Programs.Python3.Body`, each element a
 * branch of the union `Programs.Python3.Statement`, tagged by its kind's name in lower case (`if`, `functiondef`,
 * `error`) *(agent, as mbse-expressions' dialects tag their kinds)*.
 *
 * A statement's expressions are mbse-expressions' terms, value objects its properties hold: a `Python3` term
 * (`Expressions.Python.Python3.Term`) where `ast` holds an expression; a `Python Types` term
 * (`Expressions.Python.Types.Term`) for an annotation, a return type, a type alias' value and a type parameter; a
 * `Python Patterns` term (`Expressions.Python.Patterns.Term`) for a case's pattern; and the `Python3` dialect's own
 * helpers for a function's parameters (`Arguments`) and a class's keywords (`Keyword`). A name a statement declares is a
 * string, as `ast` has it (`FunctionDef.name`, `Global.names`, `alias.name`), but a type alias' name, which `ast` makes a
 * `Name`, is a term. An `except` clause and a `case` are clauses, refining `Programs.Framework.Clause`, never statements,
 * as the user decided: a `try`'s `handlers` hold `Programs.Python3.Handler`s (an `ExceptHandler`), a `match`'s `cases`
 * `Programs.Python3.Case`s (a `MatchCase`). An import's aliases and a `with` statement's items are value objects. A
 * comment is a statement, `trailing` where it ends the line of the statement before it.
 *
 * Invalid syntax is `Programs.Python3.Error`, refining `Programs.Framework.Error`: its `text` as written, and the
 * statements recovered within it, its `body`. It may stand wherever a statement or a clause may, a branch `error` of
 * each union *(agent)*.
 *
 * Kinds follow `ast`'s names and properties, without `ctx`, `type_comment` and positions but for the line a statement
 * begins on (`line`, `Programs.Framework.Statement`'s); where a property is absent, it is absent (`Return.value`). Run
 * `install` after `Programs.Framework.Model.install` and mbse-expressions' `Python3`, `Python Types` and `Python Patterns`
 * installs, each in a transaction of its own; run again, it writes nothing.
 */

export const LANGUAGE = "Programs.Python3";

export const STATEMENTS: readonly string[] = ["Comment", "Expr", "Assign", "AugAssign", "AnnAssign", "Assert", "Pass",
  "Delete", "Return", "Raise", "Break", "Continue", "Import", "ImportFrom", "Global", "Nonlocal", "TypeAlias", "If",
  "While", "For", "AsyncFor", "Try", "TryStar", "With", "AsyncWith", "Match", "FunctionDef", "AsyncFunctionDef",
  "ClassDef"];
export const CLAUSES: readonly string[] = ["ExceptHandler", "MatchCase"];
export const KINDS: readonly string[] = [...STATEMENTS, ...CLAUSES];
export const CONTAINERS: readonly string[] = ["Terms", "TypeTerms", "Names", "Aliases", "WithItems", "Keywords", "Body",
  "Handlers", "Cases"];
export const UNIONS: readonly string[] = ["Statement", "Handler", "Case"];

/** Python 3's statement kinds, its module and its language's singleton, upserted. */
export function install(txn: any): any {
  const S = txn.Schemas, F = txn.Programs.Framework, E = txn.Expressions.Python;
  const T = E.Python3.Term, Ty = E.Types.Term, Pt = E.Patterns.Term;

  /** A statement or clause kind: a value object refining `Statement` or `Clause`, with its own properties, made within
   * its spec, given the spec's symbols, so that each container is the kind's own. */
  const kind = (name: string, properties: (_: any) => Record<string, any> = () => ({})) => {
    const base = CLAUSES.includes(name) ? F.Clause : F.Statement;
    return (_: any) => _[name].name(`${LANGUAGE}.${name}`).refines([base]).properties(properties(_));
  };

  /** A union of kinds, each tagged by its name in lower case, and the language's error. */
  const union = (name: string, kinds: readonly string[]) => (_: any) => _[name].name(`${LANGUAGE}.${name}`).branches([
    ...kinds.map((kind) => (t: any) => t.name(kind.toLowerCase()).schema([_[kind]])),
    (t: any) => t.name("error").schema([_.Error])]);

  /** A function's properties, async or not. */
  const fn = (_: any): Record<string, any> => ({
    decorator_list: _.Terms, name: S.OfStr, type_params: _.TypeTerms, args: E.Python3.Arguments, returns: Ty,
    body: _.Body });

  /** A `try`'s properties, with `*` or without. */
  const block = (_: any): Record<string, any> => ({ body: _.Body, handlers: _.Handlers, orelse: _.Body, finalbody: _.Body });

  /** A named container: a list, by index, of `element`. */
  const named = (name: string, element: (_: any) => any) => (_: any) =>
    _[name].name(`${LANGUAGE}.${name}`).index([S.OfInt]).element([element(_)]);

  return txn.uid("mbse.Programs.Python3/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
    .symbols({ Language: S.OfObject, Module: S.OfObject, Alias: S.OfObject, WithItem: S.OfObject, Error: S.OfObject,
      ...Object.fromEntries(CONTAINERS.map((name) => [name, S.OfContainer])),
      ...Object.fromEntries(UNIONS.map((name) => [name, S.OfUnion])),
      ...Object.fromEntries(KINDS.map((name) => [name, S.OfObject])) })
    .spec([
      (_: any) => _.Language.name(`${LANGUAGE}.Language`).ref(true).singleton(LANGUAGE),
      (_: any) => _.Module.name(`${LANGUAGE}.Module`).ref(true).refines([F.File]).properties({ body: _.Body }),
      (_: any) => _.Error.name(`${LANGUAGE}.Error`).refines([F.Error]).properties({ body: _.Body }),
      union("Statement", STATEMENTS), union("Handler", ["ExceptHandler"]), union("Case", ["MatchCase"]),
      named("Body", (_) => _.Statement), named("Handlers", (_) => _.Handler),
      named("Cases", (_) => _.Case),
      (_: any) => _.Alias.name(`${LANGUAGE}.Alias`).properties({ name: S.OfStr, asname: S.OfStr }),
      (_: any) => _.WithItem.name(`${LANGUAGE}.WithItem`).properties({ context_expr: T, optional_vars: T }),
      named("Terms", () => T), named("TypeTerms", () => Ty), named("Names", () => S.OfStr),
      named("Aliases", (_) => _.Alias), named("WithItems", (_) => _.WithItem),
      named("Keywords", () => E.Python3.Keyword),
      kind("Comment", () => ({ text: S.OfStr, trailing: S.OfBool })),
      kind("Expr", () => ({ value: T })),
      kind("Assign", (_) => ({ targets: _.Terms, value: T })),
      kind("AugAssign", () => ({ target: T, op: S.OfStr, value: T })),
      kind("AnnAssign", () => ({ target: T, annotation: Ty, value: T })),
      kind("Assert", () => ({ test: T, msg: T })),
      kind("Pass"), kind("Break"), kind("Continue"),
      kind("Delete", (_) => ({ targets: _.Terms })),
      kind("Return", () => ({ value: T })),
      kind("Raise", () => ({ exc: T, cause: T })),
      kind("Import", (_) => ({ is_lazy: S.OfBool, names: _.Aliases })),
      kind("ImportFrom", (_) => ({ is_lazy: S.OfBool, level: S.OfInt, module: S.OfStr, names: _.Aliases })),
      kind("Global", (_) => ({ names: _.Names })),
      kind("Nonlocal", (_) => ({ names: _.Names })),
      kind("TypeAlias", (_) => ({ name: T, type_params: _.TypeTerms, value: Ty })),
      kind("If", (_) => ({ test: T, body: _.Body, orelse: _.Body })),
      kind("While", (_) => ({ test: T, body: _.Body, orelse: _.Body })),
      kind("For", (_) => ({ target: T, iter: T, body: _.Body, orelse: _.Body })),
      kind("AsyncFor", (_) => ({ target: T, iter: T, body: _.Body, orelse: _.Body })),
      kind("Try", block), kind("TryStar", block),
      kind("ExceptHandler", (_) => ({ type: T, name: S.OfStr, body: _.Body })),
      kind("With", (_) => ({ items: _.WithItems, body: _.Body })),
      kind("AsyncWith", (_) => ({ items: _.WithItems, body: _.Body })),
      kind("Match", (_) => ({ subject: T, cases: _.Cases })),
      kind("MatchCase", (_) => ({ pattern: Pt, guard: T, body: _.Body })),
      kind("FunctionDef", fn),
      kind("AsyncFunctionDef", fn),
      kind("ClassDef", (_) => ({ decorator_list: _.Terms, name: S.OfStr, type_params: _.TypeTerms, bases: _.Terms,
        keywords: _.Keywords, body: _.Body })),
    ])]))]);
}
