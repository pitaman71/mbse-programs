/**
 * Definitions: the names a TypeScript 5 program declares, in the scopes ECMAScript and TypeScript give them, read from
 * the store.
 *
 * As the user decided for the port ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#decided),
 * 6): entities, name resolution and the program stay code over the stored tree, computed on demand and never stored, and
 * a use of a name is anchored on its statement and the term's path, since a term is a value.
 *
 * - `define(store, path)`: the `Program` of the source file the workspace holds at `path`, read within a transaction of
 *   its own, so called with none open on `store`; LookupError where the workspace holds no file at `path`.
 *   `define_file(store, program)` reads a program's visitor within the caller's transaction. What either gives back is
 *   plain data, holding no visitor, so that it outlives the transaction (mbse-basis
 *   [CAP-315: every read within a transaction or through a follow](mbse:mbse-basis/docs/capabilities/CAP-315.md#decided)).
 * - `referents(program, at)`: the entities the name at `at` (an `Anchor`, or its text) refers to, looked up from where
 *   it is, with the meaning it has there.
 * - `Anchor`: a place in the program, as the whole tree is values (stage 3's design): its `statement` the place of its
 *   statement, clause or class member below the program, rendered, its `property` the statement's property that holds
 *   the place (none, for the statement itself), and its `term` the place's path within that property's value: the names
 *   of the properties and the indices of the containers stepped through, terms, helpers (an annotation, a type
 *   parameter) and parts (a declarator, a specifier) alike. `str(anchor)` is its text, which identifies it within its
 *   program: `body[1].consequent.body[0]:expression.left` is the left operand of the expression statement first in the
 *   block that is the consequent of the program's second statement; `body[0]` the statement itself; `<program>` the
 *   program.
 * - `Program`, a `Framework.Definitions.Program` whose qualified names join with `.` (`Shapes.Point.area`), keyed by
 *   anchors' text: `entity_of(at)`, `scope_of(at)` and `lookup(name, at)` each take an `Anchor` or its text;
 *   `anchor(text)` gives the anchor of a place it located; `named(spelling)` gives, in source order, every place a name
 *   spelled so is written, bound or used; `space_of(at)` the meaning a name has where it is written; `path` is the
 *   program's path.
 * - `MEANINGS`: the meanings each kind of entity has.
 *
 * Its entities have these kinds, as mbse-programs 0.3 had them (`TypeScript/Definitions.py`), whose rules this module
 * ports:
 *
 * - 'variable' (`var`, `let`, `const`, `using`, and a `catch` clause's parameter), 'parameter' and 'function';
 * - 'class', with its members: 'method', 'property' (a parameter property included) and 'accessor' (`get`, `set` and
 *   `accessor`), private ones named with their `#`;
 * - 'interface', with its members 'method', 'property' and 'accessor'; 'type alias' and 'type parameter' (a mapped
 *   type's key and an `infer` binding included);
 * - 'enum' and 'enum member'; 'namespace' (`namespace A` and `module A`) and 'module' (`declare module "a"`);
 * - 'import': a name an import binds, `import a = b.c` included, whose `target` is what `b.c` names.
 *
 * Declarations of one name and kind in one scope are one entity: merged interfaces, namespaces and enums share their
 * scope, and a function's overloads, a `var` declared twice and an accessor's `get` and `set` are one entity. Its
 * `declarations` are in source order, and its `definition` is the first that is not an overload signature (a function or
 * a method without a body, an interface's member), if any. Every name is declared before any is looked up, so a use
 * finds a declaration later in its scope, as hoisting does for `var` and functions (the temporal dead zone of `let`,
 * `const` and classes is not modeled).
 *
 * Scopes are 'module' (the program), 'function' (a function, an arrow function, a method or a signature: its type
 * parameters and parameters), 'block' (a block, a `for` statement, a `switch` statement's cases, a `catch` clause, a
 * named class expression), 'static block', 'class' and 'interface' (members, which lookup never finds unqualified),
 * 'enum', 'namespace', 'module' and 'type parameters' (of a generic class, interface or type alias, of a mapped type, or
 * the `infer` bindings of a conditional type), each `node` the anchor of what opens it. `var` binds in the nearest
 * function, static block, namespace or module; everything else in the nearest scope. `declare global { ... }` declares in
 * the program's scope.
 *
 * A name has a meaning: TypeScript keeps values, types and namespaces apart, so one name can be a variable and an
 * interface at once. `Program.space_of` tells which meaning a name has where it is written, and `referents` finds only the
 * entities with that meaning ('class', 'enum' and 'import' have every meaning).
 *
 * Every statement, clause, class member and term is located in the scope it is evaluated in, as is every place that
 * binds a name, but for the names that name no entity of the program, which are not visited: a property's name (`a.b`'s
 * `b`, a non-computed key), a qualified name's later parts, a label, a meta-property, an import's imported and an
 * export's exported name, a re-export's specifiers, an import's or export's attributes, a named tuple member's label, an
 * index signature's parameter, `declare global`'s `global`, `as const`'s `const`, and a lower-case JSX element's name
 * (`<div>`, HTML) and an attribute's. What it does not do: resolve properties (`a.b`, whose `b` depends on `a`'s value),
 * a qualified name past its first part, or the members of imported modules; follow `export *`, `with` statements, `eval`
 * or globals that libraries declare.
 *
 * Decided by the agent where the port left it open, each *(agent)*:
 *
 * - **An anchor's text** follows Python3's (`Python3.Definitions`): a statement's place is its parents' properties from
 *   the program down, each holding a list with its index (`body[1]`, `cases[0]`) and each holding one statement without
 *   (`.consequent`, `.handler`, `.body`), as `body[1].consequent.body[0]`; then, for a place within it, `:`, the property,
 *   and the term's path, each property `.name` and each index `[i]` (`body[0]:declarations[0].id`). A term's kind is not
 *   a step, nor is the branch any other union holds (a `for`'s `init`, an import's specifier, a JSX tag's name). The
 *   program is `<program>`. Anchors are equal, and hash, as their text, and an anchor equals its text.
 * - **Statements within a term**, a function expression's or a block-bodied arrow's `block` and a class expression's
 *   `classBody`, are anchored at the term's place followed by the statement places within: the block itself is
 *   `body[0]:declarations[0].init.block`, its statements `body[0]:declarations[0].init.block.body[1]`, and a place within
 *   one of them follows a further `:` (`body[0]:declarations[0].init.block.body[1]:expression`). A class expression's
 *   members are `body[0]:declarations[0].init.classBody.body[2]`, and a method's statements, its value's block,
 *   `body[0].body.body[2]:value.block.body[0]`. The same holds wherever a statement stands in a term's place: an `Error`
 *   among an enum's members, a comment there.
 * - **What has a statement's place**: statements, clauses (a `switch`'s case, a `catch` clause, a static block), class
 *   members and `Error`s, and the parts that hold them: a function's body (`body[3].body`), a class's body
 *   (`body[0].body`, its members `body[0].body.body[2]`) and a namespace's block (`body[5].body`). A `for`'s declaration
 *   and an export's declared statement are statements too (`body[2].init`, `body[4].declaration`). Parts that hold no
 *   statement are places within their statement's property: a declarator (`body[0]:declarations[1]`), an import's or
 *   export's specifier, an enum's member (`body[6]:body.members[0]`) and an interface's (`body[7]:body.body[0]`).
 * - **Where a name is bound is where it is written**: a declaration's `id` (`body[3]:id`), a member's `key`
 *   (`body[0].body.body[1]:key`, an interface's `body[7]:body.body[0].key`), an enum member's `id`, a specifier's
 *   `local` (`body[0]:specifiers[1].local`), a type parameter's `name` (`body[2]:typeParameters.params[0].name`), a
 *   mapped type's `key`, a namespace's name or each part of `a.b.c`, and the identifier a pattern binds. What declares
 *   it is declared too, so that `entity_of` gives what it defines: a declaration's statement, a member, an enum member, a
 *   function or class expression's term. A parameter property is declared at the parameter (`…:value.params[0]`), its
 *   parameter at the identifier within (`…:value.params[0].parameter`).
 * - **Source order** is each anchor's `order`: the statement's place, then the properties' order in each schema, which
 *   is typescript-estree's source order, but an arrow's `body` after its parameters and return type, and a mapped type's
 *   constraint (`value`) after its key and its type (`body`) last, as TypeScript's source has them.
 * - **The API is `define(store, path)` and `define_file(store, program)`**, as Python3's: one program per source file,
 *   as TypeScript scopes a module's names to it.
 * - **Invalid syntax binds what tree-sitter recovered within it**, as Python3's: a `Programs.TypeScript5.Error` is located
 *   in the scope it stands in, wherever it stands (a statement, a case, a class member, an enum member), and the
 *   statements recovered within it are defined in that scope; its own text binds nothing. An `error` term's recovered
 *   terms are visited as read, a name in them a use, and a `missing` term binds nothing.
 * - **Terms are read record by record** (`Objects.properties`, `Terms.kind_of`), never through mbse-expressions' generic
 *   term readers, which a block or a class body within a term does not belong to: a term's `block` and `classBody` are
 *   read here.
 *
 */

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Plain, References, Repr, Schemas as SchemaKinds } from "@mbse/schemas/Framework";

import * as Definitions from "../Framework/Definitions.js";
import { Entity, Scope } from "../Framework/Definitions.js";
import { WORKSPACE } from "../Framework/Model.js";
import * as Statements from "./Statements.js";

const meanings = (...spaces: string[]): ReadonlySet<string> => new Set(spaces);
/** The meanings each kind of entity has: what it can be named as. */
export const MEANINGS: Readonly<Record<string, ReadonlySet<string>>> = {
  variable: meanings("value"), parameter: meanings("value"), function: meanings("value"),
  "enum member": meanings("value"), class: meanings("value", "type", "namespace"),
  enum: meanings("value", "type", "namespace"), import: meanings("value", "type", "namespace"),
  namespace: meanings("value", "namespace"), module: meanings("namespace"),
  interface: meanings("type"), "type alias": meanings("type"), "type parameter": meanings("type"),
  method: meanings("value"), property: meanings("value"), accessor: meanings("value"),
};

const _PROGRAM = "<program>";
/** The schemas that have a statement's place: statements, clauses, class members and invalid syntax. */
const _STATEMENTS: ReadonlySet<string> = new Set([...Statements.KINDS, "Error"].map(
  (kind) => `${Statements.LANGUAGE}.${kind}`));
const _TYPES = "Expressions.TypeScript.Types.Term";
/** The helpers whose expression names a type. */
const _HERITAGE: readonly string[] = ["tsinterfaceheritage", "tsclassimplements"];
/** The scopes where `var` binds. */
const _VAR_SCOPES: ReadonlySet<string> = new Set(["module", "function", "static block", "namespace"]);
/** The kinds whose properties' order is not their source's: an arrow's body comes after its parameters, and a mapped
 * type's constraint after its key, its type last. */
const _SOURCE: ReadonlyMap<string, readonly string[]> = new Map([
  ["Expressions.TypeScript.TypeScript5.ArrowFunctionExpression",
    ["isAsync", "typeParameters", "params", "returnType", "body"]],
  ["Expressions.TypeScript.Types.TSMappedType", ["readonly", "key", "value", "nameType", "optional", "body"]]]);
/** The patterns that hold patterns, by the property that holds them. */
const _TARGETS: ReadonlyMap<string, string> = new Map([["arraypattern", "elements"], ["objectpattern", "properties"],
  ["assignmentpattern", "left"], ["restelement", "argument"], ["tsparameterproperty", "parameter"],
  ["property", "value"]]);
/** A name whose first character is a lower-case letter, as Python's `str.islower()` reads it: a JSX element's so
 * named is HTML's. */
const _LOWER = /^\p{Lowercase}/u;
/** Each schema's properties' places in source order, by the schema's name. */
const _RANKS = new Map<string, Map<string, number>>();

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

/** A place in a program: its statement's, clause's or member's place from the program, rendered (`statement`), the
 * statement's property holding the place (`property`, None for the statement itself) and the place's path within
 * that property's value (`term`, property names and container indices). `order` sorts anchors in source order.
 * Equal, and hashed, as its text, and equal to its text. */
export class Anchor {
  private readonly _text: string;

  constructor(readonly statement: string, readonly property: string | null = null, readonly term: readonly Step[] = [],
    readonly order: Order = []) {
    if (property === null) {
      this._text = statement || _PROGRAM;
    } else {
      this._text = `${statement}:${property}` + term.map(
        (step) => typeof step === "number" ? `[${step}]` : `.${step}`).join("");
    }
  }

  /** The anchor of the statement, clause or member this one's `property`, the `rank`th of its properties in
   * source order, holds: at `index`, where it holds a list, or alone. */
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

  /** The anchor of a statement, a block or a class body standing at this place within a term: this place's text,
   * as the statement's. */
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

/** What a program declares: `Framework.Definitions.Program`, keyed by anchors' text, with every place a name is
 * written and the meaning it has there. */
export class Program extends Definitions.Program {
  private readonly _names = new Map<string, [Anchor, string]>();
  private readonly _anchors = new Map<string, Anchor>();
  private readonly _spaces = new Map<string, string>();

  constructor(readonly path: string, root: Anchor) {
    super(new Scope("module", null, null, root, "."));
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

  /** Records that the name at `at` is written as a `space`: 'value', 'type' or 'namespace'. */
  means(at: Anchor, space: string): void {
    this._spaces.set(String(at), space);
  }

  /** The meaning the name at `at` has where it is written: 'value', 'type' or 'namespace'; None for a name that
   * declares, or that names something of any meaning (an export's). */
  space_of(at: unknown): string | null {
    return this._spaces.get(String(at)) ?? null;
  }
}

// --- Reading ---

/** Where a property of a statement, a term, a helper or a part comes in source, among its schema's. */
function _rank(record: any, name: string): number {
  const schema = record.as_schema();
  let ranks = _RANKS.get(schema.name);
  if (ranks === undefined) {
    const first = _SOURCE.get(schema.name) ?? [];
    const names = [...first, ...[...schema.properties.keys() as Iterable<string>].filter((prop) => !first.includes(prop))];
    ranks = new Map(names.map((prop, i) => [prop, i]));
    _RANKS.set(schema.name, ranks);
  }
  return ranks.get(name)!;
}

/** A term's kind and record, the record any other union holds and its branch's tag, through unions of unions; or a
 * record and its kind's name in lower case (`identifier`). */
function _branch(value: any): [string, any] {
  if (Terms.isTerm(value)) return Terms.kindOf(value);
  if (value.as_schema() instanceof SchemaKinds.OfUnion.Data) {
    const [[, held]] = [...Objects.properties(value)] as [[string, any]];
    return _branch(held);
  }
  return [(value.as_schema().name as string).split(".").pop()!.toLowerCase(), value];
}

/** Whether a property's value is a statement, a clause, a member or an error, or a list of them. */
function _statements(value: any): boolean {
  if (value instanceof Objects.Listed) value = value.values[0]; // a list is written only where it holds some
  return value?.as_schema !== undefined && !Terms.isTerm(value) && _STATEMENTS.has(_branch(value)[1].as_schema().name);
}

/** A container's elements; none where it is absent. */
function _many(held: any): readonly any[] {
  return held == null ? [] : held.values;
}

/** The name a member's key gives: an identifier's, `#` and a private name's, a string's value or a number's as
 * written; None for a computed key. */
function _key_name(key: any, computed: boolean): string | null {
  if (computed) return null;
  const [tag, record] = _branch(key);
  const fields = Objects.properties(record);
  if (tag === "identifier") return fields.get("name") as string;
  if (tag === "privateidentifier") return "#" + (fields.get("name") as string);
  return (fields.has("quote") ? fields.get("value") : fields.get("text")) as string;
}

// --- Defining ---

type Props = Map<string, any>;
type TermHandler = (this: _Definer, record: any, props: Props, scope: Scope, at: Anchor, space: string) => void;
type StatementHandler = (this: _Definer, node: any, props: Props, scope: Scope, at: Anchor) => void;

/** Declares what a program binds, visiting each place with its scope and the meaning a name has there. */
class _Definer {
  readonly imports: [Entity, string[], Scope][] = [];
  readonly signatures = new Set<string>();

  constructor(readonly program: Program) {}

  // Scopes and bindings

  /** The scope where a `var` in `scope` binds. */
  static var_scope(scope: Scope): Scope {
    while (!_VAR_SCOPES.has(scope.kind)) scope = scope.parent!;
    return scope;
  }

  /** Binds `name` in `scope` as an entity of `kind`, written at `at`: the one of that name and kind there, or a
   * new one. */
  bind(scope: Scope, name: string, at: Anchor, kind: string): Entity {
    const found = (scope.names.get(name) ?? []).filter((e) => e.kind === kind);
    const entity = found.length > 0 ? found[0]! : scope.declare(this.program.add(new Entity(kind, name, scope)));
    entity.declarations.push(at);
    this.program.declares(at, entity);
    this.program.located(at, scope);
    this.program.written(at, name);
    return entity;
  }

  /** Binds `name` in `scope` as an entity with members, a scope of its own of `kind`: the one an earlier
   * declaration of it opened, or a new one, opened by `node`. */
  owner(scope: Scope, name: string, at: Anchor, kind: string, node: Anchor): Entity {
    const entity = this.bind(scope, name, at, kind);
    if (entity.scope === null) entity.scope = new Scope(kind, entity, scope, node);
    return entity;
  }

  /** A binding pattern: its names bind in `scope` as `kind`; its defaults, computed keys and annotations are in
   * `inner`. */
  target(value: any, scope: Scope, kind: string, inner: Scope, at: Anchor): void {
    const [tag, record] = _branch(value);
    const props = Objects.properties(record);
    this.program.located(at, inner);
    if (tag === "identifier") {
      if (props.get("name") !== "this") { // `this: T` declares the type of `this`, not a parameter
        this.bind(scope, props.get("name") as string, at, kind);
      }
      this.prop(record, props, "decorators", inner, at, "value");
      this.prop(record, props, "typeAnnotation", inner, at, "type");
    } else if (_TARGETS.has(tag)) {
      for (const [name, held] of props) {
        const place = at.at(name, _rank(record, name));
        if (name === _TARGETS.get(tag) && held instanceof Objects.Listed) {
          held.values.forEach((element, i) => this.target(element, scope, kind, inner, place.at(i, i)));
        } else if (name === _TARGETS.get(tag)) {
          this.target(held, scope, kind, inner, place);
        } else if (name !== "key" || props.get("computed")) { // an object pattern's key, but a computed one, is a name
          this.visit(held, inner, place, "value");
        }
      }
    } else {
      this.visit(value, inner, at, "value");
    }
  }

  /** Binds a declaration's type parameters in `scope`, their constraints and defaults there too. */
  type_parameters(record: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    const where = at.at("params", _rank(record, "params"));
    (Objects.properties(record).get("params") as Objects.Listed).values.forEach(
      (parameter, i) => this.type_parameter(parameter, scope, where.at(i, i)));
  }

  type_parameter(record: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    const props = Objects.properties(record);
    this.bind(scope, Objects.properties(props.get("name")).get("name") as string, at.at("name", _rank(record, "name")),
      "type parameter");
    for (const name of ["constraint", "default"]) {
      if (props.has(name)) this.visit(props.get(name), scope, at.at(name, _rank(record, name)), "type");
    }
  }

  /** The scope of a generic class's, interface's or type alias's type parameters; `scope` if it has none. */
  generic(record: any, props: Props, scope: Scope, at: Anchor): Scope {
    if (!props.has("typeParameters")) return scope;
    const inner = new Scope("type parameters", null, scope, at);
    this.type_parameters(props.get("typeParameters"), inner, at.at("typeParameters", _rank(record, "typeParameters")));
    return inner;
  }

  // Terms

  /** A value a property holds, evaluated in `scope` where a name means a `space`: a term, a helper, a part, a
   * statement standing in a term's place, a container of them, or a scalar. */
  visit(value: any, scope: Scope, at: Anchor, space: string): void {
    if (value instanceof Objects.Listed) {
      value.values.forEach((element, i) => this.visit(element, scope, at.at(i, i), space));
      return;
    }
    if (value?.as_schema === undefined) {
      return; // a scalar: a name a term holds is its own
    }
    if (Terms.isTerm(value) && value.as_schema().name === _TYPES) space = "type";
    const [tag, record] = _branch(value);
    if (_STATEMENTS.has(record.as_schema().name)) {
      this.statement(record, scope, at.opened());
      return;
    }
    this.term(tag, record, scope, at, _HERITAGE.includes(tag) ? "type" : space);
  }

  /** A term, a helper or a part of kind `tag`, at `at`. */
  term(tag: string, record: any, scope: Scope, at: Anchor, space: string): void {
    this.program.located(at, scope);
    const handler = _Definer.TERMS.get(tag);
    if (handler === undefined) {
      this.fields(record, scope, at, space);
    } else {
      handler.call(this, record, Objects.properties(record), scope, at, space);
    }
  }

  /** A term a name is written in as a `space`, which it keeps though the term is a type's. */
  keeping(value: any, scope: Scope, at: Anchor, space: string): void {
    this.term(..._branch(value), scope, at, space);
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

  identifier(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.program.written(at, props.get("name"));
    this.program.means(at, space);
    this.prop(record, props, "decorators", scope, at, "value");
    this.prop(record, props, "typeAnnotation", scope, at, "type");
  }

  /** The meaning of `a` in `a.b` written as a `space`. */
  static qualifier(space: string): string {
    return space === "value" ? "value" : "namespace";
  }

  member(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.visit(props.get("object"), scope, at.at("object", _rank(record, "object")), _Definer.qualifier(space));
    if (props.get("computed")) {
      this.prop(record, props, "property", scope, at, "value"); // a property's name depends on the value
    }
  }

  qualified(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.keeping(props.get("left"), scope, at.at("left", _rank(record, "left")), _Definer.qualifier(space));
  }

  type_query(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.keeping(props.get("exprName"), scope, at.at("exprName", _rank(record, "exprName")), "value");
    this.prop(record, props, "typeArguments", scope, at, "type");
  }

  import_type(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.prop(record, props, "options", scope, at, space); // its qualifier names the module's members
    this.prop(record, props, "typeArguments", scope, at, space);
  }

  property(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    if (props.get("computed")) this.prop(record, props, "key", scope, at, "value");
    this.prop(record, props, "value", scope, at, "value");
  }

  /** An interface's member, or an object type's: its key, if computed, and its type. */
  keyed(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    if (props.get("computed")) this.prop(record, props, "key", scope, at, "value");
    if (record.as_schema().properties.has("returnType")) { // a method's
      this.signature(record, props, new Scope("function", null, scope, at), at);
    } else {
      this.prop(record, props, "typeAnnotation", scope, at, "type");
    }
  }

  index_signature(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    const parameters = at.at("parameters", _rank(record, "parameters"));
    (props.get("parameters") as Objects.Listed).values.forEach((parameter, i) => { // its parameter names nothing
      const held = _branch(parameter)[1];
      this.prop(held, Objects.properties(held), "typeAnnotation", scope, parameters.at(i, i), "type");
    });
    this.prop(record, props, "typeAnnotation", scope, at, "type");
  }

  /** A term whose names name no entity of the program: a meta-property. */
  unnamed(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {}

  tuple_member(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.prop(record, props, "elementType", scope, at, "type"); // its label names nothing
  }

  /** An element's name: `Component` and the `a` of `a.b` name values; `div` and `svg:path` name HTML. */
  jsx_name(value: any, scope: Scope, at: Anchor): void {
    let [tag, root] = _branch(value);
    const member = tag === "jsxmemberexpression";
    while (tag === "jsxmemberexpression") {
      at = at.at("object", _rank(root, "object"));
      [tag, root] = _branch(Objects.properties(root).get("object"));
    }
    if (tag === "jsxidentifier" && (member || !_LOWER.test(Objects.properties(root).get("name") as string))) {
      this.program.located(at, scope);
      this.program.written(at, Objects.properties(root).get("name") as string);
      this.program.means(at, "value");
    }
  }

  jsx_opening(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.jsx_name(props.get("name"), scope, at.at("name", _rank(record, "name")));
    this.prop(record, props, "typeArguments", scope, at, "type");
    this.prop(record, props, "attributes", scope, at, "value");
  }

  jsx_closing(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.jsx_name(props.get("name"), scope, at.at("name", _rank(record, "name")));
  }

  jsx_attribute(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.prop(record, props, "value", scope, at, "value");
  }

  /** A function, an arrow function, a method's value or a function's declaration: the scope it opens, holding
   * its type parameters and parameters, and its body, a block or an arrow's expression. */
  function(record: any, props: Props, scope: Scope, at: Anchor, entity: Entity | null): void {
    const inner = new Scope("function", entity, scope, at);
    const name = record.as_schema().name as string;
    const signature = name.endsWith("TSDeclareFunction") || name.endsWith("TSEmptyBodyFunctionExpression");
    if (entity !== null && (entity.scope === null || !signature)) {
      entity.scope = inner; // an overloaded function's scope is its implementation's
    }
    if (props.has("id") && name.endsWith("FunctionExpression")) { // its name is its own
      this.program.declares(at, this.bind(inner, Objects.properties(props.get("id")).get("name") as string,
        at.at("id", _rank(record, "id")), "function"));
    }
    this.signature(record, props, inner, at);
    if (props.has("body") && _statements(props.get("body"))) { // a function's declaration's
      this.body(props.get("body"), inner, at.child("body", null, _rank(record, "body")));
    } else { // an arrow's expression
      this.prop(record, props, "body", inner, at, "value");
    }
    if (props.has("block")) {
      this.body(_branch(props.get("block"))[1], inner, at.at("block", _rank(record, "block")).opened());
    }
  }

  function_expression(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.function(record, props, scope, at, null);
  }

  /** A signature's type parameters, parameters and return type, which bind and are in `inner`. */
  signature(record: any, props: Props, inner: Scope, at: Anchor): void {
    if (props.has("typeParameters")) {
      this.type_parameters(props.get("typeParameters"), inner, at.at("typeParameters", _rank(record, "typeParameters")));
    }
    const parameters = at.at("params", _rank(record, "params"));
    _many(props.get("params")).forEach(
      (parameter, i) => this.target(parameter, inner, "parameter", inner, parameters.at(i, i)));
    this.prop(record, props, "returnType", inner, at, "type");
  }

  /** A function type, a constructor type, or a call or construct signature: a scope of its own. */
  signature_type(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.signature(record, props, new Scope("function", null, scope, at), at);
  }

  /** A class's declaration or expression: its name, its heritage in its type parameters' scope, and its
   * members. */
  class_(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.prop(record, props, "decorators", scope, at, "value");
    const expression = record.as_schema().properties.has("classBody") as boolean;
    const outer = expression && props.has("id") ? new Scope("block", null, scope, at) : scope; // its name is its own
    let entity: Entity | null = null;
    if (props.has("id")) {
      entity = this.bind(outer, Objects.properties(props.get("id")).get("name") as string,
        at.at("id", _rank(record, "id")), "class");
      this.program.declares(at, entity);
    }
    const heritage = this.generic(record, props, outer, at);
    const members = new Scope("class", entity, heritage, at);
    if (entity !== null) entity.scope = members;
    for (const name of ["superClass", "superTypeArguments", "implements"]) {
      this.prop(record, props, name, heritage, at, "value");
    }
    const [body, where] = expression
      ? [_branch(props.get("classBody"))[1], at.at("classBody", _rank(record, "classBody")).opened()]
      : [props.get("body"), at.child("body", null, _rank(record, "body"))];
    this.program.located(where, members);
    const rank = _rank(body, "body");
    _many(Objects.properties(body).get("body")).forEach(
      (element, i) => this.element(_branch(element)[1], members, heritage, where.child("body", i, rank)));
  }

  /** A class member: it is declared in `members`; its decorators, computed key and value are in `scope`. */
  element(node: any, members: Scope, scope: Scope, at: Anchor): void {
    this.program.located(at, members);
    const kind = (node.as_schema().name as string).split(".").pop()!;
    const props = Objects.properties(node);
    if (kind === "StaticBlock") {
      this.children(node, new Scope("static block", null, scope, at), at);
      return;
    }
    if (kind === "TSIndexSignature") {
      this.term("tsindexsignature", node, scope, at, "value");
      return;
    }
    if (!props.has("key")) { // a comment, or invalid syntax
      this.statement(node, scope, at);
      return;
    }
    this.prop(node, props, "decorators", scope, at, "value");
    if (props.get("computed")) this.prop(node, props, "key", scope, at, "value");
    if (props.has("methodKind")) {
      const entity = this.declare_member(node, props, members, at,
        ["get", "set"].includes(props.get("methodKind") as string) ? "accessor" : "method");
      const value = at.at("value", _rank(node, "value"));
      this.program.located(value, scope);
      const [tag, fn] = _branch(props.get("value"));
      const parameters = Objects.properties(fn);
      this.function(fn, parameters, scope, value, entity);
      if (tag === "tsemptybodyfunctionexpression" && entity !== null) {
        this.signatures.add(String(entity.declarations[entity.declarations.length - 1]));
      }
      const where = value.at("params", _rank(fn, "params"));
      _many(parameters.get("params")).forEach((parameter, i) => {
        const [tag, held] = _branch(parameter);
        if (tag === "tsparameterproperty") { // its parameter, by its name
          let [inner, name] = _branch(Objects.properties(held).get("parameter"));
          if (inner === "assignmentpattern") name = _branch(Objects.properties(name).get("left"))[1];
          this.bind(members, Objects.properties(name).get("name") as string, where.at(i, i), "property");
        }
      });
      return;
    }
    this.declare_member(node, props, members, at,
      kind === "AccessorProperty" || kind === "TSAbstractAccessorProperty" ? "accessor" : "property");
    this.prop(node, props, "typeAnnotation", scope, at, "type");
    this.prop(node, props, "value", scope, at, "value");
  }

  /** Declares a member named by its key, written at the key; None for a computed key, which names no member. */
  declare_member(record: any, props: Props, members: Scope, at: Anchor, kind: string): Entity | null {
    const name = _key_name(props.get("key"), Boolean(props.get("computed")));
    if (name === null) return null;
    const entity = this.bind(members, name, at.at("key", _rank(record, "key")), kind);
    this.program.declares(at, entity);
    return entity;
  }

  mapped(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.prop(record, props, "value", scope, at, "type"); // its constraint
    const inner = new Scope("type parameters", null, scope, at);
    this.bind(inner, Objects.properties(props.get("key")).get("name") as string, at.at("key", _rank(record, "key")),
      "type parameter");
    this.prop(record, props, "nameType", inner, at, "type");
    this.prop(record, props, "body", inner, at, "type"); // its type
  }

  conditional(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.prop(record, props, "checkType", scope, at, "type");
    const inner = new Scope("type parameters", null, scope, at); // where `infer` binds, seen by the true branch
    this.prop(record, props, "extendsType", inner, at, "type");
    this.prop(record, props, "trueType", inner, at, "type");
    this.prop(record, props, "falseType", scope, at, "type");
  }

  infer(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.type_parameter(props.get("typeParameter"), scope, at.at("typeParameter", _rank(record, "typeParameter")));
  }

  predicate(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.keeping(props.get("parameterName"), scope, at.at("parameterName", _rank(record, "parameterName")), "value");
    this.prop(record, props, "typeAnnotation", scope, at, "type");
  }

  /** `x as T`, `x satisfies T` or `<T>x`, where in `as const` the name `const` names nothing. */
  asserted(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    const [tag, annotation] = _branch(props.get("typeAnnotation"));
    const named = Objects.properties(annotation);
    const isConst = tag === "tstypereference" && !named.has("typeArguments") && Objects.properties(
      _branch(named.get("typeName"))[1]).get("name") === "const";
    for (const name of props.keys()) {
      if (name !== "typeAnnotation" || !isConst) this.prop(record, props, name, scope, at, "value");
    }
  }

  static readonly TERMS: ReadonlyMap<string, TermHandler> = new Map([
    ["identifier", _Definer.prototype.identifier], ["memberexpression", _Definer.prototype.member],
    ["tsqualifiedname", _Definer.prototype.qualified], ["tstypequery", _Definer.prototype.type_query],
    ["tsimporttype", _Definer.prototype.import_type], ["property", _Definer.prototype.property],
    ["tspropertysignature", _Definer.prototype.keyed], ["tsmethodsignature", _Definer.prototype.keyed],
    ["tsindexsignature", _Definer.prototype.index_signature], ["metaproperty", _Definer.prototype.unnamed],
    ["tsnamedtuplemember", _Definer.prototype.tuple_member], ["jsxopeningelement", _Definer.prototype.jsx_opening],
    ["jsxclosingelement", _Definer.prototype.jsx_closing], ["jsxattribute", _Definer.prototype.jsx_attribute],
    ["functionexpression", _Definer.prototype.function_expression],
    ["arrowfunctionexpression", _Definer.prototype.function_expression],
    ["tsemptybodyfunctionexpression", _Definer.prototype.function_expression],
    ["tsfunctiontype", _Definer.prototype.signature_type], ["tsconstructortype", _Definer.prototype.signature_type],
    ["tscallsignaturedeclaration", _Definer.prototype.signature_type],
    ["tsconstructsignaturedeclaration", _Definer.prototype.signature_type],
    ["classexpression", _Definer.prototype.class_], ["tsmappedtype", _Definer.prototype.mapped],
    ["tsconditionaltype", _Definer.prototype.conditional], ["tsinfertype", _Definer.prototype.infer],
    ["tstypepredicate", _Definer.prototype.predicate], ["tsasexpression", _Definer.prototype.asserted],
    ["tssatisfiesexpression", _Definer.prototype.asserted], ["tstypeassertion", _Definer.prototype.asserted],
  ]);

  // Statements

  /** A statement, a clause or invalid syntax, at `at`. */
  statement(node: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    const handler = _Definer.STATEMENTS.get((node.as_schema().name as string).split(".").pop()!) ?? _Definer.prototype.parts;
    handler.call(this, node, Objects.properties(node), scope, at);
  }

  /** The statements, clauses, members or errors `node`'s property `name` holds, each at its place. */
  child(node: any, name: string, value: any, scope: Scope, at: Anchor): void {
    const rank = _rank(node, name);
    if (value instanceof Objects.Listed) {
      value.values.forEach((element, i) => this.statement(_branch(element)[1], scope, at.child(name, i, rank)));
    } else {
      this.statement(_branch(value)[1], scope, at.child(name, null, rank));
    }
  }

  /** The statements a statement, a clause, a block or an error holds, in source order, in `scope`. */
  children(node: any, scope: Scope, at: Anchor): void {
    for (const [name, value] of Objects.properties(node)) {
      if (_statements(value)) this.child(node, name, value, scope, at);
    }
  }

  /** A block that is a function's body or a clause's, whose statements are in `scope`, the scope it opens. */
  body(node: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    this.children(node, scope, at);
  }

  /** A statement's properties, each in `scope`: its statements at their places, its terms evaluated. */
  parts(node: any, props: Props, scope: Scope, at: Anchor): void {
    for (const [name, value] of props) {
      if (_statements(value)) {
        this.child(node, name, value, scope, at);
      } else {
        this.visit(value, scope, at.at(name, _rank(node, name)), "value");
      }
    }
  }

  /** A statement whose names name no entity of the program: a `break`'s or `continue`'s label, an `export *`. */
  unnamed_statement(node: any, props: Props, scope: Scope, at: Anchor): void {}

  labeled(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.children(node, scope, at);
  }

  block(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.children(node, new Scope("block", null, scope, at), at);
  }

  loop(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.parts(node, props, new Scope("block", null, scope, at), at);
  }

  switch(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "discriminant", scope, at, "value");
    this.children(node, new Scope("block", null, scope, at), at);
  }

  catch(node: any, props: Props, scope: Scope, at: Anchor): void {
    const inner = new Scope("block", null, scope, at);
    if (props.has("param")) this.target(props.get("param"), inner, "variable", inner, at.at("param", _rank(node, "param")));
    this.body(props.get("body"), inner, at.child("body", null, _rank(node, "body")));
  }

  variables(node: any, props: Props, scope: Scope, at: Anchor): void {
    const binding = props.get("declarationKind") === "var" ? _Definer.var_scope(scope) : scope;
    const declarations = at.at("declarations", _rank(node, "declarations"));
    (props.get("declarations") as Objects.Listed).values.forEach((declarator: any, i) => {
      const each = declarations.at(i, i);
      this.program.located(each, scope);
      const fields = Objects.properties(declarator);
      this.target(fields.get("id"), binding, "variable", scope, each.at("id", _rank(declarator, "id")));
      this.prop(declarator, fields, "init", scope, each, "value");
    });
  }

  function_declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    let entity: Entity | null = null;
    if (props.has("id")) { // `export default function () {}` declares none
      entity = this.bind(scope, Objects.properties(props.get("id")).get("name") as string,
        at.at("id", _rank(node, "id")), "function");
      this.program.declares(at, entity);
      if (!props.has("body")) this.signatures.add(String(entity.declarations[entity.declarations.length - 1]));
    }
    this.function(node, props, scope, at, entity);
  }

  class_declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.class_(node, props, scope, at, "value");
  }

  interface(node: any, props: Props, scope: Scope, at: Anchor): void {
    const entity = this.owner(scope, Objects.properties(props.get("id")).get("name") as string,
      at.at("id", _rank(node, "id")), "interface", at);
    this.program.declares(at, entity);
    const members = entity.scope!;
    const inner = this.generic(node, props, scope, at);
    this.prop(node, props, "extends", inner, at, "type");
    const body = at.at("body", _rank(node, "body"));
    this.program.located(body, members);
    const items = body.at("body", _rank(props.get("body"), "body"));
    _many(Objects.properties(props.get("body")).get("body")).forEach((item, i) => {
      const each = items.at(i, i);
      this.program.located(each, members);
      const [tag, record] = _branch(item);
      if (tag === "tspropertysignature" || tag === "tsmethodsignature") {
        const fields = Objects.properties(record);
        const kind = tag === "tspropertysignature" ? "property"
          : ["get", "set"].includes(fields.get("methodKind") as string) ? "accessor" : "method";
        const member = this.declare_member(record, fields, members, each, kind);
        if (member !== null) { // a signature declares, and defines nothing
          this.signatures.add(String(member.declarations[member.declarations.length - 1]));
        }
      }
      this.term(tag, record, inner, each, "type");
    });
  }

  type_alias(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.program.declares(at, this.bind(scope, Objects.properties(props.get("id")).get("name") as string,
      at.at("id", _rank(node, "id")), "type alias"));
    this.prop(node, props, "typeAnnotation", this.generic(node, props, scope, at), at, "type");
  }

  enum(node: any, props: Props, scope: Scope, at: Anchor): void {
    const entity = this.owner(scope, Objects.properties(props.get("id")).get("name") as string,
      at.at("id", _rank(node, "id")), "enum", at);
    this.program.declares(at, entity);
    const members = entity.scope!;
    const body = at.at("body", _rank(node, "body"));
    this.program.located(body, members);
    const items = body.at("members", _rank(props.get("body"), "members"));
    _many(Objects.properties(props.get("body")).get("members")).forEach((item, i) => {
      const each = items.at(i, i);
      const [tag, record] = _branch(item);
      if (tag !== "tsenummember") { // a comment, or invalid syntax
        this.visit(item, members, each, "value");
        return;
      }
      this.program.located(each, members);
      const fields = Objects.properties(record);
      const name = _key_name(fields.get("id"), Boolean(fields.get("computed")));
      if (name === null) {
        this.prop(record, fields, "id", members, each, "value");
      } else {
        this.program.declares(each, this.bind(members, name, each.at("id", _rank(record, "id")), "enum member"));
      }
      this.prop(record, fields, "initializer", members, each, "value");
    });
  }

  module(node: any, props: Props, scope: Scope, at: Anchor): void {
    let inner = scope;
    if (props.get("moduleKind") === "global") { // `declare global`: its names are the program's
      inner = this.program.root;
    } else {
      const names: [string, Anchor, string][] = []; // `namespace a.b.c` declares `a`, `a.b` and `a.b.c`
      let place = at.at("id", _rank(node, "id"));
      let [tag, name] = _branch(props.get("id"));
      while (tag === "tsqualifiedname") {
        this.program.located(place, scope);
        const fields = Objects.properties(name);
        names.unshift([Objects.properties(fields.get("right")).get("name") as string,
          place.at("right", _rank(name, "right")), "namespace"]);
        place = place.at("left", _rank(name, "left"));
        [tag, name] = _branch(fields.get("left"));
      }
      const fields = Objects.properties(name);
      names.unshift(tag === "literal" ? [fields.get("value") as string, place, "module"]
        : [fields.get("name") as string, place, "namespace"]);
      for (const [each, where, kind] of names) {
        const entity = this.owner(inner, each, where, kind, at);
        this.program.declares(at, entity);
        inner = entity.scope!;
      }
    }
    if (props.has("body")) this.body(props.get("body"), inner, at.child("body", null, _rank(node, "body")));
  }

  import_(node: any, props: Props, scope: Scope, at: Anchor): void {
    const specifiers = at.at("specifiers", _rank(node, "specifiers"));
    _many(props.get("specifiers")).forEach((specifier, i) => {
      const each = specifiers.at(i, i);
      this.program.located(each, scope);
      const record = _branch(specifier)[1];
      const local = Objects.properties(record).get("local");
      this.bind(scope, Objects.properties(local).get("name") as string, each.at("local", _rank(record, "local")),
        "import");
    });
  }

  import_equals(node: any, props: Props, scope: Scope, at: Anchor): void {
    const entity = this.bind(scope, Objects.properties(props.get("id")).get("name") as string,
      at.at("id", _rank(node, "id")), "import");
    this.program.declares(at, entity);
    let [tag, reference] = _branch(props.get("moduleReference"));
    const names: string[] = [];
    while (tag === "tsqualifiedname") {
      const fields = Objects.properties(reference);
      names.unshift(Objects.properties(fields.get("right")).get("name") as string);
      [tag, reference] = _branch(fields.get("left"));
    }
    if (tag === "identifier") { // not `require("m")`
      this.imports.push([entity, [Objects.properties(reference).get("name") as string, ...names], scope]);
    }
    this.prop(node, props, "moduleReference", scope, at, "namespace");
  }

  export_named(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.children(node, scope, at);
    if (props.has("source")) return; // its names are another module's
    const specifiers = at.at("specifiers", _rank(node, "specifiers"));
    _many(props.get("specifiers")).forEach((specifier, i) => {
      const each = specifiers.at(i, i);
      this.program.located(each, scope);
      const local = each.at("local", _rank(specifier, "local"));
      this.program.located(local, scope); // it exports whatever the name means
      this.program.written(local,
        Objects.properties(_branch(Objects.properties(specifier).get("local"))[1]).get("name") as string);
    });
  }

  static readonly STATEMENTS: ReadonlyMap<string, StatementHandler> = new Map([
    ["VariableDeclaration", _Definer.prototype.variables], ["FunctionDeclaration", _Definer.prototype.function_declaration],
    ["TSDeclareFunction", _Definer.prototype.function_declaration],
    ["ClassDeclaration", _Definer.prototype.class_declaration],
    ["TSInterfaceDeclaration", _Definer.prototype.interface], ["TSTypeAliasDeclaration", _Definer.prototype.type_alias],
    ["TSEnumDeclaration", _Definer.prototype.enum], ["TSModuleDeclaration", _Definer.prototype.module],
    ["ImportDeclaration", _Definer.prototype.import_], ["TSImportEqualsDeclaration", _Definer.prototype.import_equals],
    ["ExportNamedDeclaration", _Definer.prototype.export_named],
    ["ExportAllDeclaration", _Definer.prototype.unnamed_statement],
    ["BreakStatement", _Definer.prototype.unnamed_statement], ["ContinueStatement", _Definer.prototype.unnamed_statement],
    ["LabeledStatement", _Definer.prototype.labeled], ["BlockStatement", _Definer.prototype.block],
    ["ForStatement", _Definer.prototype.loop], ["ForInStatement", _Definer.prototype.loop],
    ["ForOfStatement", _Definer.prototype.loop], ["SwitchStatement", _Definer.prototype.switch],
    ["CatchClause", _Definer.prototype.catch],
  ]);

  define(node: any): Program {
    const program = this.program;
    program.located(program.root.node, program.root);
    this.children(node, program.root, program.root.node as Anchor);
    for (const [entity, names, scope] of this.imports) { // `import a = b.c`, once every namespace is declared
      let found = _resolve(scope, names[0]!, "namespace").filter((e) => e !== entity);
      for (const name of names.slice(1)) {
        const scopes = found.map((e) => e.resolved().scope).filter((s): s is Scope => s !== null);
        found = scopes.length > 0 ? scopes[0]!.lookup(name) : [];
      }
      entity.target = found.length > 0 ? found[0]! : null;
    }
    for (const entity of program.entities()) {
      (entity.declarations as Anchor[]).sort((a, b) => compare(a.order, b.order));
      entity.definition = entity.declarations.find((d) => !this.signatures.has(String(d))) ?? null;
    }
    return program;
  }
}

/** The entities the program at `path` declares, in their scopes (`define_file`), read within a transaction of its
 * own, so called with none open on `store`; LookupError where the workspace holds no file at `path`. */
export function define(store: any, path: string): Program {
  return store.transaction((_txn: any = null) =>
    define_file(store, store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}

/** The entities a program declares, in their scopes: its visitor, a `Programs.TypeScript5.Program` of `store`, read
 * within the caller's transaction. What it gives back holds no visitor, so it outlives the transaction. */
export function define_file(store: any, program: any): Program {
  const reference = References.of(store, program);
  const plain = (Plain.ToPlain(store)(reference.as_schema(), reference) as Map<string, any>).get("path");
  const path = plain.get("next").get("entry").get("properties").get("path"); // its key in the workspace's files
  return new _Definer(new Program(path, new Anchor(""))).define(program);
}

/** Unqualified lookup of `name` from `scope`, outwards, finding only entities with the meaning `space` (any, for
 * None). */
function _resolve(scope: Scope | null, name: string, space: string | null): Entity[] {
  while (scope !== null) {
    const found = scope.lookup(name).filter((e) => space === null || MEANINGS[e.kind]!.has(space));
    if (found.length > 0) return found;
    scope = scope.parent;
  }
  return [];
}

/** The entities the name written at `at` (an `Anchor`, or its text) refers to, looked up from where it is, with the
 * meaning it has there: the one it binds or declares, or the ones its name resolves to. A place where no name is
 * written, a property's name (which depends on a value) and a qualified name's later parts (on its first) find
 * nothing. */
export function referents(program: Program, at: unknown): Entity[] {
  const name = program.name_at(at);
  if (name === null) return [];
  const entity = program.entity_of(at);
  return entity !== null ? [entity] : _resolve(program.scope_of(at), name, program.space_of(at));
}
