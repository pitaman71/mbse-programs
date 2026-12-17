/**
 * Definitions: the names a SystemVerilog source text declares, in the scopes IEEE 1800 gives them (3.13, 23.9, 26.3),
 * read from the store.
 *
 * As the user decided for the port ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#decided),
 * 6): entities, name resolution and the program stay code over the stored tree, computed on demand and never stored, and
 * a use of a name is anchored on its statement and the term's path, since a term is a value. Stage 5 asks for
 * `define`, `define_file`, `referents`, `Anchor` and `Program` as C's, with mbse-programs 0.3's IEEE 1800 scopes and
 * entities (`Verilog/Definitions.py`), each anchor a place in the file's value
 * ([Stage 5: SystemVerilog](../../../docs/proposals/port/README.md#stage-5-systemverilog), Definitions).
 *
 * - `define(store, path)`: the `Program` of the source text the workspace holds at `path`, read within a transaction of
 *   its own, so called with none open on `store`; LookupError where the workspace holds no file at `path`.
 *   `define_file(store, unit)` reads a source text's visitor within the caller's transaction. What either gives back is
 *   plain data, holding no visitor, so that it outlives the transaction (mbse-basis
 *   [CAP-315: every read within a transaction or through a follow](mbse:mbse-basis/docs/capabilities/CAP-315.md#decided)).
 * - `referents(program, at)`: the entities the name at `at` (an `Anchor`, or its text) refers to, looked up from where
 *   it is.
 * - `Anchor`: a place in the source text, as the whole tree is values (stage 3's design): its `statement` the place of
 *   its item, statement, clause or row below the source text, rendered, its `property` the statement's property that
 *   holds the place (none, for the statement itself), and its `term` the place's path within that property's value: the
 *   names of the properties and the indices of the containers stepped through, terms, helpers (a name, a declarator)
 *   and parts (a port, an instance) alike. `String(anchor)` is its text, which identifies it within its source text:
 *   `items[12].items[1]:assignments[0].name` is the name of the first assignment of the second item of the source text's
 *   thirteenth item; `items[12].items[1]` is the item itself; `<unit>` is the compilation unit.
 * - `Program`, a `Framework.Definitions.Program` keyed by anchors' text: `entity_of(at)`, `scope_of(at)` and
 *   `lookup(name, at)` each take an `Anchor` or its text; `anchor(text)` gives the anchor of a place it located;
 *   `named(spelling)` gives, in source order, every place a name spelled so is written, bound or used; `name_at(at)`
 *   gives the name written at a place; `path` is the source text's path.
 *
 * Its scopes, its entities and its lookup are 0.3's:
 *
 * - **Scopes**: the compilation unit ('compilation unit'), which holds the design units, packages, configurations,
 *   primitives, checkers and classes and `$unit`'s declarations; each package, module, interface, program, primitive,
 *   configuration and class; each function and task; each property, sequence, `let` and checker; each clocking block,
 *   covergroup, coverpoint and cross; each `randsequence` ('block') and its productions; and each block: a `begin` or a
 *   `fork` block and a generate block, named or not, a `for` statement, the variables of a `foreach` and of a pattern,
 *   and the iterator of a `with` clause ('with'). A scope's `node` is the anchor of what opens it.
 * - **Entities**: 'module', 'interface', 'program', 'package', 'parameter', 'localparam', 'type parameter', 'port',
 *   'net', 'variable', 'type', 'enumerator', 'genvar', 'modport', 'function', 'task', 'argument', 'instance', 'block',
 *   'class', 'constraint', 'property', 'sequence', 'let', 'clocking', 'clockvar', 'label', 'covergroup', 'coverpoint',
 *   'cross', 'bins', 'production', 'checker', 'primitive', 'specparam', 'config' and 'import'. An enumeration's members
 *   are declared where the enumeration is; a member `name[2]` declares `name0` and `name1`, and `name[1:3]` declares
 *   `name1` to `name3`, where its bounds are decimal numbers, and nothing otherwise. A `nettype` declares a 'type'.
 * - **Qualified names**: a package's and a class's names are qualified with `::` (`logger_pkg::FIELDS`,
 *   `transaction::new`), and a design unit's and a block's with `.` (`sampler.counter.count`), as
 *   `Entity.qualified_name` writes them.
 * - **Lookup** goes outward from a block to its design unit, then to the compilation unit. A scoped name
 *   (`logger_pkg::FIELDS`, `p::c::s`) is looked up qualified, each qualifier a package or a class, and `$unit::x` in
 *   the compilation unit.
 * - **Imports**: `import p::x` declares an 'import' entity whose `target` is `p::x`, which `referents` follows, and
 *   `import p::*` makes the package's names visible from the scope it stands in (`Scope.using`). What a package exports
 *   is not followed.
 * - **Classes**: a class's members are found in it, then in its base class (`extends`), or, for an interface class, in
 *   the interface classes it extends (`Scope.bases`). A method or a constraint defined outside its class
 *   (`function void c::f()`, `constraint c::k`) is a declaration of the entity that its prototype declares, and its
 *   definition; its body is in the prototype's scope, or in a scope within the class's, so that it sees the class's
 *   members.
 * - **Ports**: a non-ANSI port is one entity, which the header's reference and the port declaration both declare. An
 *   explicit port's own name (`.p(x)`) is outside the module, and what it connects is found inside.
 * - **Externs**: an `extern` design unit or primitive declares nothing, and its name is a use of the unit or the
 *   primitive of its name. That unit or primitive, declared with `.*`, takes the extern's parameters, where it has none
 *   of its own, and its ports, which it declares at the extern's places.
 * - **`bind`**: its target is found where the directive stands; its instances and its instantiation are evaluated in
 *   the target's scope, and what it instantiates declares nothing.
 * - **Arguments, clockvars, labels and bins**: the ports of a function, a task, a property, a sequence, a `let`, a
 *   checker, a covergroup (and its `sample` function) and a production are 'argument's in the scope that it opens. A
 *   clocking block's signals are 'clockvar's, and what each stands for is evaluated outside the block. A statement's
 *   label and an assertion's label are 'label's. A bin's name is in its coverpoint's or its cross's scope, and what the
 *   bin selects is evaluated outside it; its `with (filter)` opens a scope where `item` is a 'variable'.
 * - **Binders**: mbse-expressions' binding kinds, which refine its `Let`, each open a scope where their names are
 *   'variable's: an array method's `with` clause (`arraymethodwithexpression`), its iterator its call's one argument
 *   where that is a name (`find(x) with (x > 0)`), else `item`; and a `foreach` constraint (`foreachconstraint`), its
 *   loop variables, but a dimension that it skips. A `foreach` statement's variables are bound as a `foreach`
 *   constraint's.
 * - **Patterns**: a pattern's variables (`.v`) are declared in a block of their own, which an `if`'s condition and
 *   consequence, a `?:`'s condition and consequence, or a `case` item's pattern, guard and body see. A `matches` that
 *   stands elsewhere binds nothing.
 *
 * What it does not resolve, as 0.3: a member after `.` (of a structure, an object, an interface port or a hierarchical
 * path), what an instance's module declares, an interface's type or method (`bus.t`, `bus.probe`, of which `bus` is a
 * use), a forward `typedef`, which is a use of what it announces, and the names of directives and macros. slang runs the
 * preprocessor and keeps a branch it skipped as text, as stage 5 decided, so a skipped branch binds nothing.
 *
 * Decided by the agent where the port left it open, each *(agent)*:
 *
 * - **An anchor's text** follows C's (`Programs.C.Definitions`): a statement's place is its parents' properties from the
 *   source text down, each holding a list with its index (`items[12]`, `body[0]`) and each holding one item or statement
 *   without (`.body`, `.consequence`), as `items[14].items[52].body`; then, for a place within it, `:`, the property, and
 *   the term's path, each property `.name` and each index `[i]` (`items[14]:ports[0].name`). A term's kind is not a
 *   step, nor is the branch that any other union holds. The compilation unit is `<unit>`. Anchors are equal as their
 *   text (`equals`), an anchor equal to its text, and a program keys them by it.
 * - **What has a statement's place**: items, statements, clauses (a `case` item, a `randcase` item and a production),
 *   rows (a configuration's rule and a primitive's table entry), directives, comments and `Error`s, a production's
 *   code, which holds items, and a conditional directive's group (`Group`), which holds the items and statements it
 *   governs. Where one stands within a part or a term, it is anchored at that place, followed by the statement places
 *   within: a production's code `items[0].items[1].body.productions[1]:rules[0].items[0]`, its items
 *   `items[0].items[1].body.productions[1]:rules[0].items[0].items[0]`; a DPI import's prototype
 *   `items[4].items[0].prototype`; a directive's group `items[0]:directive.group`, its items
 *   `items[0]:directive.group.items[0]`, and its `` `else ``'s `items[0]:directive.alternative.group.items[0]`, as C's
 *   `Definitions` anchors a group's statements.
 * - **A conditional directive's groups bind** in the scope the directive stands in, as C's do; slang keeps a branch it
 *   skipped as text, so only the branch it selected binds anything.
 * - **Where a name is bound is where it is written**: the name of a declarator, an assignment, a port, an instance, a
 *   design unit, a class, a function or a block, a label, an enumerator or a pattern's variable. What declares the name
 *   is declared too, so that `entity_of` gives what it defines: a declarator, an assignment, a port, an instance, an
 *   import item, a modport item, an enumerator, a variable pattern, and the item that declares a design unit, a class,
 *   a function, a block or a label. An iterator that no place writes (`item`) has the place of its binder as its
 *   declaration.
 * - **A name is written at its place as text**, as C++'s are: an identifier its spelling, a scoped name as written
 *   (`logger_pkg::FIELDS`, `$unit::ambient`), a parameterized class's name without its parameters (`transaction`),
 *   which are visited as uses, and `local::x` as `x`, looked up where it stands, as 0.3 looked it up.
 * - **One entity per name and kind per scope**, as C's: a second declaration of a name and a kind in a scope is one more
 *   of that entity's `declarations`, not a new entity, as a generate block named alike in both branches of a generate
 *   `if`. 0.3 merged only ports and arguments (a non-ANSI port, a method's prototype and its definition), which are the
 *   declarations that valid SystemVerilog repeats. An entity's `definition` is its first declaration, or a method's or a
 *   constraint's out-of-block definition.
 * - **A generate loop's `genvar`** (`for (genvar i = 0; ...)`) declares its 'genvar' in the scope where the loop
 *   stands; 0.3 read its name as a use.
 * - **A name that names no entity of the program is not visited**, as C's: a member's name, a named connection's or an
 *   explicit port's own name, a tagged union's member, an attribute's name, a structure's or a union's members (no
 *   entities, as 0.3 had them), the modport of an interface port, an interface type's or method's name, a
 *   configuration's cells, libraries and rule paths, a DPI C name, and what a directive or a macro usage names.
 * - **Declaring nothing is visiting as uses**: the header of an extern that no unit takes with `.*`, a modport's
 *   subroutine prototype (`import task t(int n)`), and the instance names of what `bind` instantiates are visited as
 *   uses, every name in them written there, as 0.3 located them.
 * - **No name spaces and no macros**: C's `space_of`, `MEANINGS` and `macros` have no SystemVerilog counterpart. Every
 *   entity is in one name space, as 0.3 had it, and a macro is no entity, as 0.3 had it, since slang expands macros.
 * - **`Program.lookup`** takes a name qualified with `::`, `.` or both (`logger_pkg::in_range::raw`,
 *   `sampler.counter`), as `Entity.qualified_name` writes it, and `$unit::` for the compilation unit.
 * - **Invalid syntax binds what slang recovered within it**, as C's: a `Programs.SystemVerilog.Error` is located in the
 *   scope it stands in, wherever it stands, and the items and statements recovered within it are defined in that scope;
 *   its own text binds nothing. An `error` term's recovered terms are visited as read, a name in them a use, and a
 *   `missing` term binds nothing.
 * - **Terms are read record by record** (`Objects.properties`, `Terms.kindOf`), as C's: this module reads the family's
 *   terms and helpers itself.
 */

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Plain, References, Repr, Schemas as SchemaKinds } from "@mbse/schemas/Framework";

import * as Definitions from "../Framework/Definitions.js";
import { Entity, Scope, compare } from "../Framework/Definitions.js";
import { WORKSPACE } from "../Framework/Model.js";
import { KINDS, LANGUAGE } from "./Statements.js";

const _UNIT = "<unit>";
/** The schemas that have a statement's place: items, statements, clauses, rows, directives, comments, invalid syntax,
 * a production's code, which holds items, and a conditional directive's group, which holds items and statements. */
const _HOLDERS: ReadonlySet<string> = new Set([...KINDS, "Error", "ProductionCode", "Group"].map(
  (kind) => `${LANGUAGE}.${kind}`));
/** The kind of entity a design unit's declaration declares. */
const _UNITS: Readonly<Record<string, string>> = {
  ModuleDeclaration: "module", InterfaceDeclaration: "interface", ProgramDeclaration: "program",
  PackageDeclaration: "package",
};
/** The properties, by kind, whose names name no entity of the program: not visited. */
const _UNNAMED: ReadonlyMap<string, ReadonlySet<string>> = new Map(Object.entries({
  memberexpression: ["member"], namedconnection: ["name"], taggedexpression: ["member"],
  taggedpattern: ["member"], patternmember: ["name"], attributespec: ["name"],
  interfacetypename: ["name"], interfacemethodname: ["name"], virtualinterfacetype: ["modport"],
  interfaceport: ["modport"], interfaceportdeclaration: ["modport"], explicitport: ["name"],
  explicitansiport: ["name"], configrule: ["path"], configcell: ["library", "cell"],
  dpiimport: ["c_name"], dpiexport: ["c_name"], ifdefdirective: ["name", "condition"],
  elsifdirective: ["name", "condition"], definedirective: ["name", "parameters"],
  undefdirective: ["name"], macrousage: ["name"], configliblist: ["libraries"],
  variablepattern: ["name"],
}).map(([tag, names]) => [tag, new Set(names)]));
const _NONE: ReadonlySet<string> = new Set();
/** The kinds of name written at their place as text (`_text`). */
const _NAMES: readonly string[] = ["identifier", "scopedname", "parameterizedname", "localname"];
/** The kinds that may be `extern`, or take an extern's header with `.*`. */
const _HEADERS: readonly string[] = [...Object.keys(_UNITS), "UdpDeclaration"];
/** Each schema's properties' places in source order, by the schema's name. */
const _RANKS = new Map<string, Map<string, number>>();

/** A step of an anchor's term: a property's name or a container's index. */
type Step = string | number;
/** An anchor's order: a tuple of tuples of ints, compared as Python compares tuples (`compare`). */
type Order = readonly (readonly number[])[];

/** A place in a source text: its item's, statement's, clause's or row's place from the source text, rendered
 * (`statement`), the statement's property holding the place (`property`, None for the statement itself) and the
 * place's path within that property's value (`term`, property names and container indices). `order` sorts anchors in
 * source order. Equal as its text, and equal to its text. */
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

  /** The anchor of a statement standing at this place within a part or a term: this place's text, as the
   * statement's. */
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

/** What a source text declares: `Framework.Definitions.Program`, keyed by anchors' text, with every place a name is
 * written. Its compilation unit's names join with `.`, a package's and a class's with `::`. */
export class Program extends Definitions.Program {
  private readonly _names = new Map<string, [Anchor, string]>();
  private readonly _anchors = new Map<string, Anchor>();

  constructor(readonly path: string, root: Anchor) {
    super(new Scope("compilation unit", null, null, root, "."));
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

  /** The entities a name written as text names, qualified with `::`, `.` or both (`logger_pkg::in_range::raw`,
   * `sampler.counter`), from where `at` is (by default, the compilation unit); `$unit::` qualifies from the
   * compilation unit. */
  override lookup(name: string, at: unknown = null): Entity[] {
    const scope = (at !== null ? this.scope_of(at) : null) ?? this.root;
    const parts = name.split(/::|\./);
    if (parts[0] === "$unit") return scope.qualified(parts.slice(1), true);
    return scope.qualified(parts);
  }
}

// --- Reading ---

/** Where a property of an item, a statement, a term, a helper or a part comes in source, among its schema's: its
 * schema's order, which is SystemVerilog's source order. */
function _rank(record: any, name: string): number {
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
function _branch(value: any): [string, any] {
  if (Terms.isTerm(value)) return Terms.kindOf(value);
  if (value.as_schema() instanceof SchemaKinds.OfUnion.Data) {
    const [[, held]] = [...Objects.properties(value)] as [[string, any]];
    return _branch(held);
  }
  return [_short(value).toLowerCase(), value];
}

/** Whether a property's value is an item, a statement, a clause, a row, an error or a production's code, or a list
 * of them. */
function _statements(value: any): boolean {
  if (value instanceof Objects.Listed) value = value.values[0]; // none where it is empty
  return value?.as_schema !== undefined && !Terms.isTerm(value) && _HOLDERS.has(_branch(value)[1].as_schema().name);
}

/** A container's elements; none where it is absent. */
function _many(held: any): readonly any[] {
  return held == null ? [] : held.values;
}

/** The text of a name: an identifier's spelling, a scoped name's parts joined by `::` (`$unit` the compilation
 * unit's), a parameterized class's name without its parameters, and `local::x`'s `x`. */
function _text(value: any): string {
  const [tag, record] = _branch(value);
  const props: Props = Objects.properties(record);
  if (tag === "scopedname") return `${_text(props.get("scope"))}::${_text(props.get("name"))}`;
  if (tag === "unitname") return "$unit";
  if (props.has("name")) return _text(props.get("name")); // a parameterized name, `local::x`
  return props.get("spelling") ?? "";
}

/** The name of a record's schema, without its path. */
function _short(record: any): string {
  return (record.as_schema().name as string).split(".").pop()!;
}

/** The numbers of an enumeration's member `name[left:right]`, or of `name[left]` 0 to `left - 1`; none where they
 * are not decimal numbers. */
function _numbers(left: any, right: any): number[] {
  const bounds = [left, right].filter((b) => b != null);
  const texts = bounds.map(
    (b) => ((Objects.properties(_branch(b)[1]).get("text") ?? "") as string).replaceAll("_", ""));
  if (!texts.every((text) => /^[0-9]+$/.test(text))) return [];
  if (right == null) return [...Array(Number(texts[0])).keys()];
  const first = Number(texts[0]), last = Number(texts[1]);
  const step = last >= first ? 1 : -1;
  const out: number[] = [];
  for (let n = first; n !== last + step; n += step) out.push(n);
  return out;
}

// --- Defining ---

type Props = Map<string, any>;
type Handler = (this: _Definer, record: any, props: Props, scope: Scope, at: Anchor) => void;
type Each = (record: any, scope: Scope, at: Anchor) => void;

/** Declares what a source text binds, visiting each place with its scope. */
class _Definer {
  /** Each explicit import's entity, its package's name and the name it imports. */
  readonly imports: [Entity, string, string][] = [];
  /** Each wildcard import's scope and its package's name. */
  readonly wildcards: [Scope, string][] = [];
  /** Each class's scope and properties, whose base and interfaces are its bases. */
  readonly classes: [Scope, Props][] = [];
  /** Each `bind`'s scope, its target's name, its record and its place. */
  readonly binds: [Scope, string, any, Anchor][] = [];
  /** Each `extern` design unit's and primitive's record and place, by its name. */
  readonly externs = new Map<string, [any, Anchor]>();
  /** The names of the design units and primitives declared with `.*`, which take their externs' headers. */
  readonly taken = new Set<string>();
  /** The out-of-block definitions of methods and constraints, by their entity. */
  readonly definitions = new Map<Entity, Anchor>();

  constructor(readonly program: Program) {}

  // Scopes and bindings

  /** Binds `name` in `scope` as an entity of `kind`, written at `at` and declared by `node` too, where it is
   * given: the one of that name and kind there, or a new one. */
  bind(scope: Scope, name: string, at: Anchor, kind: string, node: Anchor | null = null): Entity {
    const found = (scope.names.get(name) ?? []).filter((e) => e.kind === kind);
    const entity = found.length > 0 ? found[0]! : scope.declare(this.program.add(new Entity(kind, name, scope)));
    entity.declarations.push(at);
    this.program.declares(at, entity);
    if (node !== null) this.program.declares(node, entity);
    this.program.located(at, scope);
    this.program.written(at, name);
    return entity;
  }

  /** The scope of `kind` that `node` opens within `scope`, owned by the entity of `kind` its `name` binds there,
   * written at `at`; unowned where it has no name (None). */
  scoped(scope: Scope, name: any, at: Anchor, kind: string, node: Anchor, separator: string | null = null): Scope {
    if (name == null) return new Scope(kind, null, scope, node, separator);
    const entity = this.bind(scope, _text(name), at, kind, node);
    const inner = new Scope(kind, entity, scope, node, separator);
    if (entity.scope === null) entity.scope = inner;
    return inner;
  }

  /** Records that `name`, written at `at` in `scope`, is used. */
  use(at: Anchor, scope: Scope, name: string): void {
    this.program.located(at, scope);
    this.program.written(at, name);
  }

  /** A scope within `scope` where `item` is a 'variable' no place writes, declared by the place `at`: an array
   * method's iterator, a bin's filter's. */
  implicit(scope: Scope, at: Anchor): Scope {
    const inner = new Scope("with", null, scope, at);
    const item = inner.declare(this.program.add(new Entity("variable", "item", inner)));
    item.declarations.push(at);
    return inner;
  }

  // Terms, helpers and parts

  /** A value a property holds, evaluated in `scope`: a term, a helper, a part, an item or a statement standing in
   * a part's place, a container of them, or a scalar. */
  visit(value: any, scope: Scope, at: Anchor): void {
    if (value instanceof Objects.Listed) {
      value.values.forEach((element, i) => this.visit(element, scope, at.at(i, i)));
      return;
    }
    if (value?.as_schema === undefined) return; // a scalar: a name a term holds is its own
    const [tag, record] = _branch(value);
    if (_HOLDERS.has(record.as_schema().name)) {
      this.statement(record, scope, at.opened());
      return;
    }
    this.program.located(at, scope);
    const handler = _Definer.TERMS.get(tag);
    if (handler === undefined) {
      this.fields(tag, record, scope, at);
    } else {
      handler.call(this, record, Objects.properties(record), scope, at);
    }
  }

  /** A term's, a helper's or a part's properties, each evaluated in `scope`, but those that name nothing. */
  fields(tag: string, record: any, scope: Scope, at: Anchor): void {
    const unnamed = _UNNAMED.get(tag) ?? _NONE;
    for (const [name, value] of Objects.properties(record)) {
      if (!unnamed.has(name)) this.visit(value, scope, at.at(name, _rank(record, name)));
    }
  }

  /** A property of a record, evaluated in `scope`, where it is set. */
  prop(record: any, props: Props, name: string, scope: Scope, at: Anchor): void {
    if (props.has(name)) this.visit(props.get(name), scope, at.at(name, _rank(record, name)));
  }

  /** A value visited as uses alone, declaring nothing: every place located in `scope`, every name written there a
   * use, but those that name nothing. An extern's header no unit takes, and a modport's subroutine prototype. */
  quiet(value: any, scope: Scope, at: Anchor): void {
    if (value instanceof Objects.Listed) {
      value.values.forEach((element, i) => this.quiet(element, scope, at.at(i, i)));
      return;
    }
    if (value?.as_schema === undefined) return;
    const [tag, record] = _branch(value);
    if (_HOLDERS.has(record.as_schema().name)) {
      this.quiet_statement(record, scope, at.opened());
      return;
    }
    this.program.located(at, scope);
    if (_NAMES.includes(tag)) {
      this.use(at, scope, _text(record));
      return;
    }
    this.quiet_fields(tag, record, scope, at, false);
  }

  /** An item or a statement visited as uses alone (`quiet`). */
  quiet_statement(record: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    this.quiet_fields(_short(record).toLowerCase(), record, scope, at, true);
  }

  /** A record's properties visited as uses alone (`quiet`): a statement's statements at their places. */
  quiet_fields(tag: string, record: any, scope: Scope, at: Anchor, statement: boolean): void {
    const unnamed = _UNNAMED.get(tag) ?? _NONE;
    for (const [name, held] of Objects.properties(record)) {
      if (unnamed.has(name)) continue;
      if (statement && _statements(held)) {
        this.held(record, name, held, scope, at, (r, s, a) => this.quiet_statement(r, s, a));
      } else {
        this.quiet(held, scope, at.at(name, _rank(record, name)));
      }
    }
  }

  /** A name, written at its place as text: an identifier, a scoped name, a parameterized class's name or
   * `local::x`, the parameters of a parameterized class's name within it visited as uses. */
  name(record: any, props: Props, scope: Scope, at: Anchor): void {
    this.use(at, scope, _text(record));
    this.parameters(record, props, scope, at);
  }

  /** The parameters of the parameterized names within a name, each visited as uses. */
  parameters(record: any, props: Props, scope: Scope, at: Anchor): void {
    for (const name of ["scope", "name"]) {
      if (props.has(name)) {
        const held = _branch(props.get(name))[1];
        this.parameters(held, Objects.properties(held), scope, at.at(name, _rank(record, name)));
      }
    }
    this.prop(record, props, "parameters", scope, at);
  }

  /** An ANSI port, an interface port or a non-ANSI port's reference: its name a 'port', its parts evaluated. */
  port(record: any, props: Props, scope: Scope, at: Anchor): void {
    this.declarators(_branch(record)[0], record, props, scope, at, "port");
  }

  /** A declarator, an assignment, a port or an item of a list that declares one name, of `kind`, which it
   * declares; its other parts evaluated, but those that name nothing. */
  declarators(tag: string, record: any, props: Props, scope: Scope, at: Anchor, kind: string): void {
    const unnamed = _UNNAMED.get(tag) ?? _NONE;
    for (const [name, value] of props) {
      const place = at.at(name, _rank(record, name));
      if (name === "name") {
        this.bind(scope, _text(value), place, kind, at);
      } else if (!unnamed.has(name)) {
        this.visit(value, scope, place);
      }
    }
  }

  /** A modport's port: its name a use of the interface's, but an explicit one's own, whose value is. */
  modport_port(record: any, props: Props, scope: Scope, at: Anchor): void {
    for (const [name, value] of props) {
      if (name !== "name" || !props.get("explicit")) this.visit(value, scope, at.at(name, _rank(record, name)));
    }
  }

  /** A modport's subroutine: its name a use of the interface's; its prototype declares nothing. */
  modport_subroutine(record: any, props: Props, scope: Scope, at: Anchor): void {
    for (const [name, value] of props) {
      const place = at.at(name, _rank(record, name));
      if (name === "prototype") {
        this.quiet(value, scope, place);
      } else {
        this.visit(value, scope, place);
      }
    }
  }

  /** A structure's or a union's member: its type and its declarators' parts evaluated; its names declare no
   * entity. */
  struct_member(record: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(record, props, "attributes", scope, at);
    this.prop(record, props, "type", scope, at);
    const declarators = at.at("declarators", _rank(record, "declarators"));
    (props.get("declarators") as Objects.Listed).values.forEach((declarator: any, i) => {
      this.program.located(declarators.at(i, i), scope);
      const fields: Props = Objects.properties(declarator);
      this.prop(declarator, fields, "dimensions", scope, declarators.at(i, i));
      this.prop(declarator, fields, "value", scope, declarators.at(i, i));
    });
  }

  /** An enumeration: its members declared in `scope`, each numbered name of a range. */
  enumeration(record: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(record, props, "base", scope, at);
    const members = at.at("members", _rank(record, "members"));
    _many(props.get("members")).forEach((member, i) => {
      const each = members.at(i, i);
      this.program.located(each, scope);
      const fields: Props = Objects.properties(member);
      for (const name of ["left", "right", "value"]) this.prop(member, fields, name, scope, each);
      const spelling = _text(fields.get("name")), place = each.at("name", _rank(member, "name"));
      if (!fields.has("left")) {
        this.bind(scope, spelling, place, "enumerator", each);
        return;
      }
      const declared = _numbers(fields.get("left"), fields.get("right")).map(
        (number) => this.bind(scope, `${spelling}${number}`, place, "enumerator", each));
      this.use(place, scope, spelling); // the name written, which declares the first
      if (declared.length > 0) {
        this.program.declares(place, declared[0]!);
        this.program.declares(each, declared[0]!);
      }
    });
    this.prop(record, props, "dimensions", scope, at);
  }

  /** An array method's `with` clause, a binder: its iterator a 'variable' in a scope of its own, its call's one
   * argument where that is a name (bound there, its callee evaluated where the call stands), else `item`. */
  array_method(record: any, props: Props, scope: Scope, at: Anchor): void {
    const place = at.at("value", _rank(record, "value"));
    const [tag, call] = _branch(props.get("value"));
    const fields: Props = Objects.properties(call);
    const args = tag === "callexpression" ? _many(fields.get("arguments")) : [];
    const argument: [string, any] = args.length === 1 ? _branch(args[0]) : ["", null];
    const name = argument[0] === "nameexpression" ? Objects.properties(argument[1]).get("name") : undefined;
    let inner: Scope;
    if (name === undefined || _branch(name)[0] !== "identifier") {
      this.visit(props.get("value"), scope, place);
      inner = this.implicit(scope, at);
    } else {
      this.program.located(place, scope);
      this.prop(call, fields, "callee", scope, place);
      const listed = place.at("arguments", _rank(call, "arguments"));
      this.program.located(listed, scope);
      this.program.located(listed.at(0, 0), scope);
      inner = new Scope("with", null, scope, at);
      this.bind(inner, _text(name), listed.at(0, 0).at("name", _rank(argument[1], "name")), "variable",
        listed.at(0, 0));
    }
    this.prop(record, props, "body", inner, at);
  }

  /** A `foreach` constraint, a binder: its array evaluated where it stands, its variables declared in a block of
   * their own, where its body is. */
  foreach_constraint(record: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(record, props, "value", scope, at);
    this.prop(record, props, "body", this.loop_variables(record, props, scope, at), at);
  }

  /** A block of a loop's variables, each a 'variable', but a dimension it skips. */
  loop_variables(record: any, props: Props, scope: Scope, at: Anchor): Scope {
    const inner = new Scope("block", null, scope, at);
    const variables = at.at("variables", _rank(record, "variables"));
    this.program.located(variables, inner);
    _many(props.get("variables")).forEach((variable, i) => {
      this.program.located(variables.at(i, i), inner);
      if (_branch(variable)[0] === "identifier") this.bind(inner, _text(variable), variables.at(i, i), "variable");
    });
    return inner;
  }

  /** `c ? a : b`: a pattern's variables in `c` are seen by `c` and `a`. */
  conditional(record: any, props: Props, scope: Scope, at: Anchor): void {
    const inner = this.patterns(record, props, "condition", scope, at);
    for (const [name, value] of props) {
      this.visit(value, name === "alternative" ? scope : inner, at.at(name, _rank(record, name)));
    }
  }

  /** A bin's values or expression, and its `with (filter)`, in a scope of its own where `item` is each value. */
  bins_filter(record: any, props: Props, scope: Scope, at: Anchor): void {
    for (const [name, value] of props) {
      const inner = name === "filter" ? this.implicit(scope, at) : scope;
      this.visit(value, inner, at.at(name, _rank(record, name)));
    }
  }

  /** A block where the variables of the patterns within `record`'s property `name` are declared, or `scope`
   * where it has none. */
  patterns(record: any, props: Props, name: string, scope: Scope, at: Anchor): Scope {
    const found = [..._variables(props.get(name), at.at(name, _rank(record, name)))];
    if (found.length === 0) return scope;
    const inner = new Scope("block", null, scope, at);
    for (const [place, variable] of found) {
      this.program.located(place, inner);
      this.bind(inner, _text(Objects.properties(variable).get("name")), place.at("name", _rank(variable, "name")),
        "variable", place);
    }
    return inner;
  }

  /** A covergroup's `sample` function: its ports 'argument's in the covergroup's scope. */
  sample(record: any, props: Props, scope: Scope, at: Anchor): void {
    this.arguments(record, props, scope, at);
  }

  static readonly TERMS: ReadonlyMap<string, Handler> = new Map([
    ["identifier", _Definer.prototype.name], ["scopedname", _Definer.prototype.name],
    ["parameterizedname", _Definer.prototype.name], ["localname", _Definer.prototype.name],
    ["ansiport", _Definer.prototype.port], ["interfaceport", _Definer.prototype.port],
    ["portreference", _Definer.prototype.port], ["modportport", _Definer.prototype.modport_port],
    ["modportsubroutine", _Definer.prototype.modport_subroutine], ["structmember", _Definer.prototype.struct_member],
    ["enumtype", _Definer.prototype.enumeration], ["arraymethodwithexpression", _Definer.prototype.array_method],
    ["foreachconstraint", _Definer.prototype.foreach_constraint],
    ["conditionalexpression", _Definer.prototype.conditional], ["binsvalues", _Definer.prototype.bins_filter],
    ["binsexpression", _Definer.prototype.bins_filter], ["samplefunction", _Definer.prototype.sample],
  ]);

  // Items, statements, clauses and rows

  /** An item, a statement, a clause, a row, invalid syntax or a production's code, at `at`. */
  statement(node: any, scope: Scope, at: Anchor): void {
    this.program.located(at, scope);
    const handler = _Definer.STATEMENTS.get(_short(node)) ?? _Definer.prototype.parts;
    handler.call(this, node, Objects.properties(node), scope, at);
  }

  /** The statements `node`'s property `name` holds, each at its place, read by `each` (by default,
   * `statement`). */
  held(node: any, name: string, value: any, scope: Scope, at: Anchor, each: Each | null = null): void {
    const read: Each = each ?? ((r, s, a) => this.statement(r, s, a));
    const rank = _rank(node, name);
    if (value instanceof Objects.Listed) {
      value.values.forEach((element, i) => read(_branch(element)[1], scope, at.child(name, i, rank)));
    } else {
      read(_branch(value)[1], scope, at.child(name, null, rank));
    }
  }

  /** A statement's properties, each in `scope`, but `skip` and those that name nothing: its statements at their
   * places, its terms evaluated. */
  parts(node: any, props: Props, scope: Scope, at: Anchor, skip: readonly string[] = []): void {
    const unnamed = _UNNAMED.get(_short(node).toLowerCase()) ?? _NONE;
    for (const [name, value] of props) {
      if (skip.includes(name) || unnamed.has(name)) continue;
      if (_statements(value)) {
        this.held(node, name, value, scope, at);
      } else {
        this.visit(value, scope, at.at(name, _rank(node, name)));
      }
    }
  }

  /** A statement's properties `names` alone, each in `scope`. */
  only(node: any, props: Props, scope: Scope, at: Anchor, ...names: string[]): void {
    this.parts(node, props, scope, at, [...props.keys()].filter((name) => !names.includes(name)));
  }

  /** A declaration that opens a scope of `kind`, named by its property `label` or not: its `inner` properties in
   * that scope, its ports 'argument's there, the rest in `scope`. Gives the scope it opens. */
  opening(node: any, props: Props, scope: Scope, at: Anchor, kind: string, inner: readonly string[],
    label = "name", separator: string | null = null): Scope {
    const opened = this.scoped(scope, props.get(label), at.at(label, _rank(node, label)), kind, at, separator);
    this.parts(node, props, scope, at, [label, "ports", ...inner]);
    this.arguments(node, props, opened, at);
    this.only(node, props, opened, at, ...inner);
    return opened;
  }

  /** A module, an interface, a program or a package: its name in `scope`, the rest in the scope it opens; with
   * `.*`, its extern's parameters, where it has none of its own, and ports. */
  design_unit(node: any, props: Props, scope: Scope, at: Anchor): void {
    if (props.get("extern")) {
      this.header(node, props, scope, at);
      return;
    }
    const kind = _UNITS[_short(node)]!;
    const extern = _wildcard(props.get("ports")) ? this.externs.get(_text(props.get("name"))) : undefined;
    const opened = this.scoped(scope, props.get("name"), at.at("name", _rank(node, "name")), kind, at,
      kind === "package" ? "::" : ".");
    this.only(node, props, opened, at, "imports");
    if (extern === undefined || props.has("parameters")) {
      this.only(node, props, opened, at, "parameters");
    } else {
      this.only(extern[0], Objects.properties(extern[0]), opened, extern[1], "parameters");
    }
    this.only(node, props, opened, at, "ports");
    if (extern !== undefined) this.only(extern[0], Objects.properties(extern[0]), opened, extern[1], "ports");
    this.only(node, props, opened, at, "items");
  }

  /** An `extern` design unit or primitive: its name a use of the one it announces; its header visited by that
   * one, declared with `.*`, else as uses. */
  header(node: any, props: Props, scope: Scope, at: Anchor): void {
    if (this.taken.has(_text(props.get("name")))) {
      this.prop(node, props, "name", scope, at);
    } else {
      this.quiet_fields(_short(node).toLowerCase(), node, scope, at, true);
    }
  }

  /** `import p::x`, an 'import' entity whose target is `p::x`; `import p::*`, the package's names visible. */
  import_declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    const items = at.at("items", _rank(node, "items"));
    (props.get("items") as Objects.Listed).values.forEach((item: any, i) => {
      const each = items.at(i, i);
      this.program.located(each, scope);
      const fields: Props = Objects.properties(item);
      const package_ = _text(fields.get("package"));
      this.prop(item, fields, "package", scope, each);
      if (fields.has("name")) {
        const entity = this.bind(scope, _text(fields.get("name")), each.at("name", _rank(item, "name")), "import",
          each);
        this.imports.push([entity, package_, _text(fields.get("name"))]);
      } else {
        this.wildcards.push([scope, package_]);
      }
    });
  }

  /** What a package exports is not followed: its names are not looked up. */
  export_declaration(node: any, props: Props, scope: Scope, at: Anchor): void {}

  /** A declaration's assignments, declarators or items, each declaring its name as an entity of `kind`, its other
   * parts evaluated; the declaration's other parts evaluated too. */
  declaration(node: any, props: Props, scope: Scope, at: Anchor, kind: string, listed = "assignments"): void {
    this.parts(node, props, scope, at, [listed]);
    if (props.has(listed)) {
      const places = at.at(listed, _rank(node, listed));
      (props.get(listed) as Objects.Listed).values.forEach((each, i) => {
        this.program.located(places.at(i, i), scope);
        const [tag, record] = _branch(each);
        this.declarators(tag, record, Objects.properties(record), scope, places.at(i, i), kind);
      });
    }
  }

  parameter(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declaration(node, props, scope, at, props.get("keyword") ?? "parameter");
  }

  type_parameter(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declaration(node, props, scope, at, "type parameter");
  }

  net(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declaration(node, props, scope, at, "net", "declarators");
  }

  variable(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declaration(node, props, scope, at, "variable", "declarators");
  }

  /** A port declaration, or an interface's (`bus_if.mp a;`): its declarators 'port's, one entity with a
   * non-ANSI header's reference of the name. */
  port_declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declaration(node, props, scope, at, "port", "declarators");
  }

  specparam(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declaration(node, props, scope, at, "specparam");
  }

  /** A modport declaration: each modport's name a 'modport', its ports uses of the interface's names. */
  modports(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declaration(node, props, scope, at, "modport", "items");
  }

  /** A function's, a task's, an assertion's, a checker's, a covergroup's or a production's ports, each an
   * 'argument' in `scope`, its parts evaluated there. */
  arguments(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declaration(node, new Map(props.has("ports") ? [["ports", props.get("ports")]] : []), scope, at, "argument",
      "ports");
  }

  /** A declaration of one name, of `kind`, which it declares, its other parts evaluated. */
  named(node: any, props: Props, scope: Scope, at: Anchor, kind: string): void {
    this.parts(node, props, scope, at, ["name"]);
    this.bind(scope, _text(props.get("name")), at.at("name", _rank(node, "name")), kind, at);
  }

  typedef(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.named(node, props, scope, at, "type");
  }

  constraint_prototype(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.named(node, props, scope, at, "constraint");
  }

  genvar(node: any, props: Props, scope: Scope, at: Anchor): void {
    const names = at.at("names", _rank(node, "names"));
    (props.get("names") as Objects.Listed).values.forEach(
      (name, i) => this.bind(scope, _text(name), names.at(i, i), "genvar"));
  }

  /** A function or a task: its name in `scope`, its ports and body in the scope it opens; out of its class
   * (`c::f`), the prototype's; for an interface's port (`bus.t`), one of its own. */
  subroutine(node: any, props: Props, scope: Scope, at: Anchor): void {
    const kind = _short(node) === "TaskDeclaration" ? "task" : "function";
    const tag = _branch(props.get("name"))[0];
    let inner: Scope;
    if (tag === "identifier") {
      inner = this.scoped(scope, props.get("name"), at.at("name", _rank(node, "name")), kind, at);
    } else if (tag === "interfacemethodname") {
      this.prop(node, props, "name", scope, at);
      inner = new Scope(kind, null, scope, at);
    } else {
      inner = this.out_of_block(node, props, scope, at, kind);
    }
    this.parts(node, props, scope, at, ["name", "ports", "body"]);
    this.arguments(node, props, inner, at);
    this.only(node, props, inner, at, "body");
  }

  /** The scope of a method or a constraint defined outside its class, `c::f`: the prototype's, which the class
   * declares, whose entity it declares and defines; one in the class's scope where the class declares none; one
   * in `scope` where its qualifier names no class. */
  out_of_block(node: any, props: Props, scope: Scope, at: Anchor, kind: string): Scope {
    const name = _text(props.get("name")), place = at.at("name", _rank(node, "name"));
    this.use(place, scope, name);
    const split = name.lastIndexOf("::");
    const qualifier = name.slice(0, split), member = name.slice(split + 2);
    const classes = _lookup(scope, qualifier).filter((e) => e.kind === "class");
    if (classes.length === 0) return new Scope(kind, null, scope, at);
    const owner = classes[0]!.scope!; // a class always has its scope
    const members = owner.lookup(member).filter((e) => e.kind === kind);
    if (members.length === 0) return new Scope(kind, null, owner, at);
    const entity = members[0]!;
    entity.declarations.push(place);
    this.program.declares(place, entity);
    this.program.declares(at, entity);
    this.definitions.set(entity, place);
    return entity.scope ?? new Scope(kind, entity, owner, at);
  }

  /** A class: its name in `scope`, its base and interfaces evaluated there, its parameters and items in the
   * scope it opens, which finds its base's members. */
  class_declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.classes.push([this.opening(node, props, scope, at, "class", ["parameters", "items"], "name", "::"), props]);
  }

  /** A constraint: its name a 'constraint' in `scope`, its items there; out of its class (`c::k`), in the
   * class's scope. */
  constraint(node: any, props: Props, scope: Scope, at: Anchor): void {
    let inner = scope;
    if (_branch(props.get("name"))[0] === "identifier") {
      this.bind(scope, _text(props.get("name")), at.at("name", _rank(node, "name")), "constraint", at);
    } else {
      inner = this.out_of_block(node, props, scope, at, "constraint");
    }
    this.parts(node, props, inner, at, ["name"]);
  }

  block(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.opening(node, props, scope, at, "block", ["items"]);
  }

  /** A property, a sequence or a `let`: its ports, variables and body in the scope it opens. */
  assertion_declaration(node: any, props: Props, scope: Scope, at: Anchor): void {
    const kind = _short(node).slice(0, -"Declaration".length).toLowerCase();
    this.opening(node, props, scope, at, kind, ["variables", "spec", "sequence", "value"]);
  }

  checker(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.opening(node, props, scope, at, "checker", ["items"]);
  }

  /** A configuration: its localparams and its rules' parameters in the scope it opens; its cells and libraries,
   * the libraries', not looked up. */
  config(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.opening(node, props, scope, at, "config", ["localparams", "design", "rules"]);
  }

  clocking(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.opening(node, props, scope, at, "clocking", ["items"]);
  }

  /** A covergroup: its ports and its `sample` function's 'argument's, and its items, in the scope it opens; its
   * clock evaluated outside. */
  covergroup(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.opening(node, props, scope, at, "covergroup", ["sample", "items"]);
  }

  coverpoint(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.opening(node, props, scope, at, "coverpoint", ["items"], "label");
  }

  cross(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.opening(node, props, scope, at, "cross", ["body"], "label");
  }

  /** A bin: its name in its coverpoint's or cross's scope; what it selects, outside it. */
  bins(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.bind(scope, _text(props.get("name")), at.at("name", _rank(node, "name")), "bins", at);
    this.parts(node, props, scope.parent ?? scope, at, ["name"]);
  }

  /** A clocking block's signals, each a 'clockvar'; what each stands for, outside the block. */
  clocking_signals(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.parts(node, props, scope, at, ["signals"]);
    const signals = at.at("signals", _rank(node, "signals"));
    (props.get("signals") as Objects.Listed).values.forEach((signal: any, i) => {
      const each = signals.at(i, i);
      this.program.located(each, scope);
      const fields: Props = Objects.properties(signal);
      this.prop(signal, fields, "value", scope.parent ?? scope, each);
      this.bind(scope, _text(fields.get("name")), each.at("name", _rank(signal, "name")), "clockvar", each);
    });
  }

  /** A labeled statement or assertion: its label a 'label' in `scope`. */
  labeled(node: any, props: Props, scope: Scope, at: Anchor): void {
    if (props.has("label")) {
      this.bind(scope, _text(props.get("label")), at.at("label", _rank(node, "label")), "label", at);
    }
    this.parts(node, props, scope, at, ["label"]);
  }

  /** A module's, an interface's, a program's or a checker's instances, or a gate's or a primitive's: each named
   * one an 'instance', its parts evaluated. */
  instantiation(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.declaration(node, props, scope, at, "instance", "instances");
  }

  /** `bind target ...`: its target found where it stands; its instances and instantiation, once the target is
   * known, in the target's scope (`resolve`). */
  bind_directive(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "target", scope, at);
    const held = Objects.properties(_branch(props.get("target"))[1]).get("name");
    this.binds.push([scope, held === undefined ? "" : _text(held), node, at]);
  }

  /** A generate loop: its parts in `scope`, its name a use of its genvar, or, declared there (`genvar i`), its
   * genvar. */
  generate_for(node: any, props: Props, scope: Scope, at: Anchor): void {
    if (props.get("genvar")) this.bind(scope, _text(props.get("name")), at.at("name", _rank(node, "name")), "genvar");
    this.parts(node, props, scope, at, props.get("genvar") ? ["name"] : []);
  }

  loop(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.parts(node, props, new Scope("block", null, scope, at), at);
  }

  /** A `foreach`: its array where it stands, its variables in a block of their own, where its body is. */
  foreach(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.prop(node, props, "array", scope, at);
    this.only(node, props, this.loop_variables(node, props, scope, at), at, "body");
  }

  /** `if (x matches .v) body`: a pattern's variables are seen by the condition and the consequence. */
  if_statement(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.parts(node, props, this.patterns(node, props, "condition", scope, at), at, ["alternative"]);
    this.only(node, props, scope, at, "alternative");
  }

  /** A `case matches` item: its pattern's variables seen by its guard and its body. */
  pattern_case_item(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.parts(node, props, this.patterns(node, props, "pattern", scope, at), at);
  }

  /** A `randsequence`: a scope of its productions, each a 'production' with a scope of its ports and rules. */
  randsequence(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.parts(node, props, new Scope("block", null, scope, at), at);
  }

  /** A production: a 'production' in its `randsequence`'s scope, with a scope of its own, of its ports and
   * rules. */
  production(node: any, props: Props, scope: Scope, at: Anchor): void {
    this.opening(node, props, scope, at, "production", ["rules"]);
  }

  /** A primitive: its ports in the scope it opens, one entity each, which its header and its declarations name;
   * with `.*`, its extern's ports, or its declarations' alone. */
  udp(node: any, props: Props, scope: Scope, at: Anchor): void {
    if (props.get("extern")) {
      this.header(node, props, scope, at);
      return;
    }
    const opened = this.scoped(scope, props.get("name"), at.at("name", _rank(node, "name")), "primitive", at, ".");
    let header: [any, Anchor] | null = [node, at];
    if (_wildcard(props.get("ports"))) {
      this.prop(node, props, "ports", opened, at); // `.*`
      header = this.externs.get(_text(props.get("name"))) ?? null;
    }
    const lists: [any, Anchor, string][] = [...(header !== null ? [[...header, "ports"] as [any, Anchor, string]] : []),
      [node, at, "declarations"]];
    for (const [record, place, listed] of lists) {
      _many(Objects.properties(record).get(listed)).forEach(
        (port, i) => this.udp_port(port, opened, place.at(listed, _rank(record, listed)).at(i, i)));
    }
    this.parts(node, props, opened, at, ["name", "ports", "declarations"]);
  }

  /** A primitive's port in its header or its declarations: each name a 'port', but where it has no direction
   * (`reg q;`), a use. */
  udp_port(port: any, scope: Scope, at: Anchor): void {
    const [tag, record] = _branch(port);
    this.program.located(at, scope);
    if (tag === "identifier") {
      this.bind(scope, _text(record), at, "port");
      return;
    }
    const fields: Props = Objects.properties(record);
    for (const [name, value] of fields) {
      const place = at.at(name, _rank(record, name));
      if (name !== "names") {
        this.visit(value, scope, place);
        continue;
      }
      (value as Objects.Listed).values.forEach((each, i) => {
        if (fields.has("direction")) {
          this.bind(scope, _text(each), place.at(i, i), "port", at);
        } else {
          this.use(place.at(i, i), scope, _text(each));
        }
      });
    }
  }

  static readonly STATEMENTS: ReadonlyMap<string, Handler> = new Map([
    ["ModuleDeclaration", _Definer.prototype.design_unit], ["InterfaceDeclaration", _Definer.prototype.design_unit],
    ["ProgramDeclaration", _Definer.prototype.design_unit], ["PackageDeclaration", _Definer.prototype.design_unit],
    ["ImportDeclaration", _Definer.prototype.import_declaration],
    ["ExportDeclaration", _Definer.prototype.export_declaration],
    ["ParameterDeclaration", _Definer.prototype.parameter],
    ["TypeParameterDeclaration", _Definer.prototype.type_parameter], ["NetDeclaration", _Definer.prototype.net],
    ["VariableDeclaration", _Definer.prototype.variable], ["PortDeclaration", _Definer.prototype.port_declaration],
    ["InterfacePortDeclaration", _Definer.prototype.port_declaration],
    ["SpecparamDeclaration", _Definer.prototype.specparam], ["TypedefDeclaration", _Definer.prototype.typedef],
    ["NetTypeDeclaration", _Definer.prototype.typedef],
    ["ConstraintPrototype", _Definer.prototype.constraint_prototype],
    ["GenvarDeclaration", _Definer.prototype.genvar], ["ModportDeclaration", _Definer.prototype.modports],
    ["FunctionDeclaration", _Definer.prototype.subroutine], ["TaskDeclaration", _Definer.prototype.subroutine],
    ["ClassDeclaration", _Definer.prototype.class_declaration],
    ["ConstraintDeclaration", _Definer.prototype.constraint], ["SeqBlock", _Definer.prototype.block],
    ["ParBlock", _Definer.prototype.block], ["GenerateBlock", _Definer.prototype.block],
    ["PropertyDeclaration", _Definer.prototype.assertion_declaration],
    ["SequenceDeclaration", _Definer.prototype.assertion_declaration],
    ["LetDeclaration", _Definer.prototype.assertion_declaration], ["CheckerDeclaration", _Definer.prototype.checker],
    ["ConfigDeclaration", _Definer.prototype.config], ["ClockingDeclaration", _Definer.prototype.clocking],
    ["CovergroupDeclaration", _Definer.prototype.covergroup], ["Coverpoint", _Definer.prototype.coverpoint],
    ["CoverCross", _Definer.prototype.cross], ["CoverageBins", _Definer.prototype.bins],
    ["BinsSelection", _Definer.prototype.bins], ["ClockingSignals", _Definer.prototype.clocking_signals],
    ["LabeledStatement", _Definer.prototype.labeled], ["AssertionItem", _Definer.prototype.labeled],
    ["ModuleInstantiation", _Definer.prototype.instantiation],
    ["GateInstantiation", _Definer.prototype.instantiation], ["BindDirective", _Definer.prototype.bind_directive],
    ["GenerateFor", _Definer.prototype.generate_for], ["ForStatement", _Definer.prototype.loop],
    ["ForeachStatement", _Definer.prototype.foreach], ["IfStatement", _Definer.prototype.if_statement],
    ["PatternCaseItem", _Definer.prototype.pattern_case_item],
    ["RandSequenceStatement", _Definer.prototype.randsequence], ["Production", _Definer.prototype.production],
    ["UdpDeclaration", _Definer.prototype.udp],
  ]);

  // Resolution, once every name is declared

  /** Imports' targets and wildcards, classes' bases, and what `bind` binds, in its target's scope. */
  resolve(): void {
    const packages = new Map<string, Scope>();
    for (const e of this.program.root.entities()) if (e.kind === "package") packages.set(e.name!, e.scope!);
    for (const [entity, package_, name] of this.imports) {
      const found = packages.has(package_) ? packages.get(package_)!.lookup(name) : [];
      entity.target = found.length > 0 ? found[0]! : null;
    }
    for (const [scope, package_] of this.wildcards) {
      if (packages.has(package_) && !scope.using.includes(packages.get(package_)!)) {
        scope.using.push(packages.get(package_)!);
      }
    }
    for (const [inner, props] of this.classes) {
      const bases = props.get("interface") ? _many(props.get("interfaces")) : props.has("base") ? [props.get("base")]
        : [];
      for (const base of bases) {
        const name = _text(Objects.properties(_branch(base)[1]).get("name"));
        const found = _lookup(inner.parent!, name).filter((e) => e.kind === "class");
        if (found.length > 0) inner.bases.push(found[0]!.scope!);
      }
    }
    for (const [scope, name, node, at] of this.binds) {
      const targets = _lookup(scope, name).filter((e) => e.scope !== null);
      const target = targets.length > 0 ? targets[0]!.scope! : scope;
      const props: Props = Objects.properties(node);
      this.prop(node, props, "instances", target, at);
      const place = at.child("instantiation", null, _rank(node, "instantiation"));
      this.program.located(place, target);
      const record = props.get("instantiation");
      this.parts(record, Objects.properties(record), target, place); // what it instantiates declares nothing
    }
  }

  define(unit: any): Program {
    const program = this.program;
    const root = program.root.node as Anchor;
    program.located(root, program.root);
    const props: Props = Objects.properties(unit);
    const items: Props = new Map([...props].filter(([name]) => name === "items"));
    _many(props.get("items")).forEach((item, i) => { // the externs, and the units that take theirs
      const record = _branch(item)[1];
      const fields: Props = Objects.properties(record);
      if (_HEADERS.includes(_short(record)) && fields.get("extern")) {
        const place = root.child("items", i, _rank(unit, "items"));
        this.externs.set(_text(fields.get("name")), [record, place]);
      } else if (_HEADERS.includes(_short(record)) && _wildcard(fields.get("ports"))) {
        this.taken.add(_text(fields.get("name")));
      }
    });
    this.parts(unit, items, program.root, root);
    this.resolve();
    for (const entity of program.entities()) {
      (entity.declarations as Anchor[]).sort((a, b) => compare(a.order, b.order));
      entity.definition = this.definitions.get(entity) ?? entity.declarations[0];
    }
    return program;
  }
}

/** Whether a design unit's or a primitive's ports are `.*`. */
function _wildcard(ports: any): boolean {
  return _many(ports).some((port) => _branch(port)[0] === "wildcardport");
}

/** Each variable pattern within a term, with its place: none within a statement it holds. */
function* _variables(value: any, at: Anchor): Generator<[Anchor, any]> {
  if (value instanceof Objects.Listed) {
    for (const [i, element] of value.values.entries()) yield* _variables(element, at.at(i, i));
    return;
  }
  if (value?.as_schema === undefined) return;
  const [tag, record] = _branch(value);
  if (tag === "variablepattern") {
    yield [at, record];
    return;
  }
  for (const [name, held] of Objects.properties(record) as Props) {
    yield* _variables(held, at.at(name, _rank(record, name)));
  }
}

/** The entities the source text at `path` declares, in their scopes (`define_file`), read within a transaction of
 * its own, so called with none open on `store`; LookupError where the workspace holds no file at `path`. */
export function define(store: any, path: string): Program {
  return store.transaction((_txn: any = null) =>
    define_file(store, store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}

/** The entities a source text declares, in their scopes: its visitor, a `Programs.SystemVerilog.SourceText` of
 * `store`, read within the caller's transaction. What it gives back holds no visitor, so it outlives the
 * transaction. */
export function define_file(store: any, unit: any): Program {
  const reference = References.of(store, unit);
  const plain = (Plain.ToPlain(store)(reference.as_schema(), reference) as Map<string, any>).get("path");
  const path = plain.get("next").get("entry").get("properties").get("path"); // its key in the workspace's files
  return new _Definer(new Program(path, new Anchor(""))).define(unit);
}

/** The entities a name written as text finds from `scope`: unqualified lookup of an identifier; `p::c::x` as `x`
 * in `c` in the package or class `p` resolves to, each qualifier a package or a class; `$unit::x` as `x` in the
 * compilation unit. */
function _lookup(scope: Scope, name: string): Entity[] {
  const parts = name.split("::");
  let found: Entity[];
  if (parts[0] === "$unit") {
    parts.splice(0, 1);
    found = scope.root().lookup(parts[0]!);
  } else {
    found = scope.resolve(parts[0]!);
  }
  for (const part of parts.slice(1)) {
    const holders = found.filter((e) => e.kind === "package" || e.kind === "class");
    if (holders.length === 0) return [];
    found = holders[0]!.scope!.lookup(part);
  }
  return found;
}

/** The entities the name written at `at` (an `Anchor`, or its text) refers to, looked up from where it is: the one
 * it binds or declares, or the ones its name resolves to, an import followed to what it imports. A place where no name
 * is written finds nothing. */
export function referents(program: Program, at: unknown): Entity[] {
  const name = program.name_at(at);
  if (name === null) return [];
  const entity = program.entity_of(at);
  if (entity !== null) return [entity];
  const out: Entity[] = [];
  for (let found of _lookup(program.scope_of(at)!, name)) { // where a name is written, located
    found = found.kind === "import" ? found.resolved() : found;
    if (!out.includes(found)) out.push(found);
  }
  return out;
}
