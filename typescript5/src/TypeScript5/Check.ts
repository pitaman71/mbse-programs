/**
 * Check: which versions of TypeScript 5 have the constructs a stored program uses, and whether it is a valid one.
 *
 * A program is a `Programs.TypeScript5.Program` that `Programs.Framework.TheWorkspace` owns by its path, as `Parse` writes
 * it. Both functions read it, within the transaction open on `store` or, where none is, within one of their own, and
 * write nothing; each raises LookupError where the workspace holds no file at `path`.
 *
 * - `check(store, path, version)`: the problems of the constructs the program uses that `version` lacks, in source order,
 *   each once. `version` is a version of TypeScript 5, as `(5, 9)` or by the name the language covers it by
 *   (`"TypeScript 5.9"`); LookupError where the language covers none such. The store must hold the standards
 *   (`Standards.prepare`).
 * - `validate(store, path)`: the program's problems as a tree, in source order: each kind's own rules, ported from the 0.3
 *   language's `check()` methods and its validation, and its terms' problems, as their dialects validate them.
 *
 * Each problem is located by its place in the program's value, as `Definitions` anchors it, its steps joined by `.` as
 * Python3's `Check` joins them *(agent)*: a statement's, clause's or member's is the property of what holds it, with its
 * index where that holds a list, from the program's `body` (`body[2]`, `body[0].consequent`, `body[1].handler`,
 * `body[3].body.body[0]`, a class's member); a part's that holds no statement, its statement's then its property
 * (`body[0].declarations[1]`, `body[4].specifiers[0]`), and a grammar clause's, its property's (`body[0].phase`); a term's, the place of the outermost term, helper or part of
 * mbse-expressions' that holds it, within its statement or its part (`body[0].expression`,
 * `body[0].declarations[0].init`, `body[2].returnType`). Statements within a term, a function's or an arrow's `block`
 * and a class expression's `classBody`, are located through the term's place, as `Definitions` anchors them: the block
 * is `body[0].declarations[0].init.block`, its statements `body[0].declarations[0].init.block.body[1]`, and a class
 * expression's members `body[0].expression.classBody.body[2]`. So: `body[2].declarationKind:
 * VariableDeclaration.declarationKind 'using' needs TypeScript 5.2`, `body[0].expression: importexpression.options needs TypeScript 5.3`. mbse-expressions' term
 * readers stop where a term holds statements (`Terms.boundaries`): this module reads records itself
 * (`Objects.properties`, `Terms.kind_of`), as `Definitions` does, and reads what a block or a class body holds as
 * statements.
 *
 * What a version has is read from data, as mbse-expressions records it (mbse-basis [CAP-268: standards as tagged data](mbse:mbse-basis/docs/capabilities/CAP-268.md#decided)):
 * a statement, clause or member kind is available where a standard of that version's name, among those
 * `Programs.TypeScript5` covers, lists its schema (`Standards`); a term's kind, where one of those of `TypeScript5`,
 * `TypeScript Types` or `TypeScript Patterns` does (`Standards.DIALECTS`). Every kind is in every version of TypeScript 5.
 * Where a dialect does not represent a version the language covers (a TypeScript 5.10 written by hand in the
 * language), whether it has a kind is guessed from the dialect's neighbours' flagged entries
 * (`Framework.Standards.edition_has`), as a grammar clause is, below, and as C's `Check` reads a kind, as the user
 * decided (mbse-basis [grammar clauses by version](mbse:mbse-basis/proposals/GRAMMAR-CLAUSES.md), "Decided in stage 3",
 * 1). A kind no standard lists is not checked: JSX, an extension outside every version, as mbse-expressions'
 * `TypeScript5` marks it, a part or a helper, and invalid syntax, a `Programs.TypeScript5.Error` and an `error` or
 * `missing` term, which `validate` reports *(agent)*. A kind's problem is `<kind> needs <the first version that has
 * it>`: a statement's kind by its name (`AccessorProperty`), a term's by its tag (`importexpression`).
 *
 * What a property's value makes available within a kind is data too, grammar clauses (mbse-basis [grammar clauses by
 * version](mbse:mbse-basis/proposals/GRAMMAR-CLAUSES.md)), read as mbse-expressions reads them
 * (`Expressions.Framework.Standards`): those a statement, a clause, a member or a part takes of the language's own
 * (`Standards`: `VariableDeclaration.declarationKind 'using'`, `ImportDeclaration.attributes`, `ImportSpecifier.imported
 * as a string`, ...), located at the property that holds what it says (`body[0].declarationKind`); and those a term or
 * a helper takes of its dialect's (`TypeScript5`'s `importexpression.options` and `importexpression.phase 'defer'`,
 * `TypeScript Types`' `tsimporttype.options`), located as its kind's problem is. A grammar clause the target does not
 * allow is `<its name> needs <the nearest version that allows it>`, the first after the target, else the last before it
 * *(agent)*: `body[0].declarationKind: VariableDeclaration.declarationKind 'using' needs TypeScript 5.2`. Each dialect's
 * version of the target's designation decides, by its own entries, else its neighbours' flagged `before` and `after`;
 * where a dialect does not represent the target, its neighbours' flagged entries guess, as for one no dialect represents
 * (`Framework.Standards.edition_allows`); else a grammar clause is allowed. The grammar clauses taken at one
 * place are alternatives of one production, the place fine in a version that allows one of them, as Python3's `Check`
 * reads them *(agent)*. What arrived before 5.0, as `accessor`, decorators, `satisfies`, `export type *` and `const` type
 * parameters, every version has.
 *
 * What no grammar clause can say stays code, each with its reason: nothing, of TypeScript 5's.
 *
 * `validate`'s rules, each the 0.3 rule where one stands, located at the statement, clause, member or part:
 *
 * - what a kind needs: a property, as 0.3's validation required each that is not optional (`an IfStatement needs a
 *   test`, `a MethodDefinition needs a key`, `an ImportSpecifier needs an imported`), a list that is not empty (`a
 *   VariableDeclaration needs a declarator`), and what goes together (`a TryStatement needs a handler or a finalizer`, a
 *   `VariableDeclarator`'s `definite` a name with a type annotation); a kind's word one of its choices
 *   (`VariableDeclaration.declarationKind cannot be 'val'`); and the dangling `else`, an `if` without one ending the
 *   consequent of an `if` with one;
 * - invalid syntax, as the user decided that a parse keeps it and validation reports it: each
 *   `Programs.TypeScript5.Error`, `invalid syntax '<its text>'`, as mbse-expressions words an `error` term's
 *   (`Terms.invalid_problems`), located at the error; an `error` or `missing` term as its dialect validates it, below.
 *   An `Error` may stand wherever a statement, a clause or a member may, and holds statements in its `body`, each of
 *   which is checked as one *(agent)*;
 * - terms: each term a statement or a part holds, as its dialect validates it (`TypeScript5.DIALECT.validate`, which
 *   reads `TypeScript Types` and `TypeScript Patterns` too); a helper or a kind's record a statement holds alone (an
 *   annotation, type parameters, a class's name, an interface's member), by its own checks (`Nodes.check`) and its terms
 *   as their dialect validates them. The names a term refers to are taken as bound *(agent)*: binding them is the
 *   program's, which `Definitions` resolves, not a term's.
 *
 * Dropped, as the model now holds them: a property's type and a child's category, and where a statement, a clause or a
 * member may stand (a `switch`'s `cases` hold only cases, a class's body only members), which the schemas check on write;
 * every rule on terms, which mbse-expressions' dialects own (an identifier's name, a template's quasis, a sequence's and
 * a union's members, type parameters, a literal's spelling). Not checked: JSX in a `.ts` file and `<T>x` in a `.tsx`
 * one, which `Parse` decides by the path, and `import.defer(...)`, which tree-sitter-typescript 0.23 does not read (`Parse`
 * keeps it an `error` term), so that only a written tree holds it.
 *
 */

import { Objects, Standards as ExpressionStandards, Terms } from "@mbse/expressions/Framework";
import { Expressions as TypeScriptExpressions, Nodes } from "@mbse/expressions/TypeScript/TypeScript5";
import { Errors, Repr, Schemas as SchemaKinds } from "@mbse/schemas/Framework";

import { WORKSPACE } from "../Framework/Model.js";
import { DIALECTS, designation } from "./Standards.js";
import { KINDS, LANGUAGE } from "./Statements.js";

const { LookupError } = Errors;
const { repr } = Repr;

/** A version of TypeScript 5, as Python's tuple: `[5, 9]`. */
export type Version = readonly number[];

/** What `_walk` gives of each record: its place, the place of the outermost term, helper or kind's record holding it
 * (null for a statement, a clause, a member, an error or a part), the term or record itself, its tag and its record. */
type Walked = [string, string | null, any, string, any];

/** The schemas that have a statement's place: statements, clauses, class members and invalid syntax. */
const _STATEMENTS: ReadonlySet<string> = new Set([...KINDS, "Error"].map((kind) => `${LANGUAGE}.${kind}`));
/** What mbse-expressions' schemas' names begin with: its terms', helpers' and kinds'. */
const _EXPRESSIONS = "Expressions.";

// --- Reading ---

/** What a property holds, through unions of unions: a term, its tag and its record; or a record, its kind's name in
 * lower case (`identifier`, `variabledeclaration`) and itself. */
function _branch(value: any): [any, string, any] {
  if (Terms.isTerm(value)) return [value, ...Terms.kindOf(value)];
  if (value.as_schema() instanceof SchemaKinds.OfUnion.Data) {
    const [[, held]] = [...Objects.properties(value)] as [[string, any]];
    return _branch(held);
  }
  return [value, (value.as_schema().name as string).split(".").pop()!.toLowerCase(), value];
}

/** Every record within what a property holds, parents first, in source order: each its place, the place of the
 * outermost term, helper or kind's record of mbse-expressions' holding it (None for a statement, a clause, a member,
 * an error or a part), the term or record itself, its tag and its record. A statement within a term, where its block
 * or class body holds one, is one of them, at its place. */
function* _walk(value: any, where: string, root: string | null): Generator<Walked> {
  if (value instanceof Objects.Listed) {
    for (const [i, element] of value.values.entries()) yield* _walk(element, `${where}[${i}]`, root);
    return;
  }
  if (typeof value?.as_schema !== "function") return; // a scalar
  const [branch, tag, record] = _branch(value);
  const name = record.as_schema().name as string;
  if (_STATEMENTS.has(name)) {
    root = null;
  } else if (root === null && name.startsWith(_EXPRESSIONS)) {
    root = where;
  }
  yield [where, root, branch, tag, record];
  for (const [prop, held] of Objects.properties(record)) yield* _walk(held, `${where}.${prop}`, root);
}

/** Every record of a program's tree, as `_walk` gives it, from its `body`. */
function _program(program: any): Generator<Walked> {
  return _walk(Objects.properties(program).get("body"), "body", null);
}

/** `read` of the program at `path`, within a transaction of its own, so called with none open on `store`, as the
 * user decided that whether one is open is no flag on the store (mbse-basis CAP-315). */
function _module(store: any, path: string, read: (program: any) => string[]): string[] {
  return store.transaction((_txn: any = null) =>
    read(store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}

/** A statement's, clause's, member's or part's kind: its schema's name, without its language's (`IfStatement`). */
function _kind(record: any): string {
  return (record.as_schema().name as string).split(".").pop()!;
}

function _a(noun: string): string {
  return `${"aeiou".includes(noun[0]!.toLowerCase()) ? "an" : "a"} ${noun}`;
}

function _unique(problems: string[]): string[] {
  return [...new Set(problems)];
}

// --- Versions ---

/** Python's ordering of tuples of integers. */
function _compare(a: Version, b: Version): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return a.length - b.length;
}

/** A stored standard's version, from its revision: [5, 9]. */
function _version(standard: any): Version {
  return String((ExpressionStandards.properties(standard).get("revision") as [string, unknown])[1]).split(".")
    .map((part) => Number.parseInt(part, 10));
}

/** What the store's standards say: the target version, the versions the language covers, each kind a standard
 * lists, by its schema's name, with its schema and the dialects whose standards list it, and each dialect's grammar
 * clauses and its standard of the target's name. A kind and a grammar clause are each read against its dialect's
 * version of each version's name, or, where its dialect does not represent it, guessed from the dialect's flagged
 * neighbours by revision (`Framework.Standards.edition_has`, `Framework.Standards.edition_allows`), as C's `Check`
 * reads them: so a version the language covers and its dialects do not, a hand-written TypeScript 5.10, has the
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
    const tag = typeof version !== "string" && version[0] === 5 ? designation(version[1]!)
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
    return [`${what} needs TypeScript ${first.join(".")}`];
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

  /** The problems of the grammar clauses of `dialect` that a record takes and the target lacks, each with its
   * place within the record, its property's (`.phase`): those taken at one place are alternatives, the place fine
   * where the target allows one of them. */
  clauses(dialect: string, record: any): [string, string][] {
    const [singleton, kinds] = this.grammar.get(dialect)!;
    if (!kinds.has(record.as_schema().name)) return [];
    const places = new Map<string, any[]>();
    for (const [clause] of ExpressionStandards.takes(singleton, record)) {
      const place = `.${ExpressionStandards.grammarClause(clause).get("property") as string}`;
      if (!places.has(place)) places.set(place, []);
      places.get(place)!.push(clause);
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

function _check(available: _Availability, program: any): string[] {
  const problems: string[] = [];
  for (const [where, root, , tag, record] of _program(program)) {
    const schema = record.as_schema().name as string;
    if (root === null) { // a statement, a clause, a member, an error or a part, at its place
      problems.push(...available.kind(schema, _kind(record)).map((problem) => `${where}: ${problem}`));
      problems.push(...available.clauses(LANGUAGE, record).map(([place, problem]) => `${where}${place}: ${problem}`));
    } else { // within a term, at the outermost's place
      const found = available.kind(schema, tag);
      found.push(...DIALECTS.slice(1).flatMap((dialect) => available.clauses(dialect, record).map(([, problem]) => problem)));
      problems.push(...found.map((problem) => `${root}: ${problem}`));
    }
  }
  return _unique(problems);
}

/** The problems of the constructs the program at `path` uses that `version` lacks, in source order, each once and
 * located by its place: `body[2].declarationKind: VariableDeclaration.declarationKind 'using' needs TypeScript 5.2`.
 * `version` is `[5, minor]` or a name the language covers a version by (`"TypeScript 5.9"`). Throws LookupError where
 * the workspace holds no file at `path`, or the language covers no such version (the store not prepared,
 * `Standards.prepare`, among them). */
export function check(store: any, path: string, version: Version | string): string[] {
  return _module(store, path, (program) => check_file(store, program, version));
}

/** `check` of a program's visitor, a `Programs.TypeScript5.Program` of `store`, read within the caller's
 * transaction. */
export function check_file(store: any, program: any, version: Version | string): string[] {
  return _check(new _Availability(store, version), program);
}

// --- Validity ---

/** The properties each kind needs set: those 0.3's validation required, not being optional. */
const _NEEDS: ReadonlyMap<string, readonly string[]> = new Map([
  ["Comment", ["text"]], ["ExpressionStatement", ["expression"]], ["WithStatement", ["object", "body"]],
  ["LabeledStatement", ["label", "body"]], ["IfStatement", ["test", "consequent"]], ["SwitchStatement", ["discriminant"]],
  ["ThrowStatement", ["argument"]], ["TryStatement", ["block"]], ["CatchClause", ["body"]],
  ["WhileStatement", ["test", "body"]], ["DoWhileStatement", ["body", "test"]], ["ForStatement", ["body"]],
  ["ForInStatement", ["left", "right", "body"]], ["ForOfStatement", ["left", "right", "body"]],
  ["VariableDeclaration", ["declarationKind"]], ["VariableDeclarator", ["id"]], ["FunctionDeclaration", ["body"]],
  ["ClassDeclaration", ["body"]], ["MethodDefinition", ["methodKind", "key", "value"]],
  ["TSAbstractMethodDefinition", ["methodKind", "key", "value"]], ["PropertyDefinition", ["key"]],
  ["TSAbstractPropertyDefinition", ["key"]], ["AccessorProperty", ["key"]], ["TSAbstractAccessorProperty", ["key"]],
  ["ImportDeclaration", ["importKind", "source"]], ["ImportSpecifier", ["importKind", "imported", "local"]],
  ["ImportDefaultSpecifier", ["local"]], ["ImportNamespaceSpecifier", ["local"]], ["ImportAttribute", ["key", "value"]],
  ["ExportNamedDeclaration", ["exportKind"]], ["ExportSpecifier", ["exportKind", "local", "exported"]],
  ["ExportDefaultDeclaration", ["declaration"]], ["ExportAllDeclaration", ["exportKind", "source"]],
  ["TSImportEqualsDeclaration", ["importKind", "id", "moduleReference"]], ["TSExternalModuleReference", ["expression"]],
  ["TSExportAssignment", ["expression"]], ["TSNamespaceExportDeclaration", ["id"]],
  ["TSTypeAliasDeclaration", ["id", "typeAnnotation"]], ["TSInterfaceDeclaration", ["id", "body"]],
  ["TSInterfaceHeritage", ["expression"]], ["TSEnumDeclaration", ["id", "body"]], ["TSEnumMember", ["id"]],
  ["TSModuleDeclaration", ["moduleKind", "id"]],
]);

/** The words a kind's property may be, by the property's name, as 0.3 had them. */
const _CHOICES: ReadonlyMap<string, readonly string[]> = new Map([
  ["declarationKind", ["var", "let", "const", "using", "await using"]],
  ["methodKind", ["constructor", "method", "get", "set"]], ["moduleKind", ["global", "module", "namespace"]],
  ["importKind", ["type", "value"]], ["exportKind", ["type", "value"]],
  ["accessibility", ["private", "protected", "public"]], ["phase", ["defer"]],
]);

/** The statements that end with a statement of their own, by the property that holds it: an `if`'s, its consequent
 * (or its alternate, where it has one). */
const _DANGLING: ReadonlyMap<string, string> = new Map([
  ["IfStatement", "consequent"], ["WhileStatement", "body"], ["ForStatement", "body"], ["ForInStatement", "body"],
  ["ForOfStatement", "body"], ["LabeledStatement", "body"], ["WithStatement", "body"],
]);

/** Whether a statement ends with an `if` without `else`, which would take an `else` written after it. */
function _dangles(statement: any): boolean {
  while (statement !== undefined) {
    const [, , record] = _branch(statement);
    const kind = _kind(record), held = Objects.properties(record);
    if (!_DANGLING.has(kind)) return false;
    if (kind === "IfStatement" && !held.has("alternate")) return true;
    statement = held.get(kind === "IfStatement" ? "alternate" : _DANGLING.get(kind)!);
  }
  return false;
}

/** Whether a pattern is a name with a type annotation. */
function _annotated(pattern: any): boolean {
  const [, tag, record] = _branch(pattern);
  return tag === "identifier" && Objects.properties(record).has("typeAnnotation");
}

/** A statement's, a clause's, a member's or a part's own problems, given its kind and its properties that are
 * set. */
function _rules(kind: string, held: ReadonlyMap<string, any>): string[] {
  const problems = (_NEEDS.get(kind) ?? []).filter((name) => !held.has(name)).map(
    (name) => `${_a(kind)} needs ${_a(name)}`);
  problems.push(...[..._CHOICES].filter(([name, words]) => held.has(name) && !words.includes(held.get(name))).map(
    ([name]) => `${kind}.${name} cannot be ${repr(held.get(name))}`));
  if (kind === "VariableDeclaration" && !(held.has("declarations") && held.get("declarations").values.length > 0)) {
    problems.push("a VariableDeclaration needs a declarator");
  }
  if (kind === "TryStatement" && !held.has("handler") && !held.has("finalizer")) {
    problems.push("a TryStatement needs a handler or a finalizer");
  }
  if (kind === "IfStatement" && held.has("alternate") && _dangles(held.get("consequent"))) {
    problems.push("an if without else ends the consequent, and would take the else");
  }
  if (kind === "VariableDeclarator" && held.get("definite") && !_annotated(held.get("id"))) {
    problems.push("definite needs a name with a type annotation");
  }
  return problems;
}

/** The terms a value holds: itself, or a list's, or a value object's, in order, none within a term. */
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

/** The problems of the outermost term, helper or kind's record of mbse-expressions' that a statement or a part
 * holds: a term's, as its dialect validates it; another's, its own checks, and its terms' as their dialect validates
 * them. */
function _term_problems(value: any, tag: string, record: any): string[] {
  if (Terms.isTerm(value)) return TypeScriptExpressions.DIALECT.validate(value, _bound(value));
  return [...Nodes.check(tag)(record), ...[..._terms(record)].flatMap(
    (term) => TypeScriptExpressions.DIALECT.validate(term, _bound(term)))];
}

function _validate(program: any): string[] {
  const problems: string[] = [];
  for (const [where, root, value, tag, record] of _program(program)) {
    if (root === null) {
      const kind = _kind(record), held = Objects.properties(record);
      if (kind === "Error") problems.push(...Terms.invalidProblems("error", held).map((p) => `${where}: ${p}`));
      problems.push(..._rules(kind, held).map((p) => `${where}: ${p}`));
    } else if (root === where) {
      problems.push(..._term_problems(value, tag, record).map((p) => `${where}: ${p}`));
    }
  }
  return problems;
}

/** The problems of the program at `path` as a tree, in source order, each located by its place: its kinds' own
 * rules, and its terms' problems as their dialects validate them. Throws LookupError where the workspace holds no file
 * at `path`. */
export function validate(store: any, path: string): string[] {
  return _module(store, path, validate_file);
}

/** `validate` of a program's visitor, read within the caller's transaction. */
export function validate_file(program: any): string[] {
  return _validate(program);
}
