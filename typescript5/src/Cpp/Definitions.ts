/**
 * Definitions: the names a C++ translation unit declares, in the scopes C++ gives them, read from the store.
 *
 * As the user decided for the port ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#decided),
 * 6): entities, name resolution and the program stay code over the stored tree, computed on demand and never stored, and
 * a use of a name is anchored on its statement and the term's path, since a term is a value. This module is
 * `Programs.C.Definitions` over C++'s kinds and terms, its definer extended with what C++ adds, as C++'s kinds reuse C's
 * ("2(a)"):
 *
 * - `define(store, path)`, `define_file(store, unit)`, `referents(program, at)`, `Anchor` and `Program` are C's
 *   (`Programs.C.Definitions`), each place an `Anchor` whose text identifies it within its unit
 *   (`body[1].body.body[0]:declarators[0].initializer`), and a `Program` whose qualified names join with `::`
 *   (`geo::v1::Point`), its global scope a 'namespace'.
 * - `MEANINGS`: the name space each kind of entity is in.
 *
 * Its entities have these kinds, ported from mbse-programs 0.3's (`Ccpp/Definitions.py`):
 *
 * - 'namespace' (a namespace reopened is one entity) and 'namespace alias', whose `target` is the namespace;
 * - 'class' (a class, a struct or a union), 'enumeration' and 'enumerator';
 * - 'function', one entity per signature (its parameters' types and its qualifiers, `(int, const char *) const`, its
 *   `signature`), its declarations and its definition found by name and signature, an out-of-line one too (`int A::f()
 *   { ... }`);
 * - 'variable', 'field' (a non-static data member), 'parameter' (of a function, a prototype, a lambda or a `requires`)
 *   and 'template parameter';
 * - 'type alias' (`typedef` and `using`), 'concept', 'using declaration' (a using-declarator naming nothing the unit
 *   declares), 'label', and 'macro' (in `Program.macros`, as C's).
 *
 * Scopes are 0.3's: 'namespace' (the unit, a namespace), 'class', 'enumeration' (a scoped one's, and an unscoped one's,
 * transparent to its enclosing scope), 'function', 'block', 'template', 'lambda' and 'requires'; and C's 'prototype', a
 * function declarator's parameters but a definition's own. Unnamed and inline namespaces, unscoped enumerations and
 * anonymous unions are transparent to their enclosing scope; using-directives and `using enum` are followed; a class
 * looks names up in its bases; a qualified name (`std::vector`, `::f`) is looked up qualified. A name is in one of three
 * name spaces (`Program.space_of`): 'ordinary', every name C++ declares, 'label' and 'macro', as C's.
 *
 * Where C++ adds to C's rules, each *(agent)*, as 0.3 decided where it did:
 *
 * - **A template's parameters are in a scope of its own**, enclosing what it declares: the declaration's name binds in
 *   the scope the template stands in, its parts and the scopes it opens (a class's members, a function's body) see the
 *   parameters. A template declares the entity its declaration declares. An explicit or a partial specialization
 *   (`template <> struct Traits<int>`) is a declaration of its primary template's entity, as 0.3 had it.
 * - **Out-of-line definitions**: a qualified declarator's name (`int Vector<T>::convert()`, `int A::count = 0;`) binds
 *   in the scope its qualifiers name, merging with the member declared there; the function's scope is nested in that
 *   class's, so its members are found from its body.
 * - **Classes**: a class's members, its nested types and member functions included, are in its scope; its bases, its
 *   attributes and its name's template arguments are evaluated where it stands; a member's default initializer, a
 *   bit-field's width and a member function's body see the class's members. An anonymous union's members are its
 *   enclosing scope's, as an anonymous struct's or union's member's are, as C's.
 * - **A structured binding** (C++17), `auto [a, b] = p;`, `for (auto &[k, v] : m)`, binds each of its names as its
 *   declaration binds a declarator's name, a 'variable', each name's place declaring its entity, and its declarator's
 *   place the last's *(agent)*.
 * - **Friends declare nothing**, as 0.3: a friend's class and functions are uses of their names.
 * - **An explicit instantiation declares nothing**: its class is a use of the template's name.
 * - **Statements that declare** (`if`, `switch`, `while`, `for`, a range-based `for`) each open a block, which their
 *   initializer's and their condition's declarations are in; a handler (`catch`) opens one, its parameter a 'variable'.
 * - **Lambdas** open a 'lambda' scope: an init-capture binds a 'variable' there, a simple capture is a use of the
 *   enclosing scope's name, its template parameters and its parameters bind there, and its block is a block within it;
 *   its labels are its own.
 * - **A namespace's names** nest (`namespace a::inline b`), each binding in the one before; an `export`ed declaration
 *   and a linkage specification's declarations bind in the scope they stand in; a module's or an import's name is a
 *   dotted string (`geo.shapes`), naming no entity of the unit.
 * - **Uses of names**: an identifier where a term, a type or a declarator's qualifier holds a name; a qualified name, a
 *   template's name and an operator's, a conversion's, a destructor's or a literal operator's name, each one name at its
 *   place, written as text (`std::vector`, `Point`, `operator+`, `operator int`, `~Point`, `operator""_km`), the
 *   template arguments within it visited as uses. A member's name (`a.b`'s `b`) and a designator's are not visited, as
 *   C's.
 *
 * What it does not do, as 0.3: choose among overloads, resolve names that depend on types (members, dependent names),
 * or tell a typedef name from other names where the parser did not (`Parse`, item 46).
 */

import { Objects } from "@mbse/expressions/Framework";
import { Plain, References } from "@mbse/schemas/Framework";

import * as C from "../C/Definitions.js";
import { Anchor, _branch, _keywords, _many, _rank } from "../C/Definitions.js";
import { Entity, Scope } from "../Framework/Definitions.js";
import { WORKSPACE } from "../Framework/Model.js";
import * as Print from "./Print.js";
import * as Statements from "./Statements.js";

export { Anchor } from "../C/Definitions.js";

const ORDINARY = "ordinary", LABEL = "label", MACRO = "macro";

/** The name space each kind of entity is in. */
export const MEANINGS: Readonly<Record<string, string>> = {
  namespace: ORDINARY, "namespace alias": ORDINARY, class: ORDINARY, enumeration: ORDINARY,
  enumerator: ORDINARY, function: ORDINARY, variable: ORDINARY, field: ORDINARY, parameter: ORDINARY,
  "template parameter": ORDINARY, "type alias": ORDINARY, concept: ORDINARY, "using declaration": ORDINARY,
  label: LABEL, macro: MACRO,
};

/** The schemas that have a statement's place: statements, declarations, clauses, members, invalid syntax and the
 * parts that hold them. */
const _HOLDERS: ReadonlySet<string> = new Set([...Statements.KINDS, "Error", "MemberList", "Group", "MemberGroup"].map(
  (kind) => `${Statements.LANGUAGE}.${kind}`));
const _SEPARATOR = "::";

type Props = C.Props;

/** What a unit declares: C's `Program` (`Programs.C.Definitions.Program`), its global scope a 'namespace' whose
 * qualified names join with `::`. */
export class Program extends C.Program {
  constructor(path: string, root: Anchor) {
    super(path, root);
    this.root = new Scope("namespace", null, null, root, _SEPARATOR);
    this.macros = new Scope("macros", null, null, root, _SEPARATOR);
  }

  /** The first entity a place declares at `at` or within its statement (its declarator, its specifier). */
  declared_within(at: Anchor): Entity | null {
    const text = String(at);
    for (const [key, entity] of this.declared) {
      if (key === text || (key as string).startsWith(`${text}:`)) return entity;
    }
    return null;
  }
}

// --- Reading ---

/** The text of a name: an identifier's spelling, a qualified name's parts joined by `::` (from `::` where it starts
 * with it), a template's name without its arguments, and an operator's, a conversion's, a destructor's or a literal
 * operator's as C++ writes it; None for a qualifier no text names (`decltype(x)`). */
function _name(value: any): string | null {
  const [tag, record] = _branch(value);
  const props: Props = Objects.properties(record);
  if (tag === "identifier") return props.get("spelling") as string;
  if (tag === "templateid") return _name(props.get("name"));
  if (tag === "qualifiedname") {
    const parts = [..._many(props.get("qualifiers")).map((q) => _name(q)), _name(props.get("name"))];
    if (parts.includes(null)) return null;
    return (props.get("global_scope") ? "::" : "") + parts.join(_SEPARATOR);
  }
  if (tag === "destructorname") {
    const inner = _name(props.get("type"));
    return inner === null ? null : `~${inner}`;
  }
  if (tag === "operatorname" || tag === "conversionname" || tag === "literaloperatorname") {
    return new Print.Printer().written(value);
  }
  return null; // a decltype
}

/** A qualified name's parts, and whether it starts with `::`. */
function _split(name: string): [string[], boolean] {
  const parts = name.split(_SEPARATOR);
  return parts[0] === "" ? [parts.slice(1), true] : [parts, false];
}

/** The entities a name names from `scope`: qualified lookup of a qualified name, unqualified of any other. */
function _qualified(scope: Scope, name: string): Entity[] {
  const [parts, from_global] = _split(name);
  if (parts.length === 1 && !from_global) return scope.resolve(name);
  return scope.qualified(parts, from_global);
}

/** The properties of the function's declarator nearest the name a declarator declares, but parentheses; None where
 * it declares no function. */
function _function(declarator: any): Props | null {
  const [tag, record] = _branch(declarator);
  const props: Props = Objects.properties(record);
  const held = props.get("declarator");
  if (held === undefined) return null;
  if (tag !== "parenthesizeddeclarator" && C._named(held)) return tag === "functiondeclarator" ? props : null;
  return _function(held);
}

/** What an abstract declarator adds to its parameter's type, in a signature: `*`, `&`, `&&`, `[]`, `()`, `...`. */
function _shape(declarator: any): string {
  if (declarator === undefined) return "";
  const [tag, record] = _branch(declarator);
  const props: Props = Objects.properties(record);
  const inner = _shape(props.get("declarator"));
  const quals = _many(props.get("qualifiers")).map(
    (q) => " " + (Objects.properties(_branch(q)[1]).get("keyword") as string)).join("");
  const shapes: Record<string, string> = {
    pointerdeclarator: `*${quals}${inner}`, referencedeclarator: (props.get("rvalue") ? "&&" : "&") + inner,
    arraydeclarator: `${inner}[]`, functiondeclarator: `${inner}()`, packdeclarator: `...${inner}`,
  };
  return shapes[tag] ?? inner;
}

/** A function's parameters' types and its qualifiers, as written: `(int, const char *) const &`. */
function _signature(function_: Props): string {
  const printer = new Print.Printer();
  const types: string[] = [];
  for (const parameter of _many(function_.get("parameters"))) {
    const [tag, record] = _branch(parameter);
    const props: Props = Objects.properties(record);
    types.push(tag === "ellipsisparameter" ? "..." : _many(props.get("specifiers")).map(
      (s) => printer.written(s)).join(" ") + _shape(props.get("declarator")));
  }
  const quals = _many(function_.get("qualifiers")).map(
    (q) => " " + (Objects.properties(_branch(q)[1]).get("keyword") as string)).join("");
  const reference = function_.get("ref_qualifier") ? ` ${function_.get("ref_qualifier")}` : "";
  return `(${types.join(", ")})${quals}${reference}`;
}

/** The name a declarator declares, within its declarators; None for an abstract one. */
function _declared(declarator: any): any {
  const [tag, record] = _branch(declarator);
  const props: Props = Objects.properties(record);
  if (tag === "iddeclarator") return props.get("name");
  return props.has("declarator") ? _declared(props.get("declarator")) : null;
}

// --- Defining ---

/** C's definer (`Programs.C.Definitions._Definer`) over C++'s kinds and terms, and what C++ adds. */
class _Definer extends C._Definer {
  static override readonly HOLDERS: ReadonlySet<string> = _HOLDERS;

  // Scopes and bindings

  override bind(scope: Scope, name: string, at: Anchor, kind: string): Entity {
    return this.bind_as(scope, name, at, kind, null);
  }

  /** Binds `name`, written at `at` in `scope`, as an entity of `kind` and `signature` (a function's): the one of
   * that name, kind and signature in the scope it binds in, or a new one. A qualified name binds in the scope its
   * qualifiers name, where they name one; any other but a template's parameter in the nearest scope that is no
   * template's. */
  bind_as(scope: Scope, name: string, at: Anchor, kind: string, signature: string | null): Entity {
    let target: Scope;
    [target, name] = _Definer.target(scope, name);
    while (target.kind === "template" && kind !== "template parameter") {
      target = target.parent!;
    }
    const found = (target.names.get(name) ?? []).filter((e) => e.kind === kind && e.parent === target && (
      e.signature === signature));
    let entity: Entity;
    if (found.length > 0) {
      entity = found[0]!;
    } else {
      entity = target.declare(this.program.add(new Entity(kind, name, target)));
      entity.signature = signature;
    }
    entity.declarations.push(at);
    this.program.declares(at, entity);
    this.program.located(at, scope);
    this.program.written(at, name);
    return entity;
  }

  /** Where a declarator's name binds, and its last part: the scope a qualified name's qualifiers name, where they
   * name one, or `scope`. */
  static target(scope: Scope, name: string): [Scope, string] {
    const [parts, from_global] = _split(name);
    if (parts.length === 1 && !from_global) return [scope, name];
    if (parts.slice(0, -1).length === 0) return [scope.root(), parts[parts.length - 1]!];
    const found = scope.qualified(parts.slice(0, -1), from_global).map((e) => e.resolved().scope);
    const scopes = found.filter((s): s is Scope => s !== null);
    return [scopes.length > 0 ? scopes[0]! : scope, parts[parts.length - 1]!];
  }

  /** The scope a scope `entity` opens is nested in: `scope`, where it binds there or in the scope a template's
   * parameters enclose; the scope its qualifiers name, for an out-of-line definition. */
  static lexical(scope: Scope, entity: Entity | null): Scope {
    if (entity === null || entity.parent === null) return scope;
    let inner: Scope | null = scope;
    while (inner !== null && inner.kind === "template") inner = inner.parent;
    return entity.parent === inner ? scope : entity.parent;
  }

  /** The scope of the function or the lambda `scope` is in, where its labels are; the unit's, outside every
   * one. */
  static override function_scope(scope: Scope): Scope {
    while (scope.kind !== "function" && scope.kind !== "lambda" && scope.parent !== null) scope = scope.parent;
    return scope;
  }

  /** The entities a name names from `scope`, as the unit declares them so far. */
  resolved(scope: Scope, name: any): Entity[] {
    const text = _name(name);
    return text === null ? [] : _qualified(scope, text);
  }

  // Names and terms

  /** A qualified name, a template's name, or an operator's, a conversion's, a destructor's or a literal
   * operator's: a use of its text at its place, the template arguments and the types within it visited. */
  named(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    const text = _name(record);
    if (text !== null) this.use(at, scope, text, space);
    this.within(record, props, scope, at);
  }

  /** What a name holds that is evaluated where it stands: a template's arguments, a conversion's type, and its
   * qualifiers' own. */
  within(record: any, props: Props, scope: Scope, at: Anchor): void {
    for (const [name, value] of props) {
      const place = at.at(name, _rank(record, name));
      if (name === "arguments" || name === "type") {
        this.visit(value, scope, place, ORDINARY);
      } else if (name === "qualifiers") {
        (value as Objects.Listed).values.forEach((qualifier, i) => this.qualifier(qualifier, scope, place.at(i, i)));
      } else if (name === "name" && _branch(value)[0] !== "identifier") {
        const inner = _branch(value)[1];
        this.program.located(place, scope);
        this.within(inner, Objects.properties(inner), scope, place);
      }
    }
  }

  /** A qualifier of a qualified name, which the name's text holds: its template arguments, or a decltype's
   * expression, evaluated; an identifier, the name's own, is not visited. */
  qualifier(value: any, scope: Scope, at: Anchor): void {
    const [tag, record] = _branch(value);
    if (tag === "templateid") {
      this.program.located(at, scope);
      this.within(record, Objects.properties(record), scope, at);
    } else if (tag !== "identifier") {
      this.program.located(at, scope);
      this.fields(record, scope, at, ORDINARY);
    }
  }

  /** A lambda: its scope, its init-captures' names and its parameters bound there, its block within it. */
  lambda_(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    const inner = new Scope("lambda", null, scope, at);
    for (const [name, value] of props) {
      const place = at.at(name, _rank(record, name));
      if (name === "captures") {
        (value as Objects.Listed).values.forEach((capture, i) => this.capture(capture, scope, inner, place.at(i, i)));
      } else if (name === "template_parameters") {
        this.template_parameters(value, inner, place);
      } else if (name === "declarator") {
        this.program.located(place, inner);
        const [, declarator] = _branch(value);
        for (const [field, held] of Objects.properties(declarator)) {
          const where = place.at(field, _rank(declarator, field));
          if (field === "parameters") {
            this.parameters(held, inner, where);
          } else {
            this.visit(held, inner, where, ORDINARY);
          }
        }
      } else {
        this.visit(value, inner, place, ORDINARY);
      }
    }
  }

  /** A lambda's capture: an init-capture's name a variable of the lambda's, its initializer evaluated where the
   * lambda stands; a simple capture's name a use there. */
  capture(value: any, scope: Scope, inner: Scope, at: Anchor): void {
    const [tag, record] = _branch(value);
    const props: Props = Objects.properties(record);
    this.program.located(at, scope);
    if (tag === "initcapture") {
      this.prop(record, props, "initializer", scope, at, ORDINARY);
      const name = at.at("name", _rank(record, "name"));
      this.program.declares(at, this.bind(inner, Objects.properties(_branch(props.get("name"))[1]).get(
        "spelling") as string, name, "variable"));
    } else {
      this.fields(record, scope, at, ORDINARY);
    }
  }

  /** A requires-expression: its parameters in a scope of its own, which its requirements see. */
  requires_expression(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    const inner = new Scope("requires", null, scope, at);
    for (const [name, value] of props) {
      const place = at.at(name, _rank(record, name));
      if (name === "parameters") {
        this.parameters(value, inner, place);
      } else {
        this.visit(value, inner, place, ORDINARY);
      }
    }
  }

  /** A class's or an enumeration's specifier where it is no declaration's alone: with its body it declares its
   * name; without, it uses it. */
  override specifier(record: any, props: Props, scope: Scope, at: Anchor, space: string): void {
    this.tag(record, props, scope, at, false);
  }

  /** A class's or an enumeration's specifier, in `scope`: with its body, or `alone` in its declaration (`class
   * S;`), it declares its name there, or where its qualifiers name; without, it uses it. Its members, and its
   * enumerators, are in a scope of its own, which it gives back (None for an enumeration's, or none). */
  override tag(record: any, props: Props, scope: Scope, at: Anchor, alone: boolean): Scope | null {
    const kind = (record.as_schema().name as string).endsWith("EnumSpecifier") ? "enumeration" : "class";
    const body = props.get("body") ?? false;
    let entity: Entity | null = null;
    this.prop(record, props, "attributes", scope, at, ORDINARY);
    if (props.has("name")) {
      const place = at.at("name", _rank(record, "name"));
      const text = _name(props.get("name"));
      if ((body || alone) && text !== null) {
        entity = this.bind(scope, text, place, kind);
        this.program.declares(at, entity);
        if (!body) this.declarations.add(String(place));
        const [, held] = _branch(props.get("name"));
        this.within(held, Objects.properties(held), scope, place); // a specialization's arguments
      } else {
        this.visit(props.get("name"), scope, place, ORDINARY);
      }
    } else if (body) {
      entity = this.program.add(new Entity(kind, null, scope));
      entity.declarations.push(at);
      this.program.declares(at, entity);
    }
    this.prop(record, props, "base", scope, at, ORDINARY);
    const parent = _Definer.lexical(scope, entity);
    if (kind === "enumeration") {
      if (body) {
        const members = new Scope("enumeration", entity, parent, at);
        if (entity !== null && entity.scope === null) entity.scope = members;
        if (props.get("key") === "enum") { // unscoped: its enumerators are its enclosing scope's too
          (entity !== null ? entity.parent! : scope).transparent.push(members);
        }
        this.prop(record, props, "enumerators", members, at, ORDINARY);
      }
      return null;
    }
    const members = new Scope("class", entity, parent, at);
    const bases = props.has("bases") ? at.at("bases", _rank(record, "bases")) : null;
    _many(props.get("bases")).forEach((base, i) => {
      this.visit(base, scope, bases!.at(i, i), ORDINARY);
      const fields = Objects.properties(_branch(base)[1]);
      for (const found of this.resolved(scope, fields.get("type"))) {
        const resolved = found.resolved();
        if (resolved.kind === "class" && resolved.scope !== null && !members.bases.includes(resolved.scope)) {
          members.bases.push(resolved.scope);
        }
      }
    });
    if (!props.has("members")) return null;
    const where = at.at("members", _rank(record, "members")).opened();
    members.node = where;
    if (entity !== null && entity.scope === null) entity.scope = members;
    if (!props.has("name") && alone) { // an anonymous union's members are its enclosing scope's
      scope.transparent.push(members);
    }
    this.member_list(_branch(props.get("members"))[1], members, where);
    return members;
  }

  /** A template's parameters, each binding its name in `scope`, a template's or a lambda's, as a template
   * parameter: a type's, a template's (its own parameters in a scope of their own) or a constant's. */
  template_parameters(held: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    (held as Objects.Listed).values.forEach((parameter, i) => {
      const each = at.at(i, i);
      this.program.located(each, scope);
      const [tag, record] = _branch(parameter);
      const props: Props = Objects.properties(record);
      if (tag === "parameterdeclaration") {
        this.parameter(record, props, scope, each, "template parameter");
        return;
      }
      for (const [name, value] of props) {
        const place = each.at(name, _rank(record, name));
        if (name === "name") {
          this.program.declares(each, this.bind(scope, Objects.properties(_branch(value)[1]).get("spelling") as string,
            place, "template parameter"));
        } else if (name === "parameters") { // a template template parameter's, which name nothing outside it
          this.template_parameters(value, new Scope("template", null, scope, each), place);
        } else {
          this.visit(value, scope, place, ORDINARY);
        }
      }
    });
  }

  // Declarators

  /** C's, a name C++'s: its text bound, the template arguments and the types within it evaluated. */
  override declarator(value: any, scope: Scope, at: Anchor, bind: C.Binding, function_: Scope | null): void {
    this.program.located(at, scope);
    const [, record] = _branch(value);
    const props: Props = Objects.properties(record);
    for (const [name, held] of props) {
      const place = at.at(name, _rank(record, name));
      if (name === "name") {
        const text = _name(held);
        if (text !== null) bind(text, place);
        const [, inner] = _branch(held);
        this.within(inner, Objects.properties(inner), scope, place);
      } else if (name === "bindings") { // a structured binding's (C++17), each its own name
        (held as Objects.Listed).values.forEach(
          (identifier, i) => bind(Objects.properties(identifier).get("spelling") as string, place.at(i, i)));
      } else if (name === "declarator") {
        this.declarator(held, scope, place, bind, function_);
      } else if (name === "parameters") {
        const inner_scope = function_ !== null && C._named(props.get("declarator")) ? function_ : new Scope(
          "prototype", null, scope, at);
        this.parameters(held, inner_scope, place);
      } else {
        this.visit(held, scope, place, ORDINARY);
      }
    }
  }

  /** A function's or a lambda's parameters, each binding its name in `scope`, where its parts and its default are
   * evaluated too. */
  override parameters(held: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    (held as Objects.Listed).values.forEach((parameter, i) => {
      const each = at.at(i, i);
      this.program.located(each, scope);
      const [tag, record] = _branch(parameter);
      if (tag === "parameterdeclaration") {
        this.parameter(record, Objects.properties(record), scope, each, "parameter");
      }
    });
  }

  /** A parameter's declaration, its name bound in `scope` as an entity of `kind`. */
  parameter(record: any, props: Props, scope: Scope, at: Anchor, kind: string): void {
    this.prop(record, props, "attributes", scope, at, ORDINARY);
    this.prop(record, props, "specifiers", scope, at, ORDINARY);
    if (props.has("declarator")) {
      this.declarator(props.get("declarator"), scope, at.at("declarator", _rank(record, "declarator")),
        (name, place) => this.program.declares(at, this.bind(scope, name, place, kind)), null);
    }
    this.prop(record, props, "default", scope, at, ORDINARY);
  }

  static override readonly TERMS: ReadonlyMap<string, C.TermHandler> = new Map<string, C.TermHandler>([
    ...C._Definer.TERMS,
    ...["qualifiedname", "templateid", "operatorname", "conversionname", "destructorname", "literaloperatorname"].map(
      (tag): [string, C.TermHandler] => [tag, _Definer.prototype.named]),
    ["lambdaexpression", _Definer.prototype.lambda_], ["requiresexpression", _Definer.prototype.requires_expression],
    ["classspecifier", _Definer.prototype.specifier], ["enumspecifier", _Definer.prototype.specifier],
  ]);

  // Statements

  override declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declare(node, props, scope, at, "declarators");
  }

  /** A member declaration, in its class's scope `scope`: its members, its nested types and its member functions
   * declared there. */
  // @ts-expect-error: a statement's handler here, C's a member list's helper, as Python's (`type: ignore[override]`)
  override member_declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declare(node, props, scope, at, "declarators");
  }

  /** A declaration or a member declaration: its specifiers and attributes in `scope`, where each declarator binds
   * its name, as an entity of the kind its keywords, its declarator and its scope give; a declaration of nothing
   * but a class or an enumeration (`class S;`) declares it, and a friend's nothing. */
  // @ts-expect-error: the property holding its declarators, C's a kind, as Python's (`type: ignore[override]`)
  override declare(node: any, props: Props, scope: Scope, at: Anchor, property: string): void {
    const keywords = _keywords(props.get("specifiers"));
    const friend = keywords.has("friend");
    this.prop(node, props, "attributes", scope, at, ORDINARY);
    const specifiers = at.at("specifiers", _rank(node, "specifiers"));
    const alone = !props.has(property);
    _many(props.get("specifiers")).forEach((specifier, i) => {
      const [tag, record] = _branch(specifier);
      if ((tag === "classspecifier" || tag === "enumspecifier") && !friend) {
        this.program.located(specifiers.at(i, i), scope);
        this.tag(record, Objects.properties(record), scope, specifiers.at(i, i), alone);
      } else {
        this.visit(specifier, scope, specifiers.at(i, i), ORDINARY);
      }
    });
    const declarators = !alone ? at.at(property, _rank(node, property)) : at;
    _many(props.get(property)).forEach((declarator, i) => {
      const each = declarators.at(i, i);
      this.program.located(each, scope);
      const fields: Props = Objects.properties(declarator);
      if (fields.has("declarator")) {
        this.declarator(fields.get("declarator"), scope, each.at("declarator", _rank(declarator, "declarator")),
          this.binder(scope, each, keywords, fields.get("declarator"), friend, fields), null);
      }
      for (const name of ["requires", "bitfield", "initializer"]) {
        this.prop(declarator, fields, name, scope, each, ORDINARY);
      }
    });
  }

  /** What binds a declarator's name: as a use, a friend's; as a type alias, a `typedef`'s; as a function (with
   * its signature), a function's declarator; as a field, a class's non-static data member's; as a variable,
   * any other, a block's `extern` one the unit's, as C's. */
  binder(scope: Scope, each: Anchor, keywords: Set<string>, declarator: any, friend: boolean,
    fields: Props): C.Binding {
    const function_ = _function(declarator);

    const bind = (name: string, place: Anchor): void => {
      if (friend) {
        this.use(place, scope, name, ORDINARY);
        return;
      }
      const [target, last] = _Definer.target(scope, name);
      let kind: string;
      if (keywords.has("typedef")) {
        kind = "type alias";
      } else if (function_ !== null) {
        kind = "function";
      } else {
        kind = target.kind === "class" && !keywords.has("static") ? "field" : "variable";
        if (target !== scope) { // an out-of-line definition: the member declared before
          kind = (target.names.get(last) ?? []).find((e) => e.kind === "field" || e.kind === "variable")?.kind ?? kind;
        }
      }
      const linked = !["namespace", "class", "prototype", "template"].includes(scope.kind) && (
        kind === "function" || kind === "variable") && (kind === "function" || keywords.has("extern"));
      const signature = function_ !== null ? _signature(function_) : null;
      if (linked) { // found from `scope` too, where it is written
        this.program.located(place, scope);
      }
      const entity = this.bind_as(linked ? this.program.root : scope, name, place, kind, signature);
      if (linked) scope.declare(entity);
      this.program.declares(each, entity);
      const only = kind === "function" || keywords.has("extern") && !fields.has("initializer") || (
        target.kind === "class" && kind === "variable" && !keywords.has("inline") && !keywords.has("constexpr") && (
          !fields.has("initializer")));
      if (only) this.declarations.add(String(place));
    };

    return bind;
  }

  /** A function's definition: its name in `scope`, or where its qualifiers name, and the scope it opens, holding
   * its parameters, its body's declarations and its labels, nested in its class's for a member's; its member
   * initializers and its body evaluated there. A friend's declares nothing. */
  override function_definition(node: any, props: Props, scope: Scope, at: Anchor): void {
    const keywords = _keywords(props.get("specifiers"));
    const friend = keywords.has("friend");
    this.prop(node, props, "attributes", scope, at, ORDINARY);
    const specifiers = at.at("specifiers", _rank(node, "specifiers"));
    _many(props.get("specifiers")).forEach((specifier, i) => this.visit(specifier, scope, specifiers.at(i, i), ORDINARY));
    const function_ = _function(props.get("declarator"));
    const name = _declared(props.get("declarator"));
    const text = name === null ? null : _name(name);
    const [target, last] = text !== null ? _Definer.target(scope, text) : [scope, null];
    const parent = target === scope ? scope : target;
    const inner = new Scope("function", null, parent, at);

    const bind = (name: string, place: Anchor): void => {
      if (friend) {
        this.use(place, scope, name, ORDINARY);
        return;
      }
      const entity = this.bind_as(scope, name, place, "function", function_ === null ? null : _signature(function_));
      this.program.declares(at, entity);
      [inner.owner, entity.scope] = [entity, inner];
    };

    this.declarator(props.get("declarator"), scope, at.at("declarator", _rank(node, "declarator")), bind, inner);
    for (const name of ["requires", "initializers"]) {
      this.prop(node, props, name, inner, at, ORDINARY);
    }
    const body = at.child("body", null, _rank(node, "body"));
    const [tag, record] = _branch(props.get("body"));
    if (tag === "compoundstatement") {
      this.program.located(body, inner);
      this.children(record, inner, body);
    } else if (tag === "trystatement") { // a function-try-block
      this.statement(record, inner, body);
    } else { // `= default` or `= delete`, a part
      this.program.located(at.at("body", _rank(node, "body")), inner);
    }
  }

  /** A `catch`: its parameter a variable of a block of its own, which its body is. */
  handler(node: any, props: Props, scope: Scope, at: Anchor): void {
    const inner = new Scope("block", null, scope, at);
    const place = at.at("parameter", _rank(node, "parameter"));
    this.program.located(place, inner);
    const [tag, record] = _branch(props.get("parameter"));
    if (tag === "parameterdeclaration") {
      this.parameter(record, Objects.properties(record), inner, place, "variable");
    }
    const body = at.child("body", null, _rank(node, "body"));
    this.program.located(body, inner);
    this.children(props.get("body"), inner, body);
  }

  /** A namespace's definition: each of its names a namespace within the one before, an inline one transparent to
   * it, an unnamed one transparent to the scope it stands in (every unnamed one of a scope one entity); its body in
   * the innermost. */
  namespace(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "attributes", scope, at, ORDINARY);
    let current = scope;
    const names = _many(props.get("names"));
    if (names.length === 0) {
      let entity = scope.transparent.find((s) => s.kind === "namespace" && s.owner !== null && (
        s.owner.name === null))?.owner ?? null;
      if (entity === null) {
        entity = this.program.add(new Entity("namespace", null, scope));
        entity.scope = new Scope("namespace", entity, scope, at);
        scope.transparent.push(entity.scope);
      }
      entity.declarations.push(at);
      this.program.declares(at, entity);
      current = entity.scope!;
    }
    const place = at.at("names", _rank(node, "names"));
    names.forEach((part, i) => {
      const each = place.at(i, i);
      this.program.located(each, current);
      const fields: Props = Objects.properties(part);
      const entity = this.bind(current, Objects.properties(_branch(fields.get("name"))[1]).get("spelling") as string,
        each.at("name", _rank(part, "name")), "namespace");
      this.program.declares(at, entity);
      if (entity.scope === null) entity.scope = new Scope("namespace", entity, current, at);
      if ((fields.get("inline") || props.get("inline") && i === names.length - 1) && (
        !current.transparent.includes(entity.scope))) {
        current.transparent.push(entity.scope);
      }
      current = entity.scope;
    });
    if (props.has("body")) this.child(node, "body", props.get("body"), current, at);
  }

  namespace_alias(node: any, props: Props, scope: Scope, at: Anchor): void {
    const entity = this.bind(scope, Objects.properties(_branch(props.get("name"))[1]).get("spelling") as string,
      at.at("name", _rank(node, "name")), "namespace alias");
    this.program.declares(at, entity);
    const found = this.resolved(scope, props.get("target")).filter((e) => e.resolved().kind === "namespace");
    entity.target = found.length > 0 ? found[0]! : null;
    this.prop(node, props, "target", scope, at, ORDINARY);
  }

  /** `using namespace n;`: the namespace's names found from `scope`. */
  using_directive(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.parts(node, props, scope, at);
    for (const entity of this.resolved(scope, props.get("name"))) {
      const target = entity.resolved().scope;
      if (target !== null && !scope.using.includes(target)) scope.using.push(target);
    }
  }

  /** `using a::b;`: each declarator's entities found from `scope` by their name; a 'using declaration' where the
   * unit declares none. */
  using_declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    const place = at.at("declarators", _rank(node, "declarators"));
    _many(props.get("declarators")).forEach((declarator, i) => {
      const each = place.at(i, i);
      this.program.located(each, scope);
      const fields: Props = Objects.properties(declarator);
      const name = each.at("name", _rank(declarator, "name"));
      const found = this.resolved(scope, fields.get("name"));
      this.visit(fields.get("name"), scope, name, ORDINARY);
      if (found.length > 0) {
        for (const entity of found) scope.declare(entity);
        this.program.declares(each, found[0]!);
      } else {
        const text = _name(fields.get("name"));
        this.program.declares(each, this.bind(scope, text ? _split(text)[0].at(-1)! : "", name,
          "using declaration"));
      }
    });
  }

  /** `using enum E;`: its enumerators found from `scope`. */
  using_enum(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.parts(node, props, scope, at);
    for (const entity of this.resolved(scope, props.get("type"))) {
      if (entity.kind === "enumeration" && entity.scope !== null && !scope.transparent.includes(entity.scope)) {
        scope.transparent.push(entity.scope);
      }
    }
  }

  alias(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.program.declares(at, this.bind(scope, Objects.properties(_branch(props.get("name"))[1]).get(
      "spelling") as string, at.at("name", _rank(node, "name")), "type alias"));
    this.prop(node, props, "attributes", scope, at, ORDINARY);
    this.prop(node, props, "type", scope, at, ORDINARY);
  }

  concept(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.program.declares(at, this.bind(scope, Objects.properties(_branch(props.get("name"))[1]).get(
      "spelling") as string, at.at("name", _rank(node, "name")), "concept"));
    this.prop(node, props, "attributes", scope, at, ORDINARY);
    this.prop(node, props, "constraint", scope, at, ORDINARY);
  }

  /** A template: its parameters in a scope of its own, which its `requires` and its declaration see; it declares
   * what its declaration declares. */
  template(node: any, props: Props, scope: Scope, at: Anchor): void {
    const inner = new Scope("template", null, scope, at);
    if (props.has("parameters")) {
      this.template_parameters(props.get("parameters"), inner, at.at("parameters", _rank(node, "parameters")));
    }
    this.prop(node, props, "requires", inner, at, ORDINARY);
    const place = at.child("declaration", null, _rank(node, "declaration"));
    this.statement(_branch(props.get("declaration"))[1], inner, place);
    const declared = (this.program as Program).declared_within(place);
    if (declared !== null) this.program.declares(at, declared);
  }

  /** An explicit instantiation: its declaration's names are uses of the template's. */
  instantiation(node: any, props: Props, scope: Scope, at: Anchor): void {
    const place = at.child("declaration", null, _rank(node, "declaration"));
    this.program.located(place, scope);
    const record = _branch(props.get("declaration"))[1];
    const fields: Props = Objects.properties(record);
    const specifiers = place.at("specifiers", _rank(record, "specifiers"));
    _many(fields.get("specifiers")).forEach((specifier, i) => this.visit(specifier, scope, specifiers.at(i, i), ORDINARY));
    const declarators = fields.has("declarators") ? place.at("declarators", _rank(record, "declarators")) : place;
    _many(fields.get("declarators")).forEach((declarator, i) => {
      const each = declarators.at(i, i);
      this.program.located(each, scope);
      this.declarator(Objects.properties(declarator).get("declarator"), scope, each.at(
        "declarator", _rank(declarator, "declarator")), (name, where) => this.use(where, scope, name, ORDINARY), null);
    });
  }

  /** A class's members, or a group of them, each in its scope `members`. */
  override member_list(node: any, members: Scope, at: Anchor): void {
    this.program.located(at, members);
    const rank = _rank(node, "members");
    _many(Objects.properties(node).get("members")).forEach(
      (element, i) => this.statement(_branch(element)[1], members, at.child("members", i, rank)));
  }

  static override readonly STATEMENTS: ReadonlyMap<string, C.StatementHandler> = new Map<string, C.StatementHandler>([
    ...C._Definer.STATEMENTS,
    ...["IfStatement", "SwitchStatement", "WhileStatement", "ForStatement", "RangeForStatement"].map(
      (kind): [string, C.StatementHandler] => [kind, _Definer.prototype.loop]),
    ["SimpleDeclaration", _Definer.prototype.declaration], ["MemberDeclaration", _Definer.prototype.member_declaration],
    ["FunctionDefinition", _Definer.prototype.function_definition], ["Handler", _Definer.prototype.handler],
    ["NamespaceDefinition", _Definer.prototype.namespace],
    ["NamespaceAliasDefinition", _Definer.prototype.namespace_alias],
    ["UsingDirective", _Definer.prototype.using_directive], ["UsingDeclaration", _Definer.prototype.using_declaration],
    ["UsingEnumDeclaration", _Definer.prototype.using_enum], ["AliasDeclaration", _Definer.prototype.alias],
    ["ConceptDefinition", _Definer.prototype.concept], ["TemplateDeclaration", _Definer.prototype.template],
    ["ExplicitInstantiation", _Definer.prototype.instantiation],
  ]);
}

/** The entities the unit at `path` declares, in their scopes (`define_file`), read within a transaction of its own,
 * so called with none open on `store`; LookupError where the workspace holds no file at `path`. */
export function define(store: any, path: string): Program {
  return store.transaction((_txn: any = null) =>
    define_file(store, store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}

/** The entities a unit declares, in their scopes: its visitor, a `Programs.Cpp.TranslationUnit` of `store`, read
 * within the caller's transaction. What it gives back holds no visitor, so it outlives the transaction. */
export function define_file(store: any, unit: any): Program {
  const reference = References.of(store, unit);
  const plain = (Plain.ToPlain(store)(reference.as_schema(), reference) as Map<string, any>).get("path");
  const path = plain.get("next").get("entry").get("properties").get("path"); // its key in the workspace's files
  return new _Definer(new Program(path, new Anchor(""))).define(unit) as Program;
}

/** Lookup of `name` from `scope`, finding only entities in the name space `space`: a label outwards to its
 * function's scope; an ordinary name unqualified, following using-directives, or qualified; a macro among the
 * program's macros, and an ordinary name, failing any, too. */
function _resolve(program: Program, scope: Scope | null, name: string, space: string | null): Entity[] {
  let found: Entity[] = [];
  if (space === LABEL) {
    while (scope !== null && found.length === 0) {
      found = scope.lookup(name).filter((e) => e.kind === "label");
      scope = scope.parent;
    }
  } else if (space === ORDINARY && scope !== null) {
    const [parts, from_global] = _split(name);
    if (parts.length > 1 || from_global) found = scope.qualified(parts, from_global);
    while (scope !== null && found.length === 0) {
      found = [...scope.lookup(name), ...scope.using.flatMap((used) => used.lookup(name))].filter(
        (e) => e.kind !== "label");
      scope = scope.parent;
    }
  }
  return found.length > 0 ? found : space === ORDINARY || space === MACRO ? program.macros.lookup(name) : [];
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
