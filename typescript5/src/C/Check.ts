/**
 * Check: which editions of C have the constructs a stored translation unit uses, and whether it is a valid one.
 *
 * A unit is a `Programs.C.TranslationUnit` that `Programs.Framework.TheWorkspace` owns by its path, as `Parse` writes it.
 * Both functions read it, within the transaction open on `store` or, where none is, within one of their own, and write
 * nothing; each raises LookupError where the workspace holds no file at `path`.
 *
 * - `check(store, path, version)`: the problems of the constructs the unit uses that `version` lacks, in source order,
 *   each once. `version` is an edition of C, by its common name (`"C23"`), its designation (`"ISO/IEC 9899:2024"`) or
 *   the number its common name gives, as a tuple (`(23,)`) *(agent: as TypeScript5's `(5, 9)` and Python3's `(3, 12)`
 *   give their versions)*; LookupError where the language covers none such. The store must hold the standards
 *   (`Standards.prepare`).
 * - `validate(store, path)`: the unit's problems as a tree, in source order: each kind's own rules, ported from the 0.3
 *   language's validation, and its terms' problems, as their dialects validate them, but what depends on the target,
 *   which waits for an ABI to be applied (below).
 *
 * Each problem is located by its place in the unit's value, as `Definitions` anchors it, its steps joined by `.` as
 * TypeScript5's `Check` joins them *(agent)*: a statement's, declaration's or member declaration's is the property of what
 * holds it, with its index where that holds a list, from the unit's `body` (`body[2]`, `body[0].consequence`,
 * `body[3].body.body[0]`, a K&R definition's `body[1].declarations[0]`); a part's that holds no statement, its statement's
 * then its property (`body[0].declarators[1]`); a term's, helper's or kind's record of mbse-expressions', the place of the
 * outermost one that holds it, within its statement or its part (`body[0].expression`,
 * `body[0].declarators[0].initializer`, `body[2].specifiers[0]`, `body[1].declarators[0].declarator`). Statements
 * within a term, a statement expression's `block`, a struct's or a union's `members` and a conditional directive's
 * `group`, are located through the term's place, as `Definitions` anchors them: a struct's member declarations are
 * `body[0].specifiers[0].members.members[1]`, a directive's group's statements `body[3].directive.group.body[0]`. So:
 * `body[2]: StaticAssertDeclaration.keyword 'static_assert' needs C23`, `body[0].specifiers[0]: declspecifier.keyword
 * 'thread_local' needs C23`. mbse-expressions' term readers stop where a term holds statements (`Terms.boundaries`): this
 * module reads records itself (`Objects.properties`, `Terms.kind_of`), as `Definitions` does, and reads what a block, a
 * member list or a group holds as statements.
 *
 * What an edition has is read from data, as mbse-expressions records it (mbse-basis [CAP-268: standards as tagged data](mbse:mbse-basis/docs/capabilities/CAP-268.md#decided)):
 * a statement, declaration or member kind is available where a standard of that edition's designation, among those
 * `Programs.C` covers, lists its schema (`Standards`); a term's kind, where one of those of `C`, `C Types` or `C
 * Preprocessor` does (`Standards.DIALECTS`), of that designation, a dialect's editions of another language (C
 * Preprocessor's C++ editions) not read: C23's attribute declarations, `nullptr` (a `constant`), `#elifdef` and
 * `__has_include` (`hasincludeexpression`); and `_Pragma("...")`, C Preprocessor's `pragmaexpression`, which every edition
 * has. Where a dialect does not represent an edition the language covers (a C2y written by hand in the language), whether
 * it has a kind is guessed from the dialect's neighbours' flagged entries (`Framework.Standards.edition_has`), as the
 * user decided, as a grammar clause is, below. A kind no standard lists is not checked: GNU's extensions (`asm`, a
 * statement expression, `__extension__`, a label as a value, `&&l`, C's `labeladdressexpression`), outside every
 * edition, as mbse-expressions' `C` marks them, a part or a helper (GNU's asm label, C Types' `AsmLabel`, among them),
 * and invalid syntax, a `Programs.C.Error` and an `error` or `missing` term, which `validate` reports *(agent)*. A
 * kind's problem is `<kind> needs <the first edition that has it>`: a statement's kind by its name
 * (`AttributeDeclaration`), a term's by its tag (`constant`).
 *
 * What an edition changes within a kind is read from data too, its grammar clauses (mbse-basis [grammar clauses by
 * version](mbse:mbse-basis/proposals/GRAMMAR-CLAUSES.md#decided)), each an edition allows or forbids: for each statement,
 * member declaration, part, term and helper, the grammar clauses it takes, of the dialect whose kind it is
 * (`Framework.Standards.takes`), the language's for its statements (`Standards.GRAMMAR_CLAUSES`: a label without a
 * statement or before a declaration, `static_assert` spelled so and without a message, C23's helpers where a declaration
 * holds them, an inferred type, an unnamed parameter of a function's definition, and a K&R definition, which C23
 * removed), `C`'s, `C Types`' and `C Preprocessor`'s for its terms and helpers (a literal's digit separators, a `u8`
 * character, C23's keywords, `#warning`, `#embed`, ...), and whether the target allows each, by each dialect's edition of
 * the target's designation, or, where a dialect does not represent it, as its neighbours' flagged entries guess
 * (`Framework.Standards.edition_allows`): a grammar clause no edition names is allowed. A grammar clause's problem is
 * `<its name> needs <the edition nearest the target that allows it>`, the first after it, else the last before it, as
 * Python3's `Check` names one *(agent)* (`SimpleDeclaration.specifiers holding a bitintspecifier needs C23`,
 * `FunctionDefinition with a declaration list needs C17`), located where a kind's would be, or `<its name> is in no
 * edition`, where none does.
 *
 * What no grammar clause can express would stay code: nothing does, of C's. What arrived before C11, as `restrict`,
 * `inline` and designators, and C11's own, as `_Alignas`, `_Atomic`, `_Generic`, `_Noreturn`, `_Static_assert` and
 * `_Thread_local`, every edition has.
 *
 * Not checked: trigraphs, which C23 removed, and which `Parse` keeps as tree-sitter reads them; a function's declaration
 * without a prototype (`int f();`), which C23 reads as one with no parameters, no syntax removed; and a definition's
 * parameter left unnamed by an abstract declarator (`int f(int (*)(void)) { ... }`), C23's too, which the code before the
 * grammar clauses did not check either: a parameter without a declarator is the one taken as unnamed *(agent)*.
 *
 * `validate`'s rules, each the 0.3 rule where one stands, located at the statement, member declaration or part:
 *
 * - what a kind needs: a property, as 0.3's validation required each that is not optional (`an IfStatement needs a
 *   condition`, `a FunctionDefinition needs a body`, `an AsmOperand needs a constraint`), a list that is not empty (`an
 *   AttributeDeclaration needs an attribute`), and what goes together (`a GotoStatement needs a label or a target`, `a
 *   MemberDeclarator needs a declarator or a bitfield`); and, beyond 0.3's, `a SimpleDeclaration needs a specifier`, as
 *   for a member declaration and a function's definition: C99 removed the implicit `int`, and a function's definition's
 *   declarator declaring a function (`int m { ... }`), which the schemas hold where a unit is built, and which `Parse`
 *   keeps as invalid syntax where tree-sitter reads one (its departure 37) *(agent)*; a kind's word one
 *   of its choices (`StaticAssertDeclaration.keyword cannot be 'assert'`); and the dangling `else`, an `if` without one
 *   ending the consequence of an `if` with one;
 * - invalid syntax, as the user decided that a parse keeps it and validation reports it: each `Programs.C.Error`,
 *   `invalid syntax '<its text>'`, as mbse-expressions words an `error` term's (`Terms.invalid_problems`), located at the
 *   error; an `error` or `missing` term as its dialect validates it, below. An `Error` may stand wherever a statement or
 *   a member declaration may, and holds statements in its `body`, each of which is checked as one *(agent)*;
 * - terms: each term a statement or a part holds, as its dialect validates it (`C`'s, `C Types`' or `C Preprocessor`'s
 *   `DIALECT.validate`, each reading the others); a helper a statement holds alone (a specifier, a declarator, an
 *   attribute specifier), by its own checks (`C.Expressions.Expressions.problems`: an identifier's spelling, a
 *   literal's value) and its terms as their dialect validates them. The names a term refers to are taken as bound
 *   *(agent)*: binding them is the unit's, which `Definitions` resolves, not a term's. What depends on the target is
 *   deferred, below.
 *
 * **The ABI is applied last.** As the user decided, "Of course C and C++ need a ABI, but if we can model programs in an
 * abi-agnostic form and apply the ABI at the last minute, that would be advantageous". A program names no ABI: a unit
 * holds C as written, and nothing in its tree depends on a target. `validate` checks what does not depend on one; the
 * checks that do are not made: a literal's type and its range (`1`'s `int`, `L'w'`'s `wchar_t`, which C leaves to the
 * implementation), `sizeof` and `_Alignof`, and constant evaluation (an array's size, a `static_assert`'s condition, a
 * bit-field's width, a `case` label's value): its terms are validated within mbse-expressions' `Domains.Reading(None)`,
 * which defers each check needing an ABI rather than reporting it. The ABI is applied at the call that needs one:
 * `validate_for(store, path, abi)` validates within `Domains.Reading` of the ABI dialect's singleton named `abi`
 * (`Expressions.SystemV.AMD64`, `Expressions.Arm.AAPCS64`, `ABIS`), so that each literal's type and range is checked under
 * that target, and `prepare_abi(store, abi)` gives a store the ABI's schemas and types, after `Standards.prepare`.
 *
 * Dropped, as the model now holds them: a property's type and a child's category, and where a statement or a member
 * declaration may stand (a struct's members hold only member declarations, a block no member declaration), which the
 * schemas check on write; every rule on terms, which mbse-expressions' dialects own.
 */

import * as AAPCS64 from "@mbse/expressions/Arm/AAPCS64";
import { Domains, Expressions as CExpressions } from "@mbse/expressions/C/Expressions";
import { Expressions as CPreprocessor } from "@mbse/expressions/C/Preprocessor";
import { Expressions as CTypes } from "@mbse/expressions/C/Types";
import * as AMD64 from "@mbse/expressions/SystemV/AMD64";
import { Objects, Standards as ExpressionStandards, Terms } from "@mbse/expressions/Framework";
import { Errors, Repr, Schemas as SchemaKinds } from "@mbse/schemas/Framework";

import { WORKSPACE } from "../Framework/Model.js";
import { DIALECTS } from "./Standards.js";
import { KINDS, LANGUAGE } from "./Statements.js";

const { LookupError } = Errors;
const { repr } = Repr;

/** An edition of C by the number its common name gives, as Python's tuple: `[23]`. */
export type Version = readonly number[];

/** What `_walk` gives of each record: its place, the place of the outermost term, helper or kind's record holding it
 * (null for a statement, a member declaration, an error, a part holding statements or a part), the term or record
 * itself, its tag and its record. */
export type Walked = [string, string | null, any, string, any];

/** The schemas that have a statement's place: statements, declarations, member declarations, invalid syntax and the
 * parts that hold them. */
const _STATEMENTS: ReadonlySet<string> = new Set(
  [...KINDS, "Error", "MemberList", "Group", "MemberGroup"].map((kind) => `${LANGUAGE}.${kind}`));
/** What mbse-expressions' schemas' names begin with: its terms', helpers' and kinds'. */
const _EXPRESSIONS = "Expressions.";
/** The dialect that validates a term, by the union that holds it. */
const _DIALECTS: ReadonlyMap<string, any> = new Map<string, any>([
  ["Expressions.C.Expressions.Term", CExpressions.DIALECT], ["Expressions.C.Types.Term", CTypes.DIALECT],
  ["Expressions.C.Preprocessor.Term", CPreprocessor.DIALECT]]);
// --- Reading ---

/** What a property holds, through unions of unions: a term, its tag and its record; or a record, its kind's name in
 * lower case (`identifier`, `simpledeclaration`) and itself. */
export function _branch(value: any): [any, string, any] {
  if (Terms.isTerm(value)) return [value, ...Terms.kindOf(value)];
  if (value.as_schema() instanceof SchemaKinds.OfUnion.Data) {
    const [[, held]] = [...Objects.properties(value)] as [[string, any]];
    return _branch(held);
  }
  return [value, (value.as_schema().name as string).split(".").pop()!.toLowerCase(), value];
}

/** Every record within what a property holds, parents first, in source order: each its place, the place of the
 * outermost term, helper or kind's record of mbse-expressions' holding it (None for a statement, a member
 * declaration, an error, a part holding statements or a part), the term or record itself, its tag and its record. A
 * statement within a term, where its block, its member list or its group holds one, is one of them, at its place.
 * `holders` are the schemas that have a statement's place, the language's *(agent: a parameter, so that
 * `Programs.Cpp.Check` reuses it over C++'s)*. */
export function* _walk(value: any, where: string, root: string | null, holders: ReadonlySet<string>): Generator<Walked> {
  if (value instanceof Objects.Listed) {
    for (const [i, element] of value.values.entries()) yield* _walk(element, `${where}[${i}]`, root, holders);
    return;
  }
  if (typeof value?.as_schema !== "function") return; // a scalar
  const [branch, tag, record] = _branch(value);
  const name = record.as_schema().name as string;
  if (holders.has(name)) {
    root = null;
  } else if (root === null && name.startsWith(_EXPRESSIONS)) {
    root = where;
  }
  yield [where, root, branch, tag, record];
  for (const [prop, held] of Objects.properties(record)) yield* _walk(held, `${where}.${prop}`, root, holders);
}

/** Every record of a unit's tree, as `_walk` gives it, from its `body`. */
function _unit(unit: any): Generator<Walked> {
  return _walk(Objects.properties(unit).get("body"), "body", null, _STATEMENTS);
}

/** `read` of the unit at `path`, within a transaction of its own, so called with none open on `store`, as the user
 * decided that whether one is open is no flag on the store (mbse-basis CAP-315). */
export function _read(store: any, path: string, read: (unit: any) => string[]): string[] {
  return store.transaction((_txn: any = null) =>
    read(store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}

/** A statement's, member declaration's or part's kind: its schema's name, without its language's
 * (`IfStatement`). */
export function _kind(record: any): string {
  return (record.as_schema().name as string).split(".").pop()!;
}

export function _a(noun: string): string {
  return `${"aeiou".includes(noun[0]!.toLowerCase()) ? "an" : "a"} ${noun}`;
}

export function _unique(problems: string[]): string[] {
  return [...new Set(problems)];
}

// --- Declarators ---

/** Whether a declarator is, within its parentheses, the identifier it declares. */
function _named(declarator: any): boolean {
  let [, tag, record] = _branch(declarator);
  while (tag === "parenthesizeddeclarator") [, tag, record] = _branch(Objects.properties(record).get("declarator"));
  return tag === "iddeclarator";
}

/** The declarator nearest the name a declarator declares, but parentheses, its tag and its properties: a function's
 * declarator, where it declares a function, not that of the type a function returns. */
export function _binder(declarator: any): [string, Map<string, any>] {
  let [, tag, record] = _branch(declarator);
  let fields = Objects.properties(record);
  while (fields.has("declarator") && !_named(fields.get("declarator"))) {
    [, tag, record] = _branch(fields.get("declarator"));
    fields = Objects.properties(record);
  }
  return [tag, fields];
}

// --- Editions ---

/** A stored edition's revision's year: 2024. */
function _year(standard: any): bigint {
  return (ExpressionStandards.properties(standard).get("revision") as [string, bigint])[1];
}

/** What the store's standards say of the target edition: each kind a standard lists, among the editions the
 * language covers by designation (a dialect's other editions, C Preprocessor's C++ editions in C's, not read), by
 * its schema's name, with its schema and the dialects whose standards list it; and each grammar clause the target
 * forbids, by its kind's schema's name, with its dialect and its problem. `language` is the singleton covering the
 * editions, `edition` the target's common name or designation, and `dialects` the singletons whose standards list
 * kinds and whose grammar clauses `check` reads *(agent: parameters, so that `Programs.Cpp.Check` reuses it)*.
 *
 * A kind and a grammar clause are each read against its dialect's edition of each edition's designation, or, where
 * its dialect does not represent it, guessed from the dialect's flagged neighbours by revision
 * (`Framework.Standards.edition_has`, `Framework.Standards.edition_allows`): so an edition the language covers and
 * its dialects do not, a hand-written C2y, has the kinds its nearest neighbour has, as the user decided. */
export class _Availability {
  readonly target: bigint;
  readonly covered: Map<string, any>;
  readonly edition: string;
  readonly years: Map<string, bigint>;
  readonly names: Map<bigint, string>;
  readonly editions: [string, [string, unknown], bigint][];
  readonly listed = new Map<string, [unknown, Map<string, any>]>();
  readonly having = new Map<string, bigint[]>();
  readonly clauses = new Map<string, Map<string, [any, Map<string, string>]>>();

  constructor(store: any, language: string, edition: string, dialects: readonly string[]) {
    const target = ExpressionStandards.find(store.singleton(language), edition);
    if (target === null) {
      throw new LookupError(`${language} covers no edition ${repr(edition)}: run Standards.prepare on the store`);
    }
    this.target = _year(target);
    const covered = this.covered = ExpressionStandards.standards(store.singleton(language));
    this.edition = ExpressionStandards.tags(target).at(-1)!;
    this.years = new Map([...covered.values()].map((s) => [ExpressionStandards.tags(s).at(-1)!, _year(s)]));
    this.names = new Map([...this.years].map(([name, year]) => [year, name]));
    this.editions = [...covered].map(([designation, own]) =>
      [designation, ExpressionStandards.properties(own).get("revision") as [string, unknown], _year(own)]);
    for (const dialect of dialects) {
      const singleton = store.singleton(dialect);
      const standards = ExpressionStandards.standards(singleton);
      if (standards.size === 0) throw new LookupError(`${dialect} covers no edition: run Standards.prepare on the store`);
      for (const [designation, standard] of standards) {
        if (!covered.has(designation)) continue; // another language's, as C Preprocessor's C++ editions are C's
        for (const kind of ExpressionStandards.kinds(standard) as { name: string }[]) {
          if (!this.listed.has(kind.name)) this.listed.set(kind.name, [kind, new Map()]);
          this.listed.get(kind.name)![1].set(dialect, singleton);
        }
      }
      this._forbidden(dialect, singleton);
    }
  }

  /** Each grammar clause of a dialect that the target forbids, by its kind's schema's name, with its problem,
   * read for each edition the language covers, by its designation and its revision: by the dialect's own edition
   * of that designation, or, where the dialect does not represent it, as its neighbours' flagged entries guess
   * (`Framework.Standards.edition_allows`). A problem names the edition nearest the target that allows it, the
   * first after it, else the last before it, as Python3's `Check` does *(agent)*. */
  _forbidden(dialect: string, singleton: any): void {
    const editions = [...this.covered].map(([designation, own]) =>
      [designation, _year(own), ExpressionStandards.tags(own).at(-1)!] as [string, bigint, string]);
    for (const [name, clause] of ExpressionStandards.grammarClauses(singleton)) {
      const allowing = editions.filter(([designation, year]) =>
        ExpressionStandards.editionAllows(singleton, designation, ["year", year], clause))
        .map(([, year, edition]) => [year, edition] as [bigint, string]);
      if (!allowing.some(([, edition]) => edition === this.edition)) {
        const kind = (ExpressionStandards.grammarClause(clause).get("kind") as { name: string }).name;
        if (!this.clauses.has(kind)) this.clauses.set(kind, new Map());
        const byDialect = this.clauses.get(kind)!;
        if (!byDialect.has(dialect)) byDialect.set(dialect, [singleton, new Map()]);
        const problems = byDialect.get(dialect)![1];
        const later = allowing.filter(([year]) => year > this.target).map(([, edition]) => edition);
        const nearest = later.length > 0 ? later[0]! : allowing.length > 0 ? allowing.at(-1)![1] : null;
        problems.set(name, nearest === null ? `${name} is in no edition` : `${name} needs ${nearest}`);
      }
    }
  }

  /** The problem of a kind, by its schema's name, that the target lacks: none where it has it, or where no
   * standard lists it. Each edition the language covers has it where a dialect listing it has it in that edition,
   * or, not representing that edition, is guessed to (`Framework.Standards.edition_has`); its problem names the
   * first that has it. */
  kind(schema: string, what: string): string[] {
    const listed = this.listed.get(schema);
    if (listed === undefined) return [];
    if (!this.having.has(schema)) {
      const [kind, singletons] = listed;
      this.having.set(schema, this.editions.filter(([designation, revision]) => [...singletons.values()].some(
        (singleton) => ExpressionStandards.editionHas(singleton, designation, revision, kind)))
        .map(([, , year]) => year));
    }
    const having = this.having.get(schema)!;
    if (having.includes(this.target)) return [];
    const first = [...having].sort((x, y) => Number(x - y))[0]!; // Python's min
    return [`${what} needs ${this.names.get(first)}`];
  }

  /** The problems of the grammar clauses a record takes that the target forbids, in its dialect's order: `<its
   * name> needs <the first edition the language covers that allows it>`, or, where none does, `<its name> is in no
   * edition`. */
  grammar_clauses(record: any): string[] {
    return [...(this.clauses.get(record.as_schema().name) ?? new Map()).values()].flatMap(([singleton, problems]) =>
      ExpressionStandards.takes(singleton, record).map(([clause]) => String(ExpressionStandards.grammarClauseName(clause)))
        .filter((name) => problems.has(name)).map((name) => problems.get(name)!));
  }
}

/** What `_check` reads of the target edition: a kind's problem and a record's grammar clauses', as `_Availability`
 * gives them *(agent: `Programs.SystemVerilog.Check` gives its own, as Python's duck typing lets it)*. */
export type Available = Pick<_Availability, "kind" | "grammar_clauses">;

/** The problems of a unit's `records`, as `_walk` gives them, that the target lacks: each kind's, and each grammar
 * clause's its records take *(agent: `Programs.Cpp.Check` reuses it)*. */
export function _check(available: Available, records: Iterable<Walked>): string[] {
  const problems: string[] = [];
  for (const [where, root, , tag, record] of records) {
    const kind = root === null ? _kind(record) : tag; // a statement's, a member's, an error's or a part's, or a term's
    const found = [...available.kind(record.as_schema().name, kind), ...available.grammar_clauses(record)];
    problems.push(...found.map((problem) => `${root === null ? where : root}: ${problem}`));
  }
  return _unique(problems);
}

/** The problems of the constructs the unit at `path` uses that `version` lacks, in source order, each once and
 * located by its place: `body[2]: StaticAssertDeclaration.keyword 'static_assert' needs C23`. `version` is `[11]`,
 * `[17]` or `[23]`, or the common name or the designation the language covers an edition by (`"C23"`, `"ISO/IEC
 * 9899:2024"`). Throws LookupError where the workspace holds no file at `path`, or the language covers no such
 * edition (the store not prepared, `Standards.prepare`, among them). */
export function check(store: any, path: string, version: Version | string): string[] {
  return _read(store, path, (unit) => check_file(store, unit, version));
}

/** `check` of a unit's visitor, a `Programs.C.TranslationUnit` of `store`, read within the caller's transaction. */
export function check_file(store: any, unit: any, version: Version | string): string[] {
  const edition = typeof version === "string" ? version
    : version.length === 1 ? `C${version[0]}` : repr(new Repr.Tuple(version.map(BigInt))); // as Python's `str`
  return _check(new _Availability(store, LANGUAGE, edition, DIALECTS), _unit(unit));
}

// --- Validity ---

/** The properties each kind needs set: those 0.3's validation required, not being optional. */
const _NEEDS: ReadonlyMap<string, readonly string[]> = new Map([
  ["Comment", ["text"]], ["Directive", ["directive"]], ["IfStatement", ["condition", "consequence"]],
  ["SwitchStatement", ["condition", "body"]], ["WhileStatement", ["condition", "body"]],
  ["DoStatement", ["body", "condition"]], ["ForStatement", ["body"]], ["LabeledStatement", ["label"]],
  ["CaseStatement", ["value"]], ["AttributedStatement", ["statement"]], ["AsmDeclaration", ["keyword", "template"]],
  ["AsmOperand", ["constraint", "value"]], ["FunctionDefinition", ["declarator", "body"]],
  ["StaticAssertDeclaration", ["keyword", "condition"]], ["InitDeclarator", ["declarator"]],
]);

/** The lists each kind needs to hold an element, by kind: the list's property, and what it needs. */
const _LISTS: ReadonlyMap<string, readonly [string, string]> = new Map([
  ["SimpleDeclaration", ["specifiers", "a specifier"]], ["MemberDeclaration", ["specifiers", "a specifier"]],
  ["FunctionDefinition", ["specifiers", "a specifier"]], ["AttributedStatement", ["attributes", "an attribute"]],
  ["AttributeDeclaration", ["attributes", "an attribute"]]]);

/** The words a kind's property may be, by the kind and the property's name, as 0.3 had them. */
const _CHOICES: ReadonlyMap<readonly [string, string], readonly string[]> = new Map([
  [["StaticAssertDeclaration", "keyword"], ["static_assert", "_Static_assert"]],
  [["AsmDeclaration", "keyword"], ["asm", "__asm__", "__asm"]]]);

/** The statements that end with a statement of their own, by the property that holds it: an `if`'s, its consequence
 * (or its alternative, where it has one). */
const _DANGLING: ReadonlyMap<string, string> = new Map([
  ["IfStatement", "consequence"], ["WhileStatement", "body"], ["ForStatement", "body"], ["SwitchStatement", "body"],
  ["LabeledStatement", "statement"], ["CaseStatement", "statement"], ["DefaultStatement", "statement"],
  ["AttributedStatement", "statement"]]);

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

/** A statement's, a member declaration's or a part's own problems, given its kind and its properties that are
 * set. */
function _rules(kind: string, held: ReadonlyMap<string, any>): string[] {
  const problems = (_NEEDS.get(kind) ?? []).filter((name) => !held.has(name)).map(
    (name) => `${_a(kind)} needs ${_a(name)}`);
  const list = _LISTS.get(kind);
  if (list !== undefined && !(held.has(list[0]) && held.get(list[0]).values.length > 0)) {
    problems.push(`${_a(kind)} needs ${list[1]}`);
  }
  problems.push(...[..._CHOICES].filter(([[owner, name], words]) => owner === kind && held.has(name)
    && !words.includes(held.get(name))).map(([[, name]]) => `${kind}.${name} cannot be ${repr(held.get(name))}`));
  if (kind === "GotoStatement" && !held.has("label") && !held.has("target")) {
    problems.push("a GotoStatement needs a label or a target");
  }
  if (kind === "MemberDeclarator" && !held.has("declarator") && !held.has("bitfield")) {
    problems.push("a MemberDeclarator needs a declarator or a bitfield");
  }
  if (kind === "FunctionDefinition" && held.has("declarator") && _binder(held.get("declarator"))[0] !== "functiondeclarator") {
    problems.push("a FunctionDefinition's declarator declares no function");
  }
  if (kind === "IfStatement" && held.has("alternative") && _dangles(held.get("consequence"))) {
    problems.push("an if without else ends the consequence, and would take the else");
  }
  return problems;
}

/** The terms a value holds: itself, or a list's, or a value object's, in order, none within a term or a part holding
 * statements, one of `holders`. */
export function* _terms(held: any, holders: ReadonlySet<string>): Generator<any> {
  if (held instanceof Objects.Listed) {
    for (const element of held.values) yield* _terms(element, holders);
  } else if (Terms.isTerm(held)) {
    yield held;
  } else if (Objects.isObject(held) && !holders.has(_branch(held)[2].as_schema().name)) {
    for (const value of Objects.properties(held).values()) yield* _terms(value, holders);
  }
}

/** The names a term refers to or binds, taken as bound. */
export function _bound(term: any): Set<string> {
  const found = new Set<string>();
  for (const t of Terms.walk(term)) {
    const name = Terms.nameOf(t);
    if (typeof name === "string") found.add(name);
  }
  return found;
}

/** A term's problems, as the dialect whose union holds it validates it. */
function _validated(term: any): string[] {
  return _DIALECTS.get(term.as_schema().name)!.validate(term, _bound(term));
}

/** The problems of the outermost term or helper of mbse-expressions' that a statement or a part holds: a term's, as
 * its dialect validates it; a helper's, its own checks, and its terms' as their dialect validates them. */
function _term_problems(value: any, tag: string, record: any): string[] {
  if (Terms.isTerm(value)) return _validated(value);
  const own = CExpressions.problems(Terms.node(tag, record), new Domains.Types(record, "C.Expressions"));
  return [...own, ...[..._terms(record, _STATEMENTS)].flatMap((term) => _validated(term))];
}

function _validate(unit: any): string[] {
  const problems: string[] = [];
  for (const [where, root, value, tag, record] of _unit(unit)) {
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

/** The problems of the unit at `path` as a tree, in source order, each located by its place: its kinds' own rules,
 * and its terms' problems as their dialects validate them, those that need an ABI deferred. Throws LookupError where
 * the workspace holds no file at `path`. */
export function validate(store: any, path: string): string[] {
  return _read(store, path, validate_file);
}

/** `validate` of a unit's visitor, read within the caller's transaction. */
export function validate_file(unit: any): string[] {
  return new Domains.Reading(null).run(() => _validate(unit));
}

/** `validate` of the unit at `path` with the ABI dialect named `abi` applied (`ABIS`): what `validate` defers, each
 * literal's type and range, checked under that target. The store must hold the ABI (`prepare_abi`). Throws
 * LookupError where the workspace holds no file at `path`, or the store no such ABI. */
export function validate_for(store: any, path: string, abi: string): string[] {
  return _read(store, path, (unit) => validate_file_for(store, unit, abi));
}

/** `validate_for` of a unit's visitor, read within the caller's transaction. */
export function validate_file_for(store: any, unit: any, abi: string): string[] {
  return _applied(store, unit, abi, _validate);
}

/** A unit's problems as `validated` reads them, within `Domains.Reading` of the ABI named `abi` (`ABIS`). */
export function _applied(store: any, unit: any, abi: string, validated: (unit: any) => string[]): string[] {
  if (!ABIS.has(abi)) throw new LookupError(`no ABI ${repr(abi)}: one of ${[...ABIS.keys()].join(", ")}`);
  return new Domains.Reading(store.singleton(abi)).run(() => validated(unit));
}

/** The ABIs a unit may be validated under, each by its dialect's singleton's name, and its module. */
export const ABIS: ReadonlyMap<string, typeof AMD64 | typeof AAPCS64> = new Map<string, typeof AMD64 | typeof AAPCS64>(
  [["Expressions.SystemV.AMD64", AMD64], ["Expressions.Arm.AAPCS64", AAPCS64]]);

/** `store`, prepared by `Standards.prepare`, given the ABI named `abi` (`ABIS`): its schemas and its types, its
 * `install` and `define`, each in a transaction of its own. Run again, it writes nothing. */
export function prepare_abi(store: any, abi: string): any {
  for (const each of [ABIS.get(abi)!.install, ABIS.get(abi)!.define]) store.transaction(each);
  return store;
}
