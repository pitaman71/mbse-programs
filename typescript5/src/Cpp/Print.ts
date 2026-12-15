/**
 * Print: a C++ translation unit, as the store holds it, printed as C++ source text in one fixed layout.
 *
 * A translation unit is a `Programs.Cpp.TranslationUnit` that `Programs.Framework.TheWorkspace` owns by its path; it
 * holds its tree as one value, its `body`. Where a term holds statements or declarations, a lambda's and a statement
 * expression's `block`, a class's `members` and a conditional directive's `group`, they print within the term, at the
 * level of the statement that holds it. The printer reads the tree and writes nothing:
 *
 * - `print_module(store, path)`: the text of the translation unit at `path`, read within a transaction of its own, so
 *   called with none open on `store`; LookupError where the workspace holds no file at `path`.
 * - `print_file(unit)`: the text of a translation unit, given its visitor, within the transaction that made it.
 * - `print_statement(statement)`: the lines of one statement, declaration or member, joined by newlines without a final
 *   one, given its record, within the transaction that read it.
 *
 * The layout is C's (`Programs.C.Print`), whose printer this module's `Printer` extends, and 0.3's for what C++ adds
 * (`Ccpp/_Printer.py`): a namespace's, a linkage specification's and an `export`'s braced declarations one level in, an
 * unbraced one after its head on its line; a template's head (`template <...>`, and its `requires`) on a line of its
 * own, what it declares on the next at its level; an access specifier one level out from the members after it, as a
 * label is; `} catch (...) {` on the line that closes the block before it, and a function-try-block's `try` after its
 * declarator; a constructor's member initializers after its declarator, ` : a(1), b{2}`; `= default;` and `= delete;`;
 * a declarator's virt-specifiers, `= 0` and trailing `requires` after it; a module's and an import's declaration as
 * written, but spaced as the printer spaces. C++'s terms are mbse-expressions' `Cpp` terms, written by the C family's
 * printer (`C.Expressions.Text.Printer`), with C++'s precedence.
 *
 * Decided by the agent, each *(agent)*:
 *
 * - **Every kind prints** (`KINDS`): each of `Statements.KINDS`, and the language's `Error`; a statement of a kind not
 *   listed is refused, TypeError, as C's are.
 * - **An `if consteval`**, which has no condition, prints `if consteval` (`if !consteval` where `negated`), and an `if`
 *   that is `constexpr` `if constexpr (...)`.
 */

import { Text } from "@mbse/expressions/C/Expressions";
import { Expressions as CppExpressions } from "@mbse/expressions/Cpp/Expressions";
import type { Terms } from "@mbse/expressions/Framework";
import { Repr } from "@mbse/schemas/Framework";

import * as C from "../C/Print.js";
import { _INDENT, _branch, _declared, _held, _joined, _kind, _many, _one, _statements } from "../C/Print.js";
import { WORKSPACE } from "../Framework/Model.js";
import { LANGUAGE } from "./Statements.js";

const { ASSIGNMENT, COMMA, CONDITIONAL } = Text;

/** `lines`, the first at `level` after `prefix` (`export `, `extern "C" `). */
function _prefixed(prefix: string, lines: string[], level: number): string[] {
  return [_INDENT.repeat(level) + prefix + lines[0]!.trimStart(), ...lines.slice(1)];
}

type Compound = (p: Printer, node: any, level: number) => string[];
type Simple = (p: Printer, node: any) => string;

/** C's printer (`Programs.C.Print.Printer`) over C++'s terms, and C++'s statements, declarations and members. */
export class Printer extends C.Printer {
  static override readonly HOLDERS: readonly string[] = [...C.Printer.HOLDERS, "lambdaexpression"];

  override readonly dialect: Terms.Dialect = CppExpressions.DIALECT;

  override group(node: Terms.Node): string {
    const branch = _branch(this.records.get(node).group);
    if (branch === null) return "";
    const [tag, group] = branch;
    return this.block(_statements(group, tag === "cpp_group" ? "body" : "members"), this.level).join("\n");
  }

  /** A condition: a term, or a declaration (`int x = f()`). */
  condition(prop: any): string {
    const [tag, record] = _branch(prop)!;
    if (tag === "simpledeclaration") return this.declaration(record);
    if (tag === "error") return record.text.get() || "";
    return this.e(record, COMMA);
  }

  /** An init-statement with its `;`, and a space; nothing where there is none. */
  init_statement(prop: any): string {
    const branch = _branch(prop);
    if (branch === null) return "";
    const [tag, record] = branch;
    if (tag === "aliasdeclaration") return this.alias(record) + " ";
    if (tag === "error") return (record.text.get() || "") + " ";
    return (tag === "simpledeclaration" ? this.declaration(record) : this.e(record, COMMA)) + "; ";
  }

  requires_clause(prop: any): string {
    return this.optional(prop, " requires ", (held) => this.constraint(held));
  }

  /** What initializes a declarator: ` = x`, `(x)` or `{x}`; nothing where nothing does. */
  initialized(prop: any): string {
    return this.optional(prop, "", (held) => this.initializer(this.part(held)));
  }

  /** A declaration without its `;`: its attributes, specifiers and declarators, each with what initializes it. */
  override declaration(node: any): string {
    const declarators = _many(node.declarators).map((d) => this.declarator_of(d.declarator)
      + this.initialized(d.initializer) + this.requires_clause(d.requires)).join(", ");
    return this.attributes_of(node) + _declared(this.specifiers_of(node), declarators);
  }

  override member_declaration(node: any): string {
    const declarators: string[] = [];
    for (const d of _many(node.declarators)) {
      let written = this.declarator_of(d.declarator) + this.requires_clause(d.requires) + _many(d.virt_specifiers)
        .map((v) => " " + v).join("") + (d.pure.get() ? " = 0" : "");
      written += this.optional(d.bitfield, written ? " : " : ": ", (held) => this.e(held, CONDITIONAL));
      const initializer = this.initialized(d.initializer); // after a bit-field's width, `{3}` spaced from it
      declarators.push(written + (_held(d.bitfield) !== null && initializer.slice(0, 1) === "{" ? " " : "")
        + initializer);
    }
    return this.attributes_of(node) + _declared(this.specifiers_of(node), declarators.join(", ")) + ";";
  }

  override function(node: any, level: number): string[] {
    let head = this.attributes_of(node) + _declared(this.specifiers_of(node), this.declarator_of(node.declarator));
    head += _many(node.virt_specifiers).map((v) => " " + v).join("") + this.requires_clause(node.requires);
    const initializers = _many(node.initializers).map((i) => this.written(_held(i.member))
      + this.initializer(this.part(_held(i.initializer))) + (i.pack.get() ? "..." : ""));
    const written = initializers.length > 0 ? " : " + initializers.join(", ") : "";
    const [tag, body] = _branch(node.body)!;
    if (tag === "trystatement") return this.try_lines(body, head + " try" + written, level);
    if (["defaultedbody", "deletedbody"].includes(tag)) {
      return [_INDENT.repeat(level) + head + written + (tag === "defaultedbody" ? " = default;" : " = delete;")];
    }
    return this.braced(head + written, _statements(body, "body"), level);
  }

  /** `head {`, a `try`'s block, and each handler, `} catch (parameter) {`. */
  try_lines(node: any, head: string, level: number): string[] {
    let lines = this.braced(head, _statements(_held(node.body), "body"), level);
    for (const handler of _many(node.handlers)) {
      lines = _joined(lines, (this.constructor as typeof Printer).STATEMENTS.get("Handler")!(this, handler, level));
    }
    return lines;
  }

  // Statements

  override if_statement(node: any, level: number): string[] {
    let head: string;
    if (node.consteval.get()) {
      head = node.negated.get() ? "if !consteval" : "if consteval";
    } else {
      head = `if${node.constexpr.get() ? " constexpr" : ""} (${this.init_statement(node.initializer)}`
        + `${this.condition(node.condition)})`;
    }
    const consequence = _one(node.consequence);
    const lines = this.body(head, consequence, level);
    const alternative = _one(node.alternative);
    if (alternative === null) return lines;
    let tail: string[];
    if (_kind(alternative) === "IfStatement") {
      tail = this.if_statement(alternative, level);
      tail[0] = `${_INDENT.repeat(level)}else ${tail[0]!.trimStart()}`;
    } else {
      tail = this.body("else", alternative, level);
    }
    return _kind(consequence) === "CompoundStatement" ? _joined(lines, tail) : [...lines, ...tail];
  }

  loop(keyword: string): (node: any, level: number) => string[] {
    return (node, level) => this.body(`${keyword} (${keyword === "switch" ? this.init_statement(node.initializer) : ""}`
      + `${this.condition(node.condition)})`, _one(node.body), level);
  }

  override for_statement(node: any, level: number): string[] {
    const initializer = this.init_statement(node.initializer).trimEnd() || ";";
    const condition = this.optional(node.condition, " ", (_held_) => this.condition(node.condition));
    const increment = this.optional(node.increment, " ", (held) => this.e(held, COMMA));
    return this.body(`for (${initializer}${condition};${increment})`, _one(node.body), level);
  }

  range_for(node: any, level: number): string[] {
    const head = `for (${this.init_statement(node.initializer)}${this.declaration(_held(node.declaration))} : `
      + `${this.e(_held(node.range), ASSIGNMENT)})`;
    return this.body(head, _one(node.body), level);
  }

  namespace(node: any, level: number): string[] {
    const head = (node.inline.get() ? "inline " : "") + "namespace" + _many(node.attributes)
      .map((a) => " " + this.written(a)).join("");
    const names = _many(node.names).map((n) => (n.inline.get() ? "inline " : "") + this.written(_held(n.name)))
      .join("::");
    return this.braced(head + (names ? " " + names : ""), _statements(node, "body"), level);
  }

  /** A linkage specification's or an `export`'s declarations: braced, or the one after its head. */
  wrapping(head: string, node: any, level: number): string[] {
    if (node.braced.get()) return this.braced(head, _statements(node, "body"), level);
    return _prefixed(head + " ", this.block(_statements(node, "body"), level), level);
  }

  template(node: any, level: number): string[] {
    const parameters = _many(node.parameters).map((p) => this.written(p)).join(", ");
    const head = `template <${parameters}>` + this.requires_clause(node.requires);
    return [_INDENT.repeat(level) + head, ...this.statement_lines(_one(node.declaration), level)];
  }

  instantiation(node: any, level: number): string[] {
    const prefix = (node.extern.get() ? "extern " : "") + "template ";
    return [_INDENT.repeat(level) + prefix + this.declaration(_held(node.declaration)) + ";"];
  }

  /** An access specifier, one level out from the members after it. */
  access(node: any, level: number): string[] {
    return [`${_INDENT.repeat(Math.max(level - 1, 0))}${node.access.get()}:`];
  }

  // Declarations C++ adds

  alias(node: any): string {
    const attributes = _many(node.attributes).map((a) => " " + this.written(a)).join("");
    return `using ${this.written(_held(node.name))}${attributes} = ${this.term(_held(node.type))};`;
  }

  using(node: any): string {
    const declarators = _many(node.declarators).map((d) => (d.typename_keyword.get() ? "typename " : "")
      + this.written(_held(d.name)) + (d.pack.get() ? "..." : "")).join(", ");
    return `using ${declarators};`;
  }

  module(node: any): string {
    const kind = _kind(node);
    if (kind === "GlobalModuleFragment") return "module;";
    if (kind === "PrivateModuleFragment") return "module :private;";
    let text = node.export.get() ? "export " : "";
    const partition = node.partition.get() !== null ? `:${node.partition.get()}` : "";
    if (kind === "ModuleDeclaration") {
      text += `module ${node.name.get()}${partition}`;
    } else if (node.header.get() !== null) {
      text += "import " + (node.system.get() ? `<${node.header.get()}>` : `"${node.header.get()}"`);
    } else {
      text += `import ${node.name.get() || ""}${partition}`;
    }
    return text + _many(node.attributes).map((a) => " " + this.written(a)).join("") + ";";
  }

  static override readonly STATEMENTS = new Map<string, Compound>([
    ...C.Printer.STATEMENTS,
    ["IfStatement", (p, node, level) => p.if_statement(node, level)],
    ["WhileStatement", (p, node, level) => p.loop("while")(node, level)],
    ["SwitchStatement", (p, node, level) => p.loop("switch")(node, level)],
    ["ForStatement", (p, node, level) => p.for_statement(node, level)],
    ["RangeForStatement", (p, node, level) => p.range_for(node, level)],
    ["FunctionDefinition", (p, node, level) => p.function(node, level)],
    ["TryStatement", (p, node, level) => p.try_lines(node, "try", level)],
    ["NamespaceDefinition", (p, node, level) => p.namespace(node, level)],
    ["LinkageSpecification", (p, node, level) => p.wrapping(`extern "${node.language.get()}"`, node, level)],
    ["ExportDeclaration", (p, node, level) => p.wrapping("export", node, level)],
    ["TemplateDeclaration", (p, node, level) => p.template(node, level)],
    ["ExplicitInstantiation", (p, node, level) => p.instantiation(node, level)],
    ["AccessSpecifier", (p, node, level) => p.access(node, level)],
    ["Handler", (p, node, level) => p.braced(`catch (${p.written(_held(node.parameter))})`, _statements(
      _held(node.body), "body"), level)],
  ]) as unknown as typeof C.Printer.STATEMENTS; // its printers take a C++ printer, which C's calls them with

  static override readonly SIMPLE = new Map<string, Simple>([
    ...C.Printer.SIMPLE,
    ["SimpleDeclaration", (p, node) => p.declaration(node) + ";"],
    ["MemberDeclaration", (p, node) => p.member_declaration(node)],
    ["CoReturnStatement", (p, node) => "co_return" + p.optional(node.value, " ", (held) => p.e(held, COMMA)) + ";"],
    ["EmptyDeclaration", () => ";"],
    ["NamespaceAliasDefinition", (p, node) => `namespace ${p.written(_held(node.name))} = `
      + `${p.written(_held(node.target))};`],
    ["UsingDirective", (p, node) => p.attributes_of(node) + "using namespace "
      + `${p.written(_held(node.name))};`],
    ["UsingDeclaration", (p, node) => p.using(node)],
    ["UsingEnumDeclaration", (p, node) => `using enum ${p.written(_held(node.type))};`],
    ["AliasDeclaration", (p, node) => p.alias(node)],
    ["ConceptDefinition", (p, node) => `concept ${p.written(_held(node.name))}` + _many(node.attributes)
      .map((a) => " " + p.written(a)).join("") + ` = ${p.e(_held(node.constraint), CONDITIONAL)};`],
    ["ModuleDeclaration", (p, node) => p.module(node)],
    ["GlobalModuleFragment", (p, node) => p.module(node)],
    ["PrivateModuleFragment", (p, node) => p.module(node)],
    ["ImportDeclaration", (p, node) => p.module(node)],
  ]) as unknown as typeof C.Printer.SIMPLE;
}

/** The kinds the printer prints, by their names below `Programs.Cpp`: every one of `Statements.KINDS`, and the
 * language's `Error`. */
export const KINDS: readonly string[] = [...Printer.SIMPLE.keys(), ...Printer.STATEMENTS.keys()];


// --- Entry points ---

/** A statement's, a declaration's or a member's lines, joined by newlines, without a final one: its record, read
 * within the transaction that read it. */
export function print_statement(statement: any): string {
  return new Printer().statement_lines(statement, 0).join("\n");
}

/** A translation unit's text, each line ending with a newline (none for an empty unit): its visitor, a
 * `Programs.Cpp.TranslationUnit`, read within the transaction that made it. */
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
