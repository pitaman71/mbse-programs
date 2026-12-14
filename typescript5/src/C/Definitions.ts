/**
 * Definitions: the names a C translation unit declares, in the scopes and name spaces C gives them, read from the
 * store.
 *
 * As the user decided for the port ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#decided),
 * 6): entities, name resolution and the program stay code over the stored tree, computed on demand and never stored, and
 * a use of a name is anchored on its statement and the term's path, since a term is a value.
 *
 * - `define(store, path)`: the `Program` of the translation unit the workspace holds at `path`, read within a transaction
 *   of its own, so called with none open on `store`; LookupError where the workspace holds no file at `path`.
 *   `define_file(store, unit)` reads a unit's visitor within the caller's transaction. What either gives back is plain
 *   data, holding no visitor, so that it outlives the transaction (mbse-basis
 *   [CAP-315: every read within a transaction or through a follow](mbse:mbse-basis/docs/capabilities/CAP-315.md#decided)).
 * - `referents(program, at)`: the entities the name at `at` (an `Anchor`, or its text) refers to, looked up from where
 *   it is, in the name space it is written in.
 * - `Anchor`: a place in the unit, as the whole tree is values (stage 3's design): its `statement` the place of its
 *   statement, declaration or member declaration below the unit, rendered, its `property` the statement's property that
 *   holds the place (none, for the statement itself), and its `term` the place's path within that property's value: the
 *   names of the properties and the indices of the containers stepped through, terms, helpers (a specifier, a
 *   declarator) and parts (an init-declarator) alike. `str(anchor)` is its text, which identifies it within its unit:
 *   `body[1].body.body[0]:declarators[0].initializer.left` is the left operand of the initializer of the first
 *   declaration in the body of the unit's second declaration; `body[0]` the declaration itself; `<unit>` the unit.
 * - `Program`, a `Framework.Definitions.Program` whose qualified names join with `.` (`point.x`), keyed by anchors'
 *   text: `entity_of(at)`, `scope_of(at)` and `lookup(name, at)` each take an `Anchor` or its text; `anchor(text)` gives
 *   the anchor of a place it located; `named(spelling)` gives, in source order, every place a name spelled so is
 *   written, bound or used; `space_of(at)` the name space a name is written in; `path` is the unit's path; `macros` the
 *   scope of its macros.
 * - `MEANINGS`: the name space each kind of entity is in.
 *
 * Its entities have these kinds, ported from mbse-programs 0.3's (`Ccpp/Definitions.py`), named for C *(agent: 0.3's
 * 'class' was C++'s)*:
 *
 * - 'variable', 'function', 'parameter' (of a function definition, or of a prototype, in its own scope), 'type alias'
 *   (`typedef`) and 'enumerator': C's ordinary identifiers;
 * - 'struct', 'union' and 'enumeration': its tags, each struct or union with its members, 'field', in a scope of its own;
 * - 'label', in its function's scope, which a `goto`, an `asm goto`'s labels and GNU's `&&label` refer to;
 * - 'macro', each `#define`'s name, in the program's `macros`, as 0.3 had them *(agent)*.
 *
 * Declarations of one name and kind in one scope are one entity: a function's prototypes and its definition, a variable
 * declared `extern` and defined, a tag declared and then defined, a macro defined twice. Its `declarations` are in source
 * order, and its `definition` is the first that defines it, if any: a function's definition, a variable's declaration
 * but an `extern` one without an initializer, a tag's specifier with its body, a `typedef`, and every other kind's first.
 * Every name is declared before any is looked up, so a use finds a declaration later in its scope (C's point of
 * declaration is not modeled).
 *
 * Scopes are C's (ISO/IEC 9899, 6.2.1): 'file' (the unit), 'function' (a function definition: its parameters, the
 * outermost block of its body, and its labels), 'block' (a compound statement, a statement expression's, and a `for`
 * statement), 'prototype' (a function declarator's parameters, but a definition's own), and the members of a struct or a
 * union ('struct', 'union'), which lookup never finds unqualified; each `node` the anchor of what opens it. C's name
 * spaces (6.2.3) keep labels, tags, each struct's or union's members and ordinary identifiers apart, so one name can be a
 * variable and a tag at once; macros are the preprocessor's. `Program.space_of` tells which a name is written in
 * ('ordinary', 'tag', 'label', 'member' or 'macro'), and `referents` finds only the entities in it. A tag is in the scope
 * its specifier stands in, a struct's member declarations' specifiers included (C has no scope of a struct's), and so is
 * an enumeration's enumerator.
 *
 * Every statement, declaration, member declaration and term is located in the scope it is evaluated in, as is every
 * place that binds a name, but for the names that name no entity of the program, which are not visited: a member's name
 * (`a.b`'s `b`, a designator's `.b`), an `asm` operand's symbolic name, a macro's parameters, and an attribute's name.
 * What it does not do: resolve members (`a.b`, whose `b` depends on `a`'s type), run the preprocessor (a macro's
 * replacement is text, and `#undef` is not read), tell typedef names from other names where the parser did not (`Parse`,
 * item 39), or follow names into included files.
 *
 * Decided by the agent where the port left it open, each *(agent)*:
 *
 * - **An anchor's text** follows TypeScript5's (`TypeScript5.Definitions`): a statement's place is its parents'
 *   properties from the unit down, each holding a list with its index (`body[1]`, `members[0]`) and each holding one
 *   statement without (`.consequence`, `.body`), as `body[1].body.body[0]`; then, for a place within it, `:`, the
 *   property, and the term's path, each property `.name` and each index `[i]`
 *   (`body[0]:declarators[0].declarator.name`). A term's kind is not a step, nor is the branch any other union holds (a
 *   specifier's, a declarator's, a `for`'s initializer). The unit is `<unit>`. Anchors are equal, and hash, as their
 *   text, and an anchor equals its text.
 * - **What has a statement's place**: statements, declarations, member declarations and `Error`s, and the parts that
 *   hold them: a struct's or a union's member list, a conditional directive's group (`Group`, `MemberGroup`) and a
 *   K&R definition's parameters' declarations (`body[0].declarations[1]`). Where they stand within a term, they are
 *   anchored at the term's place followed by the statement places within: a struct's member list is
 *   `body[0]:specifiers[0].members`, its member declarations `body[0]:specifiers[0].members.members[1]`; a statement
 *   expression's block `body[2]:declarators[0].initializer.block`, its statements
 *   `body[2]:declarators[0].initializer.block.body[0]`; a directive's group `body[3]:directive.group`, its statements
 *   `body[3]:directive.group.body[0]`, and its `#else`'s `body[3]:directive.alternative.group.body[0]`. A place within
 *   one of them follows a further `:` (`body[0]:specifiers[0].members.members[1]:declarators[0]`).
 * - **Where a name is bound is where it is written**: a declarator's identifier's `name`
 *   (`body[0]:declarators[1].declarator.declarator.name`), a tag's `name` within its specifier, an enumerator's `name`, a
 *   label's `label`, a `#define`'s `name`. What declares it is declared too, so that `entity_of` gives what it defines:
 *   an init-declarator, a member declarator, a parameter declaration, a function definition, a tag's specifier, an
 *   enumerator, a labeled statement and a `#define`.
 * - **Both branches of a conditional directive bind**, each group's statements in the scope the directive stands in, as
 *   0.3 declared every branch's: the preprocessor is not run, so which branch is compiled is not known, and a name each
 *   branch declares is one entity with a declaration in each (`#ifdef A int x; #else long x; #endif`). A group among a
 *   struct's members declares members; among an enumeration's enumerators, enumerators.
 * - **Macros are entities**, as 0.3 had them, in the program's `macros`, a scope of their own outside every other: a
 *   name in a conditional's condition, `#ifdef`'s, `defined(...)`'s and an `#include`'s macro is in the name space
 *   'macro'; a name elsewhere is an ordinary identifier, which finds the macro of its name where no ordinary entity is
 *   visible, the preprocessor not being run to tell (`MAX(a, b)` finds the macro `MAX`).
 * - **Linkage**: a block's `extern` declaration and a block's function declaration declare the file scope's entity of
 *   their name and kind, found from the block too (6.2.2, 4: they have the linkage of a prior declaration); a K&R
 *   definition's declarations declare its parameters. Internal and external linkage are not told apart.
 * - **The body of a function is its scope**: a definition's parameters and the declarations of its body's outermost
 *   block are in one scope, 'function' (6.2.1, 4), which its labels are in too; a `for` statement opens a block (6.8.5,
 *   5), and so does a compound statement. A selection's or an iteration's substatement opens none of its own, as it can
 *   declare nothing but through a compound statement.
 * - **An anonymous struct or union member's members** (C11, 6.7.2.1, 13) are its enclosing struct's or union's: its
 *   scope is transparent to theirs.
 * - **Invalid syntax binds what tree-sitter recovered within it**, as TypeScript5's: a `Programs.C.Error` is located in
 *   the scope it stands in, wherever it stands (a statement, a member declaration), and the statements recovered within
 *   it are defined in that scope (a member's, in its struct's enclosing scope); its own text binds nothing. An `error`
 *   term's recovered terms are visited as read, a name in them a use, and a `missing` term binds nothing.
 * - **Terms are read record by record** (`Objects.properties`, `Terms.kind_of`), never through mbse-expressions' generic
 *   term readers, which a statement expression's block, a struct's members and a directive's group do not belong to
 *   (`Terms.boundaries`): this module reads them.
 */

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Plain, References, Repr, Schemas as SchemaKinds } from "@mbse/schemas/Framework";

import * as Definitions from "../Framework/Definitions.js";
import { Entity, Scope } from "../Framework/Definitions.js";
import { WORKSPACE } from "../Framework/Model.js";
import * as Statements from "./Statements.js";

const ORDINARY = "ordinary", TAG = "tag", LABEL = "label", MEMBER = "member", MACRO = "macro";

/** The name space each kind of entity is in. */
export const MEANINGS: Readonly<Record<string, string>> = {
  variable: ORDINARY, function: ORDINARY, parameter: ORDINARY, "type alias": ORDINARY,
  enumerator: ORDINARY, struct: TAG, union: TAG, enumeration: TAG, field: MEMBER, label: LABEL,
  macro: MACRO,
};

const _UNIT = "<unit>";
/** The schemas that have a statement's place: statements, declarations, member declarations, invalid syntax and the
 * parts that hold them. */
const _STATEMENTS: ReadonlySet<string> = new Set([...Statements.KINDS, "Error", "MemberList", "Group", "MemberGroup"].map(
  (kind) => `${Statements.LANGUAGE}.${kind}`));
/** The kind of entity a tag's keyword declares. */
const _TAGS: Readonly<Record<string, string>> = { struct: "struct", union: "union", enum: "enumeration" };
/** Each schema's properties' places in source order, by the schema's name. */
const _RANKS = new Map<string, Map<string, number>>();

/** What binds a declarator's name, given the name and where it is written. */
export type Binding = (name: string, at: Anchor) => void;

/** A step of an anchor's term: a property's name or a container's index. */
type Step = string | number;
/** An anchor's order: a tuple of tuples of ints, compared as Python compares tuples (`compare`). */
type Order = readonly (readonly number[])[];

/** Python's ordering of tuples, of ints or of tuples of ints: element by element, then the shorter first. */
function compare(a: readonly (number | readonly number[])[], b: readonly (number | readonly number[])[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i]!, y = b[i]!;
    const found = typeof x === "number" ? x - (y as number) : compare(x, y as readonly number[]);
    if (found !== 0) return found;
  }
  return a.length - b.length;
}

/** A place in a unit: its statement's, declaration's or member declaration's place from the unit, rendered
 * (`statement`), the statement's property holding the place (`property`, None for the statement itself) and the
 * place's path within that property's value (`term`, property names and container indices). `order` sorts anchors in
 * source order. Equal, and hashed, as its text, and equal to its text. */
export class Anchor {
  private readonly _text: string;

  constructor(readonly statement: string, readonly property: string | null = null, readonly term: readonly Step[] = [],
    readonly order: Order = []) {
    if (property === null) {
      this._text = statement || _UNIT;
    } else {
      this._text = `${statement}:${property}` + term.map(
        (step) => typeof step === "number" ? `[${step}]` : `.${step}`).join("");
    }
  }

  /** The anchor of the statement this one's `property`, the `rank`th of its properties in source order, holds: at
   * `index`, where it holds a list, or alone. */
  child(property: string, index: number | null, rank: number): Anchor {
    const step = index === null ? property : `${property}[${index}]`;
    return new Anchor(this.statement ? `${this.statement}.${step}` : step, null, [],
      [...this.order, index === null ? [rank] : [rank, index]]);
  }

  /** The place `step` within this one, the `rank`th in source order: the statement's property, for a
   * statement's anchor; a property or a container's index, for any other. */
  at(step: Step, rank: number): Anchor {
    if (this.property === null) return new Anchor(this.statement, step as string, [], [...this.order, [rank]]);
    return new Anchor(this.statement, this.property, [...this.term, step],
      [...this.order.slice(0, -1), [...this.order[this.order.length - 1]!, rank]]);
  }

  /** The anchor of a statement, a member list or a group standing at this place within a term: this place's
   * text, as the statement's. */
  opened(): Anchor {
    return new Anchor(this._text, null, [], this.order);
  }

  toString(): string {
    return this._text;
  }

  [Repr.REPR](): string {
    return `Anchor(${Repr.repr(this._text)})`;
  }

  /** Equal to an anchor with its text, or to its text. */
  equals(other: unknown): boolean {
    return (other instanceof Anchor || typeof other === "string") && String(other) === this._text;
  }
}

/** What a unit declares: `Framework.Definitions.Program`, keyed by anchors' text, with every place a name is written
 * and the name space it is written in. */
export class Program extends Definitions.Program {
  private readonly _names = new Map<string, [Anchor, string]>();
  private readonly _anchors = new Map<string, Anchor>();
  private readonly _spaces = new Map<string, string>();

  constructor(readonly path: string, root: Anchor) {
    super(new Scope("file", null, null, root, "."));
    this.macros = new Scope("macros", null, null, root, ".");
  }

  /** An anchor's text, or the text given for one. */
  override key(node: unknown): unknown {
    return String(node);
  }

  /** Records that the place `node`, an anchor, is in `scope`. */
  override located(node: unknown, scope: Scope): void {
    if (!this._anchors.has(String(node))) this._anchors.set(String(node), node as Anchor);
    super.located(node, scope);
  }

  /** The anchor of a place the program located, given its text; None where it located none. */
  anchor(text: unknown): Anchor | null {
    return this._anchors.get(String(text)) ?? null;
  }

  /** Records that `name` is written at `at`. */
  written(at: Anchor, name: string): void {
    this._names.set(String(at), [at, name]);
  }

  /** The name written at `at`; None where none is. */
  name_at(at: unknown): string | null {
    const found = this._names.get(String(at));
    return found === undefined ? null : found[1];
  }

  /** Every place a name spelled `spelling` is written, bound or used, in source order. */
  named(spelling: string): Anchor[] {
    return [...this._names.values()].filter(([, name]) => name === spelling).map(([at]) => at)
      .sort((a, b) => compare(a.order, b.order));
  }

  /** Records that the name at `at` is written in the name space `space`. */
  means(at: Anchor, space: string): void {
    this._spaces.set(String(at), space);
  }

  /** The name space the name at `at` is written in: 'ordinary', 'tag', 'label' or 'macro'; None for a name that
   * declares. */
  space_of(at: unknown): string | null {
    return this._spaces.get(String(at)) ?? null;
  }
}

// --- Reading ---

/** Where a property of a statement, a term, a helper or a part comes in source, among its schema's: its schema's
 * order, which is C's source order. */
export function _rank(record: any, name: string): number {
  const schema = record.as_schema();
  let ranks = _RANKS.get(schema.name);
  if (ranks === undefined) {
    ranks = new Map([...schema.properties.keys() as Iterable<string>].map((prop, i) => [prop, i]));
    _RANKS.set(schema.name, ranks);
  }
  return ranks.get(name)!;
}

/** A term's kind and record, the record any other union holds and its branch's tag, through unions of unions; or a
 * record and its kind's name in lower case (`identifier`). */
export function _branch(value: any): [string, any] {
  if (Terms.isTerm(value)) return Terms.kindOf(value);
  if (value.as_schema() instanceof SchemaKinds.OfUnion.Data) {
    const [[, held]] = [...Objects.properties(value)] as [[string, any]];
    return _branch(held);
  }
  return [(value.as_schema().name as string).split(".").pop()!.toLowerCase(), value];
}

/** Whether a property's value is a statement, a member declaration, an error or a part holding them, or a list of
 * them: one of `holders`, the schemas that have a statement's place. */
function _statements(value: any, holders: ReadonlySet<string>): boolean {
  if (value instanceof Objects.Listed) value = value.values[0]; // a list is written only where it holds some
  return value?.as_schema !== undefined && !Terms.isTerm(value) && (
    holders.has(_branch(value)[1].as_schema().name));
}

/** A container's elements; none where it is absent. */
export function _many(held: any): readonly any[] {
  return held == null ? [] : held.values;
}

/** The spelling of the identifier a name holds. */
function _spelling(name: any): string {
  return Objects.properties(_branch(name)[1]).get("spelling") as string;
}

/** Whether a declarator is, within its parentheses, the identifier it declares. */
export function _named(value: any): boolean {
  let [tag, record] = _branch(value);
  while (tag === "parenthesizeddeclarator") {
    [tag, record] = _branch(Objects.properties(record).get("declarator"));
  }
  return tag === "iddeclarator";
}

/** The kind of the declarator nearest the name a declarator declares, but parentheses (`functiondeclarator`,
 * `pointerdeclarator`, `arraydeclarator`); None where it is the name itself, or declares none. */
function _derived(value: any): string | null {
  const [tag, record] = _branch(value);
  const held = Objects.properties(record).get("declarator");
  if (held === undefined) return null;
  if (tag !== "parenthesizeddeclarator" && _named(held)) return tag;
  return _derived(held);
}

/** The keywords of a declaration's storage-class and function specifiers (`typedef`, `extern`, `static`). */
export function _keywords(specifiers: any): Set<string> {
  const found = new Set<string>();
  for (const specifier of _many(specifiers)) {
    const [tag, record] = _branch(specifier);
    if (tag === "declspecifier") found.add(Objects.properties(record).get("keyword") as string);
  }
  return found;
}

// --- Defining ---

export type Props = Map<string, any>;
export type TermHandler = (this: _Definer, record: any, props: Props, scope: Scope, at: Anchor, space: string) => void;
export type StatementHandler = (this: _Definer, node: any, props: Props, scope: Scope, at: Anchor) => void;

/** Declares what a unit binds, visiting each place with its scope and the name space a name is written in there.
 * `HOLDERS` are the schemas that have a statement's place, its language's *(agent: a class attribute, so that
 * `Programs.Cpp.Definitions` reuses the definer over C++'s)*. */
export class _Definer {
  static readonly HOLDERS: ReadonlySet<string> = _STATEMENTS;

  /** The places of the declarations that define nothing: a prototype, an `extern` declaration, a tag without its
   * body. */
  readonly declarations = new Set<string>();

  constructor(readonly program: Program) {}

  // Scopes and bindings

  /** Binds `name` in `scope` as an entity of `kind`, written at `at`: the one of that name and kind there, or a
   * new one. */
  bind(scope: Scope, name: string, at: Anchor, kind: string): Entity {
    const found = (scope.names.get(name) ?? []).filter((e) => e.kind === kind && e.parent === scope);
    const entity = found.length > 0 ? found[0]! : scope.declare(this.program.add(new Entity(kind, name, scope)));
    entity.declarations.push(at);
    this.program.declares(at, entity);
    this.program.located(at, scope);
    this.program.written(at, name);
    return entity;
  }

  /** Binds `name` as the file scope's entity of `kind`, written at `at` in `scope`, and makes it found from
   * `scope`: a block's `extern` declaration or function declaration. */
  link(scope: Scope, name: string, at: Anchor, kind: string): Entity {
    this.program.located(at, scope);
    return scope.declare(this.bind(this.program.root, name, at, kind));
  }

  /** Records that `name`, written at `at` in `scope`, is used in the name space `space`. */
  use(at: Anchor, scope: Scope, name: string, space: string): void {
    this.program.located(at, scope);
    this.program.written(at, name);
    this.program.means(at, space);
  }

  /** The scope of the function `scope` is in, where its labels are; the file's, outside every function. */
  static function_scope(scope: Scope): Scope {
    while (scope.kind !== "function" && scope.parent !== null) scope = scope.parent;
    return scope;
  }

  // Terms

  /** A value a property holds, evaluated in `scope` where a name is in the name space `space`: a term, a helper, a
   * part, a statement or a part holding statements standing in a term's place, a container of them, or a scalar. */
  visit(value: any, scope: Scope, at: Anchor, space: string): void {
    if (value instanceof Objects.Listed) {
      value.values.forEach((element, i) => this.visit(element, scope, at.at(i, i), space));
      return;
    }
    if (value?.as_schema === undefined) {
      return; // a scalar: a name a term holds is its own
    }
    const [tag, record] = _branch(value);
    if ((this.constructor as typeof _Definer).HOLDERS.has(record.as_schema().name)) {
      this.statement(record, scope, at.opened());
      return;
    }
    this.term(tag, record, scope, at, space);
  }

  /** A term, a helper or a part of kind `tag`, at `at`. */
  term(tag: string, record: any, scope: Scope, at: Anchor, space: string): void {
    this.program.located(at, scope);
    const handler = (this.constructor as typeof _Definer).TERMS.get(tag);
    if (handler === undefined) {
      this.fields(record, scope, at, space);
    } else {
      handler.call(this, record, Objects.properties(record), scope, at, space);
    }
  }

  /** A term's, a helper's or a part's properties, each evaluated in `scope`. */
  fields(record: any, scope: Scope, at: Anchor, space: string): void {
    for (const [name, value] of Objects.properties(record)) {
      this.visit(value, scope, at.at(name, _rank(record, name)), space);
    }
  }

  /** A property of a statement, a term or a helper, evaluated in `scope`, where it is set. */
  prop(record: any, props: Props, name: string, scope: Scope, at: Anchor, space: string): void {
    if (props.has(name)) this.visit(props.get(name), scope, at.at(name, _rank(record, name)), space);
  }

  variable(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.use(at, scope, props.get("name"), space);
  }

  identifier(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.use(at, scope, props.get("spelling"), space);
  }

  member(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.prop(record, props, "object", scope, at, space); // its member's name depends on the object's type
  }

  /** GNU's `&&label`: its name a label's, looked up in its function's scope, as a `goto`'s. */
  label_address(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.use(at.at("label", _rank(record, "label")), scope, _spelling(props.get("label")), LABEL);
  }

  /** A term whose names name no entity of the program: a designator's member. */
  unnamed(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {}

  /** A directive or a term the preprocessor reads: its condition's, its name's and its macro's names are macros';
   * what it governs (its group, its items) is evaluated as where it stands. */
  preprocessed(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    for (const [name, value] of props) {
      this.visit(value, scope, at.at(name, _rank(record, name)), ["condition", "name", "macro"].includes(name)
        ? MACRO : ORDINARY);
    }
  }

  /** `#define`: its name a macro's; its parameters name nothing but in its replacement, which is text. */
  define_macro(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    const name = at.at("name", _rank(record, "name"));
    this.program.located(name, scope); // written where the directive stands, which the macros' scope is not
    this.program.declares(at, this.bind(this.program.macros, _spelling(props.get("name")), name, "macro"));
  }

  enumerator(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.program.declares(at, this.bind(scope, _spelling(props.get("name")), at.at("name", _rank(record, "name")),
      "enumerator"));
    this.prop(record, props, "attributes", scope, at, ORDINARY);
    this.prop(record, props, "value", scope, at, ORDINARY);
  }

  /** A struct's, a union's or an enumeration's specifier, which names its tag. */
  specifier(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.tag(record, props, scope, at, false);
  }

  /** A struct's, a union's or an enumeration's specifier, in `scope`: with its body, or `alone` in its
   * declaration (`struct s;`), it declares its tag there; without, it uses it. Its enumerators are declared in
   * `scope`, its members in a scope of their own, which it gives back (None for an enumeration's, or none). */
  tag(record: any, props: Props, scope: Scope, at: Anchor, alone: boolean): Scope | null {
    this.prop(record, props, "attributes", scope, at, ORDINARY);
    const kind = _TAGS[props.get("key") as string]!, body = props.get("body") ?? false;
    let entity: Entity | null = null;
    if (props.has("name")) {
      const name = _spelling(props.get("name")), place = at.at("name", _rank(record, "name"));
      if (body || alone) {
        entity = this.bind(scope, name, place, kind);
        this.program.declares(at, entity);
        if (!body) this.declarations.add(String(place));
      } else {
        this.use(place, scope, name, TAG);
      }
    } else if (body) {
      entity = this.program.add(new Entity(kind, null, scope));
      entity.declarations.push(at);
      this.program.declares(at, entity);
    }
    this.prop(record, props, "base", scope, at, ORDINARY);
    this.prop(record, props, "enumerators", scope, at, ORDINARY);
    if (!props.has("members")) return null;
    const where = at.at("members", _rank(record, "members")).opened();
    const members = new Scope(kind, entity, scope, where);
    if (entity !== null && entity.scope === null) entity.scope = members;
    this.member_list(_branch(props.get("members"))[1], members, where);
    return members;
  }

  /** A type name (`typeid`): its specifiers, and its abstract declarator, which binds no name of its own. */
  type_name(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.prop(record, props, "specifiers", scope, at, ORDINARY);
    if (props.has("declarator")) {
      this.declarator(props.get("declarator"), scope, at.at("declarator", _rank(record, "declarator")),
        (name, place) => this.use(place, scope, name, ORDINARY), null);
    }
  }

  // Declarators

  /** A declarator, its parts evaluated in `scope`: the name it declares bound by `bind`; a function declarator's
   * parameters in a prototype scope of their own, but those of the one declaring the name, which bind in
   * `function` where it is given (a function's definition's). */
  declarator(value: any, scope: Scope, at: Anchor, bind: Binding, function_: Scope | null): void {
    this.program.located(at, scope);
    const [, record] = _branch(value);
    const props: Props = Objects.properties(record);
    for (const [name, held] of props) {
      const place = at.at(name, _rank(record, name));
      if (name === "name") { // an identifier's
        bind(_spelling(held), place);
      } else if (name === "declarator") {
        this.declarator(held, scope, place, bind, function_);
      } else if (name === "parameters") {
        const inner = function_ !== null && _named(props.get("declarator")) ? function_ : new Scope(
          "prototype", null, scope, at);
        this.parameters(held, inner, place);
      } else {
        this.visit(held, scope, place, ORDINARY);
      }
    }
  }

  /** A function declarator's parameters, each binding its name in `scope`, where its parts are evaluated too. */
  parameters(held: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    (held as Objects.Listed).values.forEach((parameter, i) => {
      const each = at.at(i, i);
      this.program.located(each, scope);
      const [, record] = _branch(parameter);
      const props: Props = Objects.properties(record);
      this.prop(record, props, "attributes", scope, each, ORDINARY);
      this.prop(record, props, "specifiers", scope, each, ORDINARY);
      if (props.has("declarator")) {
        this.declarator(props.get("declarator"), scope, each.at("declarator", _rank(record, "declarator")),
          (name, place) => this.program.declares(each, this.bind(scope, name, place, "parameter")), null);
      }
    });
  }

  static readonly TERMS: ReadonlyMap<string, TermHandler> = new Map([
    ["variable", _Definer.prototype.variable], ["identifier", _Definer.prototype.identifier],
    ["memberexpression", _Definer.prototype.member], ["fielddesignator", _Definer.prototype.unnamed],
    ["labeladdressexpression", _Definer.prototype.label_address],
    ["classspecifier", _Definer.prototype.specifier], ["enumspecifier", _Definer.prototype.specifier],
    ["enumerator", _Definer.prototype.enumerator], ["typeid", _Definer.prototype.type_name],
    ["definedirective", _Definer.prototype.define_macro], ["ifdirective", _Definer.prototype.preprocessed],
    ["ifdefdirective", _Definer.prototype.preprocessed],
    ["elifdirective", _Definer.prototype.preprocessed], ["elifdefdirective", _Definer.prototype.preprocessed],
    ["includedirective", _Definer.prototype.preprocessed],
    ["definedexpression", _Definer.prototype.preprocessed],
  ]);

  // Statements

  /** A statement, a declaration, invalid syntax or a part holding them, at `at`. */
  statement(node: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    const handler = (this.constructor as typeof _Definer).STATEMENTS.get((node.as_schema().name as string).split(".").pop()!)
      ?? _Definer.prototype.parts;
    handler.call(this, node, Objects.properties(node), scope, at);
  }

  /** The statements `node`'s property `name` holds, each at its place. */
  child(node: any, name: string, value: any, scope: Scope, at: Anchor): void {
    const rank = _rank(node, name);
    if (value instanceof Objects.Listed) {
      value.values.forEach((element, i) => this.statement(_branch(element)[1], scope, at.child(name, i, rank)));
    } else {
      this.statement(_branch(value)[1], scope, at.child(name, null, rank));
    }
  }

  /** The statements a statement, a part or an error holds, in source order, in `scope`. */
  children(node: any, scope: Scope, at: Anchor): void {
    for (const [name, value] of Objects.properties(node)) {
      if (_statements(value, (this.constructor as typeof _Definer).HOLDERS)) this.child(node, name, value, scope, at);
    }
  }

  /** A statement's properties, each in `scope`: its statements at their places, its terms evaluated. */
  parts(node: any, props: Props, scope: Scope, at: Anchor): void {
    for (const [name, value] of props) {
      if (_statements(value, (this.constructor as typeof _Definer).HOLDERS)) {
        this.child(node, name, value, scope, at);
      } else {
        this.visit(value, scope, at.at(name, _rank(node, name)), ORDINARY);
      }
    }
  }

  block(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.children(node, new Scope("block", null, scope, at), at);
  }

  loop(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.parts(node, props, new Scope("block", null, scope, at), at);
  }

  labeled(node: any, props: Props, scope: Scope, at: Anchor): void {
    const label = this.bind((this.constructor as typeof _Definer).function_scope(scope), _spelling(props.get("label")),
      at.at("label", _rank(node, "label")), "label");
    this.program.declares(at, label);
    this.children(node, scope, at);
  }

  goto(node: any, props: Props, scope: Scope, at: Anchor): void {
    if (props.has("label")) {
      this.use(at.at("label", _rank(node, "label")), scope, _spelling(props.get("label")), LABEL);
    }
    this.prop(node, props, "target", scope, at, ORDINARY); // GNU's `goto *p;`
  }

  /** An `asm` statement: its labels' names are labels; its operands' symbolic names name nothing. */
  asm(node: any, props: Props, scope: Scope, at: Anchor): void {
    for (const [name, value] of props) {
      const place = at.at(name, _rank(node, name));
      if (name === "labels") {
        (value as Objects.Listed).values.forEach(
          (label, i) => this.use(place.at(i, i), scope, _spelling(label), LABEL));
      } else if (name === "outputs" || name === "inputs") {
        (value as Objects.Listed).values.forEach((operand: any, i) => {
          const each = place.at(i, i);
          this.program.located(each, scope);
          const fields: Props = Objects.properties(operand);
          this.prop(operand, fields, "constraint", scope, each, ORDINARY);
          this.prop(operand, fields, "value", scope, each, ORDINARY);
        });
      } else {
        this.visit(value, scope, place, ORDINARY);
      }
    }
  }

  /** The kind of entity a declaration's declarator declares, given its specifiers' keywords. */
  kind_of(keywords: Set<string>, declarator: any): string {
    if (keywords.has("typedef")) return "type alias";
    return _derived(declarator) === "functiondeclarator" ? "function" : "variable";
  }

  declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declare(node, props, scope, at, (keywords, declarator) => this.kind_of(keywords, declarator));
  }

  /** A declaration: its specifiers and its attributes in `scope`, where each declarator binds its name, as an
   * entity of the `kind` its keywords and its declarator give; a declaration of nothing but a tag (`struct s;`)
   * declares it. */
  declare(node: any, props: Props, scope: Scope, at: Anchor,
    kind: (keywords: Set<string>, declarator: any) => string): void {
    const keywords = _keywords(props.get("specifiers"));
    this.prop(node, props, "attributes", scope, at, ORDINARY);
    const specifiers = at.at("specifiers", _rank(node, "specifiers"));
    const alone = !props.has("declarators");
    _many(props.get("specifiers")).forEach((specifier, i) => {
      const [tag, record] = _branch(specifier);
      if (alone && (tag === "classspecifier" || tag === "enumspecifier")) {
        this.program.located(specifiers.at(i, i), scope);
        this.tag(record, Objects.properties(record), scope, specifiers.at(i, i), true);
      } else {
        this.visit(specifier, scope, specifiers.at(i, i), ORDINARY);
      }
    });
    const declarators = at.at("declarators", _rank(node, "declarators"));
    _many(props.get("declarators")).forEach((declarator, i) => {
      const each = declarators.at(i, i);
      this.program.located(each, scope);
      const fields: Props = Objects.properties(declarator);
      const entity_kind = kind(keywords, fields.get("declarator"));
      const linked = scope !== this.program.root && scope.kind !== "prototype" && (
        entity_kind === "function" || entity_kind === "variable") && (
        entity_kind === "function" || keywords.has("extern"));
      const declaration_only = entity_kind === "function" || keywords.has("extern") && !fields.has("initializer");

      const bind = (name: string, place: Anchor): void => {
        const entity = (linked ? this.link : this.bind).call(this, scope, name, place, entity_kind);
        this.program.declares(each, entity);
        if (declaration_only) this.declarations.add(String(place));
      };

      this.declarator(fields.get("declarator"), scope, each.at("declarator", _rank(declarator, "declarator")),
        bind, null);
      this.prop(declarator, fields, "initializer", scope, each, ORDINARY);
    });
  }

  /** A function's definition: its name in `scope`, and the scope it opens, holding its parameters, its K&R
   * declarations of them, its body's declarations and its labels. */
  function_definition(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "attributes", scope, at, ORDINARY);
    this.prop(node, props, "specifiers", scope, at, ORDINARY);
    const inner = new Scope("function", null, scope, at);

    const bind = (name: string, place: Anchor): void => {
      const entity = this.bind(scope, name, place, "function");
      this.program.declares(at, entity);
      [inner.owner, entity.scope] = [entity, inner];
    };

    this.declarator(props.get("declarator"), scope, at.at("declarator", _rank(node, "declarator")), bind, inner);
    if (props.has("declarations")) { // a K&R definition's: its parameters'
      const rank = _rank(node, "declarations");
      (props.get("declarations") as Objects.Listed).values.forEach((declaration, i) => {
        const where = at.child("declarations", i, rank);
        this.program.located(where, inner);
        this.declare(declaration, Objects.properties(declaration), inner, where, () => "parameter");
      });
    }
    const body = at.child("body", null, _rank(node, "body"));
    this.program.located(body, inner);
    this.children(props.get("body"), inner, body);
  }

  member_group(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.member_list(node, scope, at);
  }

  /** A struct's or a union's member declarations, or a group of them, each declaring its members in `members`. */
  member_list(node: any, members: Scope, at: Anchor): void {
    this.program.located(at, members);
    const rank = _rank(node, "members");
    _many(Objects.properties(node).get("members")).forEach(
      (element, i) => this.member_declaration(_branch(element)[1], members, at.child("members", i, rank)));
  }

  /** A member declaration: its members declared in `members`; its specifiers, its attributes and its bit-fields'
   * widths evaluated in the scope the struct stands in, where its tags are declared. An anonymous struct's or
   * union's members are `members`' own. */
  member_declaration(node: any, members: Scope, at: Anchor): void {
    this.program.located(at, members);
    const enclosing = members.parent!;
    const kind = (node.as_schema().name as string).split(".").pop()!;
    const props: Props = Objects.properties(node);
    if (kind === "Directive") { // its group's members are `members`'
      this.statement(node, members, at);
      return;
    }
    if (kind !== "MemberDeclaration") { // a static assertion, a comment, or invalid syntax
      this.statement(node, enclosing, at);
      return;
    }
    this.prop(node, props, "attributes", enclosing, at, ORDINARY);
    const specifiers = at.at("specifiers", _rank(node, "specifiers"));
    _many(props.get("specifiers")).forEach((specifier, i) => {
      const [tag, record] = _branch(specifier);
      const fields: Props = Objects.properties(record);
      if (tag === "classspecifier" && !fields.has("name") && fields.has("members") && !props.has("declarators")) {
        this.program.located(specifiers.at(i, i), enclosing); // anonymous: its members are `members`'
        members.transparent.push(this.tag(record, fields, enclosing, specifiers.at(i, i), false) as Scope);
      } else {
        this.visit(specifier, enclosing, specifiers.at(i, i), ORDINARY);
      }
    });
    const declarators = at.at("declarators", _rank(node, "declarators"));
    _many(props.get("declarators")).forEach((declarator, i) => {
      const each = declarators.at(i, i);
      this.program.located(each, members);
      const fields: Props = Objects.properties(declarator);
      if (fields.has("declarator")) {
        this.declarator(fields.get("declarator"), enclosing, each.at("declarator", _rank(declarator, "declarator")),
          (name, place) => this.program.declares(each, this.bind(members, name, place, "field")), null);
      }
      this.prop(declarator, fields, "bitfield", enclosing, each, ORDINARY);
    });
  }

  static readonly STATEMENTS: ReadonlyMap<string, StatementHandler> = new Map([
    ["CompoundStatement", _Definer.prototype.block], ["ForStatement", _Definer.prototype.loop],
    ["LabeledStatement", _Definer.prototype.labeled], ["GotoStatement", _Definer.prototype.goto],
    ["AsmDeclaration", _Definer.prototype.asm], ["SimpleDeclaration", _Definer.prototype.declaration],
    ["FunctionDefinition", _Definer.prototype.function_definition],
    ["MemberGroup", _Definer.prototype.member_group],
  ]);

  define(node: any): Program {
    const program = this.program;
    program.located(program.root.node, program.root);
    this.children(node, program.root, program.root.node as Anchor);
    for (const entity of program.entities()) {
      (entity.declarations as Anchor[]).sort((a, b) => compare(a.order, b.order));
      entity.definition = entity.declarations.find((d) => !this.declarations.has(String(d))) ?? null;
    }
    return program;
  }
}

/** The entities the unit at `path` declares, in their scopes (`define_file`), read within a transaction of its own,
 * so called with none open on `store`; LookupError where the workspace holds no file at `path`. */
export function define(store: any, path: string): Program {
  return store.transaction((_txn: any = null) =>
    define_file(store, store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}

/** The entities a unit declares, in their scopes: its visitor, a `Programs.C.TranslationUnit` of `store`, read
 * within the caller's transaction. What it gives back holds no visitor, so it outlives the transaction. */
export function define_file(store: any, unit: any): Program {
  const reference = References.of(store, unit);
  const plain = (Plain.ToPlain(store)(reference.as_schema(), reference) as Map<string, any>).get("path");
  const path = plain.get("next").get("entry").get("properties").get("path"); // its key in the workspace's files
  return new _Definer(new Program(path, new Anchor(""))).define(unit);
}

/** Unqualified lookup of `name` from `scope`, outwards, finding only entities in the name space `space`: a macro
 * among the program's macros, and an ordinary identifier, failing any, too. */
function _resolve(program: Program, scope: Scope | null, name: string, space: string | null): Entity[] {
  if (space !== MACRO) {
    while (scope !== null) {
      const found = scope.lookup(name).filter((e) => MEANINGS[e.kind] === space);
      if (found.length > 0) return found;
      scope = scope.parent;
    }
  }
  return space === ORDINARY || space === MACRO ? program.macros.lookup(name) : [];
}

/** The entities the name written at `at` (an `Anchor`, or its text) refers to, looked up from where it is, in the
 * name space it is written in: the one it binds or declares, or the ones its name resolves to. A place where no name
 * is written, and a member's name (which depends on a type), find nothing. */
export function referents(program: Program, at: unknown): Entity[] {
  const name = program.name_at(at);
  if (name === null) return [];
  const entity = program.entity_of(at);
  return entity !== null ? [entity] : _resolve(program, program.scope_of(at), name, program.space_of(at));
}
