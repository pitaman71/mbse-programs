/**
 * TypeScriptToPython: translates a TypeScript 5 program the store holds into the transaction that writes a Python 3
 * module, without parsing or printing text.
 *
 * - `transpile(store, path, target)`: the callback of the transaction that writes, as the module at `target` in the
 *   workspace, what the TypeScript program the workspace holds at `path` translates to. It reads the program within a
 *   transaction of its own, so it is called with none open on `store`; LookupError where the workspace holds no file at
 *   `path`. The caller executes what it gives, `store.transaction(transpile(store, path, target))`, or builds it,
 *   `store.Mutations.OfTransaction(...)`.
 * - `transpile_file(store, program, target)`: the same, given the program's visitor, read within the caller's
 *   transaction. What either gives holds no visitor, so it outlives the transaction that read the program.
 *
 * The transaction is one upsert, `uid(target)`, as `Python3.Parse.parse` writes one: it puts the module in the workspace's
 * `files` by `target` and writes its tree, the module's `body`, as one value, through the builders: each statement a
 * branch of `Programs.Python3.Statement`, its expressions `Python3` terms written by the dialect's own writers, its
 * annotations `Python Types` terms. The store holds both languages' schemas: `Transpilers.store()` makes one. The
 * statements it builds have no `line`, as built rather than parsed.
 *
 * It covers a subset of TypeScript, and raises `TranspileError` at the first syntax node outside it, located by its
 * anchor's text (`TypeScript5.Definitions.Anchor`: `body[0]:expression.right`):
 *
 * - Statements: variable declarations (names and array patterns), expressions, `if`, `while`, `do ... while`, `for`
 *   (as `for ... in range(...)` where it counts, as `while` otherwise), `for ... of`, `for ... in`, `switch` without
 *   fall-through, `break`, `continue`, `return`, `throw`, `try`, and blocks.
 * - Declarations: functions (async and generators too), classes (fields, parameter properties, constructors, methods,
 *   accessors, static members and `extends`), enums (of numbers or of strings), imports and exports of names, and type
 *   aliases; interfaces and other type-only declarations are dropped.
 * - Expressions: literals, templates (as f-strings), arrays, object literals (as `SimpleNamespace`), arrow functions
 *   and function expressions (as lambdas, or as functions declared before the statement), calls, `new`, members, every
 *   operator with a Python counterpart, and type assertions, which are dropped.
 * - Types, as annotations: keywords, references, arrays, tuples, unions, literals and records.
 *
 * What JavaScript's globals do is mapped where Python has a counterpart (`console.log` is `print`, `Math.floor` is
 * `math.floor`, `JSON.parse` is `json.loads`, `parseInt` is `int`), but only where the name is the global:
 * `TypeScript5.Definitions` tells a global from a name the program declares. A few methods of arrays and strings are
 * mapped by name (`push` is `append`, `length` is `len`, `map` and `filter` are comprehensions), unless a class or
 * interface of the program declares a member of that name. A call to a mapped global or method with arguments its mapping
 * does not take fails.
 *
 * The translation keeps what code means where the two languages agree, and does not emulate where they differ: `%` of a
 * negative number, the truthiness of empty arrays and objects, `==` between values of different types, `+` between a
 * string and a number, and integers beyond 2 ** 53 behave as Python's do.
 *
 * Its rules are mbse-programs 0.3's (`Transpilers/TypeScriptToPython.py`); what changed is how trees are read and built.
 * Decided by the agent where the port left it open, each *(agent)*:
 *
 * - **The program is read record by record** (`Objects.properties`, `Terms.kind_of`), as `TypeScript5.Definitions` reads
 *   it, never through mbse-expressions' generic term readers, which stop at a function's `block` and a class expression's
 *   `classBody`. Each node read knows its anchor, the place `Definitions` gives it, and the node that holds it, so that a
 *   name is looked up where it is written, a `break` finds its loop, and an error is located.
 * - **What the translation decides, it decides from the source**: 0.3 looked at the Python it had built (whether a
 *   translated operand is a name or a constant, a string, a negation); a term written through the writers is a spec, not
 *   a node to look at, so the same questions are asked of the TypeScript that translates to it, with the same answers.
 * - **A statement is built as a record of its kind and properties** (`_Statement`) and written as a value once the module
 *   is translated (`_value`), as `Python3.Parse` builds its statements, so that a class's constructor can be found and
 *   spliced, and a body told empty, before it is written.
 * - **A legacy octal literal (`017`) is invalid syntax** in TypeScript 5, which its parser keeps as an `error` term; like
 *   every `error` and `missing` term and every `Programs.TypeScript5.Error`, it fails as invalid syntax, where 0.3 wrote
 *   `0o17`.
 *
 * A literal's value is what CPython reads its Python spelling as, `ast.literal_eval` in Python; TypeScript, which cannot
 * run CPython, reads the spelling by Python's lexical rules, as `Python3.Parse` does (`Python3.Parse.evaluated`).
 */

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Expressions as P } from "@mbse/expressions/Python/Python3";
import { Schemas as SchemaKinds } from "@mbse/schemas/Framework";

import type { Entity, Scope } from "../Framework/Definitions.js";
import { TranspileError } from "../Framework/Errors.js";
import { WORKSPACE } from "../Framework/Model.js";
import { evaluated } from "../Python3/Parse.js";
import * as D from "../TypeScript5/Definitions.js";
import * as TS from "../TypeScript5/Statements.js";

export { TranspileError };

/** Python's keywords, `keyword.kwlist`. */
const KEYWORDS: ReadonlySet<string> = new Set([
  "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del",
  "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal",
  "not", "or", "pass", "raise", "return", "try", "while", "with", "yield"]);
/** Names the translation writes, which a name of the program must not take: Python's keywords and builtins it uses. */
const RESERVED: ReadonlySet<string> = new Set([...KEYWORDS,
  "self", "print", "len", "str", "int", "float", "bool", "isinstance", "list", "dict", "set", "range", "map",
  "filter", "vars", "super", "property", "staticmethod", "object", "Exception", "NotImplementedError", "math",
  "json", "random", "sys", "functools", "SimpleNamespace", "IntEnum", "StrEnum", "Any", "Literal"]);
/** Comparisons: TypeScript's operators, and Python's. */
const COMPARISONS: ReadonlyMap<string, string> = new Map([["==", "=="], ["===", "=="], ["!=", "!="], ["!==", "!="],
  ["<", "<"], ["<=", "<="], [">", ">"], [">=", ">="], ["in", "in"]]);
const BINARY: ReadonlySet<string> = new Set(["+", "-", "*", "/", "%", "**", "<<", ">>", "&", "|", "^"]);

/** The schemas that have a statement's place, as `TypeScript5.Definitions` anchors them: statements, clauses, class
 * members, invalid syntax, and the program, class bodies and namespace blocks that hold them. */
const _PLACES: ReadonlySet<string> = new Set(
  [...TS.KINDS, "Error", "Program", "ClassBody", "TSModuleBlock"].map((kind) => `${TS.LANGUAGE}.${kind}`));
const _FUNCTIONS = ["functiondeclaration", "functionexpression", "arrowfunctionexpression"];
const _LOOPS = ["whilestatement", "dowhilestatement", "forstatement", "forinstatement", "forofstatement"];
/** What translates to what it holds: parentheses, which Python's printer adds where needed, and type assertions. */
const _ASSERTIONS = ["parenthesizedexpression", "tsasexpression", "tssatisfiesexpression", "tsnonnullexpression",
  "tstypeassertion"];

/** Python's `str.strip(chars)`: `text` without the characters of `chars` at either end. */
function strip(text: string, chars: string): string {
  let start = 0, end = text.length;
  while (start < end && chars.includes(text[start]!)) start += 1;
  while (end > start && chars.includes(text[end - 1]!)) end -= 1;
  return text.slice(start, end);
}

// --- Reading the TypeScript program ---

/** A term's kind and record, through unions of unions (a `for`'s `init`, an export's `declaration`), the branch
 * any other union holds; or a record and its kind's name in lower case (`variabledeclarator`). */
function _branch(value: any): [string, any] {
  if (Terms.isTerm(value)) return Terms.kindOf(value);
  if (value.as_schema() instanceof SchemaKinds.OfUnion.Data) {
    const [[, held]] = [...Objects.properties(value)] as [[string, any]];
    return _branch(held);
  }
  return [value.as_schema().name.split(".").at(-1).toLowerCase(), value];
}

/** A node of the TypeScript program, read within the transaction: its kind's tag (`tag`, in lower case), its
 * record's properties, its anchor (`at`), and the node that holds it (`parent`). A property's value is a scalar, a
 * node, or a list of them; None where it is not set. */
class _Node {
  readonly tag: string;
  readonly record: any;
  readonly props: Map<string, any>;
  readonly place: boolean;

  constructor(value: any, readonly at: D.Anchor, readonly parent: _Node | null) {
    [this.tag, this.record] = _branch(value);
    this.props = Objects.properties(this.record);
    this.place = _PLACES.has(this.record.as_schema().name);
  }

  /** Its kind's name, as typescript-estree has it (`IfStatement`). */
  get kind(): string {
    return this.record.as_schema().name.split(".").at(-1);
  }

  /** The property `name`'s value: a scalar, a node, or a list of nodes; null where it is not set. */
  get(name: string): any {
    const value = this.props.get(name);
    if (value instanceof Objects.Listed) {
      return value.values.map((element, i) => this.child(name, i, element));
    }
    return value === undefined || value === null ? null : this.child(name, null, value);
  }

  /** A list property's elements; none where it is not set. */
  items(name: string): any[] {
    return this.get(name) ?? [];
  }

  /** The node `value` holds, at its place as `Definitions` anchors it; a scalar as it is. */
  child(name: string, index: number | null, value: any): any {
    if (typeof value?.as_schema !== "function") return value;
    const place = _PLACES.has(_branch(value)[1].as_schema().name);
    if (this.place && (place || this.kind === "ClassBody")) { // a statement within a statement
      return new _Node(value, this.at.child(name, index, 0), this);
    }
    let at = this.at.at(name, 0);
    at = index === null ? at : at.at(index, 0);
    return new _Node(value, place ? at.opened() : at, this); // within a term, a statement opens a place
  }

  same(other: _Node | null): boolean {
    return other !== null && this.at.equals(other.at);
  }

  /** This node and every node within it, in order. */
  *walk(): Generator<_Node> {
    yield this;
    for (const name of this.props.keys()) {
      const held = this.get(name);
      for (const node of Array.isArray(held) ? held : [held]) {
        if (node instanceof _Node) yield* node.walk();
      }
    }
  }

  *ancestors(): Generator<_Node> {
    let node = this.parent;
    while (node !== null) {
      yield node;
      node = node.parent;
    }
  }
}

/** What an expression translates as: within its parentheses and type assertions. */
function _bare(node: _Node): _Node {
  while (_ASSERTIONS.includes(node.tag)) node = node.get("expression");
  return node;
}

function _string(node: _Node): boolean {
  return node.tag === "literal" && node.get("quote") !== null;
}

// --- Building the Python module ---

/** A Python statement, as the transaction writes it: its kind (`If`), and its properties that are given, a block's
 * statements among them. `init` marks an expression statement that calls `__init__`. */
class _Statement {
  init = false;
  properties: Record<string, any> = {};

  constructor(readonly kind: string, properties: Record<string, any> = {}) {
    for (const [name, value] of Object.entries(properties)) {
      if (value !== null && value !== undefined && value !== false && !(Array.isArray(value) && value.length === 0)) {
        this.properties[name] = value;
      }
    }
  }
}

/** A field's spec: a helper's, or a list's of them; a writer, or a scalar, as it is. */
function _spec(value: unknown): unknown {
  if (value instanceof P.Helper) return value.spec();
  return Array.isArray(value) ? value.map(_spec) : value;
}

/** The writer of a statement as a branch of the union that holds it, tagged by its kind in lower case: its
 * properties, each block's statements written so in turn. */
function _value(statement: _Statement): (union: any) => any {
  const fields = Object.entries(statement.properties).map(([name, value]): [string, unknown] =>
    [name, Array.isArray(value) && value[0] instanceof _Statement ? value.map(_value) : _spec(value)]);
  const write = (r: any): any => {
    for (const [name, value] of fields) r[name](value);
    return r;
  };
  return (union: any) => union[statement.kind.toLowerCase()](write);
}

/** The writer of a value object's fields that are given: None and an empty list are absent. */
function _record(fields: Record<string, unknown>): (r: any) => any {
  const given = Object.entries(fields).filter(([, value]) => value !== null && !(Array.isArray(value) && value.length === 0));
  return (r: any) => {
    for (const [name, value] of given) r[name](_spec(value));
    return r;
  };
}

/** A literal as Python reads `text`, its spelling. */
function _constant(text: string): P.Writer {
  return P.constant(evaluated(text), text);
}

function _alias(name: string, asname: string | null = null): P.Helper {
  return new P.Helper("alias", _record({ name, asname }));
}

/** Whether a body holds nothing but comments. */
function _empty(statements: _Statement[]): boolean {
  return statements.every((s) => s.kind === "Comment");
}

type StatementMethod = (self: _Translator, node: _Node) => _Statement[];
type ExpressionMethod = (self: _Translator, node: _Node) => any;

/** Translates one program. Statements become lists of statements: an arrow function with a body, used as a value,
 * becomes a function declared before the statement that uses it. */
class _Translator {
  readonly root: _Node;
  readonly definitions: D.Program;
  readonly imports = new Set<string>(); // the modules the translation needs
  readonly from_imports = new Map<string, Set<string>>(); // names to import from a module
  pending: _Statement[] = []; // statements that must come before the current one
  lambdas = 0; // how deep in a lambda the translation is, where nothing can be declared
  readonly methods: boolean[] = []; // for each enclosing function, whether `self` is its `this`
  readonly catches: Entity[] = []; // the entities a `catch` clause binds
  readonly members: Set<string>;
  readonly taken: Set<string>;
  counter = 0;

  constructor(store: any, program: any) {
    this.root = new _Node(program, new D.Anchor(""), null);
    this.definitions = D.define_file(store, program);
    this.members = new Set([...this.definitions.entities()]
      .filter((e) => ["method", "property", "accessor"].includes(e.kind)).map((e) => e.name!));
    this.taken = new Set([...this.root.walk()].filter((n) => n.tag === "identifier").map((n) => n.get("name")));
  }

  // Helpers

  error(node: _Node, message: string | null = null): TranspileError {
    const what = node.tag === "error" ? "invalid syntax" : node.kind;
    return new TranspileError(message ?? `${what} is not supported`, String(node.at));
  }

  /** A name no name of the program takes, for a value the translation keeps. */
  fresh(stem: string): string {
    for (;;) {
      this.counter += 1;
      const name = `_${stem}${this.counter}`;
      if (!this.taken.has(name)) {
        this.taken.add(name);
        return name;
      }
    }
  }

  /** The module `name`, imported. */
  module(name: string): P.Writer {
    this.imports.add(name);
    return P.name(name);
  }

  /** `name` from `module`, imported. */
  imported(module: string, name: string): P.Writer {
    if (!this.from_imports.has(module)) this.from_imports.set(module, new Set());
    this.from_imports.get(module)!.add(name);
    return P.name(name);
  }

  /** The Python spelling of a TypeScript name: one the translation writes, or a keyword, takes a `_`. */
  static python(name: string): string {
    return RESERVED.has(name) ? name + "_" : name;
  }

  /** Whether `identifier` names a global: one the program does not declare. */
  is_global(identifier: _Node): boolean {
    return D.referents(this.definitions, identifier.at).length === 0;
  }

  /** Whether `node` translates to a name or a constant, which can be written twice. */
  simple(node: _Node): boolean {
    node = _bare(node);
    if (node.tag === "identifier") {
      return !(this.is_global(node) && ["NaN", "Infinity"].includes(node.get("name")));
    }
    return ["literal", "constant", "thisexpression"].includes(node.tag);
  }

  /** Whether `node` translates to `None`. */
  none(node: _Node): boolean {
    node = _bare(node);
    return (node.tag === "constant" && node.get("singleton") !== null) || (
      node.tag === "identifier" && node.get("name") === "undefined" && this.is_global(node));
  }

  /** Whether `node` is a string literal, a template or a sum that makes a string, which `+` makes a string of
   * the other operand. */
  static textual(node: _Node): boolean {
    node = _bare(node);
    if (node.tag === "binaryexpression" && node.get("operator") === "+") {
      return _Translator.textual(node.get("left")) || _Translator.textual(node.get("right"));
    }
    return node.tag === "templateliteral" || _string(node);
  }

  // The program

  program(): _Statement[] {
    const body = this.statements(this.root.items("body"));
    const head = [...this.imports].sort().map((m) => new _Statement("Import", { names: [_alias(m)] }));
    for (const module of [...this.from_imports.keys()].sort()) {
      const names = [...this.from_imports.get(module)!].sort().map((n) => _alias(n));
      head.push(new _Statement("ImportFrom", { module, names }));
    }
    return [...head, ...body];
  }

  // Statements

  statements(statements: _Node[]): _Statement[] {
    const out: _Statement[] = [];
    for (const statement of statements) {
      const outer = this.pending;
      this.pending = [];
      const translated = this.statement(statement);
      out.push(...this.pending, ...translated);
      this.pending = outer;
    }
    return out;
  }

  /** Statements as a block's body, which is never empty. */
  body(statements: _Node[]): _Statement[] {
    const body = this.statements(statements);
    return _empty(body) ? [...body, new _Statement("Pass")] : body;
  }

  /** A statement as a block's body: a block's statements, or the statement alone. */
  block(statement: _Node): _Statement[] {
    return this.body(statement.tag === "blockstatement" ? statement.items("body") : [statement]);
  }

  statement(node: _Node): _Statement[] {
    const method = STATEMENTS.get(node.tag);
    if (method === undefined) throw this.error(node);
    return method(this, node);
  }

  comment(node: _Node): _Statement[] {
    const block = Boolean(node.get("block"));
    const lines: string[] = block ? node.get("text").split("\n") : [node.get("text")];
    const out: _Statement[] = [];
    lines.forEach((line, i) => {
      if (!block || strip(line, " *")) {
        out.push(new _Statement("Comment", { text: block ? " " + strip(line, " *") : line,
          trailing: Boolean(node.get("trailing")) && i === 0 }));
      }
    });
    return out;
  }

  expression_statement(node: _Node): _Statement[] {
    return this.effect(node.get("expression"));
  }

  /** An expression evaluated for what it does, as statements. */
  effect(expression: _Node): _Statement[] {
    if (expression.tag === "assignmentexpression") return this.assignment(expression);
    if (expression.tag === "updateexpression") {
      return [new _Statement("AugAssign", { target: this.target(expression.get("argument")),
        op: expression.get("operator") === "++" ? "+" : "-", value: P.constant(1n) })];
    }
    if (expression.tag === "unaryexpression" && expression.get("operator") === "delete") {
      return [new _Statement("Delete", { targets: [this.target(expression.get("argument"))] })];
    }
    if (expression.tag === "callexpression") {
      const each = this.for_each(expression);
      if (each !== null) return each;
      const mapped = this.set_call(expression);
      if (mapped !== null) return mapped;
    }
    const made = new _Statement("Expr", { value: this.expression(expression) });
    made.init = expression.tag === "callexpression" && this.calls_init(expression);
    return [made];
  }

  /** Whether a call translates to a call of a method `__init__`: `super(...)` or `x.__init__(...)`. */
  calls_init(call: _Node): boolean {
    const callee = call.get("callee");
    return callee.tag === "super" || (callee.tag === "memberexpression" && !callee.get("computed") && (
      ["identifier", "privateidentifier"].includes(callee.get("property").tag))
      && _Translator.property_name(callee.get("property")) === "__init__");
  }

  assignment(node: _Node): _Statement[] {
    const operator: string = node.get("operator");
    if (["&&=", "||=", "??="].includes(operator)) { // `a ||= b` assigns only where `a` is falsy
      const target = this.target(node.get("left"));
      const current = this.expression(node.get("left"));
      const test = new Map<string, () => any>([["&&=", () => current], ["||=", () => P.unaryop("not", current)],
        ["??=", () => P.compare("is", current, P.constant(null))]]).get(operator)!();
      const assign = new _Statement("Assign", { targets: [target], value: this.expression(node.get("right")) });
      return [new _Statement("If", { test, body: [assign] })];
    }
    if (operator !== "=") {
      const op = operator.slice(0, -1);
      if (!BINARY.has(op)) throw this.error(node, `the operator ${operator} is not supported`);
      return [new _Statement("AugAssign", { target: this.target(node.get("left")), op,
        value: this.expression(node.get("right")) })];
    }
    const targets = [this.target(node.get("left"))];
    let value: _Node = node.get("right");
    while (value.tag === "assignmentexpression" && value.get("operator") === "=") { // `a = b = c`
      targets.push(this.target(value.get("left")));
      value = value.get("right");
    }
    return [new _Statement("Assign", { targets, value: this.expression(value) })];
  }

  /** Whether a name or a member translates to a name, an attribute or a subscript, which can be assigned. */
  assignable(node: _Node): boolean {
    if (node.tag === "identifier") {
      return !(this.is_global(node) && ["undefined", "NaN", "Infinity"].includes(node.get("name")));
    }
    return node.get("computed") || this.mapped_member(node) === null;
  }

  /** What an assignment assigns to. */
  target(node: _Node): any {
    if (["identifier", "memberexpression"].includes(node.tag) && this.assignable(node)) return this.expression(node);
    if (node.tag === "arraypattern") {
      return P.tuple_(...node.items("elements").map((e: _Node) => this.pattern_element(e)));
    }
    if (node.tag === "parenthesizedexpression") return this.target(node.get("expression"));
    throw this.error(node, `${node.kind} as a target is not supported`);
  }

  pattern_element(node: _Node): any {
    if (node.tag === "elision") return P.name("_");
    if (node.tag === "restelement") return P.starred(this.target(node.get("argument")));
    return this.target(node);
  }

  variables(node: _Node): _Statement[] {
    if (["using", "await using"].includes(node.get("declarationKind"))) {
      throw this.error(node, `${node.get("declarationKind")} is not supported`);
    }
    if (node.get("declare")) return [];
    const out: _Statement[] = [];
    for (const declarator of node.items("declarations") as _Node[]) {
      const id_: _Node = declarator.get("id"), init: _Node | null = declarator.get("init");
      if (init !== null && id_.tag === "identifier" && ["arrowfunctionexpression", "functionexpression"].includes(
        init.tag) && init.get("block") !== null) {
        out.push(this.function(init, _Translator.python(id_.get("name")))); // `const f = () => {}`
        continue;
      }
      const target = this.binding(id_);
      const value = init === null ? P.constant(null) : this.expression(init);
      const annotation = id_.tag === "identifier" ? this.annotation(id_) : null;
      if (annotation !== null && init !== null) {
        out.push(new _Statement("AnnAssign", { target, annotation, value }));
      } else {
        out.push(new _Statement("Assign", { targets: [target], value }));
      }
    }
    return out;
  }

  binding(node: _Node): any {
    if (node.tag === "identifier") return P.name(_Translator.python(node.get("name")));
    if (node.tag === "arraypattern") {
      return P.tuple_(...node.items("elements").map((e: _Node) => e.tag === "elision" ? P.name("_")
        : e.tag === "restelement" ? P.starred(this.binding(e.get("argument"))) : this.binding(e)));
    }
    throw this.error(node, `${node.kind} as a binding is not supported`);
  }

  if_statement(node: _Node): _Statement[] {
    const alternate: _Node | null = node.get("alternate");
    let orelse: _Statement[] = [];
    if (alternate !== null) {
      orelse = alternate.tag === "ifstatement" ? this.statements([alternate]) : this.block(alternate);
    }
    return [new _Statement("If", { test: this.expression(node.get("test")), body: this.block(node.get("consequent")),
      orelse })];
  }

  while_statement(node: _Node): _Statement[] {
    return [new _Statement("While", { test: this.expression(node.get("test")), body: this.block(node.get("body")) })];
  }

  /** `do body while (test)`: a `while True` that breaks after the body, which must not `continue`. */
  do_while(node: _Node): _Statement[] {
    this.no_continue(node.get("body"), node);
    const stop = new _Statement("If", { test: this.negate(node.get("test")), body: [new _Statement("Break")] });
    return [new _Statement("While", { test: P.constant(true), body: [...this.block(node.get("body")), stop] })];
  }

  negate(test: _Node): any {
    const bare = _bare(test);
    if (bare.tag === "unaryexpression" && bare.get("operator") === "!") return this.expression(bare.get("argument"));
    return P.unaryop("not", this.expression(test));
  }

  /** Raises if `body` continues the loop it is the body of: its translation would skip what follows the body. */
  no_continue(body: _Node, loop: _Node): void {
    for (const node of body.walk()) {
      if (node.tag === "continuestatement" && loop.same(_Translator.loop_of(node))) {
        throw this.error(node, "continue in this loop is not supported");
      }
    }
  }

  /** The loop a `break` or `continue` leaves, or for a `break` the `switch`; None outside of them. */
  static loop_of(node: _Node): _Node | null {
    for (const ancestor of node.ancestors()) {
      if (_LOOPS.includes(ancestor.tag) || (ancestor.tag === "switchstatement" && node.tag === "breakstatement")) {
        return ancestor;
      }
      if (_FUNCTIONS.includes(ancestor.tag)) break;
    }
    return null;
  }

  for_statement(node: _Node): _Statement[] {
    const counted = this.counted(node);
    if (counted !== null) return counted;
    this.no_continue(node.get("body"), node);
    const init: _Node | null = node.get("init"), update: _Node | null = node.get("update");
    const out: _Statement[] = [];
    if (init !== null) out.push(...(init.tag === "variabledeclaration" ? this.variables(init) : this.update(init)));
    let body = this.block(node.get("body"));
    if (update !== null) body = [...body.filter((s) => s.kind !== "Pass"), ...this.update(update)];
    const test = node.get("test") === null ? P.constant(true) : this.expression(node.get("test"));
    return [...out, new _Statement("While", { test, body })];
  }

  update(node: _Node): _Statement[] {
    if (node.tag === "sequenceexpression") return node.items("expressions").flatMap((e: _Node) => this.update(e));
    return this.effect(node);
  }

  /** `for (let i = a; i < b; i++)` as `for i in range(a, b)`, where the body does not assign `i`; None for
   * any other `for`. */
  counted(node: _Node): _Statement[] | null {
    const init: _Node | null = node.get("init"), test: _Node | null = node.get("test");
    const update: _Node | null = node.get("update");
    if (!(init !== null && init.tag === "variabledeclaration" && init.items("declarations").length === 1)) return null;
    const [declarator] = init.items("declarations") as [_Node];
    if (!(declarator.get("id").tag === "identifier" && declarator.get("init") !== null)) return null;
    const name = declarator.get("id").get("name");
    if (!(test !== null && test.tag === "binaryexpression" && test.get("left").tag === "identifier" && (
      test.get("left").get("name") === name) && ["<", "<=", ">", ">="].includes(test.get("operator")))) {
      return null;
    }
    let step: bigint | null = null;
    if (update === null) return null;
    if (update.tag === "updateexpression" && update.get("argument").tag === "identifier" && (
      update.get("argument").get("name") === name)) {
      step = update.get("operator") === "++" ? 1n : -1n;
    } else if (update.tag === "assignmentexpression" && ["+=", "-="].includes(update.get("operator")) && (
      update.get("left").tag === "identifier") && update.get("left").get("name") === name && (
      update.get("right").tag === "literal") && /^[0-9]+$/.test(update.get("right").get("text"))) {
      step = BigInt(update.get("right").get("text")) * (update.get("operator") === "+=" ? 1n : -1n);
    }
    if (step === null || (step > 0n) !== ["<", "<="].includes(test.get("operator"))) return null;
    for (const n of node.get("body").walk()) { // the body must not change the counter
      const assigned: _Node | null = n.tag === "assignmentexpression" ? n.get("left")
        : n.tag === "updateexpression" ? n.get("argument") : null;
      if (assigned !== null && assigned.tag === "identifier" && assigned.get("name") === name) return null;
    }
    let stop = this.expression(test.get("right"));
    if (["<=", ">="].includes(test.get("operator"))) { // one past the bound, folded where the bound is a number
      const past = step > 0n ? 1n : -1n;
      const bound = _bare(test.get("right"));
      const digits = bound.tag === "literal" && !_string(bound) ? this.number(bound) : null;
      if (digits !== null && /^[0-9]+$/.test(digits)) {
        stop = P.constant(BigInt(digits) + past);
      } else {
        stop = P.binop(past > 0n ? "+" : "-", stop, P.constant(1n));
      }
    }
    const bounds = [this.expression(declarator.get("init")), stop];
    if (step !== 1n) bounds.push(P.constant(step));
    const iterable = P.call(P.name("range"), ...bounds);
    return [new _Statement("For", { target: P.name(_Translator.python(name)), iter: iterable,
      body: this.block(node.get("body")) })];
  }

  for_of(node: _Node): _Statement[] {
    const left: _Node = node.get("left");
    const target = left.tag === "variabledeclaration" ? this.binding(left.items("declarations")[0].get("id"))
      : this.target(left);
    let iterable = this.expression(node.get("right"));
    if (node.tag === "forinstatement") { // the keys of an object
      iterable = P.call(P.name("vars"), iterable);
    } else if (node.get("isAwait")) {
      throw this.error(node, "for await is not supported");
    }
    return [new _Statement("For", { target, iter: iterable, body: this.block(node.get("body")) })];
  }

  /** `switch` as `if ... elif ... else`: each case must end its body, with `break`, `return`, `throw` or
   * `continue`, but for cases that only share the next one's body. */
  switch(node: _Node): _Statement[] {
    const out: _Statement[] = [];
    let subject = this.expression(node.get("discriminant"));
    if (!this.simple(node.get("discriminant"))) {
      const name = this.fresh("subject");
      out.push(new _Statement("Assign", { targets: [P.name(name)], value: subject }));
      subject = P.name(name);
    }
    const branches: [any[], _Statement[]][] = []; // each branch's tests (none for default) and body
    let tests: any[] = [];
    let default_ = false;
    const cases: _Node[] = node.items("cases");
    cases.forEach((case_, i) => {
      const consequent: _Node[] = case_.items("consequent");
      const body = consequent.filter((s) => s.tag !== "comment");
      if (case_.get("test") === null) {
        default_ = true;
      } else {
        tests.push(P.compare("==", subject, this.expression(case_.get("test"))));
      }
      if (body.length === 0 && i + 1 < cases.length) return; // shares the next case's body
      if (body.length > 0 && !["breakstatement", "returnstatement", "throwstatement", "continuestatement"].includes(
        body.at(-1)!.tag) && i + 1 < cases.length) {
        throw this.error(case_, "a case that falls through is not supported");
      }
      const final = body.length > 0 && body.at(-1)!.tag === "breakstatement" ? body.at(-1)! : null; // which `if` makes
      const kept = consequent.filter((s) => !s.same(final));
      for (const n of kept.flatMap((s) => [...s.walk()])) {
        if (n.tag === "breakstatement" && n.get("label") === null && node.same(_Translator.loop_of(n))) {
          throw this.error(n, "break within a case is not supported");
        }
      }
      branches.push([default_ ? [] : tests, this.body(kept)]);
      tests = [];
      default_ = false;
    });
    let chain: _Statement[] = [];
    for (const [tests_, body_] of [...branches].reverse()) {
      if (tests_.length === 0) {
        chain = body_;
      } else {
        const test = tests_.length === 1 ? tests_[0] : P.boolop("or", ...tests_);
        chain = [new _Statement("If", { test, body: body_, orelse: chain })];
      }
    }
    return [...out, ...chain];
  }

  jump(node: _Node): _Statement[] {
    if (_Translator.loop_of(node) === null) throw this.error(node, `${node.kind} outside of a loop is not supported`);
    return [new _Statement(node.tag === "breakstatement" ? "Break" : "Continue")];
  }

  return_statement(node: _Node): _Statement[] {
    const argument: _Node | null = node.get("argument");
    return [new _Statement("Return", { value: argument === null ? null : this.expression(argument) })];
  }

  throw(node: _Node): _Statement[] {
    return [new _Statement("Raise", { exc: this.expression(node.get("argument")) })];
  }

  try_statement(node: _Node): _Statement[] {
    const handlers: _Statement[] = [];
    const handler: _Node | null = node.get("handler");
    if (handler !== null) {
      const param: _Node | null = handler.get("param");
      if (param !== null && param.tag !== "identifier") throw this.error(param, "a pattern in catch is not supported");
      if (param !== null) this.catches.push(this.definitions.entity_of(param.at)!);
      handlers.push(new _Statement("ExceptHandler", { type: P.name("Exception"),
        name: param === null ? null : _Translator.python(param.get("name")), body: this.block(handler.get("body")) }));
    }
    const finalizer: _Node | null = node.get("finalizer");
    return [new _Statement("Try", { body: this.block(node.get("block")), handlers,
      finalbody: finalizer === null ? [] : this.block(finalizer) })];
  }

  // Declarations

  function_declaration(node: _Node): _Statement[] {
    if (node.tag === "tsdeclarefunction") return []; // an overload's signature
    return [this.function(node, _Translator.python(node.get("id").get("name")))];
  }

  /** A function's body, its block of statements: a declaration's `body`, an expression's `block`; None for an
   * arrow whose body is an expression, and a signature. */
  static block_of(node: _Node): _Node | null {
    return node.tag === "functiondeclaration" ? node.get("body") : node.get("block");
  }

  /** A function, an arrow function or a method as a `def`; `prefix` are statements its body starts with. An
   * arrow function's `this` is the enclosing function's. */
  function(node: _Node, name: string, method = false, decorators: any[] | null = null,
    prefix: _Statement[] | null = null): _Statement {
    if (node.get("generator") && node.get("isAsync")) throw this.error(node, "an async generator is not supported");
    const arrow = node.tag === "arrowfunctionexpression";
    this.methods.push(method || (arrow && this.methods.length > 0 && this.methods.at(-1)!));
    const args = this.parameters(node.items("params"), method);
    const block = _Translator.block_of(node);
    let body: _Statement[];
    if (block !== null) {
      body = this.statements(block.items("body"));
    } else if (arrow) {
      const outer = this.pending;
      this.pending = [];
      const value = this.expression(node.get("body"));
      body = [...this.pending, new _Statement("Return", { value })];
      this.pending = outer;
    } else { // an abstract method's signature
      body = [];
    }
    body = [...this.outer_names(block), ...(prefix ?? []), ...body];
    if (_empty(body)) body.push(new _Statement("Pass"));
    this.methods.pop();
    const returns: _Node | null = node.get("returnType");
    return new _Statement(node.get("isAsync") ? "AsyncFunctionDef" : "FunctionDef", { decorator_list: decorators,
      name, args, body, returns: returns === null ? null : this.type(returns.get("typeAnnotation")) });
  }

  /** `global` and `nonlocal` for the names a function assigns but does not declare: in TypeScript, assigning
   * a name of an enclosing scope assigns it there, where Python would make it the function's own. */
  outer_names(block: _Node | null): _Statement[] {
    if (block === null) return [];
    const own = this.definitions.scope_of(block.at);
    const found: Record<"global" | "nonlocal", string[]> = { global: [], nonlocal: [] };
    for (const target of _Translator.assigned(block)) {
      const entities = D.referents(this.definitions, target.at);
      if (entities.length === 0) continue;
      let scope: Scope = entities[0]!.parent!;
      while (!["function", "module", "static block"].includes(scope.kind)) scope = scope.parent!;
      if (scope !== own) {
        const which = found[scope.parent === null ? "global" : "nonlocal"];
        const name = _Translator.python(target.get("name"));
        if (!which.includes(name)) which.push(name);
      }
    }
    const out: _Statement[] = [];
    if (found.global.length > 0) out.push(new _Statement("Global", { names: found.global }));
    if (found.nonlocal.length > 0) out.push(new _Statement("Nonlocal", { names: found.nonlocal }));
    return out;
  }

  /** The names `node` assigns, outside the functions and classes within it, in source order. */
  static assigned(node: _Node): _Node[] {
    if ([..._FUNCTIONS, "classdeclaration", "classexpression"].includes(node.tag)) return [];
    const target: _Node | null = node.tag === "assignmentexpression" ? node.get("left")
      : node.tag === "updateexpression" ? node.get("argument") : null;
    const out = target !== null && target.tag === "identifier" ? [target] : [];
    for (const name of node.props.keys()) {
      const held = node.get(name);
      for (const child of Array.isArray(held) ? held : [held]) {
        if (child instanceof _Node) out.push(..._Translator.assigned(child));
      }
    }
    return out;
  }

  parameters(params: _Node[], method: boolean): P.Helper {
    const args: any[] = method ? [P.arg("self")] : [];
    let vararg = null;
    for (let param of params) {
      if (param.tag === "tsparameterproperty") param = param.get("parameter");
      let default_ = null;
      if (param.tag === "assignmentpattern") {
        default_ = this.expression(param.get("right"));
        param = param.get("left");
      }
      if (param.tag === "restelement" && param.get("argument").tag === "identifier") {
        vararg = P.arg(_Translator.python(param.get("argument").get("name")));
        continue;
      }
      if (param.tag !== "identifier") throw this.error(param, `${param.kind} as a parameter is not supported`);
      if (param.get("name") === "this") continue;
      if (param.get("optional") && default_ === null) default_ = P.constant(null);
      args.push(P.arg(_Translator.python(param.get("name")), default_, this.annotation(param)));
    }
    return new P.Helper("arguments", _record({ args, vararg }));
  }

  annotation(node: _Node): any {
    const annotation: _Node | null = node.get("typeAnnotation");
    return annotation === null ? null : this.type(annotation.get("typeAnnotation"));
  }

  class_declaration(node: _Node): _Statement[] {
    if (node.get("declare")) return [];
    if (node.items("decorators").length > 0) throw this.error(node.get("decorators")[0], "a decorator is not supported");
    const bases: any[] = [];
    const base: _Node | null = node.get("superClass");
    if (base !== null) {
      const error = base.tag === "identifier" && base.get("name") === "Error" && this.is_global(base);
      bases.push(error ? P.name("Exception") : this.expression(base));
    }
    let body: _Statement[] = [];
    const fields: _Statement[] = []; // instance fields, which the constructor assigns
    let constructor: _Node | null = null;
    for (const member of node.get("body").items("body") as _Node[]) {
      if (member.tag === "comment") {
        body.push(...this.comment(member));
      } else if (["propertydefinition", "tsabstractpropertydefinition"].includes(member.tag)) {
        body.push(...this.field(member, fields));
      } else if (["methoddefinition", "tsabstractmethoddefinition"].includes(member.tag)) {
        if (member.get("methodKind") === "constructor") {
          constructor = member;
        } else if (member.get("value").tag !== "tsemptybodyfunctionexpression" || (
          member.tag === "tsabstractmethoddefinition")) {
          body.push(this.method(member));
        }
      } else if (member.tag !== "tsindexsignature") { // a type
        throw this.error(member);
      }
    }
    if (constructor !== null || fields.length > 0) { // after the class's own attributes, before its methods
      let index = body.findIndex((s) => ["FunctionDef", "AsyncFunctionDef"].includes(s.kind));
      if (index < 0) index = body.length;
      body.splice(index, 0, this.constructor_(constructor, fields, base !== null));
    }
    if (_empty(body)) body = [...body, new _Statement("Pass")];
    return [new _Statement("ClassDef", { name: _Translator.python(node.get("id").get("name")), bases, body })];
  }

  member_name(member: _Node): string {
    if (member.get("computed")) throw this.error(member, "a computed member name is not supported");
    if (!["identifier", "privateidentifier"].includes(member.get("key").tag)) {
      throw this.error(member, "a member named by a literal is not supported");
    }
    return _Translator.property_name(member.get("key"));
  }

  field(member: _Node, fields: _Statement[]): _Statement[] {
    const name = this.member_name(member);
    const annotation = this.annotation(member);
    const value: _Node | null = member.get("value");
    if (member.get("static")) {
      const written = value === null ? P.constant(null) : this.expression(value);
      if (annotation !== null) {
        return [new _Statement("AnnAssign", { target: P.name(name), annotation, value: written })];
      }
      return [new _Statement("Assign", { targets: [P.name(name)], value: written })];
    }
    if (value !== null) {
      this.methods.push(true);
      const target = P.attribute(P.name("self"), name);
      fields.push(new _Statement("Assign", { targets: [target], value: this.expression(value) }));
      this.methods.pop();
    }
    if (annotation !== null) return [new _Statement("AnnAssign", { target: P.name(name), annotation })];
    return [];
  }

  /** `__init__`: the constructor's body, with the parameter properties and the fields assigned after `super`
   * is called, or first; or, without a constructor, one that passes its arguments to `super`. */
  constructor_(member: _Node | null, fields: _Statement[], derived: boolean): _Statement {
    if (member === null) {
      const prefix: _Statement[] = [];
      if (derived) {
        const init = P.attribute(P.call(P.name("super")), "__init__");
        prefix.push(new _Statement("Expr", { value: P.call(init, P.starred(P.name("args"))) }));
      }
      const arguments_ = _record({ args: [P.arg("self")], vararg: derived ? P.arg("args") : null });
      // without a constructor, the class has fields to assign, so the body is never empty, where Python's has
      // `or [Pass]`
      return new _Statement("FunctionDef", { name: "__init__", args: new P.Helper("arguments", arguments_),
        body: [...prefix, ...fields] });
    }
    const value: _Node = member.get("value");
    const properties: _Statement[] = []; // `constructor(private x)` assigns `self.x = x`
    for (const param of value.items("params") as _Node[]) {
      if (param.tag === "tsparameterproperty") {
        let bound: _Node = param.get("parameter");
        bound = bound.tag === "assignmentpattern" ? bound.get("left") : bound;
        const name = _Translator.python(bound.get("name"));
        properties.push(new _Statement("Assign", { targets: [P.attribute(P.name("self"), name)],
          value: P.name(name) }));
      }
    }
    const made = this.function(value, "__init__", true);
    const statements: _Statement[] = made.properties["body"];
    const index = statements.findIndex((s) => s.init) + 1;
    statements.splice(index, 0, ...properties, ...fields);
    const kept = statements.filter((s) => s.kind !== "Pass");
    made.properties["body"] = kept.length > 0 ? kept : [new _Statement("Pass")];
    return made;
  }

  method(member: _Node): _Statement {
    let name = this.member_name(member);
    const value: _Node = member.get("value");
    if (name === "toString" && !member.get("static") && value.items("params").length === 0) {
      name = "__str__"; // what `String(x)` and templates call, as `str(x)` and f-strings do
    }
    if (member.tag === "tsabstractmethoddefinition") {
      const raise_ = new _Statement("Raise", { exc: P.name("NotImplementedError") });
      return this.function(value, name, !member.get("static"), null, [raise_]);
    }
    const decorators: any[] = [];
    if (member.get("static")) decorators.push(P.name("staticmethod"));
    if (member.get("methodKind") === "get") {
      decorators.push(P.name("property"));
    } else if (member.get("methodKind") === "set") {
      decorators.push(P.attribute(P.name(name), "setter"));
    }
    return this.function(value, name, !member.get("static"), decorators);
  }

  /** An enum of numbers, as an `IntEnum`, or of strings, as a `StrEnum`. */
  enum(node: _Node): _Statement[] {
    if (node.get("declare")) return [];
    const members = (node.get("body").items("members") as _Node[]).filter((m) => m.tag !== "comment");
    const strings = members.some((m) => m.get("initializer") !== null && _string(m.get("initializer")));
    const body: _Statement[] = [];
    let following = 0n;
    for (const member of members) {
      const initializer: _Node | null = member.get("initializer");
      if (member.get("computed") || member.get("id").tag !== "identifier") {
        throw this.error(member, "an enum member must be named by a name");
      }
      const name = _Translator.property_name(member.get("id"));
      let value: any;
      if (initializer === null) {
        if (strings) throw this.error(member, "a member of a string enum needs a value");
        value = P.constant(following);
        following += 1n;
      } else if (initializer.tag === "literal" && (strings || /^[0-9]+$/.test(initializer.get("text")))) {
        value = this.expression(initializer);
        if (!strings) following = BigInt(initializer.get("text")) + 1n;
      } else {
        throw this.error(initializer, "an enum member's value must be a literal");
      }
      body.push(new _Statement("Assign", { targets: [P.name(name)], value }));
    }
    const base = this.imported("enum", strings ? "StrEnum" : "IntEnum");
    return [new _Statement("ClassDef", { name: _Translator.python(node.get("id").get("name")), bases: [base],
      body: body.length > 0 ? body : [new _Statement("Pass")] })];
  }

  type_alias(node: _Node): _Statement[] {
    const value = this.type(node.get("typeAnnotation"));
    if (value === null || node.get("typeParameters") !== null) return [];
    return [new _Statement("TypeAlias", { name: P.name(_Translator.python(node.get("id").get("name"))), value })];
  }

  import_declaration(node: _Node): _Statement[] {
    if (node.get("importKind") === "type") return [];
    const [level, names] = this.module_path(node.get("source"));
    const out: _Statement[] = [];
    const named: P.Helper[] = [];
    const parent = names.slice(0, -1).join(".") || null;
    for (const specifier of node.items("specifiers") as _Node[]) {
      if (specifier.tag === "importnamespacespecifier") {
        const local = _Translator.python(specifier.get("local").get("name"));
        if (level) {
          out.push(new _Statement("ImportFrom", { level: BigInt(level), module: parent,
            names: [_alias(names.at(-1)!, local)] }));
        } else {
          out.push(new _Statement("Import", { names: [_alias(names.join("."), local)] }));
        }
      } else if (specifier.tag === "importspecifier") {
        if (specifier.get("importKind") === "type") continue;
        const imported: _Node = specifier.get("imported");
        if (imported.tag !== "identifier") {
          throw this.error(specifier, "importing a name that is a string is not supported");
        }
        const local = _Translator.python(specifier.get("local").get("name"));
        const name = _Translator.python(imported.get("name"));
        named.push(_alias(name, local === name ? null : local));
      } else {
        throw this.error(specifier, "a default import is not supported");
      }
    }
    if (named.length > 0) {
      out.unshift(new _Statement("ImportFrom", { level: level ? BigInt(level) : null, module: names.join("."),
        names: named }));
    }
    if (node.items("specifiers").length === 0) {
      if (!level) {
        out.push(new _Statement("Import", { names: [_alias(names.join("."))] }));
      } else {
        out.push(new _Statement("ImportFrom", { level: BigInt(level), module: parent, names: [_alias(names.at(-1)!)] }));
      }
    }
    return out;
  }

  /** A module's level (how many packages up, for a relative path) and its dotted name's parts: `./a/b` is
   * `.a.b`. */
  module_path(source: _Node): [number, string[]] {
    const written: string = source.get("text");
    let path = written.slice(1, -1);
    let level = 0;
    if (path.startsWith(".")) {
      level = 1;
      path = path.startsWith("./") ? path.slice(2) : path;
      while (path.startsWith("../")) {
        level += 1;
        path = path.slice(3);
      }
    }
    path = path.replace(/\.(ts|js|mjs|cjs)$/, "");
    const parts = path.split("/").filter((p) => p);
    if (parts.length === 0 || parts.some((p) => !/^[A-Za-z_$][A-Za-z0-9_$-]*$/.test(p))) {
      throw this.error(source, `the module ${written} has no Python name`);
    }
    return [level, parts.map((p) => _Translator.python(p.replaceAll("-", "_").replaceAll("$", "_")))];
  }

  export_named(node: _Node): _Statement[] {
    if (node.get("declaration") !== null) return this.statement(node.get("declaration"));
    if (node.get("source") !== null) throw this.error(node, "a re-export is not supported");
    return []; // Python exports every name a module binds
  }

  export_default(node: _Node): _Statement[] {
    const declaration: _Node = node.get("declaration");
    if (["functiondeclaration", "classdeclaration"].includes(declaration.tag) && declaration.get("id") !== null) {
      return this.statement(declaration);
    }
    throw this.error(node, "a default export of a value is not supported");
  }

  skip(_node: _Node): _Statement[] {
    return []; // type-only
  }

  // Expressions

  expression(node: _Node): any {
    const method = EXPRESSIONS.get(node.tag);
    if (method === undefined) throw this.error(node);
    return method(this, node);
  }

  identifier(node: _Node): any {
    const name: string = node.get("name");
    if (this.is_global(node)) {
      if (name === "undefined") return P.constant(null);
      if (["NaN", "Infinity"].includes(name)) return P.attribute(this.module("math"), name === "NaN" ? "nan" : "inf");
      if (GLOBALS.has(name) || OBJECTS.has(name)) throw this.error(node, `the global ${name} is not supported here`);
    }
    return P.name(_Translator.python(name));
  }

  /** A number's Python spelling: a bigint's, without its `n`, as Python's integers have no bounds. */
  number(node: _Node): string {
    const text: string = node.get("text");
    return text.endsWith("n") ? text.slice(0, -1) : text;
  }

  literal(node: _Node): any {
    const text: string = node.get("text");
    if (["true", "false"].includes(text)) return P.constant(text === "true");
    if (_string(node)) return _constant(_Translator.string(text));
    return _constant(this.number(node));
  }

  constant(node: _Node): any {
    if (node.get("singleton") !== null) return P.constant(null); // `null`
    throw this.error(node, "a regular expression is not supported");
  }

  /** A Python string literal's spelling of a TypeScript one: escapes Python lacks rewritten. */
  static string(text: string): string {
    return text.replace(/\\u\{([0-9a-fA-F]+)\}/g, (_m, hex: string) => "\\U" + hex.padStart(8, "0"));
  }

  template(node: _Node): any {
    const values: any[] = [];
    const expressions: _Node[] = node.items("expressions");
    (node.items("quasis") as _Node[]).forEach((quasi, i) => {
      const text = _Translator.string(quasi.get("raw")).replaceAll("{", "{{").replaceAll("}", "}}")
        .replaceAll("\\`", "`").replaceAll("\"", "\\\"").replaceAll("\n", "\\n");
      if (text) values.push(text);
      if (i < expressions.length) values.push(P.formattedvalue(this.expression(expressions[i]!)));
    });
    return P.joinedstr(values, "f", "\"");
  }

  this(node: _Node): any {
    if (this.methods.length === 0 || !this.methods.at(-1)) throw this.error(node, "this outside a method is not supported");
    return P.name("self");
  }

  array(node: _Node): any {
    const elements: any[] = [];
    for (const element of node.items("elements") as _Node[]) {
      if (element.tag === "elision") throw this.error(element, "a hole in an array is not supported");
      elements.push(element.tag === "spreadelement" ? P.starred(this.expression(element.get("argument")))
        : this.expression(element));
    }
    return P.list_(...elements);
  }

  object(node: _Node): any {
    const keywords: P.Helper[] = [];
    for (const item of node.items("properties") as _Node[]) {
      const spread = item.tag === "spreadelement";
      if (spread || item.get("method") || item.get("propertyKind") !== "init" || item.get("computed")) {
        throw this.error(item, `${spread ? "a spread" : "this property"} in an object literal is not supported`);
      }
      const key: _Node = item.get("key");
      const name: string | null = key.tag === "identifier" ? key.get("name") : _string(key) ? key.get("text").slice(1, -1)
        : null;
      if (name === null || !P.isIdentifier(name)) throw this.error(item, "a key that is not a name is not supported");
      keywords.push(P.keyword(KEYWORDS.has(name) ? name + "_" : name, this.expression(item.get("value"))));
    }
    return P.call(this.imported("types", "SimpleNamespace"), ...keywords);
  }

  unary(node: _Node): any {
    const operator: string = node.get("operator");
    if (["typeof", "void", "delete"].includes(operator)) throw this.error(node, `the operator ${operator} is not supported`);
    return P.unaryop(operator === "!" ? "not" : operator, this.expression(node.get("argument")));
  }

  binary(node: _Node): any {
    const operator: string = node.get("operator");
    if (node.get("left").tag === "privateidentifier") throw this.error(node, "#name in is not supported");
    let left = this.expression(node.get("left")), right = this.expression(node.get("right"));
    if (["&&", "||"].includes(operator)) return P.boolop(operator === "&&" ? "and" : "or", left, right);
    if (operator === "??") { // `a ?? b`: `a` is evaluated once, kept in a name unless it is one or a constant
      let value = left;
      if (!this.simple(node.get("left"))) {
        value = P.name(this.fresh("value"));
        left = P.namedexpr(value, left);
      }
      return P.ifexp(P.compare("is not", left, P.constant(null)), value, right);
    }
    if (operator === "instanceof") return P.call(P.name("isinstance"), left, right);
    if (COMPARISONS.has(operator)) {
      let op = COMPARISONS.get(operator)!;
      if (this.none(node.get("right")) && ["==", "!="].includes(op)) {
        op = op === "==" ? "is" : "is not"; // `x === null`
      }
      return P.compare(op, left, right);
    }
    if (!BINARY.has(operator)) throw this.error(node, `the operator ${operator} is not supported`);
    if (operator === "+" && _Translator.textual(node.get("left")) !== _Translator.textual(node.get("right"))) {
      // `"n" + 1` makes a string of the number
      [left, right] = _Translator.textual(node.get("left")) ? [left, P.call(P.name("str"), right)]
        : [P.call(P.name("str"), left), right];
    }
    return P.binop(operator, left, right);
  }

  conditional(node: _Node): any {
    return P.ifexp(this.expression(node.get("test")), this.expression(node.get("consequent")),
      this.expression(node.get("alternate")));
  }

  assignment_expression(node: _Node): any {
    if (node.get("operator") === "=" && node.get("left").tag === "identifier" && !this.lambdas) { // a lambda's own
      return P.namedexpr(_Translator.python(node.get("left").get("name")), this.expression(node.get("right")));
    }
    throw this.error(node, "an assignment within an expression is not supported");
  }

  /** The function a member that is no global's translates to a call of (`len` for `length` and `size`, `str` for
   * a caught exception's `message`), where it does; None for an attribute. */
  mapped_member(node: _Node): string | null {
    const name = _Translator.property_name(node.get("property"));
    const target: _Node = node.get("object");
    if (target.tag === "identifier" && this.is_global(target) && OBJECTS.has(target.get("name"))) return null;
    if (["length", "size"].includes(name) && !this.members.has(name)) return "len";
    if (name === "message" && target.tag === "identifier" && this.caught(target)) return "str"; // an exception's message
    return null;
  }

  member(node: _Node): any {
    const target: _Node = node.get("object");
    if (node.get("computed")) return P.subscript(this.expression(target), this.expression(node.get("property")));
    const name = _Translator.property_name(node.get("property"));
    if (target.tag === "identifier" && this.is_global(target) && OBJECTS.has(target.get("name"))) {
      const mapped = OBJECTS.get(target.get("name"))!.get(name);
      if (typeof mapped !== "string") { // a function, which only a call maps
        throw this.error(node, `${target.get("name")}.${name} is not supported`);
      }
      return this.global_value(mapped);
    }
    const function_ = this.mapped_member(node);
    if (function_ !== null) return P.call(P.name(function_), this.expression(target));
    return P.attribute(this.expression(target), name);
  }

  /** A property's Python name: `#x` is `_x`, and a keyword takes a `_`. */
  static property_name(key: _Node): string {
    if (key.tag === "privateidentifier") return "_" + key.get("name");
    return KEYWORDS.has(key.get("name")) ? key.get("name") + "_" : key.get("name");
  }

  /** `module.name` (or a builtin) for a global's member, its module imported. */
  global_value(path: string): any {
    const dot = path.lastIndexOf(".");
    const module = dot < 0 ? "" : path.slice(0, dot), name = path.slice(dot + 1);
    return module ? P.attribute(this.module(module), name) : P.name(name);
  }

  caught(identifier: _Node): boolean {
    const found = D.referents(this.definitions, identifier.at);
    return found.length > 0 && this.catches.some((entity) => found[0] === entity);
  }

  call(node: _Node): any {
    const callee: _Node = node.get("callee");
    if (callee.tag === "super") {
      const init = P.attribute(P.call(P.name("super")), "__init__");
      return P.call(init, ...this.arguments(node));
    }
    if (callee.tag === "memberexpression" && callee.get("object").tag === "super") {
      const method = P.attribute(P.call(P.name("super")), _Translator.property_name(callee.get("property")));
      return P.call(method, ...this.arguments(node));
    }
    if (callee.tag === "identifier" && this.is_global(callee) && GLOBALS.has(callee.get("name"))) {
      return GLOBALS.get(callee.get("name"))!(this, node);
    }
    if (callee.tag === "memberexpression" && !callee.get("computed")) {
      const target: _Node = callee.get("object"), name: string = callee.get("property").get("name");
      if (target.tag === "identifier" && this.is_global(target) && OBJECTS.has(target.get("name"))) {
        const mapped = OBJECTS.get(target.get("name"))!.get(name);
        if (typeof mapped !== "function") throw this.error(node, `${target.get("name")}.${name}() is not supported`);
        return mapped(this, node);
      }
      if (callee.get("property").tag === "identifier" && METHODS.has(name) && !this.members.has(name)) {
        return METHODS.get(name)!(this, this.expression(target), node);
      }
    }
    return P.call(this.expression(callee), ...this.arguments(node));
  }

  arguments(node: _Node): any[] {
    return (node.items("arguments") as _Node[]).map((a) => a.tag === "spreadelement"
      ? P.starred(this.expression(a.get("argument"))) : this.expression(a));
  }

  /** The arguments of a call that a mapping translates, which must be as many as one of `counts`. */
  arguments_of(node: _Node, ...counts: number[]): any[] {
    const given: _Node[] = node.items("arguments");
    if (!counts.includes(given.length) || given.some((a) => a.tag === "spreadelement")) {
      throw this.error(node, "this call's arguments are not supported");
    }
    return this.arguments(node);
  }

  new(node: _Node): any {
    const callee: _Node = node.get("callee");
    if (callee.tag === "identifier" && this.is_global(callee)) {
      const mapped = new Map([["Error", "Exception"], ["TypeError", "TypeError"], ["RangeError", "ValueError"],
        ["Set", "set"], ["Map", "dict"]]).get(callee.get("name"));
      if (mapped === undefined) throw this.error(node, `new ${callee.get("name")} is not supported`);
      return P.call(P.name(mapped), ...this.arguments(node));
    }
    return P.call(this.expression(callee), ...this.arguments(node));
  }

  /** An arrow function or a function expression used as a value: a lambda where its body is an expression,
   * and a function declared before the statement otherwise. */
  function_value(node: _Node): any {
    if (node.tag === "arrowfunctionexpression" && node.get("block") === null && !node.get("isAsync")) {
      const names: string[] = [];
      for (const param of node.items("params") as _Node[]) {
        if (param.tag !== "identifier") throw this.error(param, "a lambda's parameters must be names");
        names.push(_Translator.python(param.get("name")));
      }
      this.lambdas += 1;
      this.methods.push(this.methods.length > 0 && this.methods.at(-1)!);
      const body = this.expression(node.get("body"));
      this.methods.pop();
      this.lambdas -= 1;
      return P.lambda_(body, names);
    }
    if (this.lambdas) throw this.error(node, "a function with a body within a lambda is not supported");
    const name = node.get("id") !== null ? _Translator.python(node.get("id").get("name")) : this.fresh("function");
    this.pending.push(this.function(node, name));
    return P.name(name);
  }

  await_(node: _Node): any {
    return P.await_(this.expression(node.get("argument")));
  }

  yield_(node: _Node): any {
    const argument: _Node | null = node.get("argument");
    const value = argument === null ? null : this.expression(argument);
    return node.get("delegate") ? P.yieldfrom(value) : P.yield_(value);
  }

  /** The parameter and body of the callback `node` passes, if it is an arrow function of one name with an
   * expression for its body. */
  callback(node: _Node): [string, any] | null {
    const arguments_: _Node[] = node.items("arguments");
    if (arguments_.length !== 1) return null;
    const f = arguments_[0]!;
    if (f.tag === "arrowfunctionexpression" && f.items("params").length === 1 && (
      f.get("params")[0].tag === "identifier") && f.get("block") === null) {
      this.lambdas += 1;
      const body = this.expression(f.get("body"));
      this.lambdas -= 1;
      return [_Translator.python(f.get("params")[0].get("name")), body];
    }
    return null;
  }

  /** `items.forEach(x => ...)` as a statement: a `for` loop. */
  for_each(node: _Node): _Statement[] | null {
    const callee: _Node = node.get("callee");
    if (!(callee.tag === "memberexpression" && !callee.get("computed") && (
      callee.get("property").tag === "identifier") && callee.get("property").get("name") === "forEach" && (
      !this.members.has("forEach")) && node.items("arguments").length === 1)) {
      return null;
    }
    const f: _Node = node.get("arguments")[0];
    if (!(f.tag === "arrowfunctionexpression" && f.items("params").length === 1 && (
      f.get("params")[0].tag === "identifier"))) {
      throw this.error(f, "forEach takes an arrow function of one parameter here");
    }
    const block: _Node | null = f.get("block");
    const body = block !== null ? this.block(block) : [new _Statement("Expr", { value: this.expression(f.get("body")) })];
    return [new _Statement("For", { target: P.name(_Translator.python(f.get("params")[0].get("name"))),
      iter: this.expression(callee.get("object")), body })];
  }

  /** `map.set(k, v)` as a statement: an assignment to `map[k]`. */
  set_call(node: _Node): _Statement[] | null {
    const callee: _Node = node.get("callee");
    if (callee.tag === "memberexpression" && !callee.get("computed") && callee.get("property").tag === "identifier"
      && callee.get("property").get("name") === "set" && !this.members.has("set") && (
      node.items("arguments").length === 2)) {
      const [key, value] = this.arguments(node);
      return [new _Statement("Assign", { targets: [P.subscript(this.expression(callee.get("object")), key)], value })];
    }
    return null;
  }

  stripped(node: _Node): any {
    return this.expression(node.get("expression")); // parentheses, or a type assertion, which Python does not check
  }

  // Types

  /** A type as an annotation; None where Python has no counterpart, which leaves the annotation out. */
  type(node: _Node): any {
    if (TYPE_KEYWORDS.has(node.tag)) {
      const name = TYPE_KEYWORDS.get(node.tag)!;
      return name === null ? P.constant(null) : P.name(name);
    }
    if (node.tag === "tsanykeyword") return this.imported("typing", "Any");
    if (node.tag === "tsarraytype") {
      const element = this.type(node.get("elementType"));
      return element === null ? null : P.subscript(P.name("list"), element);
    }
    if (node.tag === "tstypeoperator" && node.get("operator") === "readonly" && node.get("typeAnnotation") !== null) {
      return this.type(node.get("typeAnnotation"));
    }
    if (node.tag === "tstupletype") {
      const elements = (node.items("elementTypes") as _Node[]).map((t) => this.type(t));
      if (elements.includes(null) || elements.length === 0) return null;
      return P.subscript(P.name("tuple"), P.tuple_(...elements));
    }
    if (node.tag === "tsuniontype") {
      const types = (node.items("types") as _Node[]).map((t) => this.type(t));
      if (types.includes(null)) return null;
      let union = types[0];
      for (const t of types.slice(1)) union = P.binop("|", union, t);
      return union;
    }
    if (node.tag === "tsparenthesizedtype") return this.type(node.get("typeAnnotation"));
    if (node.tag === "tsliteraltype" && node.get("literal").tag === "literal") {
      return P.subscript(this.imported("typing", "Literal"), this.literal(node.get("literal")));
    }
    if (node.tag === "tstypereference" && node.get("typeName").tag === "identifier") {
      const name: string = node.get("typeName").get("name");
      const arguments_: _Node | null = node.get("typeArguments");
      const args = arguments_ === null ? [] : (arguments_.items("params") as _Node[]).map((t) => this.type(t));
      if (args.includes(null)) return null;
      const generic = new Map([["Array", "list"], ["ReadonlyArray", "list"], ["Set", "set"], ["Map", "dict"],
        ["Record", "dict"]]).get(name);
      if (generic !== undefined && args.length > 0) {
        return P.subscript(P.name(generic), args.length === 1 ? args[0] : P.tuple_(...args));
      }
      if (["Promise", "Array", "Set", "Map", "Record", "Partial", "Readonly"].includes(name)) return null;
      if (args.length > 0) {
        return P.subscript(P.name(_Translator.python(name)), args.length === 1 ? args[0] : P.tuple_(...args));
      }
      return P.name(_Translator.python(name));
    }
    return null;
  }
}

/** Each statement's translation, by its kind's tag. */
const STATEMENTS: ReadonlyMap<string, StatementMethod> = new Map<string, StatementMethod>([
  ["comment", (self, node) => self.comment(node)],
  ["expressionstatement", (self, node) => self.expression_statement(node)],
  ["variabledeclaration", (self, node) => self.variables(node)],
  ["ifstatement", (self, node) => self.if_statement(node)], ["whilestatement", (self, node) => self.while_statement(node)],
  ["dowhilestatement", (self, node) => self.do_while(node)], ["forstatement", (self, node) => self.for_statement(node)],
  ["forofstatement", (self, node) => self.for_of(node)], ["forinstatement", (self, node) => self.for_of(node)],
  ["switchstatement", (self, node) => self.switch(node)], ["breakstatement", (self, node) => self.jump(node)],
  ["continuestatement", (self, node) => self.jump(node)],
  ["returnstatement", (self, node) => self.return_statement(node)],
  ["throwstatement", (self, node) => self.throw(node)], ["trystatement", (self, node) => self.try_statement(node)],
  ["blockstatement", (self, node) => self.statements(node.items("body"))],
  ["emptystatement", () => []],
  ["functiondeclaration", (self, node) => self.function_declaration(node)],
  ["tsdeclarefunction", (self, node) => self.function_declaration(node)],
  ["classdeclaration", (self, node) => self.class_declaration(node)], ["tsenumdeclaration", (self, node) => self.enum(node)],
  ["tstypealiasdeclaration", (self, node) => self.type_alias(node)],
  ["tsinterfacedeclaration", (self, node) => self.skip(node)],
  ["importdeclaration", (self, node) => self.import_declaration(node)],
  ["exportnameddeclaration", (self, node) => self.export_named(node)],
  ["exportdefaultdeclaration", (self, node) => self.export_default(node)],
]);

/** Each expression's translation, by its kind's tag. */
const EXPRESSIONS: ReadonlyMap<string, ExpressionMethod> = new Map<string, ExpressionMethod>([
  ["identifier", (self, node) => self.identifier(node)], ["literal", (self, node) => self.literal(node)],
  ["constant", (self, node) => self.constant(node)], ["templateliteral", (self, node) => self.template(node)],
  ["thisexpression", (self, node) => self.this(node)], ["arrayexpression", (self, node) => self.array(node)],
  ["objectexpression", (self, node) => self.object(node)], ["unaryexpression", (self, node) => self.unary(node)],
  ["binaryexpression", (self, node) => self.binary(node)], ["logicalexpression", (self, node) => self.binary(node)],
  ["conditionalexpression", (self, node) => self.conditional(node)],
  ["assignmentexpression", (self, node) => self.assignment_expression(node)],
  ["memberexpression", (self, node) => self.member(node)], ["callexpression", (self, node) => self.call(node)],
  ["newexpression", (self, node) => self.new(node)],
  ["arrowfunctionexpression", (self, node) => self.function_value(node)],
  ["functionexpression", (self, node) => self.function_value(node)],
  ["awaitexpression", (self, node) => self.await_(node)], ["yieldexpression", (self, node) => self.yield_(node)],
  ["parenthesizedexpression", (self, node) => self.stripped(node)],
  ["tsasexpression", (self, node) => self.stripped(node)], ["tssatisfiesexpression", (self, node) => self.stripped(node)],
  ["tsnonnullexpression", (self, node) => self.stripped(node)], ["tstypeassertion", (self, node) => self.stripped(node)],
]);

/** TypeScript's type keywords, by the name of the Python type, None for `None`. */
const TYPE_KEYWORDS: ReadonlyMap<string, string | null> = new Map([["tsnumberkeyword", "float"],
  ["tsstringkeyword", "str"], ["tsbooleankeyword", "bool"], ["tsbigintkeyword", "int"], ["tsobjectkeyword", "object"],
  ["tsunknownkeyword", "object"], ["tsvoidkeyword", null], ["tsundefinedkeyword", null], ["tsnullkeyword", null]]);

type Mapping = (self: _Translator, node: _Node) => any;
type MethodMapping = (self: _Translator, target: any, node: _Node) => any;

function _console(stream: string | null): Mapping {
  return (self, node) => {
    const keywords = stream === null ? [] : [P.keyword("file", P.attribute(self.module("sys"), stream))];
    return P.call(P.name("print"), ...self.arguments(node), ...keywords);
  };
}

/** A global function that is a Python function of the same arguments. */
function _function(path: string): Mapping {
  return (self, node) => P.call(self.global_value(path), ...self.arguments(node));
}

/** `JSON.stringify(x)`, which writes no spaces, as `json.dumps` does with these separators. */
function _stringify(self: _Translator, node: _Node): any {
  const separators = P.tuple_(P.constant(","), P.constant(":"));
  return P.call(P.attribute(self.module("json"), "dumps"), ...self.arguments(node), P.keyword("separators", separators));
}

function _power(self: _Translator, node: _Node): any {
  const [base, exponent] = self.arguments_of(node, 2);
  return P.binop("**", base, exponent);
}

/** `Object.keys(o)` and the like, of an object, which is a `SimpleNamespace`. */
function _object_view(view: string): Mapping {
  return (self, node) => {
    const [value] = self.arguments_of(node, 1);
    const names = P.call(P.name("vars"), value);
    const listed = view === "keys" ? names : P.call(P.attribute(names, view));
    return P.call(P.name("list"), listed);
  };
}

function _is_array(self: _Translator, node: _Node): any {
  const [value] = self.arguments_of(node, 1);
  return P.call(P.name("isinstance"), value, P.name("list"));
}

/** Global functions, by name, and the members of global objects, by object and name: a Python path for a value, or a
 * function that translates a call. */
const GLOBALS: ReadonlyMap<string, Mapping> = new Map([
  ["String", _function("str")], ["Number", _function("float")], ["Boolean", _function("bool")],
  ["parseInt", _function("int")], ["parseFloat", _function("float")],
]);
const OBJECTS: ReadonlyMap<string, ReadonlyMap<string, string | Mapping>> = new Map<string, ReadonlyMap<string, string | Mapping>>([
  ["console", new Map([["log", _console(null)], ["error", _console("stderr")], ["warn", _console("stderr")]])],
  ["Math", new Map<string, string | Mapping>([["floor", _function("math.floor")], ["ceil", _function("math.ceil")],
    ["sqrt", _function("math.sqrt")], ["trunc", _function("math.trunc")], ["abs", _function("abs")],
    ["max", _function("max")], ["min", _function("min")], ["random", _function("random.random")], ["pow", _power],
    ["log", _function("math.log")], ["exp", _function("math.exp")], ["PI", "math.pi"], ["E", "math.e"]])],
  ["JSON", new Map([["stringify", _stringify], ["parse", _function("json.loads")]])],
  ["Object", new Map([["keys", _object_view("keys")], ["values", _object_view("values")],
    ["entries", _object_view("items")]])],
  ["Array", new Map([["isArray", _is_array]])],
]);

/** A method that is Python's method of another name. */
function _rename(name: string): MethodMapping {
  return (self, target, node) => P.call(P.attribute(target, name), ...self.arguments(node));
}

function _push(self: _Translator, target: any, node: _Node): any {
  const given: _Node[] = node.items("arguments");
  const args = self.arguments(node);
  if (given.length === 1 && given[0]!.tag !== "spreadelement") return P.call(P.attribute(target, "append"), args[0]);
  return P.call(P.attribute(target, "extend"), P.list_(...args));
}

/** `includes` and `has`: `in`. */
function _includes(self: _Translator, target: any, node: _Node): any {
  const [value] = self.arguments_of(node, 1);
  return P.compare("in", value, target);
}

function _join(self: _Translator, target: any, node: _Node): any {
  const args = self.arguments_of(node, 0, 1);
  const separator = args.length > 0 ? args[0] : P.constant(",");
  const strings = P.call(P.name("map"), P.name("str"), target);
  return P.call(P.attribute(separator, "join"), strings);
}

function _slice(self: _Translator, target: any, node: _Node): any {
  const args = self.arguments_of(node, 0, 1, 2);
  const bounds = P.slice_(args.length > 0 ? args[0] : null, args.length > 1 ? args[1] : null);
  return P.subscript(target, bounds);
}

/** `map` and `filter` of a callback: a list comprehension where the callback is a lambda of one name, and
 * Python's `map` or `filter` otherwise. */
function _comprehension(kind: string): MethodMapping {
  return (self, target, node) => {
    const found = self.callback(node);
    if (found !== null) {
      const [name, body] = found;
      if (kind === "map") return P.listcomp(body, P.comprehension(name, target));
      return P.listcomp(P.name(name), P.comprehension(name, target, [body]));
    }
    const [f] = self.arguments_of(node, 1);
    return P.call(P.name("list"), P.call(P.name(kind), f, target));
  };
}

function _reduce(self: _Translator, target: any, node: _Node): any {
  const args = self.arguments_of(node, 1, 2);
  return P.call(P.attribute(self.module("functools"), "reduce"), args[0], target, ...args.slice(1));
}

function _to_string(self: _Translator, target: any, node: _Node): any {
  self.arguments_of(node, 0);
  return P.call(P.name("str"), target);
}

/** Methods of arrays, strings, maps and sets, by name. */
const METHODS: ReadonlyMap<string, MethodMapping> = new Map([
  ["push", _push], ["includes", _includes], ["join", _join], ["slice", _slice], ["map", _comprehension("map")],
  ["filter", _comprehension("filter")], ["reduce", _reduce], ["toString", _to_string], ["has", _includes],
  ["toUpperCase", _rename("upper")], ["toLowerCase", _rename("lower")], ["trim", _rename("strip")],
  ["startsWith", _rename("startswith")], ["endsWith", _rename("endswith")], ["entries", _rename("items")],
]);

// --- The transaction ---

/** The callback of the transaction that writes, as the module at `target`, the Python module that does what the
 * TypeScript program the workspace holds at `path` does (`transpile_file`), read within a transaction of its own, so
 * called with none open on `store`; LookupError where the workspace holds no file at `path`. */
export function transpile(store: any, path: string, target: string): (txn: any) => any {
  return store.transaction((_txn: any = null) =>
    transpile_file(store, store.singleton(WORKSPACE).files({ path }), target));
}

/** The callback of the transaction that writes, as the module at `target`, the Python module that does what
 * `program` does: its visitor, a `Programs.TypeScript5.Program` of `store`, read within the caller's transaction.
 * Raises `TranspileError` at the first syntax node it cannot translate. What it gives holds no visitor. */
export function transpile_file(store: any, program: any, target: string): (txn: any) => any {
  const body = new _Translator(store, program).program().map(_value);

  return (txn: any): any => {
    const symbols = { ws: store.registered("Programs.Framework.Workspace"),
      module: store.registered("Programs.Python3.Module") };
    return txn.uid(target).mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
      .symbols(symbols)
      .spec([
        (_: any) => _.ws.files({ [target]: (e: any) => e.file(_.module) }),
        (_: any) => _.module.body(body),
      ])]))]);
  };
}
