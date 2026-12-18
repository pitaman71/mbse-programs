/**
 * Print: a C translation unit, as the store holds it, printed as C source text in one fixed layout.
 *
 * A translation unit is a `Programs.C.TranslationUnit` that `Programs.Framework.TheWorkspace` owns by its path; it
 * holds its tree as one value, its `body`, each declaration and statement holding the statements of its blocks and its
 * parts as its properties, printed in their order (`Statements`). Where a term holds statements or declarations, a
 * statement expression's `block`, a struct's or a union's `members` and a conditional directive's `group`, they print
 * within the term, at the level of the statement that holds it, nested to any depth. The printer reads the tree and
 * writes nothing:
 *
 * - `print_module(store, path)`: the text of the translation unit at `path`, read within a transaction of its own, so
 *   called with none open on `store`; LookupError where the workspace holds no file at `path`.
 * - `print_file(unit)`: the text of a translation unit, given its visitor, within the transaction that made it.
 * - `print_statement(statement)`: the lines of one statement, declaration or member declaration, its blocks' among
 *   them, joined by newlines without a final one, given its record (`Terms.kind_of`'s, of the union that holds it),
 *   within the transaction that read it.
 *
 * The layout is the 0.3 printer's (`Ccpp/_Printer.py`): four spaces a level, braces on the line that opens them, an
 * empty block `{}`, one declaration or statement a line; `} else {` and `} while (a);` on the line that closes the
 * block before them, and `else if` for an `else` that is one `if`; a statement that is no block, the body of an `if`, a
 * loop or a `switch`, on the next line one level in; `case` and `default` labels one level in from the `switch`, the
 * statements after them one further, and other labels one level out from their statement; a struct's or a union's
 * members one level in, a member a line, an enumeration's enumerators so too, each but the last with its comma;
 * directives at the start of their lines, a conditional's group at its level between them, and a `_Pragma` where a
 * statement stands at its level *(agent: an operator, written where the source may write it)*; a comment `//` or
 * `/* *\/` as written (`Comment.block`), a trailing one (`trailing`) at the end of the line of what it follows.
 *
 * A statement's expressions are mbse-expressions' C family's terms, written by its printer
 * (`C.Expressions.Text.Printer`, the family's one printer), which this module's `Printer` extends with the statements
 * and declarations: parenthesized only where precedence requires, as 0.3 did. `Text.Printer` writes a statement
 * expression's block through `statements`, a struct's or a union's members through `members`, and a conditional
 * directive's group through `group`, which this printer overrides to write what the term's property holds, at the level
 * of the statement being printed (`level`).
 *
 * Decided by the agent where the port left it open, each *(agent)*:
 *
 * - **A transaction the caller's or its own**, as for TypeScript 5: `print_file` and `print_statement` read the
 *   visitors they are given, within the caller's transaction; `print_module`, given the store and a path, reads within
 *   one of its own, so it is called with none open, as transactions do not nest.
 * - **Statements within a term** are read from the term's own record: `Text.Printer` reads a term as its `Terms.Node`,
 *   which keeps no record, so this printer keeps the record of each statement expression, struct or union specifier and
 *   conditional directive it reads, its helpers' among them, and writes its block, members or group from it.
 * - **A K&R definition's declarations** each on a line of its own, one level in, between its declarator and its body.
 * - **Every kind prints** (`KINDS`): each of `Statements.KINDS`, and the language's `Error`. A statement of a kind not
 *   listed is refused, TypeError, rather than printed wrong.
 * - **Invalid syntax prints as written**, as for TypeScript 5: an `Error` where a statement or a member stands, its
 *   text, its first line at its level and the others as the source indented them, and nothing for the statements
 *   recovered within it, which its text holds already; where a `for`'s initializer stands, its text in its place; an
 *   `Error` with no text, nothing, and an attributed statement holding one its attributes' line alone, as
 *   SystemVerilog's `Print` prints them. An `error` or a `missing` term, as `Text.Printer` writes it.
 */

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Expressions as CExpressions, Text } from "@mbse/expressions/C/Expressions";
import { Repr, Schemas } from "@mbse/schemas/Framework";

import { WORKSPACE } from "../Framework/Model.js";
import { LANGUAGE } from "./Statements.js";

const { ASSIGNMENT, COMMA, CONDITIONAL } = Text;

export const _INDENT = "    ";
/** The terms and helpers whose statements, members or group this printer writes: a statement expression's `block`, a
 * struct's or a union's `members`, and a conditional directive's `group`. */
const _HOLDERS: readonly string[] = ["statementexpression", "classspecifier", "ifdirective", "ifdefdirective",
  "elifdirective", "elifdefdirective", "elsedirective"];
const _LABELS: readonly string[] = ["LabeledStatement", "CaseStatement", "DefaultStatement"];


// --- Reading ---

/** What a property holds, as `Objects.held` reads it (a scalar, a value object's or a union's visitor, or a
 * container `Listed`); null where it is not set. */
export function _held(prop: any): any {
  const found: any[] = [];
  prop.as_value((a: any) => {
    found.push(Objects.held(a));
    return a;
  });
  return found[0]; // `as_value` calls back for a property set or not, Objects.held giving null for one not set
}

/** A container property's elements, in its order, as `Objects.held` reads it; none where it is not set. */
export function _many(prop: any): any[] {
  const held = _held(prop);
  return held === null ? [] : [...(held as Objects.Listed).values];
}

/** A statement's, a member's or a part's kind: its schema's name, without its language's (`IfStatement`). */
export function _kind(node: any): string {
  const name: string = node.as_schema().name;
  return name.slice(name.lastIndexOf(".") + 1);
}

/** The branch a union property holds, its tag and its record (or term), as `Terms.kind_of` reads it; null where it
 * is not set. */
export function _branch(prop: any): [string, any] | null {
  const held = _held(prop);
  return held === null ? null : Terms.kindOf(held);
}

/** The record of the statement a property of the union `Statement` holds (an `if`'s `consequence`); null where it
 * holds none. */
export function _one(prop: any): any {
  const branch = _branch(prop);
  return branch === null ? null : branch[1];
}

/** The statements, members or errors a node's container holds (a unit's or a block's `body`, a member list's
 * `members`), in order, each the record of its kind, as its union tags it. */
export function _statements(node: any, name: string): any[] {
  return _many(node[name]).map((element) => Terms.kindOf(element)[1]);
}

function _trailing(node: any): boolean {
  return _kind(node) === "Comment" && Boolean(node.trailing.get());
}

/** Specifiers and a declarator, separated by a space where both are written. */
export function _declared(specifiers: string, declarator: string): string {
  return specifiers && declarator ? `${specifiers} ${declarator}` : specifiers + declarator;
}

/** `lines`, the first of `tail` on the last of them (`} else {`), and the rest of `tail` after them. */
export function _joined(lines: string[], tail: string[]): string[] {
  lines[lines.length - 1] += " " + tail[0]!.trimStart();
  return [...lines, ...tail.slice(1)];
}

type Compound = (p: Printer, node: any, level: number) => string[];
type Simple = (p: Printer, node: any) => string;

/** A `while`'s or a `switch`'s lines: its keyword, its condition, and its body. */
function _loop(keyword: string): Compound {
  return (p, node, level) => p.body(`${keyword} (${p.e(_held(node.condition), COMMA)})`, _one(node.body), level);
}

/** Writes statements, declarations and member declarations as their lines, and their terms and their parts as
 * `Text.Printer` writes them, but for a statement expression's block, a struct's or a union's members and a
 * conditional directive's group, which it writes as their lines, at the level of the statement being printed
 * (`level`). */
export class Printer extends Text.Printer {
  /** The kinds whose statements, members or group it writes *(a hook `Programs.Cpp` extends)*. */
  static readonly HOLDERS: readonly string[] = _HOLDERS;

  /** The level of the statement being printed, where a block within a term indents from. */
  level = 0;
  /** Each holder read, and its record. */
  readonly records = new Map<Terms.Node, any>();

  constructor() {
    super(CExpressions.DIALECT);
  }

  /** A term's `Node` (`Text.Printer.node`), the records of the holders among it and its helpers kept. */
  override node(value: any): Terms.Node {
    const node = super.node(value);
    if (node !== value) this.keep(node, Terms.kindOf(value)[1]);
    return node;
  }

  /** `node`, a term's or a helper's, its record and its helpers' records kept where they hold what this printer
   * writes. */
  keep(node: Terms.Node, record: any): Terms.Node {
    if ((this.constructor as typeof Printer).HOLDERS.includes(node.kind)) this.records.set(node, record);
    const held = Objects.properties(record);
    for (const [name, helpers] of node.helpers) {
      const value = held.get(name);
      const values = value instanceof Objects.Listed ? value.values : [value];
      const inners: readonly Terms.Node[] = Array.isArray(helpers) ? helpers : [helpers as Terms.Node];
      for (let i = 0; i < Math.min(inners.length, values.length); i++) {
        const element: any = values[i];
        this.keep(inners[i]!, Terms.isTerm(element) || _is_union(element) ? Terms.kindOf(element)[1] : element);
      }
    }
    return node;
  }

  /** The `Node` of a helper a declaration holds (a specifier, a declarator, an attribute specifier), its holders'
   * records kept, a union's branch by its tag, a value object by its schema's name in lower case. */
  part(value: any): Terms.Node {
    let tag: string, record: any;
    if (_is_union(value)) [tag, record] = Terms.kindOf(value);
    else [tag, record] = [_kind(value).toLowerCase(), value];
    return this.keep(Terms.node(tag, record), record);
  }

  /** A helper, written: a specifier, a declarator, an attribute specifier, an identifier. */
  written(value: any): string {
    return this.text(this.part(value));
  }

  /** An expression where one of at least `needed` precedence is needed. */
  e(value: any, needed: number): string {
    return this.expression(value, needed);
  }

  /** `before` and what a property holds, written by `write`, or nothing where it holds nothing. */
  optional(prop: any, before: string, write: (held: any) => string): string {
    const held = _held(prop);
    return held === null ? "" : before + write(held);
  }

  // Blocks

  /** The lines of a list of statements or members at `level`, a trailing comment on the line before it; after a
   * `case` or `default` label, the statements one level further in. */
  block(statements: any[], level: number): string[] {
    const lines: string[] = [];
    let labelled = false;
    for (const statement of statements) {
      if (_trailing(statement) && lines.length > 0) {
        lines[lines.length - 1] += " " + this.remark(statement);
        continue;
      }
      if (["CaseStatement", "DefaultStatement"].includes(_kind(statement))) {
        labelled = true;
        lines.push(...this.statement_lines(statement, level + 1));
      } else {
        lines.push(...this.statement_lines(statement, labelled ? level + 1 : level));
      }
    }
    return lines;
  }

  /** `head {`, the body one level in, and `}`; an empty body `{}`. */
  braced(head: string, body: any[], level: number): string[] {
    const opening = `${_INDENT.repeat(level)}${head}${head ? " " : ""}{`;
    if (body.length === 0) return [opening + "}"];
    return [opening, ...this.block(body, level + 1), `${_INDENT.repeat(level)}}`];
  }

  /** A comment, `Programs.C.Comment`, with its delimiters. */
  remark(node: any): string {
    return node.block.get() ? `/*${node.text.get()}*/` : `//${node.text.get()}`;
  }

  statement_lines(node: any, level: number): string[] {
    const outer: [number, number] = [this.level, this.depth];
    this.level = level;
    this.depth = level;
    const kind = _kind(node);
    const tables = this.constructor as typeof Printer;
    const compound = tables.STATEMENTS.get(kind);
    let lines: string[];
    if (compound !== undefined) lines = compound(this, node, level);
    else if (tables.SIMPLE.has(kind)) lines = [_INDENT.repeat(level) + tables.SIMPLE.get(kind)!(this, node)];
    else throw new TypeError(`no printer for the statement kind ${Repr.repr(node.as_schema().name)}`);
    [this.level, this.depth] = outer;
    return lines;
  }

  /** `head` and a statement it governs: a block on the same line, another statement on the next. */
  body(head: string, body: any, level: number): string[] {
    if (_kind(body) === "CompoundStatement") return this.braced(head, _statements(body, "body"), level);
    const inner = ["CaseStatement", "DefaultStatement"].includes(_kind(body)) ? level + 2 : level + 1; // a label, out
    return [_INDENT.repeat(level) + head, ...this.statement_lines(body, inner)];
  }

  /** Invalid syntax where a statement or a member stands, `Programs.C.Error`: its text as written, its first line
   * at `level` and the others as the source indented them; nothing where it has none. Its `body`, recovered within
   * it, is within its text, and is not printed again. */
  error(node: any, level: number): string[] {
    const text: string = node.text.get() || "";
    return text ? text.split("\n").map((line, i) => i === 0 ? _INDENT.repeat(level) + line : line) : [];
  }

  // Terms holding this grammar's statements, members or groups, which `Text.Printer` writes through these

  /** A statement expression's compound statement, its `block`: its lines, one level in from the statement's. */
  override statements(node: Terms.Node): string {
    const branch = _branch(this.records.get(node).block);
    const body = branch === null ? [] : _statements(branch[1], "body");
    return this.braced("", body, this.level).join("\n").trimStart();
  }

  /** A struct's or a union's member declarations, its `members`: one level in from the statement's. */
  override members(node: Terms.Node): string {
    const branch = _branch(this.records.get(node).members);
    const members = branch === null ? [] : _statements(branch[1], "members");
    return this.braced("", members, this.level).join("\n").trimStart();
  }

  /** A conditional directive's group, the statements or members it governs, at the statement's level. */
  override group(node: Terms.Node): string {
    const branch = _branch(this.records.get(node).group);
    if (branch === null) return "";
    const [tag, group] = branch;
    return this.block(_statements(group, tag === "group" ? "body" : "members"), this.level).join("\n");
  }

  // Declarations

  /** A declaration's attribute specifiers, before it, and a space; or nothing. */
  attributes_of(node: any): string {
    const attributes = _many(node.attributes).map((a) => this.written(a));
    return attributes.length > 0 ? attributes.join(" ") + " " : "";
  }

  specifiers_of(node: any): string {
    return _many(node.specifiers).map((s) => this.written(s)).join(" ");
  }

  declarator_of(prop: any): string {
    return this.optional(prop, "", (held) => this.written(held));
  }

  /** A declaration without its `;`: its attributes, its specifiers and its declarators, each with what initializes
   * it. */
  declaration(node: any): string {
    const declarators = _many(node.declarators).map((d) => this.declarator_of(d.declarator) + this.optional(
      d.initializer, " = ", (held) => this.e(held, ASSIGNMENT))).join(", ");
    return this.attributes_of(node) + _declared(this.specifiers_of(node), declarators);
  }

  /** A member declaration: its declarators each with its bit-field's width, `x : 3`, or one alone, `: 0`. */
  member_declaration(node: any): string {
    const declarators: string[] = [];
    for (const d of _many(node.declarators)) {
      const written = this.declarator_of(d.declarator);
      declarators.push(written + this.optional(d.bitfield, written ? " : " : ": ",
        (held) => this.e(held, CONDITIONAL)));
    }
    return this.attributes_of(node) + _declared(this.specifiers_of(node), declarators.join(", ")) + ";";
  }

  function(node: any, level: number): string[] {
    const head = this.attributes_of(node) + _declared(this.specifiers_of(node), this.declarator_of(node.declarator));
    const declarations = _many(node.declarations);
    if (declarations.length === 0) return this.braced(head, _statements(_held(node.body), "body"), level);
    return [_INDENT.repeat(level) + head,
      ...declarations.map((d) => _INDENT.repeat(level + 1) + this.declaration(d) + ";"),
      ...this.braced("", _statements(_held(node.body), "body"), level)];
  }

  // Statements

  if_statement(node: any, level: number): string[] {
    const consequence = _one(node.consequence);
    const lines = this.body(`if (${this.e(_held(node.condition), COMMA)})`, consequence, level);
    const alternative = _one(node.alternative);
    if (alternative === null) return lines;
    let tail: string[];
    if (_kind(alternative) === "IfStatement") {
      tail = this.if_statement(alternative, level);
      tail[0] = `${_INDENT.repeat(level)}else ${tail[0]!.trimStart()}`;
    } else {
      tail = this.body("else", alternative, level);
    }
    if (_kind(consequence) === "CompoundStatement") return _joined(lines, tail); // `} else {`
    return [...lines, ...tail];
  }

  do_statement(node: any, level: number): string[] {
    const body = _one(node.body);
    const lines = this.body("do", body, level);
    const tail = `while (${this.e(_held(node.condition), COMMA)});`;
    if (_kind(body) === "CompoundStatement") return _joined(lines, [tail]);
    return [...lines, _INDENT.repeat(level) + tail];
  }

  for_statement(node: any, level: number): string[] {
    const init = _branch(node.initializer);
    let written: string;
    if (init === null) written = ";";
    else if (init[0] === "simpledeclaration") written = this.declaration(init[1]) + ";";
    else if (init[0] === "error") written = init[1].text.get() || "";
    else written = this.e(init[1], COMMA) + ";";
    const condition = this.optional(node.condition, " ", (held) => this.e(held, COMMA));
    const increment = this.optional(node.increment, " ", (held) => this.e(held, COMMA));
    return this.body(`for (${written}${condition};${increment})`, _one(node.body), level);
  }

  /** A label, one level out from its statement (`case` and `default` one level in from their `switch`, by
   * `block`), and its statement: on the label's line where it is a block, on the next line else. */
  label(node: any, level: number): string[] {
    const kind = _kind(node);
    let head: string;
    if (kind === "CaseStatement") {
      head = "case " + this.e(_held(node.value), CONDITIONAL) + this.optional(
        node.last, " ... ", (held) => this.e(held, CONDITIONAL));
    } else {
      head = kind === "DefaultStatement" ? "default" : this.written(_held(node.label));
    }
    const outer = Math.max(level - 1, 0);
    const statement = _one(node.statement);
    if (statement === null) return [`${_INDENT.repeat(outer)}${head}:`];
    if (_kind(statement) === "CompoundStatement") return this.braced(head + ":", _statements(statement, "body"), outer);
    return [`${_INDENT.repeat(outer)}${head}:`, ...this.statement_lines(statement, level)];
  }

  /** A statement with its attributes, which start its first line; the attributes' line alone where the statement
   * prints none (an `Error` with no text), as SystemVerilog's `Print` prints one. */
  attributed(node: any, level: number): string[] {
    const inner = this.statement_lines(_one(node.statement), level);
    const head = _many(node.attributes).map((a) => this.written(a)).join(" ");
    if (inner.length === 0) return [_INDENT.repeat(level) + head];
    const rest = inner[0]!.trimStart();
    inner[0] = `${_INDENT.repeat(level)}${head}${rest === ";" ? "" : " "}${rest}`;
    return inner;
  }

  /** A directive, at the start of its line; a conditional's group between its lines, at `level`; a `_Pragma`,
   * an operator rather than a line of its own, at `level`, as a statement. */
  directive_lines(node: any, level: number): string[] {
    const written = this.text(this.node(_held(node.directive))).split("\n");
    return _branch(node.directive)![0] === "pragmaexpression" ? [_INDENT.repeat(level) + written[0]] : written;
  }

  asm(node: any): string {
    const text = node.keyword.get() + ["volatile", "inline", "goto"].filter((q) => node[q].get()).map((q) => ` ${q}`)
      .join("");

    const operand = (o: any): string => {
      const name = this.optional(o.name, "", (held) => `[${this.written(held)}] `);
      return `${name}${this.e(_held(o.constraint), ASSIGNMENT)} (${this.e(_held(o.value), COMMA)})`;
    };

    const sections = [_many(node.outputs).map((o) => operand(o)).join(", "),
      _many(node.inputs).map((o) => operand(o)).join(", "),
      _many(node.clobbers).map((c) => this.e(c, ASSIGNMENT)).join(", "),
      _many(node.labels).map((label) => this.written(label)).join(", ")];
    while (sections.length > 0 && !sections[sections.length - 1]) sections.pop();
    const inner = this.e(_held(node.template), ASSIGNMENT) + sections.map((s) => " :" + (s ? ` ${s}` : "")).join("");
    return `${text}(${inner});`;
  }

  goto(node: any): string {
    const target = _held(node.target);
    if (target !== null) return `goto *${this.e(target, Text.UNARY)};`;
    return `goto ${this.written(_held(node.label))};`;
  }

  static_assert(node: any): string {
    const message = this.optional(node.message, ", ", (held) => this.e(held, ASSIGNMENT));
    return `${node.keyword.get()}(${this.e(_held(node.condition), ASSIGNMENT)}${message});`;
  }

  static readonly STATEMENTS: ReadonlyMap<string, Compound> = new Map<string, Compound>([
    ["CompoundStatement", (p, node, level) => p.braced("", _statements(node, "body"), level)],
    ["IfStatement", (p, node, level) => p.if_statement(node, level)],
    ["WhileStatement", _loop("while")],
    ["SwitchStatement", _loop("switch")],
    ["DoStatement", (p, node, level) => p.do_statement(node, level)],
    ["ForStatement", (p, node, level) => p.for_statement(node, level)],
    ["LabeledStatement", (p, node, level) => p.label(node, level)],
    ["CaseStatement", (p, node, level) => p.label(node, level)],
    ["DefaultStatement", (p, node, level) => p.label(node, level)],
    ["AttributedStatement", (p, node, level) => p.attributed(node, level)],
    ["FunctionDefinition", (p, node, level) => p.function(node, level)],
    ["Directive", (p, node, level) => p.directive_lines(node, level)],
    ["Error", (p, node, level) => p.error(node, level)],
  ]);

  static readonly SIMPLE: ReadonlyMap<string, Simple> = new Map<string, Simple>([
    ["Comment", (p, node) => p.remark(node)],
    ["ExpressionStatement", (p, node) => p.optional(node.expression, "", (held) => p.e(held, COMMA)) + ";"],
    ["BreakStatement", () => "break;"],
    ["ContinueStatement", () => "continue;"],
    ["ReturnStatement", (p, node) => "return" + p.optional(node.value, " ", (held) => p.e(held, COMMA)) + ";"],
    ["GotoStatement", (p, node) => p.goto(node)],
    ["AsmDeclaration", (p, node) => p.asm(node)],
    ["SimpleDeclaration", (p, node) => p.declaration(node) + ";"],
    ["StaticAssertDeclaration", (p, node) => p.static_assert(node)],
    ["AttributeDeclaration", (p, node) => p.attributes_of(node).trimEnd() + ";"],
    ["MemberDeclaration", (p, node) => p.member_declaration(node)],
  ]);
}

/** Whether `value` is the visitor of a union's value, whose branch `Terms.kind_of` reads. */
function _is_union(value: any): boolean {
  return value.as_schema() instanceof Schemas.OfUnion.Data;
}

/** The kinds the printer prints, by their names below `Programs.C`: every one of `Statements.KINDS`, and the
 * language's `Error`. */
export const KINDS: readonly string[] = [...Printer.SIMPLE.keys(), ...Printer.STATEMENTS.keys()];


// --- Entry points ---

/** A statement's, a declaration's or a member's lines, its blocks' among them, joined by newlines, without a final
 * one: its record, read within the transaction that read it. */
export function print_statement(statement: any): string {
  return new Printer().statement_lines(statement, 0).join("\n");
}

/** A translation unit's text, each line ending with a newline (none for an empty unit): its visitor, a
 * `Programs.C.TranslationUnit`, read within the transaction that made it. */
export function print_file(unit: any): string {
  if (unit.as_schema().name !== `${LANGUAGE}.TranslationUnit`) {
    throw new TypeError(`not a ${LANGUAGE}.TranslationUnit: ${Repr.repr(unit.as_schema().name)}`);
  }
  return new Printer().block(_statements(unit, "body"), 0).map((line) => line + "\n").join("");
}

/** The text of the translation unit the workspace holds at `path` (`print_file`), read within a transaction of its
 * own, so called with none open on `store`; LookupError where it holds no file there. */
export function print_module(store: any, path: string): string {
  return store.transaction((_txn: any = null) =>
    print_file(store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}
