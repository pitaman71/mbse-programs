/**
 * Print: a SystemVerilog source text, as the store holds it, printed as SystemVerilog source in one fixed layout.
 *
 * A source text is a `Programs.SystemVerilog.SourceText` that `Programs.Framework.TheWorkspace` owns by its path; it
 * holds its tree as one value, its `items`, each item and statement holding the items and statements of its blocks and
 * its parts as its properties, printed in their order (`Statements`). The printer reads the tree and writes nothing:
 *
 * - `print_module(store, path)`: the text of the source text at `path`, read within a transaction of its own, so called
 *   with none open on `store`; LookupError where the workspace holds no file at `path`.
 * - `print_file(unit)`: the text of a source text, given its visitor, within the transaction that made it.
 * - `print_statement(statement)`: the lines of one item, statement, clause or row, its blocks' among them, joined by
 *   newlines without a final one, given its record (`Terms.kindOf`'s, of the union that holds it), within the
 *   transaction that read it.
 *
 * The layout is the 0.3 printer's (`Verilog/_Printer.py`, mbse-basis [CAP-086: programs printed](mbse:mbse-basis/docs/capabilities/CAP-086.md)):
 * four spaces a level, `begin` on the line that opens it and `end else`, one item or statement a line, a design unit's
 * parameters and ports one a line (a non-ANSI header's names on one), directives at the start of their line, and a
 * blank line around items that span several lines; a constraint declaration's constraints laid out as statements are,
 * one a line. A statement's terms are written by mbse-expressions' SystemVerilog family's printer
 * (`SystemVerilog.Expressions.Text.printer()`), with IEEE 1800's precedence; its helpers (a dimension, an event
 * control, a property's spec) by the `Text` module of the dialect that defines them.
 *
 * Decided by the agent where the port left it open, each *(agent)*:
 *
 * - **A transaction the caller's or its own**, as C's: `print_file` and `print_statement` read the visitors they are
 *   given, within the caller's transaction; `print_module`, given the store and a path, reads within one of its own.
 * - **Every kind prints** (`KINDS`), and the language's `Error`. A kind not listed is refused, TypeError.
 * - **Invalid syntax prints as written**: an `Error`'s text, its first line at its level and the others as the source
 *   wrote them, and nothing for the items recovered within it, which its text holds already; an `Error` with no text,
 *   nothing, as C's `Print` prints one, and what holds it on a line of its own (an attribute's, a label's) that line
 *   alone.
 * - **`#1step`**, a `DelayControl` whose `step` is set, prints `#1step`.
 */

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Text as AssertionsText } from "@mbse/expressions/SystemVerilog/Assertions";
import { Text as ConstraintsText } from "@mbse/expressions/SystemVerilog/Constraints";
import { Text } from "@mbse/expressions/SystemVerilog/Expressions";
import { Text as PatternsText } from "@mbse/expressions/SystemVerilog/Patterns";
import { Text as PreprocessorText } from "@mbse/expressions/SystemVerilog/Preprocessor";
import { Text as TypesText } from "@mbse/expressions/SystemVerilog/Types";
import { Repr, Schemas } from "@mbse/schemas/Framework";

import { WORKSPACE } from "../Framework/Model.js";
import { LANGUAGE } from "./Statements.js";

const { IMPLY } = Text;

const _INDENT = "    ";
const _PREFIX = LANGUAGE + ".";
const _SIMPLE_DELAYS: readonly string[] = ["literal", "constant", "nameexpression", "parenthesizedexpression",
  "macrousage"];
const _SIMPLE_CYCLES: readonly string[] = ["literal", "constant", "nameexpression", "parenthesizedexpression",
  "macrousage"];
const _NON_ANSI: readonly string[] = ["PortReference", "PortConcatenation", "ExplicitPort", "EmptyPort", "WildcardPort"];
const _BLOCKS: readonly string[] = ["SeqBlock", "ParBlock"];
/** The terms whose group this printer writes: a conditional directive's branches. */
const _CONDITIONALS: readonly string[] = ["ifdefdirective", "elsifdirective", "elsedirective"];
/** The family's `Text` modules, in the order its printer merges their tables (`Text.printer`). */
const _TEXTS: readonly any[] = [Text, TypesText, PatternsText, AssertionsText, ConstraintsText, PreprocessorText];
const _MULTILINE: readonly string[] = ["ModuleDeclaration", "InterfaceDeclaration", "ProgramDeclaration",
  "PackageDeclaration", "CheckerDeclaration", "UdpDeclaration", "SpecifyBlock", "ConfigDeclaration", "ClassDeclaration",
  "ConstraintDeclaration", "PropertyDeclaration", "SequenceDeclaration", "ClockingDeclaration", "CovergroupDeclaration",
  "AlwaysConstruct", "InitialConstruct", "FinalConstruct", "GenerateRegion", "GenerateFor", "GenerateIf",
  "GenerateCase", "GenerateBlock"];


// --- Reading ---

function _is_union(value: any): boolean {
  return value.as_schema() instanceof Schemas.OfUnion.Data;
}

/** Whether a record is of this language's kinds or parts, not a term or a helper of the family. */
function _mine(record: any): boolean {
  return (record.as_schema().name as string).startsWith(_PREFIX);
}

/** What a record's property holds, as `Objects.held` reads it; null where it holds nothing. */
function _get(record: any, name: string): any {
  const found: any[] = [];
  record[name].as_value((a: any) => {
    found.push(Objects.held(a));
    return a;
  });
  return found[0]; // `as_value` calls back for a property set or not, Objects.held giving null for one not set
}

/** A record of this language's, read: each property as what it holds, this language's records again `_R`s, a term or
 * a helper of the family its visitor (a union's value, or a value object's record), a container a list, a scalar
 * itself, and null where it holds nothing. Its properties are read as they are reached, each time, as the Python
 * implementation's `__getattr__` reads them. */
export class _R {
  declare readonly record: any;
  declare readonly kind: string;
  [property: string]: any;

  constructor(record: any) {
    Object.defineProperty(this, "record", { value: record, enumerable: false });
    const name: string = record.as_schema().name;
    Object.defineProperty(this, "kind", { value: name.slice(name.lastIndexOf(".") + 1), enumerable: false });
    for (const property of (record.as_schema().properties as Map<string, unknown>).keys()) {
      Object.defineProperty(this, property, {
        get: () => {
          const held = _get(record, property);
          return held === null ? null : _wrap(held);
        },
        enumerable: true,
      });
    }
  }
}

/** What a property holds, read: a container a list, a scalar itself, a record of this language's an `_R`; a branch of
 * one of this language's unions that holds a term or a helper of the family (a connection's `expression`, a timing's
 * `eventcontrol`) that term's or helper's visitor; any other term or helper its visitor. */
function _wrap(held: any): any {
  if (held instanceof Objects.Listed) return held.values.map(_wrap);
  if (typeof held?.as_schema !== "function") return held; // a scalar
  if (_is_union(held) && _mine(held)) held = Terms.kindOf(held)[1];
  return !_is_union(held) && _mine(held) ? new _R(held) : held;
}

/** A list read, or none where its property holds nothing: Python's `x or []`. */
function _all(values: any): any[] {
  return values ?? [];
}

/** Whether a list read holds an element: Python's truth of a list, which is false for none. */
function _some(values: any[] | null): boolean {
  return values !== null && values.length > 0;
}

/** The words that are written, of `parts`, each but the empty and the absent, joined by a space. */
function _words(parts: readonly (string | null | undefined | false)[]): string {
  return parts.filter((p) => p).join(" ");
}

/** Invalid syntax's text, `Programs.SystemVerilog.Error`'s, as written; empty where it has none. */
function _text(node: _R): string {
  return node.text || "";
}

/** Whether a function or task is a prototype, without a body: `extern` or `pure`. */
function _prototype(node: _R): boolean {
  return Boolean(node.extern || node.pure);
}

function _multiline(node: _R): boolean {
  const kind = node.kind;
  if (kind === "AttributedItem") return _multiline(node.item);
  if (kind === "Directive") return Terms.kindOf(node.directive)[0] === "ifdefdirective"; // as among constraints
  if (kind === "FunctionDeclaration" || kind === "TaskDeclaration") return !_prototype(node);
  if (kind === "Coverpoint") return _some(node.items);
  if (kind === "CoverCross") return _some(node.body);
  return _MULTILINE.includes(kind);
}

type Lines = (p: Printer, node: any, level: number) => string[];

/** The family's printer (`Text.printer`), but for a conditional directive's group, which it writes as the lines of its
 * items and statements, by `printer`, at the level of the directive being printed, as C's `Print` writes C's groups. It
 * keeps the record of each conditional it reads, since `Text.Printer` reads a term as its `Terms.Node`, which keeps
 * none. */
class _Terms extends Text.Printer {
  readonly records = new Map<Terms.Node, any>(); // each conditional read, and its record

  constructor(readonly printer: Printer) {
    super(...(["TEXTS", "PRECEDENCE", "INLINE"].map((table) => new Map(
      _TEXTS.flatMap((module) => [...module[table]])))) as [any, any, any]);
  }

  /** A term's `Node` (`Text.Printer.node`), a conditional's record kept. */
  override node(value: any): Terms.Node {
    const node = super.node(value);
    if (_CONDITIONALS.includes(node.kind)) this.records.set(node, Terms.kindOf(value)[1]);
    return node;
  }

  /** A conditional directive's group, the items and statements it governs, at the directive's level. */
  override group(node: Terms.Node): string {
    const held = _get(this.records.get(node), "group");
    if (held === null) return "";
    return this.printer.items(_all(new _R(Terms.kindOf(held)[1]).items), this.printer.level).join("\n");
  }
}

/** Writes items, statements, clauses and rows as their lines, and their terms and helpers as mbse-expressions' family
 * printer writes them, a conditional directive's group as its items' and statements' lines. */
export class Printer {
  readonly p: _Terms = new _Terms(this);
  level = 0; // the level of the directive being printed, where its group's lines stand

  // Terms and helpers of the family

  /** A term. */
  t(value: any): string {
    return this.p.text(value);
  }

  operand(value: any, level: number): string {
    return this.p.operand(value, level);
  }

  term_kind(value: any): string {
    return this.p.node(value).kind;
  }

  /** An identifier's spelling. */
  sp(identifier: any): string {
    return identifier.spelling.get();
  }

  /** A name, of the union `Expressions.SystemVerilog.Expressions.Name`. */
  name(value: any): string {
    const [tag, record] = Terms.kindOf(value);
    return this.p.name(Terms.node(tag, record));
  }

  attributes(instances: any[]): string {
    return this.p.attributeText(instances.map((i) => Terms.node("attributeinstance", i)));
  }

  dimension(value: any): string {
    const [tag, record] = Terms.kindOf(value);
    return TypesText.dimension(this.p, Terms.node(tag, record));
  }

  dimensions(values: any[] | null): string {
    return _all(values).map((d) => this.dimension(d)).join("");
  }

  /** `name dimensions = value, ...`: the family's `VariableDeclarator`s. */
  declarators(declarators: any[]): string {
    const out: string[] = [];
    for (const d of declarators) {
      const [value, dimensions] = [_get(d, "value"), _get(d, "dimensions")];
      out.push(this.sp(d.name) + this.dimensions(dimensions !== null ? [...dimensions.values] : [])
        + (value !== null ? ` = ${this.t(value)}` : ""));
    }
    return out.join(", ");
  }

  clock(record: any): string {
    return AssertionsText.clock(this.p, Terms.node("eventcontrol", record));
  }

  spec(record: any): string {
    return this.p.texts.get("propertyspec")!(this.p, Terms.node("propertyspec", record));
  }

  named_type(record: any): string {
    return this.p.texts.get("namedtype")!(this.p, Terms.node("namedtype", record));
  }

  type_or_text(value: any): string {
    if (this.term_kind(value) === "emptyargument") return "";
    return this.t(value);
  }

  // Lists of items and statements

  /** The lines of a list of items. A trailing comment ends the line before it: for the first item, the last line of
   * `after`, the header the items follow. */
  items(items: any[], level: number, after: string[] | null = null): string[] {
    const lines: string[] = [];
    let previous_multiline = false;
    for (const [i, item] of items.entries()) {
      const host = lines.length > 0 ? lines : after;
      if (item.kind === "Comment" && item.trailing && host !== null && host.length > 0) {
        host[host.length - 1] += "  " + Printer.comment(item);
        continue;
      }
      const starts = (_multiline(item) && !Printer.led(items, i)) || (item.kind === "Comment" && Printer.leads(items, i));
      if (lines.length > 0 && (previous_multiline || starts)) lines.push("");
      lines.push(...this.item(item, level));
      previous_multiline = _multiline(item);
    }
    return lines;
  }

  /** Whether the comment `items[i]` starts the comments directly before a multi-line item. */
  static leads(items: any[], i: number): boolean {
    let j = i;
    while (j < items.length && items[j].kind === "Comment") j += 1;
    return j < items.length && _multiline(items[j])
      && (i === 0 || items[i - 1].kind !== "Comment" || Boolean(items[i - 1].trailing));
  }

  static led(items: any[], i: number): boolean {
    return i > 0 && items[i - 1].kind === "Comment" && !items[i - 1].trailing;
  }

  static comment(node: _R): string {
    return node.block ? `/*${node.text}*/` : `//${node.text}`;
  }

  /** An item's, a statement's, a clause's or a row's lines. */
  item(node: _R, level: number): string[] {
    const kind = node.kind;
    if (kind === "Comment") {
      return Printer.comment(node).split("\n").map((line, i) => i === 0 ? _INDENT.repeat(level) + line : line);
    }
    const method = Printer.ITEMS.get(kind) ?? Printer.STATEMENTS.get(kind);
    if (method === undefined) {
      throw new TypeError(`no printer for the kind ${Repr.repr(node.record.as_schema().name)}`);
    }
    return method(this, node, level);
  }

  /** Invalid syntax, `Programs.SystemVerilog.Error`: its text as written, its first line at `level` and the others as
   * the source wrote them; nothing where it has none, as C's `Print` prints one. */
  error(node: _R, level: number): string[] {
    const text = _text(node);
    return text ? Printer.error_text(text, level) : [];
  }

  /** `head` starting the first of `lines`, and the others after it; `head` alone where `lines` are none (an `Error`
   * with no text). */
  static prefixed(head: string, lines: string[]): string[] {
    return [lines.length > 0 ? `${head} ${lines[0]!.trim()}` : head, ...lines.slice(1)];
  }

  /** An item or a statement with its attributes, which start its first line. */
  attributed(node: _R, level: number): string[] {
    const inner = node.kind === "AttributedItem" ? node.item : node.statement;
    return Printer.prefixed(`${_INDENT.repeat(level)}${this.attributes(node.attributes)}`, this.item(inner, level));
  }

  /** A directive, at the start of its line; a conditional's group between its lines, at `level`. */
  directive(node: _R, level: number): string[] {
    const outer = this.level;
    this.level = level;
    const lines = this.t(node.directive).split("\n");
    this.level = outer;
    return lines;
  }

  // Design units

  design_unit(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const keyword: string = node.kind === "ModuleDeclaration" ? node.keyword || "module"
      : ({ InterfaceDeclaration: "interface", ProgramDeclaration: "program", PackageDeclaration: "package" } as
        Record<string, string>)[node.kind]!;
    const end = ({ module: "endmodule", macromodule: "endmodule", interface: "endinterface", program: "endprogram",
      package: "endpackage" } as Record<string, string>)[keyword]!;
    const extern = node.kind !== "PackageDeclaration" && Boolean(node.extern);
    const lifetime = node.lifetime ? ` ${node.lifetime}` : "";
    const named = node.name !== null ? ` ${this.sp(node.name)}` : "";
    let head = `${pad}${extern ? "extern " : ""}${keyword}${lifetime}${named}`;
    const lines: string[] = [];
    const imports = node.kind !== "PackageDeclaration" ? _all(node.imports) : [];
    if (imports.length > 0) {
      lines.push(head);
      lines.push(...imports.map((i) => `${pad}${_INDENT}${this.import_text(i)};`));
      head = pad;
    }
    const parameters = node.kind !== "PackageDeclaration" ? _all(node.parameters) : [];
    const ports = node.kind !== "PackageDeclaration" ? _all(node.ports) : [];
    if (parameters.length > 0) {
      lines.push(head + (head === pad ? "#(" : " #("));
      lines.push(...parameters.map((p, i) => `${pad}${_INDENT}${this.parameter_text(p)}${i < parameters.length - 1 ? "," : ""}`));
      head = pad + ")";
    }
    const label = node.labeled && node.name !== null ? ` : ${this.sp(node.name)}` : "";
    if (ports.length > 0 && ports.every((p) => _NON_ANSI.includes(p.kind))) { // a non-ANSI header's ports, on one line
      const names = ports.map((p) => this.port(p)).join(", ");
      lines.push((head.trim() ? head + " (" : head + "(") + names + ");");
      if (extern) return lines; // a header alone
      lines.push(...this.items(_all(node.items), level + 1, lines));
      lines.push(`${pad}${end}${label}`);
      return lines;
    }
    if (ports.length > 0) {
      lines.push(head.trim() ? head + " (" : head + "(");
      lines.push(...ports.map((p, i) => `${pad}${_INDENT}${this.port(p)}${i < ports.length - 1 ? "," : ""}`));
      head = pad + ")";
    }
    lines.push(head + ";");
    if (extern) return lines;
    lines.push(...this.items(_all(node.items), level + 1, lines));
    lines.push(`${pad}${end}${label}`);
    return lines;
  }

  port(node: _R): string {
    const kind = node.kind;
    if (kind === "PortReference") {
      if (node.left === null) return this.sp(node.name);
      const operator = node.operator === null ? "" : node.operator === ":" ? node.operator : ` ${node.operator} `;
      const right = node.right !== null ? this.t(node.right) : "";
      return `${this.sp(node.name)}[${this.t(node.left)}${operator}${right}]`;
    }
    if (kind === "PortConcatenation") return "{" + _all(node.references).map((r) => this.port(r)).join(", ") + "}";
    if (kind === "EmptyPort") return "";
    if (kind === "WildcardPort") return ".*";
    if (kind === "ExplicitPort") {
      const value = node.value === null ? "" : this.port(node.value);
      return `.${this.sp(node.name)}(${value})`;
    }
    if (kind === "ExplicitAnsiPort") {
      const value = node.value === null ? "" : this.t(node.value);
      const direction = node.direction ? `${node.direction} ` : "";
      return `${direction}.${this.sp(node.name)}(${value})`;
    }
    if (kind === "AttributedPort") return `${this.attributes(node.attributes)} ${this.port(node.port)}`;
    if (kind === "Error") return _text(node);
    const dimensions = this.dimensions(node.dimensions);
    if (kind === "InterfacePort") {
      const iface = node.interface !== null ? this.sp(node.interface) : "interface";
      const modport = node.modport !== null ? `.${this.sp(node.modport)}` : "";
      return `${iface}${modport} ${this.sp(node.name)}${dimensions}`;
    }
    const head = _words([node.direction, node.net_type, node.var ? "var" : null,
      node.type !== null ? this.t(node.type) : null]);
    const value = node.value !== null ? ` = ${this.t(node.value)}` : "";
    return (head ? head + " " : "") + this.sp(node.name) + dimensions + value;
  }

  interface_port_declaration(node: _R, level: number): string[] {
    const port = `${this.sp(node.interface)}.${this.sp(node.modport)}`;
    return [`${_INDENT.repeat(level)}${port} ${this.declarators(_all(node.declarators))};`];
  }

  port_declaration(node: _R, level: number): string[] {
    const parts = [node.direction, node.net_type, node.var ? "var" : null, node.type !== null ? this.t(node.type) : null];
    return [_INDENT.repeat(level) + _words(parts) + " " + this.declarators(_all(node.declarators)) + ";"];
  }

  // Parameters

  parameter_text(node: _R): string {
    if (node.kind === "Error") return _text(node);
    if (node.kind === "TypeParameterDeclaration") {
      const assignments = _all(node.assignments).map((a) => this.sp(a.name) + (a.type !== null ? ` = ${this.t(a.type)}` : ""))
        .join(", ");
      return _words([node.keyword, "type", node.restriction, assignments]);
    }
    const assignments = _all(node.assignments).map((a) => this.sp(a.name) + this.dimensions(a.dimensions)
      + (a.value !== null ? ` = ${this.t(a.value)}` : "")).join(", ");
    return _words([node.keyword, node.type !== null ? this.t(node.type) : null, assignments]);
  }

  parameter(node: _R, level: number): string[] {
    return [_INDENT.repeat(level) + this.parameter_text(node) + ";"];
  }

  // Declarations

  strength(node: _R): string {
    if (node.kind === "ChargeStrength") return `(${node.size})`;
    if (node.kind === "PullStrength") return `(${node.strength})`;
    return `(${node.first}, ${node.second})`;
  }

  declaration_head(node: _R): string {
    let parts: (string | null)[];
    if (node.kind === "NetDeclaration") {
      parts = [node.net_type, node.strength !== null ? this.strength(node.strength) : null, node.expansion,
        node.type !== null ? this.t(node.type) : null, node.delay !== null ? this.timing_text(node.delay) : null];
    } else {
      parts = [Printer.variable_prefix(node), node.type !== null ? this.t(node.type) : null];
    }
    return _words(parts);
  }

  /** What a variable declaration says before its type: `local rand const var static`. */
  static variable_prefix(node: _R): string {
    return _words([node.visibility, node.random, node.const ? "const" : null, node.var ? "var" : null, node.lifetime]);
  }

  /** A structure or union of several members over several lines, one member a line; null for any other type. */
  struct_lines(value: any, level: number): string[] | null {
    const node = this.p.node(value);
    if (node.kind !== "structtype" || _all(node.helpers.get("members")).length < 2) return null;
    const text = this.p.text(value); // `struct packed { a; b; } [1:0]`, as the family writes it on one line
    const opening = text.indexOf(" { ");
    const [head, rest] = [text.slice(0, opening), text.slice(opening + 3)];
    const closing = rest.lastIndexOf(" }");
    const [body, tail] = [rest.slice(0, closing), rest.slice(closing + 2)];
    const members = body.split("; ").filter((m) => m).map((m) => m + ";");
    members[members.length - 1] = members[members.length - 1]!.replace(/;+$/, "");
    const pad = _INDENT.repeat(level);
    return [`${head} {`, ...members.map((m) => m.endsWith(";") ? `${pad}${_INDENT}${m}` : `${pad}${_INDENT}${m};`),
      `${pad}}${tail}`];
  }

  declaration(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    if (node.type !== null) {
      const lines = this.struct_lines(node.type, level);
      if (lines !== null) {
        let prefix: string;
        if (node.kind === "VariableDeclaration") {
          prefix = Printer.variable_prefix(node);
        } else {
          prefix = _words([node.net_type, node.strength !== null ? this.strength(node.strength) : null, node.expansion]);
        }
        lines[0] = pad + (prefix ? prefix + " " : "") + lines[0];
        lines[lines.length - 1] += " " + this.declarators(_all(node.declarators)) + ";";
        return lines;
      }
    }
    return [pad + this.declaration_head(node) + " " + this.declarators(_all(node.declarators)) + ";"];
  }

  typedef(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const visibility = node.visibility ? `${node.visibility} ` : "";
    const dimensions = this.dimensions(node.dimensions);
    const lines = this.struct_lines(node.type, level);
    if (lines !== null) {
      lines[0] = `${pad}${visibility}typedef ${lines[0]}`;
      lines[lines.length - 1] += ` ${this.sp(node.name)}${dimensions};`;
      return lines;
    }
    return [`${pad}${visibility}typedef ${this.t(node.type)} ${this.sp(node.name)}${dimensions};`];
  }

  genvar(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}genvar ${_all(node.names).map((n) => this.sp(n)).join(", ")};`];
  }

  /** `package::name, package::*`. */
  import_items(items: _R[]): string {
    return items.map((i) => `${this.sp(i.package)}::${i.name !== null ? this.sp(i.name) : "*"}`).join(", ");
  }

  import_text(node: _R): string {
    return "import " + this.import_items(_all(node.items));
  }

  export_declaration(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}export ${node.all ? "*::*" : this.import_items(_all(node.items))};`];
  }

  import_declaration(node: _R, level: number): string[] {
    return [_INDENT.repeat(level) + this.import_text(node) + ";"];
  }

  modport(node: _R, level: number): string[] {
    const items = _all(node.items).map((i) => `${this.sp(i.name)} (${_all(i.ports).map((p) => this.modport_port(p))
      .join(", ")})`).join(", ");
    return [`${_INDENT.repeat(level)}modport ${items};`];
  }

  modport_port(node: _R): string {
    if (_some(node.attributes)) { // each port's own group: `(* a *) input d, (* a *) input e`
      return `${this.attributes(node.attributes)} ${this.modport_port_text(node)}`;
    }
    return this.modport_port_text(node);
  }

  modport_port_text(node: _R): string {
    if (node.kind === "ModportClocking") return `clocking ${this.sp(node.name)}`;
    if (node.kind === "ModportSubroutine") {
      return `${node.keyword} ` + (node.name !== null ? this.sp(node.name) : this.subroutine_head(node.prototype));
    }
    if (node.explicit) return `${node.direction} .${this.sp(node.name)}(${node.value !== null ? this.t(node.value) : ""})`;
    return `${node.direction} ${this.sp(node.name)}`;
  }

  continuous_assign(node: _R, level: number): string[] {
    const strength = node.strength !== null ? ` ${this.strength(node.strength)}` : "";
    const delay = node.delay !== null ? ` ${this.timing_text(node.delay)}` : "";
    return [`${_INDENT.repeat(level)}assign${strength}${delay} ${_all(node.assignments).map((a) => this.t(a)).join(", ")};`];
  }

  net_type_declaration(node: _R, level: number): string[] {
    const fn = node.function !== null ? ` with ${this.name(node.function)}` : "";
    return [`${_INDENT.repeat(level)}nettype ${this.t(node.type)} ${this.sp(node.name)}${fn};`];
  }

  dpi_import(node: _R, level: number): string[] {
    const c_name = node.c_name !== null ? `${this.sp(node.c_name)} = ` : "";
    const words = ["import", `"${node.spec}"`, node.property, c_name + this.subroutine_head(node.prototype)];
    return [_INDENT.repeat(level) + _words(words) + ";"];
  }

  dpi_export(node: _R, level: number): string[] {
    const c_name = node.c_name !== null ? `${this.sp(node.c_name)} = ` : "";
    return [`${_INDENT.repeat(level)}export "${node.spec}" ${c_name}${node.keyword} ${this.sp(node.name)};`];
  }

  bind(node: _R, level: number): string[] {
    const instances = _some(node.instances) ? `: ${node.instances.map((i: any) => this.t(i)).join(", ")}` : "";
    return [`${_INDENT.repeat(level)}bind ${this.t(node.target)}${instances} `
      + this.instantiation(node.instantiation, 0)[0]];
  }

  elaboration_task(node: _R, level: number): string[] {
    const args = _some(node.arguments) ? `(${node.arguments.map((a: any) => this.type_or_text(a)).join(", ")})` : "";
    return [`${_INDENT.repeat(level)}${node.name}${args};`];
  }

  empty_item(_node: _R, level: number): string[] {
    return [_INDENT.repeat(level) + ";"];
  }

  net_alias(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}alias ${_all(node.nets).map((n) => this.t(n)).join(" = ")};`];
  }

  defparam(node: _R, level: number): string[] {
    const assignments = _all(node.assignments).map((a) => `${this.t(a.target)} = ${this.t(a.value)}`).join(", ");
    return [`${_INDENT.repeat(level)}defparam ${assignments};`];
  }

  time_units(node: _R, level: number): string[] {
    const precision = node.precision !== null ? ` / ${this.t(node.precision)}` : "";
    return [`${_INDENT.repeat(level)}${node.keyword} ${this.t(node.time)}${precision};`];
  }

  procedural(node: _R, level: number): string[] {
    const keyword = node.kind === "AlwaysConstruct" ? node.keyword
      : node.kind === "InitialConstruct" ? "initial" : "final";
    return this.headed(_INDENT.repeat(level) + keyword, node.body, level);
  }

  /** A function's or a task's header, without its `;`. */
  subroutine_head(node: _R): string {
    const task = node.kind === "TaskDeclaration";
    const parts = [node.extern ? "extern" : null, task && node.forkjoin ? "forkjoin" : null, node.pure ? "pure" : null,
      node.virtual ? "virtual" : null, node.visibility, node.static ? "static" : null, task ? "task" : "function",
      Printer.specifier_text(node), node.lifetime];
    if (!task && node.type !== null) parts.push(this.t(node.type));
    let head = _words(parts) + " " + this.name(node.name);
    if (_some(node.ports)) head += "(" + node.ports.map((p: any) => this.tf_port(p)).join(", ") + ")";
    return head;
  }

  subroutine(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const lines = [pad + this.subroutine_head(node) + ";"];
    if (_prototype(node)) return lines;
    lines.push(...this.items(_all(node.body), level + 1, lines));
    const end = node.kind === "TaskDeclaration" ? "endtask" : "endfunction";
    lines.push(pad + end + (node.labeled ? ` : ${this.name(node.name)}` : ""));
    return lines;
  }

  class_declaration(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const keyword = node.virtual ? "virtual class" : node.interface ? "interface class" : "class";
    let head = `${pad}${keyword} ${node.final ? ":final " : ""}${this.sp(node.name)}`;
    const lines: string[] = [];
    const parameters = _all(node.parameters);
    if (parameters.length > 0) {
      lines.push(head + " #(");
      lines.push(...parameters.map((p, i) => `${pad}${_INDENT}${this.parameter_text(p)}${i < parameters.length - 1 ? "," : ""}`));
      head = pad + ")";
    }
    if (node.base !== null) {
      const args = _some(node.arguments) ? `(${node.arguments.map((a: any) => this.type_or_text(a)).join(", ")})`
        : node.defaulted ? "(default)" : "";
      head += ` extends ${this.named_type(node.base)}${args}`;
    }
    if (_some(node.interfaces)) {
      head += ` ${node.interface ? "extends" : "implements"} ` + node.interfaces.map((i: any) => this.named_type(i))
        .join(", ");
    }
    lines.push(head + ";");
    lines.push(...this.items(_all(node.items), level + 1, lines));
    lines.push(`${pad}endclass` + (node.labeled ? ` : ${this.sp(node.name)}` : ""));
    return lines;
  }

  // Constraints

  constraint_declaration(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const words = [node.static ? "static" : null, "constraint", Printer.specifier_text(node), this.name(node.name)];
    const lines = [pad + _words(words) + " {"];
    const body = this.constraint_items(_all(node.items), level + 1, lines);
    return [...lines, ...body, `${pad}}`];
  }

  constraint_prototype(node: _R, level: number): string[] {
    const words = [node.qualifier, node.static ? "static" : null, "constraint", Printer.specifier_text(node),
      this.sp(node.name)];
    return [_INDENT.repeat(level) + _words(words) + ";"];
  }

  /** A method's or a constraint's `:initial` or `:extends`, and `:final`. */
  static specifier_text(node: _R): string {
    return [node.specifier, node.final ? "final" : null].filter((w) => w).map((w) => `:${w}`).join(" ");
  }

  /** The lines of a constraint block's items, `Constraints` terms: a trailing comment ends the line before it. */
  constraint_items(items: any[], level: number, after: string[]): string[] {
    const lines: string[] = [];
    let previous_multiline = false;
    for (const item of items) {
      const node = this.p.node(item);
      const host = lines.length > 0 ? lines : after;
      if (node.kind === "comment" && node.attributes.get("trailing") && host.length > 0) {
        host[host.length - 1] += "  " + this.t(item);
        continue;
      }
      const multiline = node.kind === "ifdefdirective"; // a blank line around a conditional, as around an item that spans lines
      if (lines.length > 0 && (previous_multiline || multiline)) lines.push("");
      lines.push(...this.constraint(item, level));
      previous_multiline = multiline;
    }
    return lines;
  }

  /** A constraint's lines: a block opens on its header's line, any other body goes on the next. */
  constraint(value: any, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const node = this.p.node(value);
    const kind = node.kind;
    if (kind === "constraintblock") {
      const lines = [`${pad}{`];
      const body = this.constraint_items([...node.many], level + 1, lines);
      return [...lines, ...body, `${pad}}`];
    }
    if (kind === "implicationconstraint") {
      return this.constraint_headed(`${pad}${this.operand(node.subterms.get("condition"), IMPLY + 1)} ->`,
        node.subterms.get("body"), level);
    }
    if (kind === "conditionalconstraint") {
      const lines = this.constraint_headed(`${pad}if (${this.t(node.subterms.get("condition"))})`,
        node.subterms.get("consequence"), level);
      const alternative = node.subterms.get("alternative");
      if (alternative === null) return lines;
      let tail: string[];
      if (this.p.node(alternative).kind === "conditionalconstraint") { // else if
        tail = this.constraint(alternative, level);
        tail[0] = "else " + tail[0]!.trim();
      } else {
        tail = this.constraint_headed("else", alternative, level);
      }
      if (this.p.node(node.subterms.get("consequence")).kind === "constraintblock") {
        lines[lines.length - 1] += " " + tail[0];
        return [...lines, ...tail.slice(1)];
      }
      return [...lines, pad + tail[0], ...tail.slice(1)];
    }
    if (kind === "foreachconstraint") {
      const head = this.t(value).split(")")[0] + ")"; // `foreach (array[variables])`, as the family writes it
      return this.constraint_headed(pad + head, node.subterms.get("body"), level);
    }
    if (_CONDITIONALS.includes(kind)) { // each branch's constraints laid out as the declaration's, at its level
      const lines: string[] = [];
      let branch: Terms.Node | null = node;
      while (branch !== null) {
        if (branch.kind === "ifdefdirective") {
          lines.push(`\`${branch.attributes.get("negated") ? "ifndef" : "ifdef"} ${this.macro_condition(branch)}`);
        } else if (branch.kind === "elsifdirective") {
          lines.push(`\`elsif ${this.macro_condition(branch)}`);
        } else {
          lines.push("`else");
        }
        lines.push(...this.constraint_items([...branch.many], level, lines));
        const alternative: any = branch.subterms.get("alternative") ?? null;
        branch = alternative === null ? null : this.p.node(alternative);
      }
      return [...lines, "`endif"];
    }
    if (["comment", "includedirective", "definedirective", "undefdirective", "timescaledirective",
      "defaultnettypedirective", "otherdirective", "disabledtext"].includes(kind)) {
      const text = this.t(value).split("\n");
      return [kind === "comment" ? pad + text[0] : text[0]!, ...text.slice(1)];
    }
    const text = this.t(value);
    if (kind === "error") return Printer.error_text(text, level);
    return [pad + text + (text.endsWith(";") || text.endsWith("}") ? "" : ";")];
  }

  /** A conditional directive's or its `` `elsif ``'s macro's name, or its condition. */
  macro_condition(node: Terms.Node): string {
    return node.helpers.has("name") ? this.p.spelling(node.helpers.get("name"))
      : this.t(node.subterms.get("condition"));
  }

  constraint_headed(head: string, body: any, level: number): string[] {
    if (this.p.node(body).kind === "constraintblock") {
      const block = this.constraint(body, level);
      return [head + " " + block[0]!.trim(), ...block.slice(1)];
    }
    return [head, ...this.constraint(body, level + 1)];
  }

  /** Invalid syntax's text, as written, its first line at `level`. */
  static error_text(text: string, level: number): string[] {
    return text.split("\n").map((line, i) => i === 0 ? _INDENT.repeat(level) + line : line);
  }

  forward_typedef(node: _R, level: number): string[] {
    const keyword = node.keyword ? `${node.keyword} ` : "";
    return [`${_INDENT.repeat(level)}typedef ${keyword}${this.sp(node.name)};`];
  }

  tf_port(node: _R): string {
    const parts = [node.const ? "const" : null, node.direction, node.static ? "static" : null, node.var ? "var" : null,
      node.type !== null ? this.t(node.type) : null, this.sp(node.name) + this.dimensions(node.dimensions)];
    const text = _words([_some(node.attributes) ? this.attributes(node.attributes) : null, ...parts]);
    return text + (node.value !== null ? ` = ${this.t(node.value)}` : "");
  }

  // Generate constructs

  generate_region(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const lines = [`${pad}generate`];
    const body = this.items(_all(node.items), level + 1, lines);
    return [...lines, ...body, `${pad}endgenerate`];
  }

  generate_for(node: _R, level: number): string[] {
    const genvar = node.genvar ? "genvar " : "";
    const head = `${_INDENT.repeat(level)}for (${genvar}${this.sp(node.name)} = ${this.t(node.start)}; `
      + `${this.t(node.condition)}; ${this.t(node.step)})`;
    return this.generate_headed(head, node.body, level);
  }

  generate_if(node: _R, level: number): string[] {
    const lines = this.generate_headed(`${_INDENT.repeat(level)}if (${this.t(node.condition)})`, node.consequence, level);
    const alternative = node.alternative;
    if (alternative === null) return lines;
    let tail: string[];
    if (alternative.kind === "GenerateIf") { // else if
      tail = this.generate_if(alternative, level);
      tail[0] = "else " + tail[0]!.trim();
    } else {
      tail = this.generate_headed("else", alternative, level);
    }
    if (node.consequence.kind === "GenerateBlock") {
      lines[lines.length - 1] += " " + tail[0];
      return [...lines, ...tail.slice(1)];
    }
    return [...lines, _INDENT.repeat(level) + tail[0], ...tail.slice(1)];
  }

  generate_case(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const lines = [`${pad}case (${this.t(node.expression)})`];
    for (const item of _all(node.items)) {
      if (item.kind === "Error") {
        lines.push(...this.error(item, level + 1));
        continue;
      }
      const label = _some(item.expressions) ? item.expressions.map((e: any) => this.t(e)).join(", ") : "default";
      lines.push(...this.generate_headed(`${pad}${_INDENT}${label}:`, item.body, level + 1));
    }
    lines.push(`${pad}endcase`);
    return lines;
  }

  /** `head body`: a block opens on the header's line, any other item goes on the next. */
  generate_headed(head: string, body: _R, level: number): string[] {
    if (body.kind === "GenerateBlock") {
      const block = this.generate_block(body, level);
      return [head + " " + block[0]!.trim(), ...block.slice(1)];
    }
    return [head, ...this.item(body, level + 1)];
  }

  generate_block(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const name = node.name !== null ? ` : ${this.sp(node.name)}` : "";
    const end = node.labeled && node.name !== null ? ` : ${this.sp(node.name)}` : "";
    const lines = [`${pad}begin${name}`];
    const body = this.items(_all(node.items), level + 1, lines);
    return [...lines, ...body, `${pad}end${end}`];
  }

  // Instantiation, gates, primitives, configurations and specify blocks

  gate_instantiation(node: _R, level: number): string[] {
    const head = _words([node.keyword || this.sp(node.primitive),
      node.strength !== null ? this.strength(node.strength) : null,
      node.delay !== null ? this.timing_text(node.delay) : null]);
    const instances = _all(node.instances).map((i) => _words([
      i.name !== null ? this.sp(i.name) + this.dimensions(i.dimensions) : null,
      "(" + _all(i.terminals).map((x) => this.t(x)).join(", ") + ")"])).join(", ");
    return [`${_INDENT.repeat(level)}${head} ${instances};`];
  }

  udp_declaration(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const ports = _all(node.ports).map((p) => this.udp_header_port(p)).join(", ");
    if (node.extern) return [`${pad}extern primitive ${this.sp(node.name)} (${ports});`];
    const lines = [`${pad}primitive ${this.sp(node.name)} (${ports});`];
    lines.push(..._all(node.declarations).map((d) => `${pad}${_INDENT}${this.udp_port(d)};`));
    if (node.initial !== null) {
      lines.push(`${pad}${_INDENT}initial ${this.sp(node.initial.name)} = ${this.t(node.initial.value)};`);
    }
    lines.push(`${pad}${_INDENT}table`);
    lines.push(...this.items(_all(node.entries), level + 2, lines));
    lines.push(`${pad}${_INDENT}endtable`);
    lines.push(`${pad}endprimitive` + (node.labeled ? ` : ${this.sp(node.name)}` : ""));
    return lines;
  }

  udp_header_port(node: any): string {
    if (node instanceof _R) {
      return node.kind === "WildcardPort" ? ".*" : node.kind === "Error" ? _text(node) : this.udp_port(node);
    }
    return this.sp(node); // an identifier
  }

  udp_port(node: _R): string {
    const head = _words([_some(node.attributes) ? this.attributes(node.attributes) : null, node.direction,
      node.reg ? "reg" : null]);
    const value = node.value !== null ? ` = ${this.t(node.value)}` : "";
    return `${head} ${_all(node.names).map((n) => this.sp(n)).join(", ")}${value}`;
  }

  udp_entry(node: _R, level: number): string[] {
    const current = node.current !== null ? ` : ${node.current}` : "";
    return [`${_INDENT.repeat(level)}${node.inputs}${current} : ${node.output};`];
  }

  config_declaration(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const lines = [`${pad}config ${this.sp(node.name)};`];
    lines.push(..._all(node.localparams).map((p) => `${pad}${_INDENT}${this.parameter_text(p)};`));
    lines.push(`${pad}${_INDENT}design ${_all(node.design).map((c) => this.config_cell(c)).join(" ")};`);
    lines.push(...this.items(_all(node.rules), level + 1, lines));
    lines.push(`${pad}endconfig` + (node.labeled ? ` : ${this.sp(node.name)}` : ""));
    return lines;
  }

  config_cell(node: _R): string {
    return (node.library !== null ? `${this.sp(node.library)}.` : "") + this.sp(node.cell);
  }

  config_rule(node: _R, level: number): string[] {
    let head: string;
    if (node.keyword === "instance") {
      head = `instance ${_all(node.path).map((p) => this.sp(p)).join(".")}`;
    } else if (node.keyword === "cell") {
      head = `cell ${this.config_cell(node.cell)}`;
    } else {
      head = "default";
    }
    const clause = node.clause;
    let text: string;
    if (clause.kind === "ConfigLiblist") {
      text = ["liblist", ..._all(clause.libraries).map((lib) => this.sp(lib))].join(" ");
    } else {
      const cell = clause.cell !== null ? ` ${this.config_cell(clause.cell)}` : "";
      const parameters = _some(clause.parameters) ? ` ${this.parameter_values(clause.parameters).trim()}` : "";
      text = `use${cell}${parameters}${clause.config ? ":config" : ""}`;
    }
    return [`${_INDENT.repeat(level)}${head} ${text};`];
  }

  specify_block(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const lines = [`${pad}specify`];
    const body = this.items(_all(node.items), level + 1, lines);
    return [...lines, ...body, `${pad}endspecify`];
  }

  specparam(node: _R, level: number): string[] {
    const kind = node.type !== null ? ` ${this.t(node.type)}` : "";
    const assignments = _all(node.assignments).map((a) => `${this.sp(a.name)} = ` + (a.limit !== null
      ? `(${this.t(a.value)}, ${this.t(a.limit)})` : this.t(a.value))).join(", ");
    return [`${_INDENT.repeat(level)}specparam${kind} ${assignments};`];
  }

  path(node: _R, level: number): string[] {
    const head = node.condition !== null ? `if (${this.t(node.condition)}) ` : node.ifnone ? "ifnone " : "";
    const inputs = (node.edge ? `${node.edge} ` : "") + _all(node.inputs).map((i) => this.t(i)).join(", ");
    let outputs = _all(node.outputs).map((o) => this.t(o)).join(", ");
    if (node.data !== null) outputs = `(${outputs} ${node.data_polarity} ${this.t(node.data)})`;
    const delays = _all(node.delays);
    let written = delays.map((d) => this.t(d)).join(", ");
    written = delays.length > 1 ? `(${written})` : written;
    return [`${_INDENT.repeat(level)}${head}(${inputs} ${node.polarity || ""}${node.operator} ${outputs}) = ${written};`];
  }

  timing_check(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}${node.name}(${_all(node.arguments).map((a) => this.timing_argument(a)).join(", ")});`];
  }

  timing_argument(node: any): string {
    if (!(node instanceof _R)) return this.type_or_text(node); // an expression, or an empty argument
    const descriptors = node.descriptors !== null ? ` [${node.descriptors}]` : "";
    const edge = node.edge ? `${node.edge}${descriptors} ` : "";
    const condition = node.condition !== null ? ` &&& ${this.t(node.condition)}` : "";
    return `${edge}${this.t(node.terminal)}${condition}`;
  }

  pulse_style(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}${node.keyword} ${_all(node.outputs).map((o) => this.t(o)).join(", ")};`];
  }

  instantiation(node: _R, level: number): string[] {
    const parameters = this.parameter_values(_all(node.parameters));
    const instances = _all(node.instances).map((i) => this.sp(i.name) + this.dimensions(i.dimensions)
      + " (" + _all(i.connections).map((c) => this.connection(c)).join(", ") + ")").join(", ");
    return [`${_INDENT.repeat(level)}${this.name(node.module)}${parameters} ${instances};`];
  }

  /** ` #(values)`, or nothing without values. */
  parameter_values(parameters: any[]): string {
    return parameters.length > 0 ? " #(" + parameters.map((p) => this.connection(p)).join(", ") + ")" : "";
  }

  connection(node: any): string {
    if (node instanceof _R) {
      if (node.kind === "AttributedConnection") {
        return `${this.attributes(node.attributes)} ${this.connection(node.connection)}`;
      }
      if (node.kind === "WildcardConnection") return ".*";
      return _text(node); // an Error
    }
    return this.type_or_text(node);
  }

  // Statements

  /** `head body`: a block opens on the header's line, a null statement ends it, and any other statement goes on the
   * next line, one level in. */
  headed(head: string, body: _R, level: number): string[] {
    if ([..._BLOCKS, "TimedStatement"].includes(body.kind)) {
      const lines = this.item(body, level);
      return [head + " " + lines[0]!.trim(), ...lines.slice(1)];
    }
    if (body.kind === "NullStatement") return [head + ";"];
    return [head, ...this.item(body, level + 1)];
  }

  simple(node: _R, level: number): string[] {
    return [_INDENT.repeat(level) + this.simple_text(node)];
  }

  simple_text(node: _R): string {
    const kind = node.kind;
    if (kind === "AssignmentStatement") {
      const timing = node.timing !== null ? `${this.timing_text(node.timing)} ` : "";
      return `${this.t(node.target)} ${node.operator} ${timing}${this.t(node.value)};`;
    }
    if (kind === "ExpressionStatement") return this.t(node.expression) + ";";
    if (kind === "NullStatement") return ";";
    if (kind === "BreakStatement") return "break;";
    if (kind === "ContinueStatement") return "continue;";
    if (kind === "ReturnStatement") return "return" + (node.value !== null ? ` ${this.t(node.value)}` : "") + ";";
    if (kind === "EventTrigger") {
      const timing = node.timing !== null ? `${this.timing_text(node.timing)} ` : "";
      return `${node.nonblocking ? "->>" : "->"} ${timing}${this.t(node.event)};`;
    }
    if (kind === "ForceStatement") return `${node.keyword} ${this.t(node.target)} = ${this.t(node.value)};`;
    if (kind === "ReleaseStatement") return `${node.keyword} ${this.t(node.target)};`;
    if (kind === "WaitForkStatement") return "wait fork;";
    if (kind === "CheckerStatement") return this.instantiation(node.instantiation, 0)[0]!;
    return `disable ${node.target !== null ? this.t(node.target) : "fork"};`; // a DisableStatement
  }

  block(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const seq = node.kind === "SeqBlock";
    const name = node.name !== null ? ` : ${this.sp(node.name)}` : "";
    const end = node.labeled && node.name !== null ? ` : ${this.sp(node.name)}` : "";
    const lines = [`${pad}${seq ? "begin" : "fork"}${name}`];
    const body = this.items(_all(node.items), level + 1, lines);
    return [...lines, ...body, `${pad}${seq ? "end" : node.join}${end}`];
  }

  if_statement(node: _R, level: number, head: string | null = null): string[] {
    const pad = _INDENT.repeat(level);
    const qualifier = node.qualifier ? `${node.qualifier} ` : "";
    const start = (head !== null ? head : pad) + `${qualifier}if (${this.t(node.condition)})`;
    const lines = this.headed(start, node.consequence, level);
    const alternative = node.alternative;
    if (alternative === null) return lines;
    const block = _BLOCKS.includes(node.consequence.kind);
    if (alternative.kind === "IfStatement" && alternative.qualifier === null) {
      if (block) {
        const tail = this.if_statement(alternative, level, "else ");
        lines[lines.length - 1] += " " + tail[0];
        return [...lines, ...tail.slice(1)];
      }
      return [...lines, ...this.if_statement(alternative, level, pad + "else ")];
    }
    if (block) {
      const tail = this.headed("else", alternative, level);
      lines[lines.length - 1] += " " + tail[0];
      return [...lines, ...tail.slice(1)];
    }
    return [...lines, ...this.headed(pad + "else", alternative, level)];
  }

  case(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const qualifier = node.qualifier ? `${node.qualifier} ` : "";
    const kind = node.inside ? " inside" : node.matches ? " matches" : "";
    const lines = [`${pad}${qualifier}${node.keyword} (${this.t(node.expression)})${kind}`];
    for (const item of _all(node.items)) {
      if (item.kind === "Error") {
        lines.push(...this.error(item, level + 1));
        continue;
      }
      if (item.kind === "PatternCaseItem") {
        const guard = item.guard !== null ? ` &&& ${this.t(item.guard)}` : "";
        lines.push(...this.case_item(`${pad}${_INDENT}${this.t(item.pattern)}${guard}:`, item.body, level));
        continue;
      }
      const label = _some(item.expressions) ? item.expressions.map((e: any) => this.t(e)).join(", ") : "default";
      lines.push(...this.case_item(`${pad}${_INDENT}${label}:`, item.body, level));
    }
    lines.push(`${pad}endcase`);
    return lines;
  }

  /** `label: body`: a null statement, a block or a one-line statement on the label's line, else on the next. */
  case_item(head: string, body: _R, level: number): string[] {
    if (body.kind === "NullStatement") return [`${head} ;`];
    if (_BLOCKS.includes(body.kind)) return this.headed(head, body, level + 1);
    const inner = this.item(body, 0);
    if (Printer.STATEMENTS.has(body.kind) && inner.length === 1) return [`${head} ${inner[0]}`];
    return this.headed(head, body, level + 1);
  }

  randcase(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const lines = [`${pad}randcase`];
    for (const item of _all(node.items)) {
      lines.push(...this.case_item(`${pad}${_INDENT}${this.t(item.weight)}:`, item.body, level));
    }
    lines.push(`${pad}endcase`);
    return lines;
  }

  randsequence(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const lines = [`${pad}randsequence (${node.first !== null ? this.sp(node.first) : ""})`];
    for (const production of _all(node.productions)) lines.push(...this.production(production, level + 1));
    lines.push(`${pad}endsequence`);
    return lines;
  }

  /** `type name(ports) : rules;` on a line, but for code that spans lines. */
  production(node: _R, level: number): string[] {
    let head = _words([node.type !== null ? this.t(node.type) : null, this.sp(node.name)]);
    if (_some(node.ports)) head += "(" + node.ports.map((p: any) => this.tf_port(p)).join(", ") + ")";
    const rules = _all(node.rules).map((r) => this.production_rule(r, level)).join(" | ");
    return (_INDENT.repeat(level) + `${head} : ${rules};`).split("\n");
  }

  production_rule(node: _R, level: number): string {
    const parts: string[] = [];
    if (node.rand_join) parts.push("rand join" + (node.bias !== null ? ` (${this.t(node.bias)})` : ""));
    parts.push(..._all(node.items).map((i) => this.production_item(i, level)));
    if (node.weight !== null) parts.push(`:= ${this.t(node.weight)}`);
    if (node.code !== null) parts.push(this.production_item(node.code, level));
    return parts.join(" ");
  }

  /** A production item's text; code that spans lines continues on lines of its own, at `level`. */
  production_item(node: _R, level: number): string {
    const kind = node.kind;
    if (kind === "ProductionCall") {
      const args = _some(node.arguments) ? `(${node.arguments.map((a: any) => this.type_or_text(a)).join(", ")})` : "";
      return this.sp(node.name) + args;
    }
    if (kind === "ProductionCode") {
      const items = _all(node.items);
      const body = this.items(items, level + 1);
      const commented = items.some((i) => ["Comment", "Directive"].includes(i.kind));
      if (!commented && body.length === items.length) { // a statement on a line each, and no comment to end one
        return body.length > 0 ? "{ " + body.map((line) => line.trim()).join(" ") + " }" : "{ }";
      }
      return ["{", ...body, _INDENT.repeat(level) + "}"].join("\n");
    }
    if (kind === "ProductionIf") {
      const alternative = node.alternative === null ? "" : ` else ${this.production_item(node.alternative, level)}`;
      return `if (${this.t(node.condition)}) ${this.production_item(node.consequence, level)}${alternative}`;
    }
    if (kind === "ProductionRepeat") return `repeat (${this.t(node.count)}) ${this.production_item(node.item, level)}`;
    if (kind === "Error") return _text(node);
    const items = _all(node.items).map((i) => `${_some(i.values) ? i.values.map((v: any) => this.t(v)).join(", ")
      : "default"}: ${this.production_item(i.item, level)};`).join(" "); // a ProductionCase
    return `case (${this.t(node.expression)}) ${items} endcase`;
  }

  loop(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const kind = node.kind;
    if (kind === "ForStatement") {
      const initializers = _all(node.initializers).map((i) => this.for_initializer(i)).join(", ");
      const condition = node.condition !== null ? this.t(node.condition) : "";
      const steps = _all(node.steps).map((s) => this.t(s)).join(", ");
      return this.headed(`${pad}for (${initializers}; ${condition}; ${steps})`, node.body, level);
    }
    if (kind === "WhileStatement") return this.headed(`${pad}while (${this.t(node.condition)})`, node.body, level);
    if (kind === "RepeatStatement") return this.headed(`${pad}repeat (${this.t(node.count)})`, node.body, level);
    if (kind === "ForeverStatement") return this.headed(`${pad}forever`, node.body, level);
    if (kind === "ForeachStatement") {
      return this.headed(`${pad}foreach (${this.t(node.array)}[${this.loop_variables(node.variables)}])`, node.body,
        level);
    }
    const lines = this.headed(`${pad}do`, node.body, level); // a DoWhileStatement
    const tail = `while (${this.t(node.condition)});`;
    if (_BLOCKS.includes(node.body.kind)) lines[lines.length - 1] += " " + tail;
    else lines.push(pad + tail);
    return lines;
  }

  /** `foreach`'s variables, of which a skipped one is empty. */
  loop_variables(variables: any[] | null): string {
    const out: string[] = [];
    for (const value of _all(variables)) {
      const [tag, record] = Terms.kindOf(value);
      out.push(tag !== "identifier" ? "" : this.sp(record));
    }
    return out.join(", ");
  }

  for_initializer(node: any): string {
    if (node instanceof _R) {
      if (node.kind === "Error") return _text(node);
      const head = this.declaration_head(node);
      return (head ? head + " " : "") + this.declarators(_all(node.declarators));
    }
    return this.t(node);
  }

  timed(node: _R, level: number): string[] {
    const head = _INDENT.repeat(level) + this.timing_text(node.timing);
    if (node.body === null) return [head + ";"];
    if (_BLOCKS.includes(node.body.kind)) return this.headed(head, node.body, level);
    const inner = this.item(node.body, 0);
    if (inner.length === 1) return [`${head} ${inner[0]}`];
    return this.headed(head, node.body, level);
  }

  wait(node: _R, level: number): string[] {
    const head = `${_INDENT.repeat(level)}wait (${this.t(node.condition)})`;
    if (node.body === null) return [head + ";"];
    const inner = this.item(node.body, 0);
    if (inner.length === 1 && !_BLOCKS.includes(node.body.kind)) return [`${head} ${inner[0]}`];
    return this.headed(head, node.body, level);
  }

  assertion(node: _R, level: number): string[] {
    const deferral = node.deferral ? ` ${node.deferral}` : "";
    return this.actions(`${_INDENT.repeat(level)}${node.keyword}${deferral} (${this.t(node.expression)})`, node, level);
  }

  concurrent(node: _R, level: number): string[] {
    const kind = node.sequence ? "sequence" : "property";
    return this.actions(`${_INDENT.repeat(level)}${node.keyword} ${kind} (${this.spec(node.spec)})`, node, level);
  }

  wait_order(node: _R, level: number): string[] {
    const events = _all(node.events).map((e) => this.t(e)).join(", ");
    return this.actions(`${_INDENT.repeat(level)}wait_order (${events})`, node, level);
  }

  expect(node: _R, level: number): string[] {
    return this.actions(`${_INDENT.repeat(level)}expect (${this.spec(node.spec)})`, node, level);
  }

  labeled(node: _R, level: number): string[] {
    return Printer.prefixed(`${_INDENT.repeat(level)}${this.sp(node.label)}:`, this.item(node.statement, level));
  }

  /** An assertion's head, then what passes and after `else` what fails. */
  actions(head: string, node: _R, level: number): string[] {
    const [passing, failing] = [node.pass_action, node.fail_action];
    if (passing === null && failing === null) return [head + ";"];
    let lines: string[];
    if (passing !== null) {
      const inner = this.item(passing, 0);
      lines = inner.length === 1 ? [`${head} ${inner[0]}`] : this.headed(head, passing, level);
    } else {
      lines = [head];
    }
    if (failing !== null) {
      const inner = this.item(failing, 0);
      if (inner.length === 1) {
        lines[lines.length - 1] += ` else ${inner[0]}`;
      } else {
        const tail = this.headed("else", failing, level);
        lines[lines.length - 1] += " " + tail[0];
        lines.push(...tail.slice(1));
      }
    }
    return lines;
  }

  // Assertions

  assertion_item(node: _R, level: number): string[] {
    const lines = this.item(node.assertion, level);
    if (node.label !== null) return Printer.prefixed(`${_INDENT.repeat(level)}${this.sp(node.label)}:`, lines);
    return lines;
  }

  /** `(ports)`, or nothing without ports. */
  assertion_ports(ports: _R[] | null): string {
    if (!_some(ports)) return "";
    const texts = ports!.map((q) => _words([q.local ? "local" : null, q.direction,
      q.type !== null ? this.t(q.type) : null, this.sp(q.name) + this.dimensions(q.dimensions)])
      + (q.value !== null ? ` = ${this.t(q.value)}` : ""));
    return "(" + texts.join(", ") + ")";
  }

  assertion_declaration(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const keyword = node.kind === "PropertyDeclaration" ? "property" : "sequence";
    const lines = [`${pad}${keyword} ${this.sp(node.name)}${this.assertion_ports(node.ports)};`];
    lines.push(..._all(node.variables).map((v) => this.declaration(v, level + 1)[0]!));
    const body = node.kind === "PropertyDeclaration" ? this.spec(node.spec) : this.t(node.sequence);
    lines.push(`${pad}${_INDENT}${body};`);
    lines.push(`${pad}end${keyword}` + (node.labeled ? ` : ${this.sp(node.name)}` : ""));
    return lines;
  }

  checker_declaration(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const lines = [`${pad}checker ${this.sp(node.name)}${this.assertion_ports(node.ports)};`];
    const body = this.items(_all(node.items), level + 1, lines);
    return [...lines, ...body, `${pad}endchecker` + (node.labeled ? ` : ${this.sp(node.name)}` : "")];
  }

  let_declaration(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}let ${this.sp(node.name)}${this.assertion_ports(node.ports)} = ${this.t(node.value)};`];
  }

  // Coverage

  covergroup(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const ports = _some(node.ports) ? `(${node.ports.map((p: any) => this.tf_port(p)).join(", ")})` : "";
    let event = "";
    if (node.clock !== null) {
      event = ` ${this.timing_text(node.clock)}`;
    } else if (node.sample !== null) {
      event = ` with function sample(${_all(node.sample.ports).map((p) => this.tf_port(p)).join(", ")})`;
    }
    const extends_ = node.extends ? "extends " : "";
    const lines = [`${pad}covergroup ${extends_}${this.sp(node.name)}${ports}${event};`];
    const body = this.items(_all(node.items), level + 1, lines);
    return [...lines, ...body, `${pad}endgroup` + (node.labeled ? ` : ${this.sp(node.name)}` : "")];
  }

  coverage_option(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}${this.t(node.target)} = ${this.t(node.value)};`];
  }

  condition(value: any): string {
    return value !== null ? ` iff (${this.t(value)})` : "";
  }

  /** `head { items }`, or `head;` without items. */
  braced(head: string, items: any[] | null, level: number): string[] {
    if (!_some(items)) return [head + ";"];
    const lines = [head + " {"];
    const body = this.items(items!, level + 1, lines);
    return [...lines, ...body, _INDENT.repeat(level) + "}"];
  }

  coverpoint(node: _R, level: number): string[] {
    let label = "";
    if (node.label !== null) {
      const kind = node.type !== null ? `${this.t(node.type)} ` : "";
      label = `${kind}${this.sp(node.label)}: `;
    }
    const head = `${_INDENT.repeat(level)}${label}coverpoint ${this.t(node.expression)}${this.condition(node.condition)}`;
    return this.braced(head, node.items, level);
  }

  coverage_bins(node: _R, level: number): string[] {
    const size = node.array ? `[${node.size !== null ? this.t(node.size) : ""}]` : "";
    const wildcard = node.wildcard ? "wildcard " : "";
    return [`${_INDENT.repeat(level)}${wildcard}${node.keyword} ${this.sp(node.name)}${size} = `
      + `${this.bins_initializer(node.initializer)}${this.condition(node.condition)};`];
  }

  filtered(value: any): string {
    return value !== null ? ` with (${this.t(value)})` : "";
  }

  bins_initializer(node: _R): string {
    if (node.kind === "BinsValues") {
      return `{${_all(node.values).map((v) => this.t(v)).join(", ")}}${this.filtered(node.filter)}`;
    }
    if (node.kind === "BinsDefault") return node.sequence ? "default sequence" : "default";
    if (node.kind === "BinsExpression") return this.t(node.expression) + this.filtered(node.filter);
    if (node.kind === "Error") return _text(node);
    return _all(node.sequences).map((t) => "(" + _all(t.steps).map((s) => this.transition_step(s)).join(" => ") + ")")
      .join(", "); // BinsTransitions
  }

  transition_step(node: _R): string {
    const values = _all(node.values).map((v) => this.t(v)).join(", ");
    if (node.operator === null) return values;
    const count = node.count;
    const written = AssertionsText.cycles(this.p, count);
    return values + `[${node.operator}${written}]`;
  }

  cover_cross(node: _R, level: number): string[] {
    const label = node.label !== null ? `${this.sp(node.label)}: ` : "";
    const items = _all(node.items).map((i) => this.t(i)).join(", ");
    return this.braced(`${_INDENT.repeat(level)}${label}cross ${items}${this.condition(node.condition)}`, node.body,
      level);
  }

  bins_selection(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}${node.keyword} ${this.sp(node.name)} = ${this.select(node.select, 0)}`
      + `${this.condition(node.condition)};`];
  }

  /** A select expression, in parentheses where its place binds tighter: `&&` and `||` (1, to the left), `with` and
   * `matches` (2), `!` (3). */
  select(node: any, level: number): string {
    const kind = node instanceof _R ? node.kind : "";
    let own: number, text: string;
    if (kind === "BinaryBinsSelect") {
      [own, text] = [1, `${this.select(node.left, 1)} ${node.operator} ${this.select(node.right, 2)}`];
    } else if (kind === "FilteredBinsSelect") {
      [own, text] = [2, `${this.select(node.select, 2)} with (${this.t(node.filter)})`];
    } else if (kind === "MatchesBinsSelect") {
      [own, text] = [2, `${this.select(node.select, 2)} matches ${this.t(node.count)}`];
    } else if (kind === "NotBinsSelect") {
      [own, text] = [3, `!${this.select(node.operand, 3)}`];
    } else if (kind === "BinsOf") {
      const ranges = _all(node.intersect).map((r) => this.t(r)).join(", ");
      const intersect = _some(node.intersect) ? ` intersect {${ranges}}` : "";
      [own, text] = [4, `binsof(${this.t(node.target)})${intersect}`];
    } else if (kind === "ParenthesizedBinsSelect") {
      [own, text] = [4, `(${this.select(node.select, 0)})`];
    } else if (kind === "Error") {
      [own, text] = [4, _text(node)];
    } else { // an expression
      [own, text] = [4, this.t(node)];
    }
    return own < level ? `(${text})` : text;
  }

  // Clocking blocks

  clocking_declaration(node: _R, level: number): string[] {
    const pad = _INDENT.repeat(level);
    const name = node.name !== null ? ` ${this.sp(node.name)}` : "";
    const scope = node.scope ? `${node.scope} ` : "";
    const lines = [`${pad}${scope}clocking${name} ${this.clock(node.clock)};`];
    const body = this.items(_all(node.items), level + 1, lines);
    const end = node.labeled && node.name !== null ? ` : ${this.sp(node.name)}` : "";
    return [...lines, ...body, `${pad}endclocking${end}`];
  }

  skew(node: _R | null): string | null {
    if (node === null) return null;
    return _words([node.edge, node.delay !== null ? this.timing_text(node.delay) : null]);
  }

  default_skew(node: _R, level: number): string[] {
    const words = ["default", ...(node.input !== null ? ["input", this.skew(node.input)] : []),
      ...(node.output !== null ? ["output", this.skew(node.output)] : [])];
    return [_INDENT.repeat(level) + _words(words) + ";"];
  }

  clocking_signals(node: _R, level: number): string[] {
    const words: (string | null)[] = [];
    if (["input", "input output"].includes(node.direction)) words.push("input", this.skew(node.input_skew));
    if (["output", "input output"].includes(node.direction)) words.push("output", this.skew(node.output_skew));
    if (node.direction === "inout") words.push("inout");
    const signals = _all(node.signals).map((s) => this.sp(s.name) + (s.value !== null ? ` = ${this.t(s.value)}` : ""))
      .join(", ");
    return [_INDENT.repeat(level) + _words(words) + ` ${signals};`];
  }

  default_clocking(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}default clocking ${this.sp(node.name)};`];
  }

  default_disable(node: _R, level: number): string[] {
    return [`${_INDENT.repeat(level)}default disable iff ${this.t(node.condition)};`];
  }

  // Timing controls

  /** A delay, a cycle delay, a repeated event control, a block event control, or the family's event control. */
  timing_text(node: any): string {
    if (!(node instanceof _R)) return this.clock(node); // an event control
    const kind = node.kind;
    if (kind === "BlockEventControl") {
      return "@@(" + _all(node.events).map((e) => `${e.keyword} ${this.t(e.name)}`).join(" or ") + ")";
    }
    if (kind === "RepeatEventControl") return `repeat (${this.t(node.count)}) ${this.clock(node.event)}`;
    if (kind === "DelayControl") {
      if (node.step) return "#1step";
      if (node.fall !== null) {
        const values = [node.value, node.fall, ...(node.turnoff !== null ? [node.turnoff] : [])];
        return "#(" + values.map((v) => this.t(v)).join(", ") + ")";
      }
      const text = this.t(node.value);
      return _SIMPLE_DELAYS.includes(this.term_kind(node.value)) ? `#${text}` : `#(${text})`;
    }
    if (kind === "CycleDelay") {
      const text = this.t(node.value);
      return _SIMPLE_CYCLES.includes(this.term_kind(node.value)) ? `##${text}` : `##(${text})`;
    }
    return _text(node); // an Error
  }

  // Dispatch

  static readonly ITEMS: ReadonlyMap<string, Lines> = new Map<string, Lines>([
    ["ModuleDeclaration", (p, n, l) => p.design_unit(n, l)], ["InterfaceDeclaration", (p, n, l) => p.design_unit(n, l)],
    ["ProgramDeclaration", (p, n, l) => p.design_unit(n, l)], ["PackageDeclaration", (p, n, l) => p.design_unit(n, l)],
    ["PortDeclaration", (p, n, l) => p.port_declaration(n, l)],
    ["InterfacePortDeclaration", (p, n, l) => p.interface_port_declaration(n, l)],
    ["ParameterDeclaration", (p, n, l) => p.parameter(n, l)], ["TypeParameterDeclaration", (p, n, l) => p.parameter(n, l)],
    ["NetDeclaration", (p, n, l) => p.declaration(n, l)], ["VariableDeclaration", (p, n, l) => p.declaration(n, l)],
    ["TypedefDeclaration", (p, n, l) => p.typedef(n, l)], ["GenvarDeclaration", (p, n, l) => p.genvar(n, l)],
    ["ImportDeclaration", (p, n, l) => p.import_declaration(n, l)], ["ModportDeclaration", (p, n, l) => p.modport(n, l)],
    ["ContinuousAssign", (p, n, l) => p.continuous_assign(n, l)], ["AlwaysConstruct", (p, n, l) => p.procedural(n, l)],
    ["InitialConstruct", (p, n, l) => p.procedural(n, l)], ["FinalConstruct", (p, n, l) => p.procedural(n, l)],
    ["FunctionDeclaration", (p, n, l) => p.subroutine(n, l)], ["TaskDeclaration", (p, n, l) => p.subroutine(n, l)],
    ["GenerateRegion", (p, n, l) => p.generate_region(n, l)], ["GenerateFor", (p, n, l) => p.generate_for(n, l)],
    ["GenerateIf", (p, n, l) => p.generate_if(n, l)], ["GenerateCase", (p, n, l) => p.generate_case(n, l)],
    ["GenerateBlock", (p, n, l) => p.generate_block(n, l)], ["ModuleInstantiation", (p, n, l) => p.instantiation(n, l)],
    ["ClassDeclaration", (p, n, l) => p.class_declaration(n, l)],
    ["ForwardTypedefDeclaration", (p, n, l) => p.forward_typedef(n, l)],
    ["ConstraintDeclaration", (p, n, l) => p.constraint_declaration(n, l)],
    ["ConstraintPrototype", (p, n, l) => p.constraint_prototype(n, l)],
    ["AssertionItem", (p, n, l) => p.assertion_item(n, l)],
    ["PropertyDeclaration", (p, n, l) => p.assertion_declaration(n, l)],
    ["SequenceDeclaration", (p, n, l) => p.assertion_declaration(n, l)],
    ["LetDeclaration", (p, n, l) => p.let_declaration(n, l)],
    ["ClockingDeclaration", (p, n, l) => p.clocking_declaration(n, l)], ["DefaultSkew", (p, n, l) => p.default_skew(n, l)],
    ["ClockingSignals", (p, n, l) => p.clocking_signals(n, l)],
    ["DefaultClocking", (p, n, l) => p.default_clocking(n, l)],
    ["DefaultDisable", (p, n, l) => p.default_disable(n, l)], ["CovergroupDeclaration", (p, n, l) => p.covergroup(n, l)],
    ["CoverageOption", (p, n, l) => p.coverage_option(n, l)], ["Coverpoint", (p, n, l) => p.coverpoint(n, l)],
    ["CoverageBins", (p, n, l) => p.coverage_bins(n, l)], ["CoverCross", (p, n, l) => p.cover_cross(n, l)],
    ["BinsSelection", (p, n, l) => p.bins_selection(n, l)], ["AttributedItem", (p, n, l) => p.attributed(n, l)],
    ["NetTypeDeclaration", (p, n, l) => p.net_type_declaration(n, l)], ["NetAlias", (p, n, l) => p.net_alias(n, l)],
    ["DefParam", (p, n, l) => p.defparam(n, l)], ["TimeUnitsDeclaration", (p, n, l) => p.time_units(n, l)],
    ["EmptyItem", (p, n, l) => p.empty_item(n, l)], ["ElaborationTask", (p, n, l) => p.elaboration_task(n, l)],
    ["CheckerDeclaration", (p, n, l) => p.checker_declaration(n, l)],
    ["ExportDeclaration", (p, n, l) => p.export_declaration(n, l)], ["DpiImport", (p, n, l) => p.dpi_import(n, l)],
    ["DpiExport", (p, n, l) => p.dpi_export(n, l)], ["BindDirective", (p, n, l) => p.bind(n, l)],
    ["GateInstantiation", (p, n, l) => p.gate_instantiation(n, l)],
    ["UdpDeclaration", (p, n, l) => p.udp_declaration(n, l)], ["UdpEntry", (p, n, l) => p.udp_entry(n, l)],
    ["ConfigDeclaration", (p, n, l) => p.config_declaration(n, l)], ["ConfigRule", (p, n, l) => p.config_rule(n, l)],
    ["SpecifyBlock", (p, n, l) => p.specify_block(n, l)], ["SpecparamDeclaration", (p, n, l) => p.specparam(n, l)],
    ["PathDeclaration", (p, n, l) => p.path(n, l)], ["TimingCheck", (p, n, l) => p.timing_check(n, l)],
    ["PulseStyleDeclaration", (p, n, l) => p.pulse_style(n, l)], ["Directive", (p, n, l) => p.directive(n, l)],
    ["Error", (p, n, l) => p.error(n, l)],
  ]);

  static readonly STATEMENTS: ReadonlyMap<string, Lines> = new Map<string, Lines>([
    ["SeqBlock", (p, n, l) => p.block(n, l)], ["ParBlock", (p, n, l) => p.block(n, l)],
    ["IfStatement", (p, n, l) => p.if_statement(n, l)], ["CaseStatement", (p, n, l) => p.case(n, l)],
    ["ForStatement", (p, n, l) => p.loop(n, l)], ["WhileStatement", (p, n, l) => p.loop(n, l)],
    ["RepeatStatement", (p, n, l) => p.loop(n, l)], ["ForeverStatement", (p, n, l) => p.loop(n, l)],
    ["ForeachStatement", (p, n, l) => p.loop(n, l)], ["DoWhileStatement", (p, n, l) => p.loop(n, l)],
    ["TimedStatement", (p, n, l) => p.timed(n, l)], ["WaitStatement", (p, n, l) => p.wait(n, l)],
    ["ImmediateAssertion", (p, n, l) => p.assertion(n, l)], ["RandCaseStatement", (p, n, l) => p.randcase(n, l)],
    ["ConcurrentAssertion", (p, n, l) => p.concurrent(n, l)], ["ExpectStatement", (p, n, l) => p.expect(n, l)],
    ["LabeledStatement", (p, n, l) => p.labeled(n, l)], ["AttributedStatement", (p, n, l) => p.attributed(n, l)],
    ["WaitOrderStatement", (p, n, l) => p.wait_order(n, l)],
    ["RandSequenceStatement", (p, n, l) => p.randsequence(n, l)],
    ...["AssignmentStatement", "ExpressionStatement", "NullStatement", "BreakStatement", "ContinueStatement",
      "ReturnStatement", "EventTrigger", "ForceStatement", "ReleaseStatement", "WaitForkStatement", "CheckerStatement",
      "DisableStatement"].map((kind): [string, Lines] => [kind, (p, n, l) => p.simple(n, l)]),
  ]);
}


// --- Entry points ---

/** A source text's text, each line ending with a newline (none for an empty one): its visitor, a
 * `Programs.SystemVerilog.SourceText`, read within the transaction that made it. */
export function print_file(unit: any): string {
  if (unit.as_schema().name !== `${LANGUAGE}.SourceText`) {
    throw new TypeError(`not a ${LANGUAGE}.SourceText: ${Repr.repr(unit.as_schema().name)}`);
  }
  return new Printer().items(_all(new _R(unit).items), 0).map((line) => line + "\n").join("");
}

/** The text of the source text the workspace holds at `path` (`print_file`), read within a transaction of its own, so
 * called with none open on `store`; LookupError where it holds no file there. */
export function print_module(store: any, path: string): string {
  return store.transaction((_txn: any = null) =>
    print_file(store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}

/** An item's, a statement's, a clause's or a row's lines, its blocks' among them, joined by newlines, without a final
 * one: its record, read within the transaction that read it. */
export function print_statement(statement: any): string {
  return new Printer().item(new _R(statement), 0).join("\n");
}

/** The kinds the printer prints alone, each item, statement, row and directive, and invalid syntax. */
export const KINDS: readonly string[] = [...Printer.ITEMS.keys(), ...Printer.STATEMENTS.keys(), "Comment"];
