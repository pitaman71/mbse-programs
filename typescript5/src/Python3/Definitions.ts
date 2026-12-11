/**
 * Definitions: the names a Python 3 module binds, in the scopes Python gives them, read from the store.
 *
 * As the user decided for the port ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#decided),
 * 6): entities, name resolution and the program stay code over the stored tree, computed on demand and never stored, and
 * a use of a name is anchored on its statement and the term's path, since a term is a value.
 *
 * - `define(store, path)`: the `Program` of the module the workspace holds at `path`, read within the transaction open
 *   on `store`, or, where none is, within one of its own; LookupError where the workspace holds no file at `path`. What
 *   it gives back is plain data, holding no visitor, so that it outlives the transaction (mbse-basis
 *   [CAP-315: every read within a transaction or through a follow](mbse:mbse-basis/docs/capabilities/CAP-315.md#decided)).
 * - `referents(program, at)`: the entities the name at `at` (an `Anchor`, or its text) refers to, looked up from where
 *   it is.
 * - `Anchor`: a place in the module, as the whole tree is values (stage 3's design): its `statement` the path of its
 *   statement or clause below the module, rendered, its `property` the statement's property that holds the place (none,
 *   for the statement itself), and its `term` the place's path within that property's value: the names of the properties
 *   and the indices of the containers stepped through, terms, helpers (a call's `keywords`, a function's `args`) and
 *   value objects (an import's aliases) alike. `str(anchor)` is its text, which identifies it within its module:
 *   `body[1].body[0]:value.args[0]` is the first argument of the call that is the value of the first statement of the
 *   body of the module's second statement; `body[0]` the statement itself; `<module>` the module.
 * - `Program`, a `Framework.Definitions.Program` whose qualified names join with `.` (`Shape.area`), keyed by anchors'
 *   text: `entity_of(at)`, `scope_of(at)` and `lookup(name, at)` each take an `Anchor` or its text; `anchor(text)` gives
 *   the anchor of a place it located; `named(spelling)` gives, in source order, every place a name spelled so is
 *   written, bound or used; `path` is the module's path.
 *
 * Its entities have these kinds:
 *
 * - 'class' and 'function', each with its own scope;
 * - 'variable': a name bound by assignment, `for`, `with ... as`, `except ... as`, `del`, a pattern's capture or an
 *   assignment expression;
 * - 'parameter' (of a function or lambda), 'type parameter' and 'type alias';
 * - 'import': a name an import binds (`import a.b` binds `a`).
 *
 * There is one entity per name per scope: every place that binds the name is one of its `declarations`, in source
 * order, and the first is its `definition`. The first binding visited decides its kind: the module's names are visited
 * first, then each function's and class's, as Python's symbol tables are built.
 *
 * Scopes are those of Python's execution model (§4.2): 'module', 'class', 'function', 'lambda', 'comprehension' and
 * 'type parameters' (the annotation scope of a generic function, class or type alias), each `node` the anchor of what
 * opens it (the module, a statement, a lambda's or a comprehension's term). A name bound anywhere in a scope is local to
 * it, unless `global` declares it the module's or `nonlocal` the nearest enclosing function's. Names are looked up
 * outwards through enclosing functions to the module, past class bodies: every scope's parent is the nearest enclosing
 * scope that is not a class. Decorators, defaults, a class's bases and the first iterable of a comprehension are in the
 * enclosing scope, and an assignment expression in a comprehension binds in the scope around it.
 *
 * Every statement, clause and term is located in the scope it is evaluated in, as is every place that binds a name.
 * What it does not do: resolve attributes (`a.b`, whose `b` depends on `a`'s value) or the members of imported modules,
 * follow `from module import *`, see names that `exec` or `globals()` bind, or treat builtins as entities.
 *
 * Decided by the agent where the port left it open, each *(agent)*:
 *
 * - **`Framework.Definitions` is kept and adapted**, not rewritten: `Entity` and `Scope` are independent of how a node
 *   is held and move as they were; `Program` gained `key(node)`, a node's identity by default, which this module's
 *   `Program` overrides with an anchor's text, so that an anchor made anew finds what one made earlier recorded. Ccpp's,
 *   TypeScript's and Verilog's definitions, set aside for the port, keep keying by identity.
 * - **An anchor's text** is the statement's path, its parents' properties and indices from the module down
 *   (`body[1].orelse[0]`), then, for a place within it, `:`, the property, and the term's path, each property `.name` and
 *   each index `[i]` (`body[0]:targets[0].elts[1]`); the module is `<module>`. A term's kind is not a step: the term is
 *   the value its property holds, nor is the branch any other union holds (a target's, an f-string's part). Anchors are
 *   equal, and hash, as their text, and an anchor equals its text, so that a test or a reader names a place by it.
 * - **Source order** is each anchor's `order`: the statement's place (a statement before its children, its own
 *   properties before its children, a `try`'s `body`, `handlers`, `orelse` and `finalbody`, and so on), then the
 *   properties' order in each schema, which is `ast`'s, but a lambda's `args` before its `body`, and a dict
 *   comprehension's `key` before its value (`body`), as Python's source has them.
 * - **Where a name is bound is where it is written**: a function's, a class's and an `except` clause's name is its
 *   statement's `name` (`body[3]:name`), a type alias' its `name` term, an import's the alias (`body[0]:names[1]`), a
 *   parameter its `arg` (`body[3]:args.args[0]`), a type parameter its term (`body[3]:type_params[0]`), a pattern's
 *   capture its `name` (or a mapping pattern's `rest`) within the pattern (`body[0].cases[0]:pattern.patterns[0].name`),
 *   and a name in a target its `variable` term. A `def`'s, a `class`'s and a `type`'s own statement is declared too, so
 *   that `entity_of(statement)` gives what it defines. A name of `global` or `nonlocal` is declared, not a
 *   declaration, as it binds nothing.
 * - **The API is `define(store, path)`**, by the module's path in the workspace, as `Print.print_module` takes it, read
 *   within a transaction of its own, so called with none open; `define_file(store, module)` reads a module's visitor
 *   within the caller's transaction, as the user decided that whether one is open is no flag on the store (mbse-basis
 *   CAP-315). A program is one module's, as Python's scopes are.
 * - **Invalid syntax binds what tree-sitter recovered within it**: a `Programs.Framework.Error` is located in the scope
 *   it stands in, and its children, the statements recovered within it, are defined in that scope as any statement is,
 *   so that a name an invalid statement's recovered body binds is found; its own text binds nothing. An `error` term
 *   binds nothing either: the terms recovered within it are visited as read, a name in them a use (`terms[0]`), never
 *   a target *(agent)*.
 * - **What a target binds is walked here**: mbse-expressions' `Python3.target_names` and `Patterns.bound_names` give the
 *   names a target or a pattern binds as a set, not where each is written, so the walk that anchors them is this
 *   module's, its kinds those `target_names` reads (the tests check that the two agree).
 */

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Expressions as P } from "@mbse/expressions/Python/Python3";
import { Plain, References, Repr, Schemas as SchemaKinds } from "@mbse/schemas/Framework";

import * as Definitions from "../Framework/Definitions.js";
import { Entity, Scope } from "../Framework/Definitions.js";
import { WORKSPACE } from "../Framework/Model.js";

const _MODULE = "<module>";
/** Where each property holding statements comes in source: a `try`'s handlers, and a `match`'s cases, after its body. */
const _CHILDREN: ReadonlyMap<string, number> = new Map([["body", 0], ["handlers", 1], ["cases", 1], ["orelse", 2],
  ["finalbody", 3]]);
/** The kinds whose properties' order is not their source's: a lambda's parameters come before its body, and a dict
 * comprehension's key before its value. */
const _SOURCE: ReadonlyMap<string, readonly string[]> = new Map([
  ["Expressions.Python.Python3.Lambda", ["args", "body"]],
  ["Expressions.Python.Python3.DictComp", ["key", "body", "generators"]]]);
/** The targets that hold targets, as `Python3.target_names` reads them. */
const _TARGETS: readonly string[] = [P.TUPLE, P.LIST, P.STARRED, P.PARENTHESIZED];
const _PARAMETERS = ["posonlyargs", "args", "vararg", "kwonlyargs", "kwarg"] as const;
/** Each schema's properties' places in source order, by the schema's name: a kind's properties are the same in every
 * store. */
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

/** A place in a module: its statement's or clause's path from the module, rendered (`statement`), the statement's
 * property holding the place (`property`, None for the statement itself) and the place's path within that
 * property's value (`term`, property names and container indices). `order` sorts anchors in source order. Equal,
 * and hashed, as its text, and equal to its text. */
export class Anchor {
  private readonly _text: string;

  constructor(readonly statement: string, readonly property: string | null = null, readonly term: readonly Step[] = [],
    readonly order: Order = []) {
    if (property === null) {
      this._text = statement || _MODULE;
    } else {
      this._text = `${statement}:${property}` + term.map(
        (step) => typeof step === "number" ? `[${step}]` : `.${step}`).join("");
    }
  }

  /** The anchor of the statement or clause at `index` of this one's `property`. */
  child(property: string, index: number): Anchor {
    const statement = this.statement ? `${this.statement}.${property}[${index}]` : `${property}[${index}]`;
    return new Anchor(statement, null, [], [...this.order, [_CHILDREN.get(property)!, index]]);
  }

  /** The anchor of this statement's `property`, the `rank`th of its properties in source order. */
  at(property: string, rank: number): Anchor {
    return new Anchor(this.statement, property, [], [...this.order, [-1, rank]]);
  }

  /** The anchor of a place within this one: a property, the `rank`th in source order, or a container's index. */
  step(step: Step, rank: number): Anchor {
    return new Anchor(this.statement, this.property, [...this.term, step],
      [...this.order.slice(0, -1), [...this.order[this.order.length - 1]!, rank]]);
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

/** What a module declares: `Framework.Definitions.Program`, keyed by anchors' text, with every place a name is
 * written. */
export class Program extends Definitions.Program {
  private readonly _names = new Map<string, [Anchor, string]>();
  private readonly _anchors = new Map<string, Anchor>();

  constructor(readonly path: string, module: Anchor) {
    super(new Scope("module", null, null, module, "."));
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
}

// --- Reading ---

/** Where a property of a statement, a term or a helper comes in source, among its schema's. */
function _rank(record: any, name: string): number {
  const schema = record.as_schema();
  let ranks = _RANKS.get(schema.name);
  if (ranks === undefined) {
    const names: string[] = [...schema.properties.keys()];
    for (const first of [...(_SOURCE.get(schema.name) ?? [])].reverse()) {
      names.splice(names.indexOf(first), 1);
      names.unshift(first);
    }
    ranks = new Map(names.map((prop, i) => [prop, i]));
    _RANKS.set(schema.name, ranks);
  }
  return ranks.get(name)!;
}

/** A term's kind and record, or the branch any other union holds (a target's, an f-string's part) and its record;
 * None for any other value, a helper. */
function _kind(value: any): [string, any] | null {
  if (Terms.isTerm(value)) return Terms.kindOf(value);
  if (value.as_schema() instanceof SchemaKinds.OfUnion.Data) {
    const [[tag, record]] = [...Objects.properties(value)] as [[string, any]];
    return [tag, record];
  }
  return null;
}

/** A container's elements; none where it is absent. */
function _many(held: any): readonly any[] {
  return held == null ? [] : held.values;
}

// --- Defining ---

type Props = Map<string, any>;
type Handler = (this: _Definer, node: any, props: Props, scope: Scope, at: Anchor) => void;

/** Declares what a module binds. Function and class bodies are visited once the scope around them is complete,
 * so that `nonlocal` finds a binding that comes later in the enclosing function. */
class _Definer {
  readonly bodies: [any, Scope, Anchor][] = [];

  constructor(readonly program: Program) {}

  // Scopes and bindings

  /** The scope where a scope opened in `scope` looks names up next: `scope` itself, past class bodies. */
  static enclosing(scope: Scope): Scope {
    while (scope.kind === "class") scope = scope.parent!;
    return scope;
  }

  /** The entity `name` names in `scope`, which a global or nonlocal declaration may have brought in; a new one
   * of `kind` if there is none. */
  entity(scope: Scope, name: string, kind: string): Entity {
    const found = scope.names.get(name);
    if (found) return found[0]!;
    const entity = this.program.add(new Entity(kind, name, scope));
    scope.declare(entity);
    return entity;
  }

  /** Binds `name` in `scope`, written at `at`. */
  bind(scope: Scope, name: string, at: Anchor, kind: string): Entity {
    const entity = this.entity(scope, name, kind);
    entity.declarations.push(at);
    this.program.declares(at, entity);
    this.program.located(at, scope);
    this.program.written(at, name);
    return entity;
  }

  /** The nearest enclosing function scope where `name` is bound, for `nonlocal name` in `scope`. */
  nonlocal_scope(scope: Scope, name: string): Scope | null {
    let outer = scope.parent;
    while (outer !== null && outer.parent !== null) {
      if (outer.kind === "function" && outer.names.has(name)) return outer; // a lambda's body holds no `nonlocal`
      outer = outer.parent;
    }
    return null;
  }

  // Terms

  /** A value a property holds, evaluated in `scope`: a term, a helper, a container of them, or a scalar. */
  visit(value: any, scope: Scope, at: Anchor): void {
    if (value instanceof Objects.Listed) {
      value.values.forEach((element, i) => this.visit(element, scope, at.step(i, i)));
      return;
    }
    if (value?.as_schema === undefined) {
      return; // a scalar: a name a term holds is its own, an attribute's or a keyword's
    }
    const kind = _kind(value);
    if (kind === null) {
      this.fields(value, scope, at); // a helper
      return;
    }
    const [tag, record] = kind;
    this.program.located(at, scope);
    const handler = _Definer.TERMS.get(tag);
    if (handler === undefined) {
      this.fields(record, scope, at);
    } else {
      handler.call(this, record, Objects.properties(record), scope, at);
    }
  }

  /** A term's or a helper's properties, each evaluated in `scope`. */
  fields(record: any, scope: Scope, at: Anchor): void {
    for (const [name, value] of Objects.properties(record)) this.visit(value, scope, at.step(name, _rank(record, name)));
  }

  /** An assignment target: names bind in `scope`, and other expressions are evaluated there. */
  target(value: any, scope: Scope, at: Anchor): void {
    const [tag, record] = _kind(value)!;
    this.program.located(at, scope);
    if (tag === P.NAME) {
      this.bind(scope, Objects.properties(record).get("name") as string, at, "variable");
    } else if (_TARGETS.includes(tag)) {
      for (const [name, held] of Objects.properties(record)) {
        const inner = at.step(name, _rank(record, name));
        if (held instanceof Objects.Listed) {
          held.values.forEach((element, i) => this.target(element, scope, inner.step(i, i)));
        } else {
          this.target(held, scope, inner);
        }
      }
    } else {
      this.visit(value, scope, at);
    }
  }

  name(_record: any, props: Props, _scope: Scope, at: Anchor): void {
    this.program.written(at, props.get("name"));
  }

  named_expr(record: any, props: Props, scope: Scope, at: Anchor): void {
    this.visit(props.get("value"), scope, at.step("value", _rank(record, "value")));
    let outer = scope;
    while (outer.kind === "comprehension") {
      outer = outer.parent!; // it binds in the scope around the comprehensions
    }
    const target = at.step("target", _rank(record, "target"));
    this.program.located(target, scope);
    this.target(props.get("target"), outer, target);
  }

  lambda_(record: any, props: Props, scope: Scope, at: Anchor): void {
    const inner = new Scope("lambda", null, _Definer.enclosing(scope), at);
    if (props.has("args")) this.arguments(props.get("args"), at.step("args", _rank(record, "args")), scope, scope, inner);
    this.visit(props.get("body"), inner, at.step("body", _rank(record, "body")));
  }

  comprehension(record: any, props: Props, scope: Scope, at: Anchor): void {
    const inner = new Scope("comprehension", null, _Definer.enclosing(scope), at);
    const generators = at.step("generators", _rank(record, "generators"));
    _many(props.get("generators")).forEach((generator, i) => {
      const each = generators.step(i, i);
      this.program.located(each, inner);
      const clause = Objects.properties(generator);
      this.visit(clause.get("iter"), i === 0 ? scope : inner, each.step("iter", _rank(generator, "iter")));
      this.target(clause.get("target"), inner, each.step("target", _rank(generator, "target")));
      this.visit(clause.get("ifs"), inner, each.step("ifs", _rank(generator, "ifs")));
    });
    for (const name of ["key", "body"]) {
      if (props.has(name)) this.visit(props.get(name), inner, at.step(name, _rank(record, name)));
    }
  }

  /** A pattern that captures: an `as` pattern's name, a star pattern's, a mapping pattern's rest. */
  capture(record: any, props: Props, scope: Scope, at: Anchor): void {
    for (const [name, value] of props) {
      const inner = at.step(name, _rank(record, name));
      if (name === "name" || name === "rest") {
        this.bind(scope, value, inner, "variable");
      } else {
        this.visit(value, scope, inner);
      }
    }
  }

  static readonly TERMS: ReadonlyMap<string, Handler> = new Map([
    [P.NAME, _Definer.prototype.name], [P.NAMEDEXPR, _Definer.prototype.named_expr],
    [P.LAMBDA, _Definer.prototype.lambda_], [P.LISTCOMP, _Definer.prototype.comprehension],
    [P.SETCOMP, _Definer.prototype.comprehension], [P.GENERATOREXP, _Definer.prototype.comprehension],
    [P.DICTCOMP, _Definer.prototype.comprehension],
    ["matchas", _Definer.prototype.capture], ["matchstar", _Definer.prototype.capture],
    ["matchmapping", _Definer.prototype.capture],
  ]);

  /** Parameters bind in `inner`; their defaults are evaluated in `scope`, their annotations in
   * `annotations`. */
  arguments(args: any, at: Anchor, scope: Scope, annotations: Scope, inner: Scope): void {
    this.program.located(at, inner);
    const props = Objects.properties(args);
    for (const name of _PARAMETERS) {
      if (!props.has(name)) continue;
      const held: any = props.get(name), where = at.step(name, _rank(args, name));
      const many = held instanceof Objects.Listed;
      (many ? held.values : [held]).forEach((arg: any, i: number) => {
        const each = many ? where.step(i, i) : where;
        this.program.located(each, inner);
        const fields = Objects.properties(arg);
        if (fields.has("annotation")) {
          this.visit(fields.get("annotation"), annotations, each.step("annotation", _rank(arg, "annotation")));
        }
        if (fields.has("default_value")) {
          this.visit(fields.get("default_value"), scope, each.step("default_value", _rank(arg, "default_value")));
        }
        this.bind(inner, fields.get("arg") as string, each, "parameter");
      });
    }
  }

  // Statements

  /** The statements, clauses and errors a module, a statement, a clause or an error holds, in source order. */
  children(node: any, scope: Scope, at: Anchor): void {
    const held = Objects.properties(node);
    for (const prop of [..._CHILDREN.keys()].sort((a, b) => _CHILDREN.get(a)! - _CHILDREN.get(b)!)) {
      if (held.has(prop)) {
        (held.get(prop) as Objects.Listed).values.forEach((element, index) =>
          this.statement(Terms.kindOf(element)[1], scope, at.child(prop, index)));
      }
    }
  }

  statement(node: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    const kind = (node.as_schema().name as string).split(".").pop()!;
    const props: Props = new Map([...Objects.properties(node)].filter(
      ([name]) => name !== "line" && !_CHILDREN.has(name)));
    const handler = _Definer.STATEMENTS.get(kind);
    if (handler !== undefined) {
      handler.call(this, node, props, scope, at);
      return;
    }
    for (const [name, value] of props) this.visit(value, scope, at.at(name, _rank(node, name)));
    this.children(node, scope, at);
  }

  /** A statement's property, evaluated in `scope`, where it is set. */
  prop(node: any, props: Props, name: string, scope: Scope, at: Anchor): void {
    if (props.has(name)) this.visit(props.get(name), scope, at.at(name, _rank(node, name)));
  }

  /** A statement's target, or each of its targets, binding in `scope`, where it has any. */
  targets(node: any, props: Props, name: string, scope: Scope, at: Anchor): void {
    if (!props.has(name)) return;
    const held = props.get(name), where = at.at(name, _rank(node, name));
    if (held instanceof Objects.Listed) {
      held.values.forEach((element, i) => this.target(element, scope, where.step(i, i)));
    } else {
      this.target(held, scope, where);
    }
  }

  assign(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "annotation", scope, at);
    this.prop(node, props, "value", scope, at);
    this.targets(node, props, "targets", scope, at);
    this.targets(node, props, "target", scope, at);
  }

  for_(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "iter", scope, at);
    this.targets(node, props, "target", scope, at);
    this.children(node, scope, at);
  }

  with_(node: any, props: Props, scope: Scope, at: Anchor): void {
    const items = at.at("items", _rank(node, "items"));
    _many(props.get("items")).forEach((item, i) => {
      const each = items.step(i, i);
      this.program.located(each, scope);
      const fields = Objects.properties(item);
      this.visit(fields.get("context_expr"), scope, each.step("context_expr", _rank(item, "context_expr")));
      if (fields.has("optional_vars")) {
        this.target(fields.get("optional_vars"), scope, each.step("optional_vars", _rank(item, "optional_vars")));
      }
    });
    this.children(node, scope, at);
  }

  handler(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "type", scope, at);
    if (props.has("name")) this.bind(scope, props.get("name"), at.at("name", _rank(node, "name")), "variable");
    this.children(node, scope, at);
  }

  import_(node: any, props: Props, scope: Scope, at: Anchor): void {
    const names = at.at("names", _rank(node, "names"));
    _many(props.get("names")).forEach((alias, i) => {
      const each = names.step(i, i);
      this.program.located(each, scope);
      const fields = Objects.properties(alias);
      if (fields.has("asname")) {
        this.bind(scope, fields.get("asname") as string, each, "import");
      } else if (fields.get("name") !== "*") { // `from m import *` binds what it cannot see
        this.bind(scope, (fields.get("name") as string).split(".")[0]!, each, "import"); // `import a.b` binds `a`
      }
    });
  }

  global_(node: any, props: Props, scope: Scope, at: Anchor): void {
    const names = at.at("names", _rank(node, "names"));
    const is_global = (node.as_schema().name as string).endsWith(".Global");
    _many(props.get("names")).forEach((name: string, i) => {
      const outer = is_global ? this.program.root : this.nonlocal_scope(scope, name) ?? scope;
      const entity = this.entity(outer, name, "variable");
      scope.declare(entity);
      const each = names.step(i, i);
      this.program.declares(each, entity);
      this.program.located(each, scope);
      this.program.written(each, name);
    });
  }

  /** The annotation scope of a generic function, class or type alias, with its type parameters; `scope`
   * itself if it has none. */
  type_parameters(node: any, props: Props, scope: Scope, at: Anchor): Scope {
    const parameters = _many(props.get("type_params"));
    if (parameters.length === 0) return scope;
    const inner = new Scope("type parameters", null, _Definer.enclosing(scope), at);
    const where = at.at("type_params", _rank(node, "type_params"));
    parameters.forEach((parameter, i) => {
      const each = where.step(i, i);
      this.program.located(each, inner);
      const [, record] = Terms.kindOf(parameter);
      const fields = Objects.properties(record);
      this.bind(inner, fields.get("name") as string, each, "type parameter");
      for (const name of ["bound", "default_value"]) {
        if (fields.has(name)) this.visit(fields.get(name), inner, each.step(name, _rank(record, name)));
      }
    });
    return inner;
  }

  function(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "decorator_list", scope, at);
    const entity = this.bind(scope, props.get("name"), at.at("name", _rank(node, "name")), "function");
    this.program.declares(at, entity);
    const annotations = this.type_parameters(node, props, scope, at);
    const inner = new Scope("function", entity, _Definer.enclosing(annotations), at);
    entity.scope = inner;
    this.arguments(props.get("args"), at.at("args", _rank(node, "args")), scope, annotations, inner);
    this.prop(node, props, "returns", annotations, at);
    this.bodies.push([node, inner, at]);
  }

  class_(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "decorator_list", scope, at);
    const entity = this.bind(scope, props.get("name"), at.at("name", _rank(node, "name")), "class");
    this.program.declares(at, entity);
    const annotations = this.type_parameters(node, props, scope, at);
    this.prop(node, props, "bases", annotations, at);
    this.prop(node, props, "keywords", annotations, at);
    entity.scope = new Scope("class", entity, _Definer.enclosing(annotations), at);
    this.bodies.push([node, entity.scope, at]);
  }

  type_alias(node: any, props: Props, scope: Scope, at: Anchor): void {
    const name = at.at("name", _rank(node, "name"));
    this.program.located(name, scope);
    const entity = this.bind(scope, Objects.properties(Terms.kindOf(props.get("name"))[1]).get("name") as string, name,
      "type alias");
    this.program.declares(at, entity);
    this.prop(node, props, "value", this.type_parameters(node, props, scope, at), at);
  }

  match_case(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "pattern", scope, at);
    this.prop(node, props, "guard", scope, at);
    this.children(node, scope, at);
  }

  static readonly STATEMENTS: ReadonlyMap<string, Handler> = new Map([
    ["Assign", _Definer.prototype.assign], ["AugAssign", _Definer.prototype.assign],
    ["AnnAssign", _Definer.prototype.assign], ["Delete", _Definer.prototype.assign],
    ["For", _Definer.prototype.for_], ["AsyncFor", _Definer.prototype.for_],
    ["With", _Definer.prototype.with_], ["AsyncWith", _Definer.prototype.with_],
    ["ExceptHandler", _Definer.prototype.handler], ["Import", _Definer.prototype.import_],
    ["ImportFrom", _Definer.prototype.import_], ["Global", _Definer.prototype.global_],
    ["Nonlocal", _Definer.prototype.global_], ["FunctionDef", _Definer.prototype.function],
    ["AsyncFunctionDef", _Definer.prototype.function], ["ClassDef", _Definer.prototype.class_],
    ["TypeAlias", _Definer.prototype.type_alias], ["MatchCase", _Definer.prototype.match_case],
  ]);

  define(module: any): Program {
    const program = this.program;
    program.located(program.root.node, program.root);
    this.bodies.push([module, program.root, program.root.node as Anchor]);
    while (this.bodies.length > 0) {
      const [node, scope, at] = this.bodies.shift()!;
      this.children(node, scope, at);
    }
    for (const entity of program.entities()) {
      (entity.declarations as Anchor[]).sort((a, b) => compare(a.order, b.order));
      entity.definition = entity.declarations.length > 0 ? entity.declarations[0] : null;
    }
    return program;
  }
}

/** The entities the module at `path` binds, in their scopes (`define_file`), read within a transaction of its own,
 * so called with none open on `store`; LookupError where the workspace holds no file at `path`. */
export function define(store: any, path: string): Program {
  return store.transaction((_txn: any = null) =>
    define_file(store, store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}

/** The entities a module binds, in their scopes: its visitor, a `Programs.Python3.Module` of `store`, read within
 * the caller's transaction. The program holds no visitor, so it outlives the transaction. */
export function define_file(store: any, module: any): Program {
  const reference = References.of(store, module);
  const plain = (Plain.ToPlain(store)(reference.as_schema(), reference) as Map<string, any>).get("path");
  const path = plain.get("next").get("entry").get("properties").get("path"); // its key in the workspace's files
  const program = new Program(path, new Anchor(""));
  return new _Definer(program).define(module);
}

/** The entities the name written at `at` (an `Anchor`, or its text) refers to, looked up from where it is: the one
 * it binds or declares, or the ones its name resolves to. A place where no name is written, an attribute's name
 * (which depends on a value) and a keyword argument's (on the function called) find nothing. */
export function referents(program: Program, at: unknown): Entity[] {
  const name = program.name_at(at);
  if (name === null) return [];
  const entity = program.entity_of(at);
  return entity !== null ? [entity] : program.scope_of(at)!.resolve(name);
}
