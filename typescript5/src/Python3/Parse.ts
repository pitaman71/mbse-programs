/**
 * Parse: Python 3 source text as the transaction that writes its module, delegating to tree-sitter-python.
 *
 * `parse(text, path)` reads `text` at once, keeping what does not parse as invalid syntax, and gives the transaction's
 * callback, which a caller executes, `store.transaction(parse(text, path))`, or builds to write it,
 * `Plain.ToPlain(store).Transaction(store.Mutations.OfTransaction(parse(text, path, store)))`. Executed in a store holding
 * the installs (mbse-expressions' `Framework`, ISO/IEC 11404, IEEE 754, `Python3`, `Python Types`, `Python Patterns`, then
 * `Programs.Framework.Model` and `Programs.Python3`), it is one upsert, `uid(path)`, whose symbols bind the workspace
 * (`ws`, its singleton `Programs.Framework.TheWorkspace`) and the module (`module`); its spec puts the module in the
 * workspace's `files` by `path` and writes its tree, the module's `body`, as one value: each statement a branch of
 * `Programs.Python3.Statement`, holding its properties, its line and the statements of its blocks, nested (stage 3's
 * design, "the whole tree as values"). Its frame binds the module, and assigns it its tree.
 *
 * As the port decided ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#stage-3-the-whole-tree-as-values)),
 * the whole tree is values: statements are `Programs.Python3`'s kinds, value objects nested in the module's `body`;
 * expressions are mbse-expressions' `Python3` terms, nested values too, written here from tree-sitter's tree with their concrete syntax as far as the dialect keeps it:
 * parentheses written in the source (`parenthesized`), a literal's spelling (`text`, `prefix`, `quote`, `base`,
 * `separators`), adjacent strings (`concatenatedstring`), and an f-string's or a t-string's text and fields as written.
 * Annotations, return types, type aliases' values and type parameters are `Python Types` terms; a case's pattern a
 * `Python Patterns` term. mbse-expressions' `Text.FromText`, which reads through CPython's `ast` and loses spelling, is
 * not used. tree-sitter-python builds a concrete syntax tree; `_Converter` rewrites it one node type at a time.
 *
 * Reused from mbse-programs 0.3 (`Python/_Parser.ts`), as it was: the source and its offsets (`Source`), tree-sitter's
 * UTF-16 offsets counted in characters (code points), so that every implementation reports the same line and column; the pre-pass
 * (`_prepare`) for what tree-sitter-python 0.25 cannot parse (lazy imports, dict comprehensions that unpack, type
 * parameters' defaults, and a starred parenthesized operand, `a[*(b)]`, where its grammar takes `*` before a bare
 * primary alone), which rewrites them keeping every other character where it was, the converter putting them back; the regrouping of binary operators by Python's precedence (`_LEVELS`); and comments' attachment. tree-sitter-python
 * 0.25 also misreads a starred primary that a postfix follows within a subscript (`a[*b.c]` as `(*b).c`, a starred
 * operand Python never allows): the converter moves the star outward, `*(b.c)`, as Python reads it.
 *
 * Decided here *(agent, for review)*:
 *
 * - **Schemas, resolved through the transaction or the store.** The callback names its schemas through what
 *   `store.transaction` gives it (`txn.Programs.Python3.If`); `store.Mutations.OfTransaction` gives a bare builder,
 *   which names none, so `parse` takes the store for that (`parse(text, path, store)`), and then resolves through it.
 * - **A tuple is a `tuple`, parenthesized or not.** The dialect's `tuple` carries its parentheses (its printer writes
 *   `(a, b)`), so `a, b` and `(a, b)` are both a `tuple`, never a `parenthesized` tuple, which would print twice; which
 *   of the two the source wrote is lost (a gap, reported to mbse-expressions). `(a)` is a `parenthesized` name, `(x): int`
 *   a `parenthesized` target. An `except` clause's types are a `tuple` whether written `except (A, B):` or, as Python
 *   3.14 allows, `except A, B:`.
 * - **What is absent is absent.** A property tree-sitter's tree gives no value (`Return.value`, an empty list, a flag
 *   that is false: `Comment.trailing`, `Import.is_lazy`) is not written; an absolute import's `level` (`ast`'s 0) is not
 *   written. A function's `args` is always written, an `Arguments`, empty where it has no parameters.
 * - **A wildcard import is the alias `*`**, as `ast` has it.
 * - **A literal's value** is what CPython reads its spelling as (`ast.literal_eval` of the literal alone): a string's or
 *   bytes' value, an int's, a float's; a complex number a `constant` with its `complex`; `None` and `...` `constant`s.
 *   Each keeps its spelling, as `Text.FromText` writes it. TypeScript, which cannot run CPython, reads the spelling by
 *   Python's lexical rules (`evaluated`), a `\N{...}` escape's name by mbse-expressions' model of Python's, its `Python3`
 *   simplifier reading the escape in an f-string's text; what CPython refuses, it refuses.
 * - **Positions**: each statement's, clause's and error's line is written as its `line`; an expression has none.
 *
 * Invalid syntax is kept, never raised, as the user decided (2026-11-17: a statement-level `Programs.Framework.Error`,
 * "(a)"; "always keep, never raise", "(a)"), as far as tree-sitter-python's recovery allows; what the pre-pass rewrites
 * is no longer invalid, and what remains after it is:
 *
 * - **Where a statement stands**, an `Error` (`Programs.Python3.Error`, refining `Programs.Framework.Error`), with its line: tree-sitter skipped it
 *   (`ERROR`), or it holds invalid syntax that no term holds (an `ERROR` beside its parts, as in `x = = 1`, or a
 *   `MISSING` token, as in `def f(:`), or it is a construct the dialects cannot hold: Python 2's `print x` and `exec x`,
 *   a tuple parameter, a type parameter that is no name. Its `text` is the statement's as written, before the pre-pass;
 *   its `body` *(agent)*, the statements tree-sitter read within it, each block's and each
 *   statement's, themselves kept as here. A compound statement is an `Error` as a whole where its header or a clause
 *   is invalid *(agent)*: its clauses (`except`, `case`) are no statements to recover.
 * - **Within an expression**, the dialect's `error` term: an expression is one as a whole, its `text` as written and its
 *   `terms` each expression tree-sitter read within it, where it holds an `ERROR` (`(1 + )`, `f(a,,b)`) or is a
 *   construct `Python3` cannot hold (`a <> b`, `10L`, `a as b` outside a `with`, a lambda's tuple parameter) *(agent:
 *   the innermost expression that holds it, never an `ERROR` as an operand, so that it prints as written)*. A type
 *   parameter's default that does not parse is an `error` term of its text.
 * - **`MISSING`**: where an expression stands, the dialect's `missing` term, its `kind` the node type tree-sitter
 *   expected (`for in y:`'s target, `identifier`); a token (`)`, `:`) makes what holds it invalid as above. A newline
 *   tree-sitter found missing between two statements on one line (`return return`) its API does not show; an `Error`
 *   with no text stands for it, where a statement starts on the line the one before it ends without a `;` *(agent)*.
 * - **`ParseError`** is raised only for text that is no text, a lone surrogate, which no encoding writes.
 */

import { Terms as FT } from "@mbse/expressions/Framework";
import { Expressions as P, Simplifiers } from "@mbse/expressions/Python/Python3";
import type { Node as TS } from "web-tree-sitter";

import { ParseError } from "../Framework/Errors.js";
import { WORKSPACE } from "../Framework/Model.js";
import { parser } from "../Framework/_TreeSitter.js";

export { ParseError, WORKSPACE };

const PARSER = await parser("tree-sitter-python/tree-sitter-python.wasm");

const EXTRAS = new Set(["comment", "line_continuation"]);
const CLAUSES = new Set(["elif_clause", "else_clause", "except_clause", "finally_clause", "case_clause"]);
/** Python's binary operators, by precedence, the loosest first. tree-sitter-python 0.25 groups `^` and `&` as one
 * level, so the converter regroups chains of binary operators by these. */
const LEVELS: readonly (readonly string[])[] = [["|"], ["^"], ["&"], ["<<", ">>"], ["+", "-"], ["*", "@", "/", "//", "%"],
  ["**"]];
const DEPTH: Record<string, number> = { "(": 1, "[": 1, "{": 1, ")": -1, "]": -1, "}": -1 };
const LANGUAGE = "Programs.Python3";

/** A construct the converter cannot hold, which it keeps as invalid syntax: an `Error` or an `error` term. */
class Invalid extends Error {}

/** The children of `ts`, as tree-sitter lists them. */
const all = (ts: TS): TS[] => ts.children;

// --- Source text ---

/** The text being parsed, as given and as tree-sitter parses it (`cleaned`), with conversions from tree-sitter's UTF-16
 * offsets to character offsets, and from character offsets to lines. The cleaned text has the same UTF-16 units as the
 * text, but for those the pre-pass rewrote. */
class Source {
  private readonly points: number[] | null = null;
  readonly characters: string[];

  constructor(readonly text: string, readonly cleaned: string = text) {
    this.characters = [...text];
    if (this.characters.length !== text.length) { // a character beyond the Basic Multilingual Plane takes two units
      this.points = [];
      let at = 0;
      for (const ch of this.characters) {
        for (let u = 0; u < ch.length; u++) this.points.push(at);
        at++;
      }
      this.points.push(at);
    }
  }

  offset(unit: number): number {
    return this.points === null ? unit : this.points[unit]!;
  }

  line(offset: number): number {
    return this.characters.slice(0, offset).filter((ch) => ch === "\n").length + 1;
  }

  /** The text between two character offsets. */
  slice(start: number, end: number): string {
    return this.points === null ? this.text.slice(start, end) : this.characters.slice(start, end).join("");
  }
}

// --- The pre-pass: what tree-sitter-python cannot parse ---

/** What the pre-pass rewrote, by the character offset where the construct starts: lazy imports, set comprehensions
 * that are dict comprehensions that unpack, and type parameters' defaults (the offset and text of each default). */
class Prepared {
  readonly lazy = new Set<number>();
  readonly unpacking = new Set<number>();
  readonly defaults = new Map<number, [number, string]>();
  readonly starred = new Set<number>(); // where each starred parenthesized operand starts, its `*` blanked
}

type Token = [number, number, string];

/** The tokens of a tree, as UTF-16 spans and their text: each leaf, but each string whole, without comments. */
function tokens(text: string, root: TS): Token[] {
  const out: Token[] = [];
  const stack = [root];
  while (stack.length > 0) {
    const ts = stack.pop()!;
    if (EXTRAS.has(ts.type)) continue;
    if (ts.childCount === 0 || ts.type === "string") {
      out.push([ts.startIndex, ts.endIndex, text.slice(ts.startIndex, ts.endIndex)]);
      continue;
    }
    stack.push(...all(ts).reverse());
  }
  return out;
}

/** The index of the bracket that closes the one at `found[i]`, or of the last token if none does. */
function closing(found: Token[], i: number): number {
  let depth = 0;
  for (let j = i; j < found.length; j++) {
    const word = found[j]![2];
    if (word === "(" || word === "[" || word === "{") {
      depth++;
    } else if (word === ")" || word === "]" || word === "}") {
      depth--;
      if (depth === 0) return j;
    }
  }
  return found.length - 1;
}

/** The text with the constructs tree-sitter-python cannot parse rewritten, and what was rewritten. */
function prepare(text: string, root: TS, source: Source): [string, Prepared] {
  const found = new Prepared();
  const units = text.split("");
  const list = tokens(text, root);
  const blank = (start: number, end: number): void => {
    for (let p = start; p < end; p++) if (units[p] !== "\n") units[p] = " ";
  };
  list.forEach(([start, end, word], i) => {
    const following = i + 1 < list.length ? list[i + 1]![2] : "";
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    if (word === "lazy" && (following === "import" || following === "from") && text.slice(lineStart, start).trim() === "") {
      // `lazy import` becomes `import    `, which keeps the statement where it starts
      const after = list[i + 1]!;
      units.splice(start, after[1] - start, ...following.padEnd(after[1] - start).split(""));
      found.lazy.add(source.offset(start));
    } else if (word === "{" && following === "**") {
      const close = closing(list, i);
      let depth = 0;
      let comprehension = false;
      for (const [, , inner] of list.slice(i + 1, close)) {
        depth += DEPTH[inner] ?? 0;
        if (depth === 0 && inner === ":") return;
        comprehension ||= depth === 0 && inner === "for";
      }
      if (comprehension) {
        blank(list[i + 1]![0], list[i + 1]![1]);
        found.unpacking.add(source.offset(start));
      }
    } else if (word === "*" && following === "(" && i >= 1
      && ["[", ",", "=", "(", "{", "in", "return", "yield"].includes(list[i - 1]![2])) {
      // `*(b)` where `*` unpacks: `a[*(b)]` becomes `a[ (b)]`, the converter starring the operand again
      blank(start, end);
      found.starred.add(source.offset(list[i + 1]![0]));
    } else if (word === "[" && i >= 2 && ["def", "class", "type"].includes(list[i - 2]![2])) {
      const close = closing(list, i);
      let depth = 0;
      let parameter: number | null = null;
      let equals: number | null = null;
      for (let j = i + 1; j <= close; j++) {
        const [s, , inner] = list[j]!;
        if (depth === 0 && (inner === "," || inner === "]")) {
          if (equals !== null && equals + 1 < j) {
            const from = list[equals + 1]![0];
            found.defaults.set(source.offset(parameter!), [source.offset(from), text.slice(from, s)]);
            blank(list[equals]![0], s);
          }
          parameter = null;
          equals = null;
          continue;
        }
        if (parameter === null) parameter = s;
        if (depth === 0 && inner === "=") equals = j;
        depth += DEPTH[inner] ?? 0;
      }
    }
  });
  return [units.join(""), found];
}

// --- Literals: what CPython reads a literal's spelling as ---

/** A complex number a literal spells: an imaginary one, its real part 0. */
class Imaginary {
  constructor(readonly imag: number) {}
}

const DIGITS = "[0-9](?:_?[0-9])*";
const POINT = `(?:(?:${DIGITS})?\\.${DIGITS}|${DIGITS}\\.)`;
const EXPONENT = `[eE][+-]?${DIGITS}`;
const INTEGER = /^(?:[1-9](?:_?[0-9])*|0+(?:_?0)*|0[xX](?:_?[0-9a-fA-F])+|0[oO](?:_?[0-7])+|0[bB](?:_?[01])+)$/;
const FLOAT = new RegExp(`^(?:${POINT}(?:${EXPONENT})?|${DIGITS}${EXPONENT})$`);
const IMAGINARY = new RegExp(`^(?:${POINT}(?:${EXPONENT})?|${DIGITS}(?:${EXPONENT})?)[jJ]$`);
const PREFIXES = new Set(["", "r", "u", "b", "br", "rb"]);
const ESCAPES: Record<string, string> = { "\n": "", "\\": "\\", "'": "'", "\"": "\"", a: "\x07", b: "\b", f: "\f",
  n: "\n", r: "\r", t: "\t", v: "\v" };
const HEX: Record<string, number> = { x: 2, u: 4, U: 8 };

/** The value CPython reads the literal `text` as (`ast.literal_eval` of it alone): an int (`bigint`), a float
 * (`number`), an `Imaginary`, a str, bytes (`Uint8Array`), a bool, or `None` (`null`); throws `Invalid` where CPython
 * refuses it. */
function evaluated(text: string): unknown {
  if (text === "True" || text === "False") return text === "True";
  if (text === "None") return null;
  if (INTEGER.test(text)) return BigInt(text.replaceAll("_", ""));
  if (FLOAT.test(text)) return Number(text.replaceAll("_", ""));
  if (IMAGINARY.test(text)) return new Imaginary(Number(text.slice(0, -1).replaceAll("_", "")));
  const quoteAt = text.search(/['"]/);
  const prefix = text.slice(0, quoteAt).toLowerCase();
  if (quoteAt < 0 || !PREFIXES.has(prefix)) throw new Invalid(text);
  const quoted = text.slice(quoteAt).replace(/\r\n?/g, "\n");
  const quote = quoted.length >= 6 && quoted.startsWith(quoted[0]!.repeat(3)) ? 3 : 1;
  const body = quoted.slice(quote, quoted.length - quote);
  const bytes = prefix.includes("b");
  if (bytes && /[^\x00-\x7f]/.test(body)) throw new Invalid(text); // bytes can only contain ASCII literal characters
  const read = prefix.includes("r") ? body : escaped(body, bytes);
  return bytes ? Uint8Array.from(read, (ch) => ch.charCodeAt(0)) : read;
}

/** A string's body with its escapes read, as CPython reads them: bytes have neither `\u`, `\U` nor `\N`, and an octal
 * escape gives its low eight bits; an escape CPython does not know is kept as written. */
function escaped(body: string, bytes: boolean): string {
  let out = "";
  let i = 0;
  while (i < body.length) {
    const char = body[i]!;
    if (char !== "\\") {
      out += char;
      i += 1;
      continue;
    }
    const code = body[i + 1]!;
    const octal = /^[0-7]{1,3}/.exec(body.slice(i + 1, i + 4));
    if (code in ESCAPES) {
      out += ESCAPES[code];
      i += 2;
    } else if (octal !== null) {
      const point = parseInt(octal[0], 8);
      out += String.fromCodePoint(bytes ? point & 0xff : point);
      i += 1 + octal[0].length;
    } else if (code === "x" || (!bytes && code in HEX)) {
      const hex = body.slice(i + 2, i + 2 + HEX[code]!);
      // a truncated escape, or one beyond Unicode's last character
      if (!new RegExp(`^[0-9a-fA-F]{${HEX[code]}}$`).test(hex) || parseInt(hex, 16) > 0x10ffff) throw new Invalid(body);
      out += String.fromCodePoint(parseInt(hex, 16));
      i += 2 + HEX[code]!;
    } else if (code === "N" && !bytes) {
      const end = body.indexOf("}", i);
      if (body[i + 2] !== "{" || end < 0) throw new Invalid(body); // a malformed \N character escape
      out += named(body.slice(i, end + 1));
      i = end + 1;
    } else { // not an escape: kept as written
      out += char;
      i += 1;
    }
  }
  return out;
}

/** The character a `\N{name}` escape names, as mbse-expressions' `Python3` simplifier reads the escape in an f-string's
 * text: a name or an alias of Unicode's, its case ignored; `Invalid` where CPython knows no such name. */
function named(escape: string): string {
  let value: unknown;
  try {
    value = Simplifiers.OfAny(P.joinedstr([escape])).evaluate();
  } catch {
    throw new Invalid(escape); // unknown Unicode character name
  }
  return value as string;
}

// --- Terms: the writers of the dialects' terms ---

/** A field's spec: a helper's, or a list's of them; a writer, or a scalar, as it is. */
function spec(value: unknown): unknown {
  if (value instanceof P.Helper) return value.spec();
  return Array.isArray(value) ? value.map(spec) : value;
}

/** The writer of a value object's fields that are given: null and an empty list are absent. */
function record(fields: Record<string, unknown>): (r: any) => any {
  const given = Object.entries(fields).filter(([, value]) => value !== null && !(Array.isArray(value) && value.length === 0));
  return (r: any) => {
    for (const [name, value] of given) r[name](spec(value));
    return r;
  };
}

/** A term of `Python Types` or `Python Patterns`, which have no writers: its kind's branch of the union it is written
 * to, and its fields. */
function term(kind: string, fields: Record<string, unknown> = {}): FT.Writer {
  const write = record(fields);
  return new FT.Writer((union: any) => union[kind](write));
}

/** An `error` term: the source it spans, as written, and the terms recovered within it. */
function error(text: string, terms: P.Writer[]): P.Writer {
  const fields = record({ text, terms });
  return new P.Writer((u: any) => u.error(fields));
}

/** A value object that is no term (`Arguments`, `Arg`, `Alias`, `WithItem`), and its fields. */
function helper(kind: string, fields: Record<string, unknown>): P.Helper {
  return new P.Helper(kind, record(fields));
}

/** A literal with its spelling: a basic scalar's `literal`, with what its text encodes (a string's or bytes' prefix
 * and quotes, an int's base, digit separators), or Python3's `constant` (`None`, `...`, a complex number). */
function literal(value: unknown, text: string): P.Writer {
  const separators = text.includes("_") && typeof value !== "string" && !(value instanceof Uint8Array) ? true : null;
  if (value === null || value === P.ELLIPSIS) {
    const fields = record({ singleton: value === null ? "None" : "...", text });
    return new P.Writer((u: any) => u[P.CONSTANT](fields));
  }
  if (value instanceof Imaginary) {
    const number = new P.Helper("complex", (r: any) => r.real(0).imag(value.imag));
    const fields = record({ text, separators, complex: number });
    return new P.Writer((u: any) => u[P.CONSTANT](fields));
  }
  let encoded: Record<string, unknown> = {};
  if (typeof value === "string" || value instanceof Uint8Array) {
    const prefix = /^[rRbBuU]*/.exec(text)![0];
    const body = text.slice(prefix.length);
    encoded = { prefix: prefix || null, quote: ["'''", "\"\"\""].includes(body.slice(0, 3)) ? body.slice(0, 3) : body[0] };
  } else if (typeof value === "bigint") {
    encoded = { base: ({ "0x": 16n, "0o": 8n, "0b": 2n } as Record<string, bigint>)[text.slice(0, 2).toLowerCase()] ?? 10n,
      separators };
  } else if (typeof value === "number") {
    encoded = { separators };
  }
  const spelling = record(encoded);
  return new P.Writer((u: any) => u[P.LITERAL]((r: any) => spelling(r.value((p: any) => p.as_scalar(value)).text(text))));
}

// --- The converter ---

/** A statement, as the transaction writes it: its kind, its properties, its line, and its children, by the property
 * that holds them. */
class Statement {
  readonly properties: Record<string, unknown> = {};
  readonly children: [string, number, Statement][] = [];

  constructor(readonly kind: string, readonly line: number) {}

  set(properties: Record<string, unknown>): Statement {
    for (const [name, value] of Object.entries(properties)) {
      if (value !== null && value !== false && !(Array.isArray(value) && value.length === 0)) this.properties[name] = value;
    }
    return this;
  }

  hold(property: string, statements: Statement[]): Statement {
    statements.forEach((statement, i) => this.children.push([property, i, statement]));
    return this;
  }
}

type Method = (self: Converter, ts: TS) => any;

/** Rewrites a tree-sitter-python tree into statements and terms. `shift` and `origin` place a tree parsed from a part
 * of the text: its offsets are `shift` past those of the part, and its text as written is `origin`'s. `retype`, where
 * given, is the offset of a name `Type` that the source spells `type`. */
class Converter {
  readonly consumed = new Set<number>();
  readonly unstarred = new Set<number>(); // splats at the head of a postfix chain, read as their operand
  readonly origin: Source;

  constructor(readonly source: Source, readonly pre: Prepared, readonly shift = 0, origin: Source | null = null,
    readonly retype: number | null = null) {
    this.origin = origin ?? source;
  }

  // Helpers

  at(ts: TS): number {
    return this.shift + this.source.offset(ts.startIndex);
  }

  text(ts: TS): string {
    return this.source.cleaned.slice(ts.startIndex, ts.endIndex);
  }

  /** The text between two UTF-16 offsets. */
  between(start: number, end: number): string {
    return this.source.cleaned.slice(start, end);
  }

  /** The text of `ts` as the source wrote it, before the pre-pass rewrote any of it, and with `type` where `reread`
   * wrote `Type`. */
  written(ts: TS): string {
    return this.origin.slice(this.at(ts), this.shift + this.source.offset(ts.endIndex));
  }

  /** A statement of `kind`, starting where `ts` does. */
  new_(ts: TS, kind: string): Statement {
    return new Statement(kind, this.origin.line(this.at(ts)));
  }

  /** The children of `ts`, without comments, line continuations and what tree-sitter skipped (`ERROR`). */
  kids(ts: TS): TS[] {
    return all(ts).filter((c) => !EXTRAS.has(c.type) && c.type !== "ERROR");
  }

  /** The named children of `ts`, without comments, line continuations and what tree-sitter skipped (`ERROR`), which is
   * never taken as an operand: what holds it is invalid as a whole. */
  named(ts: TS): TS[] {
    return all(ts).filter((c) => c.isNamed && !EXTRAS.has(c.type) && c.type !== "ERROR");
  }

  field(ts: TS, name: string): TS | null {
    return ts.childForFieldName(name);
  }

  fields(ts: TS, name: string): TS[] {
    return all(ts).filter((_c, i) => ts.fieldNameForChild(i) === name);
  }

  /** The name of the field of `ts` that holds its child `c`. */
  fieldOf(ts: TS, c: TS): string | null {
    return ts.fieldNameForChild(all(ts).findIndex((child) => child.id === c.id));
  }

  has(ts: TS, token: string): boolean {
    return all(ts).some((c) => !c.isNamed && c.type === token);
  }

  /** A field the grammar requires, which tree-sitter always writes: it reports a missing one as an error. */
  require(ts: TS, name: string): TS {
    return ts.childForFieldName(name)!;
  }

  identifier(ts: TS): string {
    if (this.retype !== null && this.at(ts) === this.retype) return "type";
    return this.text(ts);
  }

  name(ts: TS): P.Writer {
    return P.name(this.identifier(ts));
  }

  // Invalid syntax

  /** Whether `ts` holds invalid syntax (an `ERROR` or a `MISSING` node) below it that nothing made holds: no `error` or
   * `missing` term, and no statement, which keeps its own. */
  unconsumed(ts: TS): boolean {
    const stack = [...all(ts)];
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (this.consumed.has(node.id)) continue;
      if (node.type === "ERROR" || node.isMissing) return true;
      stack.push(...all(node));
    }
    return false;
  }

  /** An expression that is invalid syntax as a whole: an `error` term, its text as written, and the terms recovered
   * within it, each expression tree-sitter read there, in source order. */
  invalid(ts: TS): P.Writer {
    const terms = this.recovered_terms(ts);
    this.consumed.add(ts.id);
    return error(this.written(ts), terms);
  }

  recovered_terms(ts: TS): P.Writer[] {
    const out: P.Writer[] = [];
    for (const c of all(ts)) {
      if (c.isNamed && EXPRESSIONS.has(c.type)) out.push(this.expression(c));
      else out.push(...this.recovered_terms(c));
    }
    return out;
  }

  /** The statements tree-sitter read within invalid syntax, in source order: each statement, and each block's. */
  recovered(ts: TS): Statement[] {
    const out: Statement[] = [];
    for (const c of all(ts)) {
      if (c.type === "block") out.push(...this.statements(all(c)));
      else if (STATEMENTS.has(c.type)) out.push(this.statement(c));
      else out.push(...this.recovered(c));
    }
    return out;
  }

  // Statements

  module(ts: TS): Statement[] {
    return this.statements(all(ts));
  }

  /** The statements and comments among `nodes`. A comment is trailing on the line where the node before it ends; for
   * the first, that is `header`, the clause whose block the statements are. A statement that starts on the line where
   * the one before it ends, with no `;` between them, follows a newline tree-sitter found missing, which its API does
   * not show (`return return`): an `Error` with no text stands for it *(agent)*. */
  statements(nodes: TS[], header: TS | null = null): Statement[] {
    const out: Statement[] = [];
    let previous = header;
    let last: TS | null = null;
    for (const ts of nodes) {
      if (ts.type === "comment") {
        const trailing = previous !== null && previous.endPosition.row === ts.startPosition.row;
        out.push(this.new_(ts, "Comment").set({ text: this.text(ts).slice(1).replace(/\r+$/, ""), trailing }));
      } else if ((ts.isNamed || ts.isMissing) && ts.type !== "line_continuation") {
        if (last !== null && last.endPosition.row === ts.startPosition.row
          && !this.between(last.endIndex, ts.startIndex).includes(";")) {
          out.push(this.new_(ts, "Error").set({ text: "" }));
        }
        out.push(this.statement(ts));
        last = ts;
      } else {
        continue;
      }
      previous = ts;
    }
    return out;
  }

  /** The statements of the block `ts` of `clause`, with the comments tree-sitter lists beside the block: in the clause
   * between its header and the block, and after the block until the next clause. */
  block(ts: TS, clause: TS): Statement[] {
    const header = all(clause).filter((c) => c.type === ":" && c.startIndex < ts.startIndex)
      .reduce((a, b) => (b.startIndex > a.startIndex ? b : a));
    const before = all(clause).filter((c) => c.type === "comment" && header.startIndex < c.startIndex
      && c.startIndex < ts.startIndex);
    const after = this.after(ts);
    if (CLAUSES.has(clause.type)) after.push(...this.after(clause));
    return this.statements([...before, ...all(ts), ...after], header);
  }

  /** The comments that follow `ts` among its siblings, up to the next sibling that is not one. */
  after(ts: TS): TS[] {
    const out: TS[] = [];
    let sibling = ts.nextSibling;
    while (sibling !== null && sibling.type === "comment") {
      out.push(sibling);
      sibling = sibling.nextSibling;
    }
    return out;
  }

  /** The statement `ts`, or, where it is invalid syntax, an `Error`: tree-sitter skipped it (`ERROR`) or found it
   * incomplete, or it holds what no `error` or `missing` term does, or it is a construct the converter cannot hold
   * (Python 2's `exec` and `print`, a tuple parameter). The error's text is the statement's, as written, and its
   * children the statements recovered within it. */
  statement(ts: TS): Statement {
    this.consumed.add(ts.id);
    try {
      const made = this.convert(ts);
      if (!(ts.hasError && this.unconsumed(ts))) return made;
    } catch (thrown) {
      if (!(ts.hasError || thrown instanceof Invalid)) throw thrown; // what tree-sitter recovered, shaped as no grammar rule is
    }
    const made = this.new_(ts, "Error").set({ text: this.written(ts) });
    return made.hold("body", this.recovered(ts));
  }

  convert(ts: TS): Statement {
    const method = STATEMENTS.get(ts.type);
    if (method === undefined) throw new Invalid(ts.type);
    return method(this, ts);
  }

  expression_statement(ts: TS): Statement {
    const kids = this.named(ts);
    if (kids.length > 1 || this.has(ts, ",")) {
      return this.new_(ts, "Expr").set({ value: P.tuple_(...kids.map((k) => this.expression(k))) });
    }
    const inner = kids[0]!;
    if (inner.type === "assignment") {
      const annotation = this.field(inner, "type");
      let right = this.field(inner, "right");
      if (annotation !== null) {
        return this.new_(ts, "AnnAssign").set({ target: this.target(this.require(inner, "left")),
          annotation: this.type(annotation), value: right === null ? null : this.expression(right) });
      }
      const made = this.new_(ts, "Assign");
      const targets = [this.target(this.require(inner, "left"))];
      while (right!.type === "assignment") {
        targets.push(this.target(this.require(right!, "left")));
        right = this.require(right!, "right");
      }
      return made.set({ targets, value: this.expression(right!) });
    }
    if (inner.type === "augmented_assignment") {
      return this.new_(ts, "AugAssign").set({ target: this.target(this.require(inner, "left")),
        op: this.text(this.require(inner, "operator")).slice(0, -1), value: this.expression(this.require(inner, "right")) });
    }
    return this.new_(ts, "Expr").set({ value: this.expression(inner) });
  }

  return_statement(ts: TS): Statement {
    const kids = this.named(ts);
    return this.new_(ts, "Return").set({ value: kids.length > 0 ? this.expression(kids[0]!) : null });
  }

  delete_statement(ts: TS): Statement {
    const target = this.named(ts)[0]!;
    const targets = target.type === "expression_list" ? this.named(target) : [target];
    return this.new_(ts, "Delete").set({ targets: targets.map((t) => this.target(t)) });
  }

  raise_statement(ts: TS): Statement {
    const cause = this.field(ts, "cause");
    const kids = this.named(ts).filter((k) => cause === null || k.id !== cause.id);
    return this.new_(ts, "Raise").set({ exc: kids.length > 0 ? this.expression(kids[0]!) : null,
      cause: cause === null ? null : this.expression(cause) });
  }

  assert_statement(ts: TS): Statement {
    const kids = this.named(ts);
    return this.new_(ts, "Assert").set({ test: this.expression(kids[0]!),
      msg: kids.length > 1 ? this.expression(kids[1]!) : null });
  }

  global_statement(ts: TS): Statement {
    return this.new_(ts, "Global").set({ names: this.named(ts).map((k) => this.identifier(k)) });
  }

  nonlocal_statement(ts: TS): Statement {
    return this.new_(ts, "Nonlocal").set({ names: this.named(ts).map((k) => this.identifier(k)) });
  }

  dotted(ts: TS): string {
    return this.named(ts).map((k) => this.identifier(k)).join(".");
  }

  alias(ts: TS): P.Helper {
    if (ts.type === "aliased_import") {
      return helper("alias", { name: this.dotted(this.require(ts, "name")),
        asname: this.identifier(this.require(ts, "alias")) });
    }
    return helper("alias", { name: this.dotted(ts) });
  }

  import_statement(ts: TS): Statement {
    return this.new_(ts, "Import").set({ is_lazy: this.pre.lazy.has(this.at(ts)),
      names: this.fields(ts, "name").map((n) => this.alias(n)) });
  }

  import_from_statement(ts: TS): Statement {
    const made = this.new_(ts, "ImportFrom").set({ is_lazy: this.pre.lazy.has(this.at(ts)) });
    const module = this.require(ts, "module_name");
    if (module.type === "relative_import") {
      const names = this.named(module).slice(1);
      made.set({ level: BigInt([...this.text(this.named(module)[0]!)].filter((ch) => ch === ".").length),
        module: names.length > 0 ? this.dotted(names[0]!) : null });
    } else {
      made.set({ module: this.dotted(module) });
    }
    const wildcard = all(ts).some((c) => c.type === "wildcard_import");
    return made.set({ names: wildcard ? [helper("alias", { name: "*" })] : this.fields(ts, "name").map((n) => this.alias(n)) });
  }

  future_import_statement(ts: TS): Statement {
    return this.new_(ts, "ImportFrom").set({ module: "__future__", names: this.fields(ts, "name").map((n) => this.alias(n)) });
  }

  type_alias_statement(ts: TS): Statement {
    const left = this.named(this.require(ts, "left"))[0]!;
    if (left.type !== "identifier" && left.type !== "generic_type") return this.reread(ts);
    const made = this.new_(ts, "TypeAlias");
    if (left.type === "generic_type") {
      const [name, parameters] = this.named(left) as [TS, TS];
      made.set({ name: this.name(name), type_params: this.type_parameters(parameters) });
    } else {
      made.set({ name: this.name(left) });
    }
    return made.set({ value: this.type(this.require(ts, "right")) });
  }

  /** An assignment to an expression that starts with the name `type`, as `type(t).name = value`, which
   * tree-sitter-python reads as a type alias: it is parsed again with `Type` for `type`, which is then put back. */
  reread(ts: TS): Statement {
    const source = new Source("Type" + this.text(ts).slice(4));
    const tree = PARSER.parse(source.cleaned)!;
    const converter = new Converter(source, new Prepared(), this.at(ts), this.origin, this.at(ts));
    return converter.statement(converter.named(tree.rootNode)[0]!);
  }

  /** `print >> file, value`, which is Python 3 too: a tuple of a shift and the values. tree-sitter-python reads it as
   * Python 2's print statement, which without `>>` is not Python 3. */
  print_statement(ts: TS): Statement {
    const chevron = all(ts).find((c) => c.type === "chevron");
    if (chevron === undefined) throw new Invalid("print_statement, which is Python 2");
    const shift = P.binop(">>", P.name("print"), this.expression(this.named(chevron)[0]!));
    const values = this.fields(ts, "argument").map((a) => this.expression(a));
    return this.new_(ts, "Expr").set({ value: values.length > 0 ? P.tuple_(shift, ...values) : shift });
  }

  // Compound statements

  if_statement(ts: TS): Statement {
    const made = this.new_(ts, "If").set({ test: this.expression(this.require(ts, "condition")) });
    made.hold("body", this.block(this.require(ts, "consequence"), ts));
    let last = made;
    for (const clause of this.fields(ts, "alternative")) {
      if (clause.type === "elif_clause") {
        const elif = this.new_(clause, "If").set({ test: this.expression(this.require(clause, "condition")) });
        last.hold("orelse", [elif]);
        elif.hold("body", this.block(this.require(clause, "consequence"), clause));
        last = elif;
      } else {
        last.hold("orelse", this.block(this.require(clause, "body"), clause));
      }
    }
    return made;
  }

  orelse(ts: TS): Statement[] {
    const clause = this.field(ts, "alternative");
    return clause === null ? [] : this.block(this.require(clause, "body"), clause);
  }

  while_statement(ts: TS): Statement {
    const made = this.new_(ts, "While").set({ test: this.expression(this.require(ts, "condition")) });
    return made.hold("body", this.block(this.require(ts, "body"), ts)).hold("orelse", this.orelse(ts));
  }

  for_statement(ts: TS): Statement {
    const made = this.new_(ts, this.has(ts, "async") ? "AsyncFor" : "For");
    made.set({ target: this.target(this.require(ts, "left")), iter: this.expression(this.require(ts, "right")) });
    return made.hold("body", this.block(this.require(ts, "body"), ts)).hold("orelse", this.orelse(ts));
  }

  try_statement(ts: TS): Statement {
    const clauses = this.named(ts).slice(1);
    const star = clauses.some((c) => c.type === "except_clause" && this.has(c, "*"));
    const made = this.new_(ts, star ? "TryStar" : "Try");
    made.hold("body", this.block(this.require(ts, "body"), ts));
    const handlers: Statement[] = [];
    let orelse: Statement[] = [];
    let finalbody: Statement[] = [];
    for (const clause of clauses) {
      if (clause.type === "except_clause") handlers.push(this.handler(clause));
      else if (clause.type === "else_clause") orelse = this.block(this.require(clause, "body"), clause);
      else finalbody = this.block(this.named(clause)[0]!, clause);
    }
    return made.hold("handlers", handlers).hold("orelse", orelse).hold("finalbody", finalbody);
  }

  handler(ts: TS): Statement {
    const made = this.new_(ts, "ExceptHandler");
    let values = this.fields(ts, "value");
    if (values.length === 1 && values[0]!.type === "as_pattern") {
      made.set({ name: this.identifier(this.named(this.require(values[0]!, "alias"))[0]!) });
      values = [this.named(values[0]!)[0]!];
    }
    if (values.length > 1) made.set({ type: P.tuple_(...values.map((v) => this.expression(v))) });
    else if (values.length > 0) made.set({ type: this.expression(values[0]!) });
    return made.hold("body", this.block(this.named(ts).at(-1)!, ts));
  }

  with_statement(ts: TS): Statement {
    const made = this.new_(ts, this.has(ts, "async") ? "AsyncWith" : "With");
    const items: P.Helper[] = [];
    for (const item of this.named(this.named(ts)[0]!)) {
      let value = this.require(item, "value");
      if (value.type === "parenthesized_expression" && this.named(value)[0]!.type === "as_pattern") {
        value = this.named(value)[0]!; // `with (manager() as target):`, one item in parentheses
      }
      if (value.type === "as_pattern") {
        const target = this.named(this.require(value, "alias"))[0]!;
        items.push(helper("withitem", { context_expr: this.expression(this.named(value)[0]!),
          optional_vars: this.target(target) }));
      } else {
        items.push(helper("withitem", { context_expr: this.expression(value) }));
      }
    }
    return made.set({ items }).hold("body", this.block(this.require(ts, "body"), ts));
  }

  match_statement(ts: TS): Statement {
    const made = this.new_(ts, "Match");
    const subjects = this.fields(ts, "subject");
    made.set({ subject: subjects.length > 1 || this.has(ts, ",")
      ? P.tuple_(...subjects.map((s) => this.expression(s))) : this.expression(subjects[0]!) });
    const cases: Statement[] = [];
    for (const clause of this.fields(this.require(ts, "body"), "alternative")) {
      const case_ = this.new_(clause, "MatchCase");
      const patterns = this.named(clause).filter((c) => c.type === "case_pattern");
      const pattern = patterns.length > 1 || this.has(clause, ",")
        ? term("matchsequence", { patterns: patterns.map((p) => this.pattern(p)) }) : this.pattern(patterns[0]!);
      const guard = this.field(clause, "guard");
      case_.set({ pattern, guard: guard === null ? null : this.expression(this.named(guard)[0]!) });
      cases.push(case_.hold("body", this.block(this.require(clause, "consequence"), clause)));
    }
    return made.hold("cases", cases);
  }

  function_definition(ts: TS): Statement {
    const made = this.new_(ts, this.has(ts, "async") ? "AsyncFunctionDef" : "FunctionDef");
    const parameters = this.field(ts, "type_parameters");
    const returns = this.field(ts, "return_type");
    made.set({ name: this.identifier(this.require(ts, "name")),
      type_params: parameters === null ? null : this.type_parameters(parameters),
      args: this.arguments(this.require(ts, "parameters")),
      returns: returns === null ? null : this.type(returns) });
    return made.hold("body", this.block(this.require(ts, "body"), ts));
  }

  class_definition(ts: TS): Statement {
    const made = this.new_(ts, "ClassDef");
    const parameters = this.field(ts, "type_parameters");
    made.set({ name: this.identifier(this.require(ts, "name")),
      type_params: parameters === null ? null : this.type_parameters(parameters) });
    const superclasses = this.field(ts, "superclasses");
    if (superclasses !== null) {
      const [bases, keywords] = this.call_arguments(superclasses);
      made.set({ bases, keywords });
    }
    return made.hold("body", this.block(this.require(ts, "body"), ts));
  }

  decorated_definition(ts: TS): Statement {
    const decorators = this.named(ts).filter((d) => d.type === "decorator").map((d) => this.expression(this.named(d)[0]!));
    const made = this.convert(this.require(ts, "definition"));
    const properties = { ...made.properties };
    for (const name of Object.keys(made.properties)) delete made.properties[name];
    made.properties["decorator_list"] = decorators;
    return made.set(properties);
  }

  // Parameters

  /** A function's parameter list, an `Arguments`. */
  arguments(ts: TS): P.Helper {
    return helper("arguments", this.parameters(ts));
  }

  /** A function's or a lambda's parameters, by group: `posonlyargs`, `args`, `vararg`, `kwonlyargs`, `kwarg`. */
  parameters(ts: TS): { posonlyargs: P.Helper[]; args: P.Helper[]; vararg: P.Helper | null; kwonlyargs: P.Helper[];
    kwarg: P.Helper | null } {
    const made = { posonlyargs: [] as P.Helper[], args: [] as P.Helper[], vararg: null as P.Helper | null,
      kwonlyargs: [] as P.Helper[], kwarg: null as P.Helper | null };
    let keywordOnly = false;
    for (const p of this.named(ts)) {
      if (p.type === "positional_separator") {
        [made.posonlyargs, made.args] = [made.args, []];
      } else if (p.type === "keyword_separator") {
        keywordOnly = true;
      } else if (p.type === "list_splat_pattern" || p.type === "dictionary_splat_pattern"
        || (p.type === "typed_parameter" && this.named(p)[0]!.type !== "identifier")) {
        const splat = p.type !== "typed_parameter" ? p : this.named(p)[0]!;
        const annotation = this.field(p, "type");
        const arg = P.arg(this.identifier(this.named(splat)[0]!), null, annotation === null ? null : this.type(annotation));
        if (splat.type === "list_splat_pattern") {
          made.vararg = arg;
          keywordOnly = true;
        } else {
          made.kwarg = arg;
        }
      } else {
        made[keywordOnly ? "kwonlyargs" : "args"].push(this.parameter(p));
      }
    }
    return made;
  }

  parameter(ts: TS): P.Helper {
    if (ts.type === "identifier") return P.arg(this.identifier(ts));
    if (ts.type === "typed_parameter") {
      return P.arg(this.identifier(this.named(ts)[0]!), null, this.type(this.require(ts, "type")));
    }
    if (ts.type !== "default_parameter" && ts.type !== "typed_default_parameter") throw new Invalid(ts.type);
    const name = this.require(ts, "name");
    if (name.type !== "identifier") throw new Invalid(name.type);
    const annotation = this.field(ts, "type");
    return P.arg(this.identifier(name), this.expression(this.require(ts, "value")),
      annotation === null ? null : this.type(annotation));
  }

  /** A type parameter list, each a `Python Types` term: `typevar`, `paramspec` or `typevartuple`. */
  type_parameters(ts: TS): FT.Writer[] {
    const out: FT.Writer[] = [];
    for (const t of this.named(ts)) {
      const inner = this.named(t)[0]!;
      const found = this.pre.defaults.get(this.at(t));
      const default_value = found === undefined ? null : this.part(...found);
      if (inner.type === "constrained_type") {
        const [name, bound] = this.named(inner) as [TS, TS];
        out.push(term("typevar", { name: this.identifier(this.named(name)[0]!), bound: this.type(bound), default_value }));
      } else if (inner.type === "splat_type") {
        const kind = this.has(inner, "**") ? "paramspec" : "typevartuple";
        out.push(term(kind, { name: this.identifier(this.named(inner)[0]!), default_value }));
      } else if (inner.type === "identifier") {
        out.push(term("typevar", { name: this.identifier(inner), default_value }));
      } else {
        throw new Invalid(inner.type);
      }
    }
    return out;
  }

  /** The expression `text`, at `offset` of the text, which the pre-pass removed. */
  part(offset: number, text: string): P.Writer {
    const source = new Source(`(${text})`);
    const tree = PARSER.parse(source.cleaned)!;
    if (tree.rootNode.hasError) return error(text, []);
    const converter = new Converter(source, new Prepared(), offset - 1, this.origin);
    const statement = converter.named(tree.rootNode)[0]!;
    return converter.expression(converter.named(converter.named(statement)[0]!)[0]!);
  }

  // Annotations: tree-sitter-python's type grammar

  /** An annotation, or the value of a type alias: tree-sitter's `type`, which holds an expression or a construct of its
   * type grammar. */
  type(ts: TS): P.Writer {
    const inner = ts.type === "type" ? this.named(ts)[0]! : ts;
    if (inner.type === "generic_type") {
      const [name, parameters] = this.named(inner) as [TS, TS];
      const elts = this.named(parameters).map((t) => this.type(t));
      return P.subscript(this.expression(name), elts.length === 1 ? elts[0] : P.tuple_(...elts));
    }
    if (inner.type === "union_type") {
      // `a | b | c` groups to the left, which tree-sitter-python's type grammar writes to the right
      const members: TS[] = [];
      const flatten = (node: TS): void => {
        node = node.type === "type" ? this.named(node)[0]! : node;
        if (node.type === "union_type"
          || (node.type === "binary_operator" && this.text(this.require(node, "operator")) === "|")) {
          const sides = node.type === "union_type" ? this.named(node) : [this.require(node, "left"), this.require(node, "right")];
          for (const member of sides) flatten(member);
        } else {
          members.push(node);
        }
      };
      flatten(inner);
      let union = this.type(members[0]!);
      for (const member of members.slice(1)) union = P.binop("|", union, this.type(member));
      return union;
    }
    if (inner.type === "splat_type") return P.starred(this.name(this.named(inner)[0]!));
    return this.expression(inner);
  }

  // Assignment targets: tree-sitter-python's patterns

  target(ts: TS): P.Writer {
    if (ts.type === "pattern_list" || ts.type === "tuple_pattern") {
      const elts = this.named(ts).map((k) => this.target(k));
      if (ts.type === "tuple_pattern" && elts.length === 1 && !this.has(ts, ",")) return P.parenthesized(elts[0]);
      return P.tuple_(...elts);
    }
    if (ts.type === "list_pattern") return P.list_(...this.named(ts).map((k) => this.target(k)));
    if (ts.type === "list_splat_pattern") return P.starred(this.target(this.named(ts)[0]!));
    return this.expression(ts);
  }

  // Expressions

  /** The term of the expression `ts`: a `missing` term where tree-sitter expected one and found none, an `error` term
   * where `ts` is invalid syntax (`invalid`), as for a statement, else its kind's. */
  expression(ts: TS): P.Writer {
    if (ts.isMissing) {
      this.consumed.add(ts.id);
      return new P.Writer((u: any) => u.missing((r: any) => r.kind(ts.type)));
    }
    const method = EXPRESSIONS.get(ts.type);
    if (method === undefined) return this.invalid(ts);
    if (this.pre.starred.has(this.at(ts)) && ts.type !== "expression_list") { // where a blanked `*` stood, the
      // outermost expression but an unparenthesized tuple (`x = *(b),`), which is its operand's, not the operand
      this.pre.starred.delete(this.at(ts));
      return P.starred(this.expression(ts));
    }
    const head = this.splat_head(ts);
    if (head !== null) { // `(*b).c`, as tree-sitter-python reads `*b.c`: `*(b.c)`, as Python does
      this.unstarred.add(head.id);
      return P.starred(this.expression(ts));
    }
    let made: P.Writer;
    try {
      made = method(this, ts);
    } catch (thrown) {
      if (!(ts.hasError || thrown instanceof Invalid)) throw thrown;
      return this.invalid(ts);
    }
    return ts.hasError && this.unconsumed(ts) ? this.invalid(ts) : made;
  }

  constant(ts: TS): P.Writer {
    const text = this.text(ts);
    if (ts.type === "ellipsis") return literal(P.ELLIPSIS, text);
    return literal(evaluated(text), text);
  }

  string(ts: TS): P.Writer {
    const start = this.named(ts)[0]!;
    const quoteAt = this.text(start).search(/['"]/);
    const [prefix, quote] = [this.text(start).slice(0, quoteAt), this.text(start).slice(quoteAt)];
    if (!/[fFtT]/.test(prefix)) return this.constant(ts);
    const template = /[tT]/.test(prefix);
    const fields = this.named(ts).filter((c) => c.type === "interpolation");
    // the text ends at the closing quote: tree-sitter-python counts the backslashes before it in a raw string as part
    // of its end, as in `fr'\\'`
    const end = ts.endIndex - quote.length;
    const values = this.pieces(start.endIndex, end, fields, template);
    return template ? P.templatestr(values, prefix, quote) : P.joinedstr(values, prefix, quote);
  }

  /** The text (a string) and replacement fields between two UTF-16 offsets of an f-string, t-string or format spec. */
  pieces(start: number, end: number, fields: TS[], template: boolean): unknown[] {
    const out: unknown[] = [];
    let at = start;
    for (const field of fields) {
      if (field.startIndex > at) out.push(this.between(at, field.startIndex));
      out.push(this.replacement(field, template));
      at = field.endIndex;
    }
    if (end > at) out.push(this.between(at, end));
    return out;
  }

  /** A replacement field: an interpolation of a t-string, or else a formatted value. */
  replacement(ts: TS, template: boolean): P.Helper {
    const write = template ? P.interpolation : P.formattedvalue;
    const expression = this.require(ts, "expression");
    const conversion = this.field(ts, "type_conversion");
    const spec = this.field(ts, "format_specifier");
    const closing = all(ts).at(-1)!;
    const end = (conversion ?? spec ?? closing).startIndex;
    const debug = this.has(ts, "=");
    if (expression.type === "named_expression" && spec === null) {
      // `{x:=10}` formats `x` with the spec `=10`, which tree-sitter-python reads as an assignment expression
      const name = this.require(expression, "name");
      const colon = all(expression).find((c) => c.type === ":=")!;
      return write(this.name(name), null, [this.between(colon.startIndex + 1, closing.startIndex)], debug,
        this.between(all(ts)[0]!.endIndex, name.endIndex));
    }
    let formatSpec: unknown[] | null = null;
    if (spec !== null) {
      const fields = this.named(spec).filter((c) => c.type === "format_expression");
      formatSpec = this.pieces(all(spec)[0]!.endIndex, spec.endIndex, fields, false);
    }
    return write(this.expression(expression), conversion === null ? null : this.text(conversion).slice(1), formatSpec,
      debug, this.between(all(ts)[0]!.endIndex, end));
  }

  concatenated_string(ts: TS): P.Writer {
    return P.concatenatedstring(...this.named(ts).map((k) => this.expression(k)));
  }

  parenthesized_expression(ts: TS): P.Writer {
    return P.parenthesized(this.expression(this.named(ts)[0]!));
  }

  tuple(ts: TS): P.Writer {
    return P.tuple_(...this.named(ts).map((k) => this.expression(k)));
  }

  list_(ts: TS): P.Writer {
    return P.list_(...this.named(ts).map((k) => this.expression(k)));
  }

  set_(ts: TS): P.Writer {
    return P.set_(...this.named(ts).map((k) => this.expression(k)));
  }

  dictionary(ts: TS): P.Writer {
    const items: [P.Writer | null, P.Writer][] = [];
    for (const k of this.named(ts)) {
      if (k.type === "pair") items.push([this.expression(this.require(k, "key")), this.expression(this.require(k, "value"))]);
      else items.push([null, this.expression(this.named(k)[0]!)]);
    }
    return P.dict_(...items);
  }

  generators(ts: TS): P.Helper[] {
    const clauses: [TS, P.Writer, P.Writer, P.Writer[]][] = [];
    for (const clause of this.named(ts).slice(1)) {
      if (clause.type === "for_in_clause") {
        const right = this.fields(clause, "right").filter((k) => k.isNamed);
        const iter = right.length === 1 ? this.expression(right[0]!) : P.tuple_(...right.map((r) => this.expression(r)));
        clauses.push([clause, this.target(this.require(clause, "left")), iter, []]);
      } else {
        clauses.at(-1)![3].push(this.expression(this.named(clause)[0]!));
      }
    }
    return clauses.map(([clause, target, iter, ifs]) => P.comprehension(target, iter, ifs, this.has(clause, "async")));
  }

  list_comprehension(ts: TS): P.Writer {
    return P.listcomp(this.expression(this.require(ts, "body")), ...this.generators(ts));
  }

  set_comprehension(ts: TS): P.Writer {
    if (this.pre.unpacking.has(this.at(ts))) {
      return P.dictcomp(this.expression(this.require(ts, "body")), null, ...this.generators(ts));
    }
    return P.setcomp(this.expression(this.require(ts, "body")), ...this.generators(ts));
  }

  dictionary_comprehension(ts: TS): P.Writer {
    const pair = this.require(ts, "body");
    return P.dictcomp(this.expression(this.require(pair, "key")), this.expression(this.require(pair, "value")),
      ...this.generators(ts));
  }

  generator_expression(ts: TS): P.Writer {
    return P.generatorexp(this.expression(this.require(ts, "body")), ...this.generators(ts));
  }

  yield_(ts: TS): P.Writer {
    const kids = this.named(ts);
    if (this.has(ts, "from")) return P.yieldfrom(this.expression(kids[0]!));
    return P.yield_(kids.length > 0 ? this.expression(kids[0]!) : null);
  }

  attribute(ts: TS): P.Writer {
    return P.attribute(this.expression(this.require(ts, "object")), this.identifier(this.require(ts, "attribute")));
  }

  subscript(ts: TS): P.Writer {
    const elts = this.fields(ts, "subscript").map((i) => this.expression(i));
    const index = elts.length === 1 && !this.has(ts, ",") ? elts[0] : P.tuple_(...elts);
    return P.subscript(this.expression(this.require(ts, "value")), index);
  }

  slice_(ts: TS): P.Writer {
    const parts: (P.Writer | null)[] = [null, null, null];
    let colons = 0;
    for (const c of this.kids(ts)) {
      if (c.type === ":") colons++;
      else parts[colons] = this.expression(c);
    }
    return P.slice_(...parts);
  }

  call_arguments(ts: TS): [P.Writer[], P.Helper[]] {
    const args: P.Writer[] = [];
    const keywords: P.Helper[] = [];
    for (const k of this.named(ts)) {
      if (k.type === "keyword_argument") {
        keywords.push(P.keyword(this.identifier(this.require(k, "name")), this.expression(this.require(k, "value"))));
      } else if (k.type === "dictionary_splat") {
        keywords.push(P.keyword(null, this.expression(this.named(k)[0]!)));
      } else {
        args.push(this.expression(k));
      }
    }
    return [args, keywords];
  }

  call(ts: TS): P.Writer {
    const args = this.require(ts, "arguments");
    const func = this.expression(this.require(ts, "function"));
    if (args.type === "generator_expression") return P.call(func, this.expression(args));
    const [positional, keywords] = this.call_arguments(args);
    return P.call(func, ...positional, ...keywords);
  }

  splat(ts: TS): P.Writer {
    if (this.unstarred.has(ts.id)) return this.expression(this.named(ts)[0]!); // its star moved out to the postfix chain it heads
    return P.starred(this.expression(this.named(ts)[0]!));
  }

  /** The splat heading the postfix chain `ts` is (an attribute's object, a subscript's value or a call's function, down
   * to its first primary), where tree-sitter-python made one its operand and none has been moved out yet. */
  splat_head(ts: TS): TS | null {
    const fields: Record<string, string> = { attribute: "object", subscript: "value", call: "function" };
    let node = ts;
    let chain = false;
    while (node.type in fields && node.childForFieldName(fields[node.type]!) !== null) {
      node = node.childForFieldName(fields[node.type]!)!;
      chain = true;
    }
    return chain && node.type === "list_splat" && !this.unstarred.has(node.id) ? node : null;
  }

  await_(ts: TS): P.Writer {
    const value = this.named(ts)[0]!;
    if (value.type === "binary_operator" && this.text(this.require(value, "operator")) === "**") {
      // `await x ** y` is `(await x) ** y`, which tree-sitter-python reads as `await (x ** y)`
      return P.binop("**", P.await_(this.expression(this.require(value, "left"))),
        this.expression(this.require(value, "right")));
    }
    return P.await_(this.expression(value));
  }

  unary_operator(ts: TS): P.Writer {
    return P.unaryop(this.text(this.require(ts, "operator")), this.expression(this.require(ts, "argument")));
  }

  not_operator(ts: TS): P.Writer {
    return P.unaryop("not", this.expression(this.require(ts, "argument")));
  }

  /** A chain of binary operators, regrouped by Python's precedence. */
  binary_operator(ts: TS): P.Writer {
    const operands: TS[] = [];
    const operators: string[] = [];
    const flatten = (node: TS): void => {
      if (node.type === "binary_operator") {
        flatten(this.require(node, "left"));
        operators.push(this.text(this.require(node, "operator")));
        flatten(this.require(node, "right"));
      } else {
        operands.push(node);
      }
    };
    flatten(ts);
    const values = operands.map((o) => this.expression(o));
    /** The operands `low` to `high`, with the operators between them, at precedence `level` or above. */
    const build = (low: number, high: number, level: number): P.Writer => {
      if (low === high) return values[low]!;
      const group = LEVELS[level]!;
      const splits = [...Array(high - low).keys()].map((k) => k + low).filter((k) => group.includes(operators[k]!));
      if (splits.length === 0) return build(low, high, level + 1);
      const right = group[0] === "**";
      const k = right ? splits[0]! : splits.at(-1)!; // `**` groups to the right, the others to the left
      return P.binop(operators[k]!, build(low, k, right ? level + 1 : level), build(k + 1, high, right ? level : level + 1));
    };
    return build(0, values.length - 1, 0);
  }

  boolean_operator(ts: TS): P.Writer {
    const op = this.text(this.require(ts, "operator"));
    return P.boolop(op, ...this.operands(ts, op));
  }

  /** The operands of a chain of `op`, `and` or `or`, flattened where tree-sitter nests the same operator. */
  operands(ts: TS, op: string): P.Writer[] {
    const values: P.Writer[] = [];
    for (const side of [this.require(ts, "left"), this.require(ts, "right")]) {
      if (side.type === "boolean_operator" && this.text(this.require(side, "operator")) === op) {
        values.push(...this.operands(side, op));
      } else {
        values.push(this.expression(side));
      }
    }
    return values;
  }

  comparison_operator(ts: TS): P.Writer {
    const operands = this.named(ts).filter((c) => this.fieldOf(ts, c) !== "operators");
    const links: [string, P.Writer][] = [];
    this.fields(ts, "operators").forEach((op, i) => {
      const spelling = this.text(op).split(/\s+/).join(" ");
      if (spelling === "<>") throw new Invalid("<>, which is Python 2");
      links.push([spelling, this.expression(operands[i + 1]!)]);
    });
    return P.compare(links[0]![0], this.expression(operands[0]!), links[0]![1], ...links.slice(1));
  }

  conditional_expression(ts: TS): P.Writer {
    const [body, test, orelse] = this.named(ts) as [TS, TS, TS];
    if (body.type === "named_expression") {
      // `x := a if b else c` is `x := (a if b else c)`, which tree-sitter-python reads as `(x := a) if b else c`
      const value = P.ifexp(this.expression(test), this.expression(this.require(body, "value")), this.expression(orelse));
      return P.namedexpr(this.name(this.require(body, "name")), value);
    }
    return P.ifexp(this.expression(test), this.expression(body), this.expression(orelse));
  }

  named_expression(ts: TS): P.Writer {
    return P.namedexpr(this.name(this.require(ts, "name")), this.expression(this.require(ts, "value")));
  }

  lambda_(ts: TS): P.Writer {
    const parameters = this.field(ts, "parameters");
    const { args, ...groups } = parameters === null ? { args: [] } : this.parameters(parameters);
    return P.lambda_(this.expression(this.require(ts, "body")), args, groups);
  }

  identifier_expression(ts: TS): P.Writer {
    return this.name(ts);
  }

  // Patterns: `Python Patterns` terms

  /** A pattern: a `case_pattern`, or what one holds. */
  pattern(ts: TS): FT.Writer {
    if (ts.type === "_") return term("matchas");
    if (ts.type === "case_pattern") {
      const kids = this.kids(ts);
      if (kids[0]!.type === "-") return term("matchvalue", { value: this.signed(kids) });
      return this.pattern(kids[0]!);
    }
    const method = PATTERNS.get(ts.type);
    if (method !== undefined) return method(this, ts);
    if (ts.type === "none" || ts.type === "true" || ts.type === "false") {
      return term("matchsingleton", { value: this.text(ts) });
    }
    return term("matchvalue", { value: this.expression(ts) });
  }

  /** A negative number, `-1`, which tree-sitter-python writes as two tokens. */
  signed(kids: TS[]): P.Writer {
    return P.unaryop("-", this.expression(kids[1]!));
  }

  as_pattern(ts: TS): FT.Writer {
    const [pattern, name] = this.named(ts) as [TS, TS];
    return term("matchas", { pattern: this.pattern(pattern), name: this.identifier(name) });
  }

  union_pattern(ts: TS): FT.Writer {
    const patterns: FT.Writer[] = [];
    const kids = this.kids(ts).filter((k) => k.type !== "|");
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i]!;
      if (k.type === "-") { // tree-sitter lists `-1` as two alternatives' worth of children
        patterns.push(term("matchvalue", { value: this.signed(kids.slice(i, i + 2)) }));
        i++;
      } else {
        patterns.push(this.pattern(k));
      }
    }
    return term("matchor", { patterns });
  }

  list_pattern(ts: TS): FT.Writer {
    return term("matchsequence", { delimiters: "[]", patterns: this.named(ts).map((k) => this.pattern(k)) });
  }

  tuple_pattern(ts: TS): FT.Writer {
    const patterns = this.named(ts).map((k) => this.pattern(k));
    if (patterns.length === 1 && !this.has(ts, ",")) return patterns[0]!; // a group: `(pattern)`
    return term("matchsequence", { delimiters: "()", patterns });
  }

  splat_pattern(ts: TS): FT.Writer {
    const names = this.named(ts);
    return term("matchstar", { name: names.length > 0 ? this.identifier(names[0]!) : null });
  }

  dotted_pattern(ts: TS): FT.Writer {
    const names = this.named(ts);
    if (names.length === 1) return term("matchas", { name: this.identifier(names[0]!) });
    return term("matchvalue", { value: this.dotted_expression(ts) });
  }

  dotted_expression(ts: TS): P.Writer {
    const names = this.named(ts);
    let value = this.name(names[0]!);
    for (const name of names.slice(1)) value = P.attribute(value, this.identifier(name));
    return value;
  }

  dict_pattern(ts: TS): FT.Writer {
    const keys: P.Writer[] = [];
    const patterns: FT.Writer[] = [];
    let rest: string | null = null;
    const kids = this.kids(ts);
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i]!;
      if (k.type === "splat_pattern") {
        rest = this.identifier(this.named(k)[0]!);
      } else if (this.fieldOf(ts, k) === "key") {
        const key = [k];
        if (k.type === "-") key.push(kids[++i]!);
        keys.push(k.type === "-" ? this.signed(key) : this.pattern_value(k));
      } else if (k.type === "case_pattern") {
        patterns.push(this.pattern(k));
      }
    }
    return term("matchmapping", { keys, patterns, rest });
  }

  /** A literal or dotted name in a pattern, as an expression. */
  pattern_value(ts: TS): P.Writer {
    if (ts.type === "dotted_name") return this.dotted_expression(ts);
    if (ts.type === "complex_pattern") return this.complex(ts);
    return this.expression(ts);
  }

  complex(ts: TS): P.Writer {
    let kids = this.kids(ts);
    let left: P.Writer;
    if (kids[0]!.type === "-") {
      left = P.unaryop("-", this.expression(kids[1]!));
      kids = kids.slice(2);
    } else {
      left = this.expression(kids[0]!);
      kids = kids.slice(1);
    }
    return P.binop(kids[0]!.type, left, this.expression(kids[1]!));
  }

  complex_pattern(ts: TS): FT.Writer {
    return term("matchvalue", { value: this.complex(ts) });
  }

  class_pattern(ts: TS): FT.Writer {
    const names = this.named(ts);
    const patterns: FT.Writer[] = [];
    const kwd_attrs: string[] = [];
    const kwd_patterns: FT.Writer[] = [];
    for (const k of names.slice(1)) {
      const inner = this.kids(k)[0]!;
      if (inner.type === "as_pattern" && this.kids(this.named(inner)[0]!)[0]!.type === "keyword_pattern") {
        // `name=pattern as alias`, which tree-sitter-python reads as `(name=pattern) as alias`
        const keyword = this.kids(this.named(inner)[0]!)[0]!;
        const alias = this.named(inner).at(-1)!;
        const [name, ...value] = this.kids(keyword) as [TS, ...TS[]];
        kwd_attrs.push(this.identifier(name));
        kwd_patterns.push(term("matchas", { pattern: this.keyword_value(value.slice(1)), name: this.identifier(alias) }));
      } else if (inner.type === "keyword_pattern") {
        const [name, ...value] = this.kids(inner) as [TS, ...TS[]];
        kwd_attrs.push(this.identifier(name));
        kwd_patterns.push(this.keyword_value(value.slice(1)));
      } else {
        patterns.push(this.pattern(k));
      }
    }
    return term("matchclass", { cls: this.dotted_expression(names[0]!), patterns, kwd_attrs, kwd_patterns });
  }

  /** The pattern of a keyword pattern, which tree-sitter does not wrap in a `case_pattern`. */
  keyword_value(kids: TS[]): FT.Writer {
    if (kids[0]!.type === "-") return term("matchvalue", { value: this.signed(kids) });
    return this.pattern(kids[0]!);
  }
}

/** Each method, as `Converter`'s, by the node type it converts. */
const methods = (table: Record<string, (this: Converter, ts: TS) => any>): Map<string, Method> =>
  new Map(Object.entries(table).map(([type, method]) => [type, (self: Converter, ts: TS) => method.call(self, ts)]));

/** A statement that holds nothing but its kind. */
const simple = (kind: string) => function (this: Converter, ts: TS): Statement {
  return this.new_(ts, kind);
};

const C = Converter.prototype;

const STATEMENTS: Map<string, Method> = methods({
  expression_statement: C.expression_statement, return_statement: C.return_statement,
  delete_statement: C.delete_statement, raise_statement: C.raise_statement,
  assert_statement: C.assert_statement, pass_statement: simple("Pass"),
  break_statement: simple("Break"), continue_statement: simple("Continue"),
  global_statement: C.global_statement, nonlocal_statement: C.nonlocal_statement,
  import_statement: C.import_statement, import_from_statement: C.import_from_statement,
  future_import_statement: C.future_import_statement, type_alias_statement: C.type_alias_statement,
  print_statement: C.print_statement,
  if_statement: C.if_statement, while_statement: C.while_statement, for_statement: C.for_statement,
  try_statement: C.try_statement, with_statement: C.with_statement, match_statement: C.match_statement,
  function_definition: C.function_definition, class_definition: C.class_definition,
  decorated_definition: C.decorated_definition,
});

const EXPRESSIONS: Map<string, Method> = methods({
  identifier: C.identifier_expression, integer: C.constant, float: C.constant, true: C.constant,
  false: C.constant, none: C.constant, ellipsis: C.constant, string: C.string,
  concatenated_string: C.concatenated_string, parenthesized_expression: C.parenthesized_expression,
  tuple: C.tuple, expression_list: C.tuple, pattern_list: C.tuple, list: C.list_,
  set: C.set_, dictionary: C.dictionary, list_comprehension: C.list_comprehension,
  set_comprehension: C.set_comprehension, dictionary_comprehension: C.dictionary_comprehension,
  generator_expression: C.generator_expression, yield: C.yield_, attribute: C.attribute,
  subscript: C.subscript, slice: C.slice_, call: C.call, list_splat: C.splat, list_splat_pattern: C.splat,
  await: C.await_, unary_operator: C.unary_operator,
  not_operator: C.not_operator, binary_operator: C.binary_operator, boolean_operator: C.boolean_operator,
  comparison_operator: C.comparison_operator, conditional_expression: C.conditional_expression,
  named_expression: C.named_expression, lambda: C.lambda_,
});

const PATTERNS: Map<string, Method> = methods({
  as_pattern: C.as_pattern, union_pattern: C.union_pattern, list_pattern: C.list_pattern,
  tuple_pattern: C.tuple_pattern, splat_pattern: C.splat_pattern, dotted_name: C.dotted_pattern,
  dict_pattern: C.dict_pattern, class_pattern: C.class_pattern, complex_pattern: C.complex_pattern,
});

// --- The transaction ---

/** The writer of a statement as a branch of the union that holds it, tagged by its kind in lower case: its properties,
 * its line, and its children, each list by the property that holds it, in index order. */
function value(statement: Statement): (union: any) => any {
  const { properties, line } = statement;
  const tag = statement.kind.toLowerCase();
  const blocks = new Map<string, ((union: any) => any)[]>();
  for (const [property, , child] of statement.children) {
    if (!blocks.has(property)) blocks.set(property, []);
    blocks.get(property)!.push(value(child));
  }
  const write = (r: any): any => {
    for (const [name, held] of Object.entries(properties)) r[name](spec(held));
    r.line(BigInt(line));
    for (const [name, children] of blocks) r[name](children);
    return r;
  };
  return (union: any) => union[tag](write);
}

/** Where the first lone surrogate in `text` is, as a character offset, or null where there is none. */
function surrogate(text: string): number | null {
  const found = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.exec(text);
  return found === null ? null : [...text.slice(0, found.index)].length;
}

/** The callback of the transaction that writes `text`, Python 3 source, as the module at `path` in the workspace:
 * given to `store.transaction`, or, with `store`, to `store.Mutations.OfTransaction`. Throws `ParseError` only for text
 * that is no text, a lone surrogate (which no encoding writes), now, before any transaction: invalid syntax is kept
 * (`Programs.Python3.Error`, the dialects' `error` and `missing`). */
export function parse(text: string, path: string, store: any = null): (txn: any) => any {
  const at = surrogate(text);
  if (at !== null) { // a lone surrogate
    const characters = [...text];
    const before = characters.slice(0, at);
    const line = before.filter((ch) => ch === "\n").length + 1;
    throw new ParseError("not text: a lone surrogate", line, at - (before.lastIndexOf("\n") + 1) + 1);
  }
  let source = new Source(text);
  let tree = PARSER.parse(source.cleaned)!;
  let prepared = new Prepared();
  if (tree.rootNode.hasError) {
    const [cleaned, found] = prepare(text, tree.rootNode, source);
    prepared = found;
    source = new Source(text, cleaned);
    tree = PARSER.parse(source.cleaned)!;
  }
  const body = new Converter(source, prepared).module(tree.rootNode).map(value);

  return (txn: any): any => {
    const symbols = {
      ws: store !== null ? store.registered("Programs.Framework.Workspace") : txn.Programs.Framework.Workspace,
      module: store !== null ? store.registered(`${LANGUAGE}.Module`) : txn.Programs.Python3.Module };
    return txn.uid(path).mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
      .symbols(symbols)
      .spec([
        (_: any) => _.ws.files({ [path]: (e: any) => e.file(_.module) }),
        (_: any) => _.module.body(body),
      ])]))]);
  };
}
