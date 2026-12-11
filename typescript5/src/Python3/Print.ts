/**
 * Print: a Python 3 module, as the store holds it, printed as Python source text in one fixed layout.
 *
 * A module is a `Programs.Python3.Module` that `Programs.Framework.TheWorkspace` owns by its path; it holds its tree as
 * one value, its `body`, each statement holding the statements of its blocks and its clauses as its properties (`body`,
 * `orelse`, `finalbody`, `handlers`, `cases`), printed in their order (`Statements`). The printer reads the tree and
 * writes nothing:
 *
 * - `print_module(store, path)`: the text of the module at `path`, read within the transaction open on `store`, or,
 *   where none is, within one of its own; LookupError where the workspace holds no file at `path`.
 * - `print_file(module)`: the text of a module, given its visitor, within the transaction that made it.
 * - `print_statement(statement)`: the lines of one statement, its blocks' among them, joined by newlines without a
 *   final one, given its record (`Terms.kind_of`'s, of the union that holds it), within the transaction that read it.
 *
 * The layout is the 0.3 printer's (`Python/_Printer.py`): four spaces a level, one statement a line; `elif` for an
 * `orelse` that is one `If`; as PEP 8 has it, two blank lines around top-level function and class definitions and one
 * around nested ones; comments directly before a definition kept with it, the blank lines going before them; a trailing
 * comment (`Comment.trailing`) on the line of what it follows, the first of a body on its header's line; decorators each
 * on a line of their own before the definition.
 *
 * A statement's expressions are mbse-expressions' terms, written by the family's printer, `Python3.Text.ToText`, which
 * writes a `Python3`, a `Python Types` or a `Python Patterns` term, parenthesized only where precedence requires and a
 * parenthesis written in the tree (`parenthesized`) as written, a `case`'s open sequence bare. Where it stands as an
 * expression, `ToText` parenthesizes a named expression and a `yield`, and writes every tuple in parentheses; a
 * statement's place may take more, and there this printer writes it bare *(agent)*, as the 0.3 printer did:
 *
 * - a tuple, unparenthesized: an expression statement's value, an assignment's targets and value (`=`, augmented and
 *   annotated), a `return`'s value, a `for`'s target and iterable and a `match`'s subject (`a, b = b, a`);
 * - a `yield` or a `yield from`: an expression statement's value and an assignment's value (`x = yield`);
 * - a named expression: the test of an `if`, an `elif` and a `while`, a `case`'s guard, a decorator and a `match`'s
 *   subject (`if (n := len(a)) > 10:` keeps its own, `if n := f():` needs none).
 *
 * Decided by the agent where the port left it open, each *(agent)*:
 *
 * - **A transaction the caller's or its own**, as the user decided that whether one is open is no flag on the store, a
 *   visitor's life being lexically scoped (mbse-basis CAP-315): `print_file` and `print_statement` read the visitors
 *   they are given, within the caller's transaction; `print_module`, given the store and a path, reads within one of its
 *   own, so it is called with none open, as transactions do not nest.
 * - **An `except` clause's tuple is parenthesized** (`except (A, B):`), which every Python 3 parses; Python 3.14's bare
 *   form is not written, since the tree, as `ast` has it, does not record which was written.
 * - **A clause's kind is its parent's**: an `except` clause is `except*` where its `try` is a `TryStar`; printed alone,
 *   a value that knows no parent, it is `except`.
 * - **A parameter's default** is written `x=1`, or `x: int = 1` where it has an annotation, as PEP 8 has it; a class
 *   without bases or keywords is written without parentheses (`class C:`); an alias is written as its name is stored,
 *   `*` among them.
 * - **A comment's `text`** is what follows its `#`, which the printer writes before it.
 * - **Every kind prints** (`KINDS`, each of `Statements.KINDS`: its statements and clauses, and the framework's `Error`);
 *   a statement of a kind not listed is refused, TypeError, rather than printed wrong.
 * - **Invalid syntax prints as written**, as the user decided that a parse keeps it (2026-11-17): an `Error`'s text, its
 *   first line at its level and the others as the source indented them *(agent)*, and nothing for its children, which
 *   its text holds already; an `error` or a `missing` term as `ToText` writes it, its text, and nothing. So a parsed
 *   invalid file prints back as tree-sitter's recovery allows: each `Error` and `error` exactly, the rest in this layout.
 * - **No validation**: the 0.3 printer validated a tree and checked it against a version before printing; this one
 *   prints what the store holds, validation being a check of its own, not yet ported.
 * - **Within an expression, `ToText`'s choices stand**: a `yield`'s tuple is parenthesized (`yield (1, 2)`, where 0.3
 *   wrote `yield 1, 2`), as `ToText` writes it; both parse to the same `ast`.
 */

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Text } from "@mbse/expressions/Python/Python3";
import { Repr } from "@mbse/schemas/Framework";

import { WORKSPACE } from "../Framework/Model.js";
import { LANGUAGE } from "./Statements.js";

const _INDENT = "    ";
const _DEFINITIONS: readonly string[] = ["FunctionDef", "AsyncFunctionDef", "ClassDef"];


// --- Reading ---

/** What a property holds, as `Objects.held` reads it (a scalar, a value object's or a term's visitor, or a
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

/** A statement's kind: its schema's name, without its language's (`If`). */
function _kind(node: any): string {
  const name: string = node.as_schema().name;
  return name.slice(name.lastIndexOf(".") + 1);
}

/** The statements, clauses or errors a node's property holds (a module's or a statement's `body`, an `if`'s
 * `orelse`, a `try`'s `handlers`), in order, each the record of its kind, as its union tags it. */
function _statements(node: any, name: string): any[] {
  return _many(node[name]).map((element) => Terms.kindOf(element)[1]);
}


// --- Expressions ---

/** A term as an expression writes it, `ToText`'s. */
function _text(term: any): string {
  return Text.ToText(term);
}

function _tag(term: any): string {
  return Terms.kindOf(term)[0];
}

/** A term where a statement's place takes, as well as an expression: a tuple without its parentheses, a `yield`
 * or a named expression without its own, as `tuples`, `yields` and `named` allow. */
function _bare(term: any, tuples = false, yields = false, named = false): string {
  const tag = _tag(term);
  if (tuples && tag === "tuple") {
    const elements = Terms.argumentsOf(Terms.kindOf(term)[1]).map((element) => _text(element));
    if (elements.length > 0) return elements.length === 1 ? `${elements[0]},` : elements.join(", ");
  }
  if ((yields && (tag === "yield" || tag === "yieldfrom")) || (named && tag === "namedexpr")) {
    const text = _text(term);
    // ToText parenthesized it alone: Python's `text[1:-1]` where `text` starts with `(` and ends with `)`, as ToText
    // always writes it here
    return text.replace(/^\(([\s\S]*)\)$/, "$1");
  }
  return _text(term);
}

/** An assignment's or an expression statement's value: a tuple or a `yield` bare. */
function _value(node: any, name = "value"): string {
  return _bare(_held(node[name]), true, true);
}

/** `before` and the term a property holds, or nothing where it holds none. */
function _optional(node: any, name: string, before: string): string {
  const held = _held(node[name]);
  return held === null ? "" : `${before}${_text(held)}`;
}

/** A parameter: `x`, `x=1`, `x: int` or `x: int = 1`, after its stars. */
function _parameter(arg: any, prefix = ""): string {
  let text = prefix + String(arg.arg.get());
  const annotation = _held(arg.annotation), default_ = _held(arg.default_value);
  if (annotation !== null) text += `: ${_text(annotation)}`;
  if (default_ !== null) text += annotation !== null ? ` = ${_text(default_)}` : `=${_text(default_)}`;
  return text;
}

/** A function's parameters, `a, /, b, *c, d, **e`. */
function _arguments(node: any): string {
  const held = _held(node.args);
  if (held === null) return "";
  const posonly = _many(held.posonlyargs).map((arg) => _parameter(arg));
  const parts = [...posonly, ...(posonly.length > 0 ? ["/"] : []), ..._many(held.args).map((arg) => _parameter(arg))];
  const vararg = _held(held.vararg), kwonly = _many(held.kwonlyargs);
  if (vararg !== null) parts.push(_parameter(vararg, "*"));
  else if (kwonly.length > 0) parts.push("*");
  parts.push(...kwonly.map((arg) => _parameter(arg)));
  const kwarg = _held(held.kwarg);
  if (kwarg !== null) parts.push(_parameter(kwarg, "**"));
  return parts.join(", ");
}

function _type_params(node: any): string {
  const params = _many(node.type_params);
  return params.length > 0 ? `[${params.map((param) => _text(param)).join(", ")}]` : "";
}

function _alias(alias: any): string {
  const asname = alias.asname.get();
  return String(alias.name.get()) + (asname === null ? "" : ` as ${asname}`);
}

function _keyword(keyword: any): string {
  const arg = keyword.arg.get();
  const value = _text(_held(keyword.value));
  return arg === null ? `**${value}` : `${arg}=${value}`;
}

function _with_item(item: any): string {
  return _text(_held(item.context_expr)) + _optional(item, "optional_vars", " as ");
}


// --- Statements ---

function _definition(node: any): boolean {
  return _DEFINITIONS.includes(_kind(node));
}

function _comment(node: any): boolean {
  return _kind(node) === "Comment";
}

function _trailing(node: any): boolean {
  return _comment(node) && Boolean(node.trailing.get());
}

/** Whether the comment `statements[i]` starts the comments directly before a definition. */
function _leads(statements: any[], i: number): boolean {
  let j = i;
  while (j < statements.length && _comment(statements[j])) j += 1;
  return j < statements.length && _definition(statements[j]) && (
    i === 0 || !_comment(statements[i - 1]) || _trailing(statements[i - 1]));
}

/** Whether `statements[i]` follows a comment that leads it: blank lines go before that comment. */
function _led(statements: any[], i: number): boolean {
  return i > 0 && _comment(statements[i - 1]) && !_trailing(statements[i - 1]);
}

/** The lines of a list of statements at `level`, with blank lines around definitions: two at the top level, one
 * elsewhere. Comments directly before a definition stay with it. */
function _block(statements: any[], level: number, top = false): string[] {
  const lines: string[] = [];
  const blank = top ? 2 : 1;
  let after_definition = false;
  for (const [i, statement] of statements.entries()) {
    if (_trailing(statement) && lines.length > 0) {
      lines[lines.length - 1] += `  #${statement.text.get()}`;
      continue;
    }
    const starts = (_definition(statement) && !_led(statements, i)) || (
      _comment(statement) && _leads(statements, i));
    if (lines.length > 0 && (after_definition || starts)) lines.push(...Array<string>(blank).fill(""));
    lines.push(..._statement(statement, level));
    after_definition = _definition(statement);
  }
  return lines;
}

/** `header:` and the indented body, a trailing comment first in it on the header's line. */
function _suite(header: string, body: any[], level: number): string[] {
  const lines = [_INDENT.repeat(level) + header + ":"];
  if (body.length > 0 && _trailing(body[0])) {
    lines[0] += `  #${body[0].text.get()}`;
    body = body.slice(1);
  }
  return [...lines, ..._block(body, level + 1)];
}

/** Invalid syntax where a statement stands, `Programs.Framework.Error`: its text as written, its first line at
 * `level` and the others as the source indented them; nothing where it has none. Its `body`, recovered within it,
 * are within its text, and are not printed again. */
function _error(node: any, level: number): string[] {
  const text: string | null = node.text.get(); // Python's `or ""`: null and "" alike print nothing
  return text ? text.split("\n").map((line, i) => i === 0 ? _INDENT.repeat(level) + line : line) : [];
}

function _statement(node: any, level: number): string[] {
  const kind = _kind(node);
  const compound = _COMPOUND.get(kind);
  if (compound !== undefined) return compound(node, level);
  const simple = _SIMPLE.get(kind);
  if (simple === undefined) {
    throw new TypeError(`no printer for the statement kind ${Repr.repr(node.as_schema().name)}`);
  }
  return [_INDENT.repeat(level) + simple(node)];
}

function _assign(node: any): string {
  const targets = _many(node.targets).map((target) => _bare(target, true));
  return [...targets, _value(node)].join(" = ");
}

function _ann_assign(node: any): string {
  const value = _held(node.value) === null ? "" : ` = ${_value(node)}`;
  return `${_text(_held(node.target))}: ${_text(_held(node.annotation))}${value}`;
}

function _return(node: any): string {
  const value = _held(node.value);
  return value === null ? "return" : `return ${_bare(value, true)}`;
}

function _import(node: any): string {
  return (node.is_lazy.get() ? "lazy " : "") + "import " + _many(node.names).map((a) => _alias(a)).join(", ");
}

function _import_from(node: any): string {
  // Python's `level or 0` and `module or ""`: Number(null) is 0, and a null module, joined, is nothing
  const module = ".".repeat(Number(node.level.get() ?? 0)) + (node.module.get() ?? "");
  const names = _many(node.names).map((a) => _alias(a)).join(", ");
  return `${node.is_lazy.get() ? "lazy " : ""}from ${module} import ${names}`;
}

const _SIMPLE: ReadonlyMap<string, (node: any) => string> = new Map<string, (node: any) => string>([
  ["Comment", (node) => `#${node.text.get()}`],
  ["Expr", (node) => _value(node)],
  ["Assign", _assign],
  ["AugAssign", (node) => `${_bare(_held(node.target), true)} ${node.op.get()}= ${_value(node)}`],
  ["AnnAssign", _ann_assign],
  ["Assert", (node) => `assert ${_text(_held(node.test))}${_optional(node, "msg", ", ")}`],
  ["Pass", () => "pass"],
  ["Break", () => "break"],
  ["Continue", () => "continue"],
  ["Delete", (node) => "del " + _many(node.targets).map((target) => _text(target)).join(", ")],
  ["Return", _return],
  ["Raise", (node) => `raise${_optional(node, "exc", " ")}${_optional(node, "cause", " from ")}`],
  ["Import", _import],
  ["ImportFrom", _import_from],
  ["Global", (node) => "global " + _many(node.names).join(", ")],
  ["Nonlocal", (node) => "nonlocal " + _many(node.names).join(", ")],
  ["TypeAlias", (node) => `type ${_text(_held(node.name))}${_type_params(node)} = ${_text(_held(node.value))}`],
]);

function _else(node: any, level: number): string[] {
  const orelse = _statements(node, "orelse");
  return orelse.length > 0 ? _suite("else", orelse, level) : [];
}

/** An `if`'s `else`: `elif` where it is one `If`. */
function _orelse(orelse: any[], level: number): string[] {
  if (orelse.length === 0) return [];
  if (orelse.length === 1 && _kind(orelse[0]) === "If") {
    const elif = orelse[0];
    return [..._suite(`elif ${_bare(_held(elif.test), false, false, true)}`, _statements(elif, "body"), level),
      ..._orelse(_statements(elif, "orelse"), level)];
  }
  return _suite("else", orelse, level);
}

function _if(node: any, level: number): string[] {
  return [..._suite(`if ${_bare(_held(node.test), false, false, true)}`, _statements(node, "body"), level),
    ..._orelse(_statements(node, "orelse"), level)];
}

function _while(node: any, level: number): string[] {
  return [..._suite(`while ${_bare(_held(node.test), false, false, true)}`, _statements(node, "body"), level),
    ..._else(node, level)];
}

function _for(node: any, level: number): string[] {
  const keyword = _kind(node) === "AsyncFor" ? "async for" : "for";
  const target = _bare(_held(node.target), true), iterable = _bare(_held(node.iter), true);
  const header = [keyword, target, "in", iterable].filter((part) => part).join(" "); // a missing target prints nothing
  return [..._suite(header, _statements(node, "body"), level), ..._else(node, level)];
}

function _try(node: any, level: number): string[] {
  const lines = _suite("try", _statements(node, "body"), level);
  for (const handler of _statements(node, "handlers")) {
    lines.push(...(_kind(handler) !== "Error" ? _handler(handler, level, _kind(node) === "TryStar")
      : _error(handler, level)));
  }
  lines.push(..._else(node, level));
  const finalbody = _statements(node, "finalbody");
  if (finalbody.length > 0) lines.push(..._suite("finally", finalbody, level));
  return lines;
}

/** An `except` clause, `except*` where its `try` is a `TryStar`. */
function _handler(node: any, level: number, star: boolean): string[] {
  let header = (star ? "except*" : "except") + _optional(node, "type", " ");
  const name = node.name.get();
  if (name !== null) header += ` as ${name}`;
  return _suite(header, _statements(node, "body"), level);
}

function _with(node: any, level: number): string[] {
  const keyword = _kind(node) === "AsyncWith" ? "async with" : "with";
  const items = _many(node.items).map((item) => _with_item(item)).join(", ");
  return _suite(`${keyword} ${items}`, _statements(node, "body"), level);
}

function _match(node: any, level: number): string[] {
  const lines = [`${_INDENT.repeat(level)}match ${_bare(_held(node.subject), true, false, true)}:`];
  for (const case_ of _statements(node, "cases")) lines.push(..._statement(case_, level + 1));
  return lines;
}

function _case(node: any, level: number): string[] {
  const guard = _held(node.guard);
  const header = `case ${_text(_held(node.pattern))}` + (guard === null ? "" : ` if ${_bare(guard, false, false, true)}`);
  return _suite(header, _statements(node, "body"), level);
}

function _decorators(node: any, level: number): string[] {
  return _many(node.decorator_list).map((d) => `${_INDENT.repeat(level)}@${_bare(d, false, false, true)}`);
}

function _function(node: any, level: number): string[] {
  const keyword = _kind(node) === "AsyncFunctionDef" ? "async def" : "def";
  const header = `${keyword} ${node.name.get()}${_type_params(node)}(${_arguments(node)})${_optional(node, "returns", " -> ")}`;
  return [..._decorators(node, level), ..._suite(header, _statements(node, "body"), level)];
}

function _class(node: any, level: number): string[] {
  const arguments_ = [..._many(node.bases).map((base) => _text(base)), ..._many(node.keywords).map((k) => _keyword(k))];
  const header = `class ${node.name.get()}${_type_params(node)}` + (arguments_.length > 0 ? `(${arguments_.join(", ")})` : "");
  return [..._decorators(node, level), ..._suite(header, _statements(node, "body"), level)];
}

const _COMPOUND: ReadonlyMap<string, (node: any, level: number) => string[]> = new Map<string,
  (node: any, level: number) => string[]>([
  ["If", _if], ["While", _while], ["For", _for], ["AsyncFor", _for], ["Try", _try], ["TryStar", _try],
  ["ExceptHandler", (node, level) => _handler(node, level, false)], ["With", _with], ["AsyncWith", _with],
  ["Match", _match], ["MatchCase", _case],
  ["FunctionDef", _function], ["AsyncFunctionDef", _function], ["ClassDef", _class], ["Error", _error],
]);

/** The statement kinds the printer prints, by their names below `Programs.Python3`: every one of
 * `Statements.KINDS`, and the framework's `Error`. */
export const KINDS: readonly string[] = [..._SIMPLE.keys(), ..._COMPOUND.keys()];


// --- Entry points ---

/** A statement's lines, its blocks' among them, joined by newlines, without a final one: its record, read within
 * the transaction that read it. */
export function print_statement(statement: any): string {
  return _statement(statement, 0).join("\n");
}

/** A module's text, each line ending with a newline (none for an empty module): its visitor, a
 * `Programs.Python3.Module`, read within the transaction that made it. */
export function print_file(module: any): string {
  if (module.as_schema().name !== `${LANGUAGE}.Module`) {
    throw new TypeError(`not a ${LANGUAGE}.Module: ${Repr.repr(module.as_schema().name)}`);
  }
  return _block(_statements(module, "body"), 0, true).map((line) => line + "\n").join("");
}

/** The text of the module the workspace holds at `path` (`print_file`), read within a transaction of its own, so
 * called with none open on `store`; LookupError where it holds no file there. */
export function print_module(store: any, path: string): string {
  return store.transaction((_txn: any = null) =>
    print_file(store.singleton(WORKSPACE).files({ path }))); // LookupError, where it holds none
}
