/**
 * Print: a TypeScript 5 program, as the store holds it, printed as TypeScript source text in one fixed layout.
 *
 * A program is a `Programs.TypeScript5.Program` that `Programs.Framework.TheWorkspace` owns by its path; it holds its
 * tree as one value, its `body`, each statement holding the statements of its blocks, its clauses, its class members
 * and its parts as its properties, printed in their order (`Statements`). Where a term holds statements, a function's
 * or an arrow's `block` or a class expression's `classBody`, they print within the term, at the level of the statement
 * that holds it, nested to any depth. The printer reads the tree and writes nothing:
 *
 * - `print_module(store, path)`: the text of the program at `path`, read within a transaction of its own, so called
 *   with none open on `store`; LookupError where the workspace holds no file at `path`.
 * - `print_file(program)`: the text of a program, given its visitor, within the transaction that made it.
 * - `print_statement(statement)`: the lines of one statement, clause or class member, its blocks' among them, joined by
 *   newlines without a final one, given its record (`Terms.kind_of`'s, of the union that holds it), within the
 *   transaction that read it.
 *
 * The layout is the 0.3 printer's (`TypeScript/_Printer.py`): four spaces a level, braces on the line that opens them,
 * an empty block `{}`, one statement or member a line, and a semicolon after every statement that takes one;
 * `} else {`, `} catch (e) {`, `} finally {` and `} while (a);` on the line that closes the block before them, and
 * `else if` for an `else` that is one `if`; a statement that is no block, the body of an `if`, a loop or a `with`, on
 * the next line one level in; decorators each on a line of their own before what they decorate, `export` after them; an
 * enum's members one a line, each with its comma; a comment `//` or `/* *\/` as written (`Comment.block`), a trailing
 * one (`trailing`) at the end of the line of what it follows, the first of a block on the line that opens it.
 *
 * A statement's expressions are mbse-expressions' TypeScript family's terms, written by its printer
 * (`TypeScript5.Text.Printer`), which this module's `Printer` extends with the statements: parenthesized only where
 * precedence requires, as 0.3 did, and also where an expression statement would start with `{`, `function`, `class` or
 * `let [`, a default export with `function` or `class`, and where a `for`'s initializer holds `in` outside parentheses,
 * which would read as a `for ... in`. `Text.Printer` writes a function's, an arrow's, a class expression's or an object
 * method's statements through `statements`, which this printer overrides to write the block or the class body the
 * term's `block` or `classBody` holds: its statements one level in from the statement that holds the term, its closing
 * brace at that statement's level (`level`, which `Text.Printer` also writes an object type with comments at, its
 * members on their lines; without comments, on one line).
 *
 * Decided by the agent where the port left it open, each *(agent)*:
 *
 * - **A transaction the caller's or its own**, as for Python 3 (`Python3.Print`): `print_file` and `print_statement`
 *   read the visitors they are given, within the caller's transaction; `print_module`, given the store and a path,
 *   reads within one of its own, so it is called with none open, as transactions do not nest.
 * - **Statements within a term** are read from the term's own record: `Text.Printer` reads a term as its `Terms.Node`,
 *   which keeps no record, so this printer keeps the record of each function, arrow and class expression it reads, and
 *   writes its block from it.
 * - **A clause or a member prints alone** (`print_statement`): a `catch` clause as `catch (e) { ... }`, a `switch`'s
 *   case as `case a:` and its statements one level in, a static block as `static { ... }`, a class member as in its
 *   class.
 * - **Every kind prints** (`KINDS`): each of `Statements.KINDS`, its statements, clauses and class members; the
 *   language's `Error`; and the members of a class body or an interface that are `TypeScript Types`' (an index
 *   signature, a property, method, call or construct signature). A statement of a kind not listed is refused,
 *   TypeError, rather than printed wrong.
 * - **Invalid syntax prints as written**, as for Python 3: an `Error` where a statement, a clause or a member stands,
 *   its text, its first line at its level and the others as the source indented them, and nothing for the statements
 *   recovered within it, which its text holds already; an `Error` with no text, nothing. Where a part stands (a
 *   `for`'s initializer or left side, a default export's declaration, an import's specifier, a module's name or
 *   reference, an enum's member), its text in the part's place; a `catch` clause's on the line that closes the `try`'s
 *   block, as a clause's would be. An `error` or a `missing` term, as `Text.Printer` writes it.
 * - **No validation**: the 0.3 printer validated a tree and checked it against a standard before printing; this one
 *   prints what the store holds, validation being a check of its own, not yet ported.
 * - **Within an expression, `Text.Printer`'s choices stand**: a literal in its spelling, else its value's default one
 *   (a string in double quotes); an arrow's lone type parameter without a constraint `<T,>` in every file, where 0.3
 *   wrote it so only for JSX.
 */

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Text } from "@mbse/expressions/TypeScript/TypeScript5";
import { Text as Types } from "@mbse/expressions/TypeScript/Types";
import { Repr } from "@mbse/schemas/Framework";

import { WORKSPACE } from "../Framework/Model.js";
import { LANGUAGE } from "./Statements.js";

const { ASSIGN, SEQUENCE } = Text;
// TEMPORARY-GAP: mbse-expressions' TypeScript5 Text does not export MEMBER and UNARY, which Python's Text does; a
// stand-in with Text's values until it does
const MEMBER = 18, UNARY = 15; // TEMPORARY-GAP

const _INDENT = "    ";
/** The terms whose statements this printer writes: a function's and an arrow's `block`, a class's `classBody`. */
const _HOLDERS: readonly string[] = ["functionexpression", "arrowfunctionexpression", "classexpression"];

/** `TypeScript Types`' members of a class body (an index signature) or an interface (each), each written with its
 * `;`. */
const _SIGNATURES: readonly string[] = ["TSIndexSignature", "TSPropertySignature", "TSMethodSignature",
  "TSCallSignatureDeclaration", "TSConstructSignatureDeclaration"];


// --- Reading ---

/** What a property holds, as `Objects.held` reads it (a scalar, a value object's or a union's visitor, or a
 * container `Listed`); null where it is not set. */
function _held(prop: any): any {
  const found: any[] = [];
  prop.as_value((a: any) => {
    found.push(Objects.held(a));
    return a;
  });
  return found[0]; // `as_value` calls back for a property set or not, Objects.held giving null for one not set
}

/** A container property's elements, in its order, as `Objects.held` reads it; none where it is not set. */
function _many(prop: any): any[] {
  const held = _held(prop);
  return held === null ? [] : [...(held as Objects.Listed).values];
}

/** A statement's, a clause's, a member's or a part's kind: its schema's name, without its language's
 * (`IfStatement`). */
function _kind(node: any): string {
  const name: string = node.as_schema().name;
  return name.slice(name.lastIndexOf(".") + 1);
}

/** The branch a union property holds, its tag and its record (or term), as `Terms.kind_of` reads it; null where it
 * is not set. */
function _branch(prop: any): [string, any] | null {
  const held = _held(prop);
  return held === null ? null : Terms.kindOf(held);
}

/** The record of the statement a property of the union `Statement` holds (an `if`'s `consequent`); null where it
 * holds none. */
function _one(prop: any): any {
  const branch = _branch(prop);
  return branch === null ? null : branch[1];
}

/** The statements, clauses, members or errors a node's container holds (a program's or a block's `body`, a
 * `switch`'s `cases`, a class body's `body`), in order, each the record of its kind, as its union tags it. */
function _statements(node: any, name: string): any[] {
  return _many(node[name]).map((element) => Terms.kindOf(element)[1]);
}

/** The statements of a block (a `BlockStatement`, a `ClassBody`, a `TSModuleBlock`), or none where there is none. */
function _body(block: any): any[] {
  return block === null ? [] : _statements(block, "body");
}

function _comment(node: any): boolean {
  return _kind(node) === "Comment";
}

function _trailing(node: any): boolean {
  return _comment(node) && Boolean(node.trailing.get());
}

/** Invalid syntax where a part stands: its text as written, or nothing. */
function _error_text(node: any): string {
  return node.text.get() || ""; // Python's `or ""`: null and "" alike are nothing
}

/** `lines`, the first of `tail` on the last of them (`} else {`), and the rest of `tail` after them. */
function _joined(lines: string[], tail: string[]): string[] {
  if (tail.length > 0) lines[lines.length - 1] += " " + tail[0]!.trimStart();
  return [...lines, ...tail.slice(1)];
}

type Compound = (p: Printer, node: any, level: number) => string[];
type Simple = (p: Printer, node: any) => string;

/** Writes statements, clauses and class members as their lines, and their terms as `Text.Printer` writes them, but
 * for a function's, an arrow's, a class expression's and an object method's statements, which it writes as their
 * blocks' lines, at the level of the statement being printed (`level`). */
export class Printer extends Text.Printer {
  /** Each function, arrow and class term read, and its record. */
  readonly records = new Map<Terms.Node, any>();

  /** A term's `Node` (`Text.Printer.node`); the record of a function, an arrow or a class kept, whose block or class
   * body it writes. */
  override node(value: any): Terms.Node {
    const node = super.node(value);
    if (node !== value && _HOLDERS.includes(node.kind)) this.records.set(node, Terms.kindOf(value)[1]);
    return node;
  }

  /** A part's `Node`, a value object a statement holds that `Text.Printer` writes (an `Identifier`, a `Literal`, a
   * `TSTypeParameterDeclaration`), its kind its schema's name in lower case. */
  part(value: any): Terms.Node {
    return Terms.node(_kind(value).toLowerCase(), value);
  }

  /** A part, written: an identifier, a literal, a type parameters' declaration or instantiation. */
  written(value: any): string {
    return this.text(this.part(value));
  }

  /** The part a property holds, written. */
  name(prop: any): string {
    return this.written(_held(prop));
  }

  /** `before` and what a property holds, written by `write`, or nothing where it holds nothing. */
  optional(prop: any, before: string, write: (held: any) => string): string {
    const held = _held(prop);
    return held === null ? "" : before + write(held);
  }

  /** A `TSTypeAnnotation` a property holds, `: T`, or nothing. */
  annotation_of(prop: any): string {
    return this.optional(prop, ": ", (held) => this.t(this.part(held).subterms.get("typeAnnotation"), Types.FUNCTION));
  }

  type_parameters(node: any): string {
    return this.optional(node.typeParameters, "", (held) => this.written(held));
  }

  // Blocks

  /** The lines of a list of statements or members, a trailing comment on the line before it. */
  block(statements: any[], level: number): string[] {
    const lines: string[] = [];
    for (const statement of statements) {
      if (_trailing(statement) && lines.length > 0) {
        lines[lines.length - 1] += " " + this.comment(statement);
        continue;
      }
      lines.push(...this.lines(statement, level));
    }
    return lines;
  }

  /** `head {`, the body one level in, and `}`; a trailing comment first in the body goes on the head's line. */
  braced(head: string, body: any[], level: number): string[] {
    const lines = [`${_INDENT.repeat(level)}${head}${head ? " " : ""}{`];
    if (body.length > 0 && _trailing(body[0])) {
      lines[0] += " " + this.comment(body[0]);
      body = body.slice(1);
    }
    if (body.length === 0 && lines[0]!.endsWith("{")) return [lines[0] + "}"];
    return [...lines, ...this.block(body, level + 1), `${_INDENT.repeat(level)}}`];
  }

  /** A block within a term: its lines joined, its body one level in from the statement's. */
  inline(body: any[]): string {
    return this.braced("", body, this.level).join("\n").trimStart();
  }

  comment(node: any): string {
    return node.block.get() ? `/*${node.text.get()}*/` : `//${node.text.get()}`;
  }

  lines(node: any, level: number): string[] {
    const outer = this.level;
    this.level = level;
    const kind = _kind(node);
    const compound = Printer.STATEMENTS.get(kind);
    let lines: string[];
    if (compound !== undefined) lines = compound(this, node, level);
    else {
      const simple = Printer.SIMPLE.get(kind);
      if (simple === undefined) {
        throw new TypeError(`no printer for the statement kind ${Repr.repr(node.as_schema().name)}`);
      }
      lines = [_INDENT.repeat(level) + simple(this, node)];
    }
    this.level = outer;
    return lines;
  }

  /** `head` and a statement it governs: a block on the same line, another statement on the next. */
  body(head: string, body: any, level: number): string[] {
    if (_kind(body) === "BlockStatement") return this.braced(head, _body(body), level);
    return [_INDENT.repeat(level) + head, ...this.lines(body, level + 1)];
  }

  /** Invalid syntax where a statement, a clause or a member stands, `Programs.TypeScript5.Error`: its text as
   * written, its first line at `level` and the others as the source indented them; nothing where it has none. Its
   * `body`, recovered within it, are within its text, and are not printed again. */
  error(node: any, level: number): string[] {
    const text = _error_text(node);
    return text ? text.split("\n").map((line, i) => i === 0 ? _INDENT.repeat(level) + line : line) : [];
  }

  // Terms within statements: a block or a class body, which `Text.Printer` writes through `statements`

  /** The statements or members a function's, an arrow's or a class's `block` or `classBody` holds. */
  held_block(node: Terms.Node, name: string): any[] {
    const branch = _branch(this.records.get(node)[name]);
    return branch === null ? [] : _body(branch[1]);
  }

  /** A function's, an arrow's or a class's statements or members, its `block` or `classBody`, which `Text.Printer`
   * leaves to this grammar: its lines, one level in from the statement's. */
  override statements(node: Terms.Node): string {
    return this.inline(this.held_block(node, node.kind === "classexpression" ? "classBody" : "block"));
  }

  /** Whether an expression holds an `in` operator outside parentheses. */
  has_in(value: any): boolean {
    const node = this.node(value);
    const subterms = node.subterms;
    if (node.kind === "binaryexpression" && node.attributes.get("operator") === "in") return true;
    if (["binaryexpression", "logicalexpression", "assignmentexpression"].includes(node.kind)) {
      return this.has_in(subterms.get("left")) || this.has_in(subterms.get("right"));
    }
    if (node.kind === "conditionalexpression") {
      return ["test", "consequent", "alternate"].some((name) => this.has_in(subterms.get(name)));
    }
    if (node.kind === "sequenceexpression") return node.many.some((expression) => this.has_in(expression));
    if (["tsasexpression", "tssatisfiesexpression"].includes(node.kind)) return this.has_in(subterms.get("expression"));
    if (node.kind === "arrowfunctionexpression") {
      return subterms.get("body") !== null && this.has_in(subterms.get("body"));
    }
    return false;
  }

  /** An expression in a `for`'s initializer: parenthesized where it binds less than its place needs, or holds `in`
   * outside parentheses, which would read as a `for ... in`. */
  initializer(value: any, needed: number): string {
    const node = this.node(value);
    const text = this.text(node);
    return this.precedence(node) < needed || this.has_in(node) ? `(${text})` : text;
  }

  /** An expression where a statement starts, written for a place that needs `needed`, parenthesized where it would
   * start with one of `kinds`, or with `let [`. */
  opening(value: any, needed: number, kinds: readonly string[]): string {
    const text = this.e(value, needed);
    const start = this.leftmost(value);
    if (kinds.includes(start.kind) || (start.kind === "identifier" && start.attributes.get("name") === "let"
      && text.startsWith("let["))) {
      return `(${text})`;
    }
    return text;
  }

  // Statements

  expression_statement(node: any): string {
    const kinds = ["objectexpression", "functionexpression", "classexpression", "objectpattern"];
    return this.opening(_held(node.expression), SEQUENCE, kinds) + ";";
  }

  /** A variable declaration without its `;`, its initializers written by `expression` (`e`, or `initializer` in a
   * `for`). */
  declaration(node: any, expression: (value: any, needed: number) => string): string {
    const declarators = _many(node.declarations).map((d) => this.declarator(d, expression)).join(", ");
    return `${node.declare.get() ? "declare " : ""}${node.declarationKind.get()} ${declarators}`;
  }

  declarator(node: any, expression: (value: any, needed: number) => string): string {
    const target = _held(node.id);
    let text = this.text(target);
    if (node.definite.get()) { // `id!: type`, where `id` is a name
      const name = this.node(target);
      text = name.attributes.get("name") + (name.attributes.get("optional") ? "?" : "") + "!" + this.annotation(name);
    }
    return text + this.optional(node.init, " = ", (held) => expression(held, ASSIGN));
  }

  if_statement(node: any, level: number): string[] {
    const consequent = _one(node.consequent);
    const lines = this.body(`if (${this.e(_held(node.test), SEQUENCE)})`, consequent, level);
    const alternate = _one(node.alternate);
    if (alternate === null) return lines;
    let tail: string[];
    if (_kind(alternate) === "IfStatement") {
      tail = this.if_statement(alternate, level);
      tail[0] = `${_INDENT.repeat(level)}else ${tail[0]!.trimStart()}`;
    } else {
      tail = this.body("else", alternate, level);
    }
    if (_kind(consequent) === "BlockStatement") return _joined(lines, tail); // `} else {`
    return [...lines, ...tail];
  }

  while_statement(node: any, level: number): string[] {
    return this.body(`while (${this.e(_held(node.test), SEQUENCE)})`, _one(node.body), level);
  }

  do_while(node: any, level: number): string[] {
    const body = _one(node.body);
    const lines = this.body("do", body, level);
    const tail = `while (${this.e(_held(node.test), SEQUENCE)});`;
    if (_kind(body) === "BlockStatement") return _joined(lines, [tail]);
    return [...lines, _INDENT.repeat(level) + tail];
  }

  /** A `for`'s initializer or left side, a union's branch: a declaration, a term or a pattern, its expressions written
   * by `expression` (`e`, or `initializer`), the term or pattern for a place that needs `needed`; or invalid syntax as
   * written. */
  for_part(branch: [string, any], expression: (value: any, needed: number) => string, needed: number): string {
    const [tag, held] = branch;
    if (tag === "variabledeclaration") return this.declaration(held, expression);
    if (tag === "error") return _error_text(held);
    return expression(held, needed);
  }

  for_statement(node: any, level: number): string[] {
    const init = _branch(node.init);
    const written = init === null ? "" : this.for_part(init, (v, n) => this.initializer(v, n), SEQUENCE);
    const test = this.optional(node.test, " ", (held) => this.e(held, SEQUENCE));
    const update = this.optional(node.update, " ", (held) => this.e(held, SEQUENCE));
    return this.body(`for (${written};${test};${update})`, _one(node.body), level);
  }

  for_in(node: any, level: number): string[] {
    const left = this.for_part(_branch(node.left)!, (v, n) => this.e(v, n), UNARY);
    return this.body(`for (${left} in ${this.e(_held(node.right), SEQUENCE)})`, _one(node.body), level);
  }

  for_of(node: any, level: number): string[] {
    const branch = _branch(node.left)!;
    let left = this.for_part(branch, (v, n) => this.e(v, n), MEMBER);
    const awaits = Boolean(node.isAwait.get());
    if (!awaits && branch[0] === "pattern" && left === "async") left = `(${left})`; // `for (async of ...)` would start an arrow
    const keyword = awaits ? "for await" : "for";
    return this.body(`${keyword} (${left} of ${this.e(_held(node.right), ASSIGN)})`, _one(node.body), level);
  }

  switch(node: any, level: number): string[] {
    const lines = [`${_INDENT.repeat(level)}switch (${this.e(_held(node.discriminant), SEQUENCE)}) {`];
    for (const case_ of _statements(node, "cases")) lines.push(...this.lines(case_, level + 1));
    return [...lines, `${_INDENT.repeat(level)}}`];
  }

  case(node: any, level: number): string[] {
    const test = _held(node.test);
    const lines = [_INDENT.repeat(level) + (test === null ? "default:" : `case ${this.e(test, SEQUENCE)}:`)];
    let body = _statements(node, "consequent");
    if (body.length > 0 && _trailing(body[0])) {
      lines[0] += " " + this.comment(body[0]);
      body = body.slice(1);
    }
    return [...lines, ...this.block(body, level + 1)];
  }

  try_statement(node: any, level: number): string[] {
    let lines = this.braced("try", _body(_held(node.block)), level);
    const handler = _one(node.handler);
    if (handler !== null) lines = _joined(lines, this.lines(handler, level));
    const finalizer = _held(node.finalizer);
    if (finalizer !== null) lines = _joined(lines, this.braced("finally", _body(finalizer), level));
    return lines;
  }

  catch(node: any, level: number): string[] {
    const head = "catch" + this.optional(node.param, " ", (held) => `(${this.text(held)})`);
    return this.braced(head, _body(_held(node.body)), level);
  }

  labeled(node: any, level: number): string[] {
    const inner = this.lines(_one(node.body), level);
    inner[0] = `${_INDENT.repeat(level)}${this.name(node.label)}: ${inner[0]!.trimStart()}`;
    return inner;
  }

  /** A function declaration's `<typeParameters>(params): returnType`. */
  signature_of(node: any): string {
    const params = _many(node.params).map((parameter) => this.text(parameter)).join(", ");
    return `${this.type_parameters(node)}(${params})${this.annotation_of(node.returnType)}`;
  }

  function(node: any, level: number): string[] {
    const keyword = (node.isAsync.get() ? "async " : "") + "function" + (node.generator.get() ? "*" : "");
    const head = keyword + this.optional(node.id, " ", (held) => this.written(held)) + this.signature_of(node);
    if (_kind(node) === "TSDeclareFunction") {
      return [`${_INDENT.repeat(level)}${node.declare.get() ? "declare " : ""}${head};`];
    }
    return this.braced(head, _body(_held(node.body)), level);
  }

  decorators_of(node: any, level: number): string[] {
    return _many(node.decorators).map((d) => `${_INDENT.repeat(level)}@${this.e(_held(d.expression), MEMBER)}`);
  }

  class_declaration(node: any, level: number): string[] {
    let head = (node.declare.get() ? "declare " : "") + (node.abstract.get() ? "abstract " : "") + "class";
    head += this.optional(node.id, " ", (held) => this.written(held)) + this.type_parameters(node);
    const superclass = _held(node.superClass);
    if (superclass !== null) {
      head += ` extends ${this.e(superclass, MEMBER)}` + this.optional(node.superTypeArguments, "",
        (held) => this.written(held));
    }
    const implements_ = _many(node.implements);
    if (implements_.length > 0) head += " implements " + implements_.map((i) => this.heritage(this.part(i))).join(", ");
    return [...this.decorators_of(node, level), ...this.braced(head, _body(_held(node.body)), level)];
  }

  /** A class member's modifiers, in the order TypeScript requires. */
  member_modifiers(node: any): string {
    const abstract = _kind(node).startsWith("TSAbstract");
    const words: string[] = node.accessibility.get() ? [node.accessibility.get()] : [];
    const properties = node.as_schema().properties;
    const flags: [string, unknown][] = [["declare", properties.has("declare") && node.declare.get()],
      ["static", node.static.get()], ["abstract", abstract], ["override", node.override.get()],
      ["readonly", properties.has("readonly") && node.readonly.get()]];
    return [...words, ...flags.filter(([, flag]) => flag).map(([word]) => word)].map((w) => w + " ").join("");
  }

  member_key(node: any): string {
    return this.key(_held(node.key), Boolean(node.computed.get())) + (node.optional.get() ? "?" : "");
  }

  method(node: any, level: number): string[] {
    const value = this.node(_held(node.value));
    const attributes = value.attributes;
    let head = this.member_modifiers(node) + (attributes.get("isAsync") ? "async " : "") + (
      attributes.get("generator") ? "*" : "");
    if (["get", "set"].includes(node.methodKind.get())) head += node.methodKind.get() + " ";
    head += this.member_key(node) + this.signature(value);
    const decorators = this.decorators_of(node, level);
    if (value.kind === "tsemptybodyfunctionexpression") return [...decorators, `${_INDENT.repeat(level)}${head};`];
    return [...decorators, ...this.braced(head, this.held_block(value, "block"), level)];
  }

  property_definition(node: any, level: number): string[] {
    let head = this.member_modifiers(node) + (_kind(node).endsWith("AccessorProperty") ? "accessor " : "");
    head += this.member_key(node) + (node.definite.get() ? "!" : "") + this.annotation_of(node.typeAnnotation);
    head += this.optional(node.value, " = ", (held) => this.e(held, ASSIGN));
    return [...this.decorators_of(node, level), `${_INDENT.repeat(level)}${head};`];
  }

  interface(node: any, level: number): string[] {
    let head = `${node.declare.get() ? "declare " : ""}interface ${this.name(node.id)}${this.type_parameters(node)}`;
    const heritages = _many(node.extends);
    if (heritages.length > 0) head += " extends " + heritages.map((h) => this.heritage(this.part(h))).join(", ");
    return this.braced(head, _body(_held(node.body)), level);
  }

  enum(node: any, level: number): string[] {
    let head = (node.declare.get() ? "declare " : "") + (node.const.get() ? "const " : "");
    head += `enum ${this.name(node.id)}`;
    const lines = [`${_INDENT.repeat(level)}${head} {`];
    const body = _held(node.body);
    const members = body === null ? [] : _statements(body, "members");
    for (const member of members) { // each on its line, with a comma; a trailing comment on the line before it
      const kind = _kind(member);
      if (kind === "Comment" && member.trailing.get()) lines[lines.length - 1] += " " + this.comment(member);
      else if (kind === "Comment") lines.push(_INDENT.repeat(level + 1) + this.comment(member));
      else if (kind === "Error") lines.push(...this.error(member, level + 1));
      else {
        const initializer = this.optional(member.initializer, " = ", (held) => this.e(held, ASSIGN));
        lines.push(`${_INDENT.repeat(level + 1)}${this.key(_held(member.id), Boolean(member.computed.get()))}`
          + `${initializer},`);
      }
    }
    if (lines.length === 1) return [lines[0] + "}"];
    return [...lines, `${_INDENT.repeat(level)}}`];
  }

  /** A module's name or an import-equals' reference, a union's branch: a part, a module reference, or invalid syntax
   * as written. */
  module_name(prop: any): string {
    const [tag, held] = _branch(prop)!;
    if (tag === "error") return _error_text(held);
    if (tag === "tsexternalmodulereference") return `require(${this.name(held.expression)})`;
    return this.text(Terms.node(tag, held));
  }

  module(node: any, level: number): string[] {
    let head = node.declare.get() ? "declare " : "";
    const kind = node.moduleKind.get();
    head += kind === "global" ? "global" : `${kind} ${this.module_name(node.id)}`;
    const body = _held(node.body);
    if (body === null) return [`${_INDENT.repeat(level)}${head};`];
    return this.braced(head, _body(body), level);
  }

  /** A declaration's lines, `keyword` before it after its decorators (`export`, `export default`). */
  exported(inner: string[], keyword: string, level: number): string[] {
    const index = inner.findIndex((line) => !line.trimStart().startsWith("@"));
    inner[index] = `${_INDENT.repeat(level)}${keyword} ${inner[index]!.trimStart()}`;
    return inner;
  }

  export_named(node: any, level: number): string[] {
    const declaration = _one(node.declaration);
    if (declaration !== null) return this.exported(this.lines(declaration, level), "export", level);
    const kind = node.exportKind.get() === "type" ? "type " : "";
    let text = `export ${kind}{${_many(node.specifiers).map((s) => this.specifier(s)).join(", ")}}`;
    text += this.optional(node.source, " from ", (held) => this.written(held));
    return [_INDENT.repeat(level) + text + this.with_attributes(node.attributes) + ";"];
  }

  export_default(node: any, level: number): string[] {
    const [tag, held] = _branch(node.declaration)!;
    if (tag === "statement") return this.exported(this.lines(Terms.kindOf(held)[1], level), "export default", level);
    if (tag === "error") return [`${_INDENT.repeat(level)}export default ${_error_text(held)}`];
    const text = this.opening(held, ASSIGN, ["functionexpression", "classexpression"]);
    return [`${_INDENT.repeat(level)}export default ${text};`];
  }

  /** An export's specifier, `a`, `a as b`, `type a`. */
  specifier(node: any): string {
    const local = this.text(_held(node.local)), exported = this.text(_held(node.exported));
    return (node.exportKind.get() === "type" ? "type " : "") + (local === exported ? local : `${local} as ${exported}`);
  }

  with_attributes(prop: any): string {
    const attributes = _many(prop);
    if (attributes.length === 0) return "";
    return " with { " + attributes.map((a) => `${this.text(_held(a.key))}: ${this.name(a.value)}`).join(", ") + " }";
  }

  static readonly STATEMENTS: ReadonlyMap<string, Compound> = new Map<string, Compound>([
    ["BlockStatement", (p, node, level) => p.braced("", _body(node), level)],
    ["IfStatement", (p, node, level) => p.if_statement(node, level)],
    ["WhileStatement", (p, node, level) => p.while_statement(node, level)],
    ["DoWhileStatement", (p, node, level) => p.do_while(node, level)],
    ["ForStatement", (p, node, level) => p.for_statement(node, level)],
    ["ForInStatement", (p, node, level) => p.for_in(node, level)],
    ["ForOfStatement", (p, node, level) => p.for_of(node, level)],
    ["SwitchStatement", (p, node, level) => p.switch(node, level)],
    ["SwitchCase", (p, node, level) => p.case(node, level)],
    ["TryStatement", (p, node, level) => p.try_statement(node, level)],
    ["CatchClause", (p, node, level) => p.catch(node, level)],
    ["LabeledStatement", (p, node, level) => p.labeled(node, level)],
    ["WithStatement", (p, node, level) => p.body(`with (${p.e(_held(node.object), SEQUENCE)})`, _one(node.body), level)],
    ["FunctionDeclaration", (p, node, level) => p.function(node, level)],
    ["TSDeclareFunction", (p, node, level) => p.function(node, level)],
    ["ClassDeclaration", (p, node, level) => p.class_declaration(node, level)],
    ["MethodDefinition", (p, node, level) => p.method(node, level)],
    ["TSAbstractMethodDefinition", (p, node, level) => p.method(node, level)],
    ["PropertyDefinition", (p, node, level) => p.property_definition(node, level)],
    ["TSAbstractPropertyDefinition", (p, node, level) => p.property_definition(node, level)],
    ["AccessorProperty", (p, node, level) => p.property_definition(node, level)],
    ["TSAbstractAccessorProperty", (p, node, level) => p.property_definition(node, level)],
    ["StaticBlock", (p, node, level) => p.braced("static", _statements(node, "body"), level)],
    ["TSInterfaceDeclaration", (p, node, level) => p.interface(node, level)],
    ["TSEnumDeclaration", (p, node, level) => p.enum(node, level)],
    ["TSModuleDeclaration", (p, node, level) => p.module(node, level)],
    ["ExportNamedDeclaration", (p, node, level) => p.export_named(node, level)],
    ["ExportDefaultDeclaration", (p, node, level) => p.export_default(node, level)],
    ["Error", (p, node, level) => p.error(node, level)],
  ]);

  /** An import's specifier, a union's branch: `a`, `a as b`, `type a`, `* as a`, or invalid syntax as written. */
  import_specifier(tag: string, node: any): string {
    if (tag === "error") return _error_text(node);
    const local = this.name(node.local);
    if (tag === "importdefaultspecifier") return local;
    if (tag === "importnamespacespecifier") return `* as ${local}`;
    const imported = this.text(_held(node.imported));
    return (node.importKind.get() === "type" ? "type " : "") + (imported === local ? imported : `${imported} as ${local}`);
  }

  import_declaration(node: any): string {
    const head = "import " + (node.importKind.get() === "type" ? "type " : "") + (
      node.phase.get() === "defer" ? "defer " : "");
    const tail = `${this.name(node.source)}${this.with_attributes(node.attributes)};`;
    const specifiers = _many(node.specifiers).map((s) => Terms.kindOf(s));
    if (specifiers.length === 0) return head + tail;
    const parts = specifiers.filter(([tag]) => tag !== "importspecifier").map(([tag, s]) => this.import_specifier(tag, s));
    const named = specifiers.filter(([tag]) => tag === "importspecifier").map(([tag, s]) => this.import_specifier(tag, s));
    if (named.length > 0) parts.push("{" + named.join(", ") + "}");
    return `${head}${parts.join(", ")} from ${tail}`;
  }

  export_all(node: any): string {
    let text = "export " + (node.exportKind.get() === "type" ? "type " : "") + "*";
    text += this.optional(node.exported, " as ", (held) => this.text(held));
    return `${text} from ${this.name(node.source)}${this.with_attributes(node.attributes)};`;
  }

  import_equals(node: any): string {
    const kind = node.importKind.get() === "type" ? "type " : "";
    return `import ${kind}${this.name(node.id)} = ${this.module_name(node.moduleReference)};`;
  }

  type_alias(node: any): string {
    return `${node.declare.get() ? "declare " : ""}type ${this.name(node.id)}${this.type_parameters(node)} = `
      + `${this.t(_held(node.typeAnnotation), Types.FUNCTION)};`;
  }

  jump(keyword: string, node: any): string {
    return keyword + this.optional(node.label, " ", (held) => this.written(held)) + ";";
  }

  static readonly SIMPLE: ReadonlyMap<string, Simple> = new Map<string, Simple>([
    ["Comment", (p, node) => p.comment(node)],
    ["ExpressionStatement", (p, node) => p.expression_statement(node)],
    ["VariableDeclaration", (p, node) => p.declaration(node, (v, n) => p.e(v, n)) + ";"],
    ["EmptyStatement", () => ";"],
    ["DebuggerStatement", () => "debugger;"],
    ["ReturnStatement", (p, node) => "return" + p.optional(node.argument, " ", (held) => p.e(held, SEQUENCE)) + ";"],
    ["ThrowStatement", (p, node) => `throw ${p.e(_held(node.argument), SEQUENCE)};`],
    ["BreakStatement", (p, node) => p.jump("break", node)],
    ["ContinueStatement", (p, node) => p.jump("continue", node)],
    ["ImportDeclaration", (p, node) => p.import_declaration(node)],
    ["ExportAllDeclaration", (p, node) => p.export_all(node)],
    ["TSImportEqualsDeclaration", (p, node) => p.import_equals(node)],
    ["TSExportAssignment", (p, node) => `export = ${p.e(_held(node.expression), ASSIGN)};`],
    ["TSNamespaceExportDeclaration", (p, node) => `export as namespace ${p.name(node.id)};`],
    ["TSTypeAliasDeclaration", (p, node) => p.type_alias(node)],
    ..._SIGNATURES.map((kind): [string, Simple] => [kind, (p, node) => p.text(p.part(node)) + ";"]),
  ]);
}

/** The kinds the printer prints, by their names below `Programs.TypeScript5` (and `TypeScript Types`' signatures,
 * below `Expressions.TypeScript.Types`): every one of `Statements.KINDS`, the language's `Error`, and the members of a
 * class body or an interface that are `TypeScript Types`'. */
export const KINDS: readonly string[] = [...Printer.SIMPLE.keys(), ...Printer.STATEMENTS.keys()];


// --- Entry points ---

/** A statement's, a clause's or a member's lines, its blocks' among them, joined by newlines, without a final one:
 * its record, read within the transaction that read it. */
export function print_statement(statement: any): string {
  return new Printer().lines(statement, 0).join("\n");
}

/** A program's text, its hashbang first, each line ending with a newline (none for an empty program): its visitor, a
 * `Programs.TypeScript5.Program`, read within the transaction that made it. */
export function print_file(program: any): string {
  if (program.as_schema().name !== `${LANGUAGE}.Program`) {
    throw new TypeError(`not a ${LANGUAGE}.Program: ${Repr.repr(program.as_schema().name)}`);
  }
  const head = program.hashbang.get() === null ? "" : `#!${program.hashbang.get()}\n`;
  return head + new Printer().block(_statements(program, "body"), 0).map((line) => line + "\n").join("");
}

/** The text of the program the workspace holds at `path` (`print_file`), read within a transaction of its own, so
 * called with none open on `store`; LookupError where it holds no file there. */
export function print_module(store: any, path: string): string {
  return store.transaction((_txn: any = null) =>
    print_file(store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}
