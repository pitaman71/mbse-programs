/**
 * Parse: TypeScript 5 source text as the transaction that writes its program, delegating to tree-sitter-typescript.
 *
 * `parse(text, path)` reads `text` at once, keeping what does not parse as invalid syntax, and gives the transaction's
 * callback, which a caller executes, `store.transaction(parse(text, path))`, or builds to write it,
 * `Plain.ToPlain(store).Transaction(store.Mutations.OfTransaction(parse(text, path, store)))`. Executed in a store holding
 * the installs (`TypeScript5.INSTALLS`: mbse-expressions' `Framework`, ISO/IEC 11404, IEEE 754, `TypeScript5`,
 * `TypeScript Types`, `TypeScript Patterns`, `TypeScript RegExp`, then `Programs.Framework.Model` and
 * `Programs.TypeScript5`), it is one upsert, `uid(path)`, whose symbols bind the workspace (`ws`, its singleton
 * `Programs.Framework.TheWorkspace`) and the program (`program`); its spec puts the program in the workspace's `files` by
 * `path` and writes its tree, the program's `body` (and its `hashbang`, where it has one), as one value: each statement a
 * branch of `Programs.TypeScript5.Statement`, holding its properties, its line and the statements of its blocks, its
 * clauses and its class members, nested (stage 3's design, "the whole tree as values"). Its frame binds the program, and
 * assigns it its tree.
 *
 * As the port decided ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#stage-3-the-whole-tree-as-values)),
 * the whole tree is values: statements are `Programs.TypeScript5`'s kinds (`Statements`), value objects nested in the
 * program's `body`; expressions are mbse-expressions' `TypeScript5` terms, types `TypeScript Types` terms and binding
 * patterns `TypeScript Patterns` terms, nested values too, written through the builders (mbse-expressions' TypeScript
 * family has no writers) with their concrete syntax as far as the dialects keep it: parentheses written in the source
 * (`parenthesizedexpression`), a literal's spelling (`text`, `quote`, `base`, `separators`), `null` and a regular
 * expression as `constant`s with theirs, and a template's raw text. Where a term holds statements, its property holds
 * them, as the user decided ("the crossover should be modeled as a property of T_A"): a function expression's, an
 * arrow's with a block and an object literal's or class's method's `block`, and a class expression's `classBody`.
 * tree-sitter-typescript builds a concrete syntax tree; `Converter` rewrites it one node type at a time.
 *
 * Reused from mbse-programs 0.3 (`TypeScript/_Parser.ts`), as it was: the source and its offsets (`Source`), tree-sitter's
 * UTF-16 offsets counted in characters (code points), so that every implementation reports the same line; the pre-pass (`prepare`)
 * and the converter's corrections, extended to each place listed below; and comments' attachment, with those
 * tree-sitter-typescript puts after a closing brace.
 *
 * **Where tree-sitter-typescript 0.23.2 departs from TypeScript 5.** As the user decided, "Parser discrepancies from the
 * language spec should be clearly enumerated and have preprocessing passes as has been done elsewhere": each place where
 * tree-sitter-typescript 0.23.2, its latest release, reads TypeScript 5 (and the JavaScript it holds, to ES2025) otherwise
 * than TypeScript does is listed here, with the TypeScript version that brought the construct where it is recent, and how
 * `parse` handles it, as Python3's `Parse` handles tree-sitter-python's. Where tree-sitter cannot parse a construct, the
 * pre-pass (`prepare`) rewrites the text so that it can, keeping every other character where it was, records what it
 * rewrote (`Prepared`), and the converter puts the construct back as the model holds it. Where tree-sitter parses it
 * wrongly, the converter corrects it, or, where the tree it reads has lost what the converter needs, the pre-pass rewrites
 * it too. The pre-pass rewrites what tree-sitter cannot parse only where it found an error, and what it misreads in every
 * text, which is parsed again where it rewrote any. Where tree-sitter reads what TypeScript rejects, the converter keeps
 * it invalid syntax.
 *
 * What tree-sitter-typescript cannot parse, which the pre-pass rewrites:
 *
 * 1. **`accessor` after another modifier** (TypeScript 4.9), `static accessor x`, `override accessor x`, `abstract
 *    accessor x`: blanked, the converter making the member an `AccessorProperty` (`TSAbstractAccessorProperty`) again.
 * 2. **Variance annotations** (4.7), `<in T>`, `<out T>`, `<in out T>`, `<const in T>`: blanked, the converter setting
 *    the type parameter's `isIn` and `isOut`.
 * 3. **`import defer`** (5.9), `import defer * as m from "m"`: `defer` blanked, the converter setting the import's
 *    `phase`.
 * 4. **`import.defer(...)`** (5.9): `.defer` blanked, the converter setting the `importexpression`'s `phase`.
 * 5. **`export type *`** (5.0), `export type * from "m"`, `export type * as ns from "m"`: `type` blanked, the converter
 *    setting the export's `exportKind`.
 * 6. **Attributes on `export ... from`** (5.3), `export { a } from "m" with { type: "json" }`, `export * from "m" with
 *    { ... }`, which tree-sitter reads on an import alone: blanked, the converter reading them back as an import's,
 *    `import "m" with { ... }`, into the export's `attributes`. The deprecated `assert { ... }` is read so too, as on an
 *    import: the model holds attributes without their keyword, as typescript-estree does, so they print `with`.
 * 7. **`using` declarations** (5.2) in `for (using x of y)` and `for (await using x of y)`, with a type,
 *    `using x: T = f()`, and exported, `export using x = f()` (which TypeScript's checker rejects, as its parser does
 *    not): `using` rewritten `const`, as long, and `await` blanked, the converter setting the declaration's
 *    `declarationKind`, `using` or `await using`, again.
 * 8. **A class's static index signature** (4.3), `static [k: string]: T`: `static` blanked, the converter setting the
 *    signature's `static`.
 * 9. **A decorator's parenthesized expression** (5.0), `@(a[0])`, `@(a + b)`, where tree-sitter takes a name's, a
 *    member's or a call's alone: made a name in its parentheses, `@(______)`, the converter reading it back from the text.
 * 10. **`import("m")` as a type with type arguments**, `import("m").A<B>`: made a name as long, the converter reading the
 *     call back from the text.
 * 11. **Type arguments before an optional call** (4.7), `f<T>?.()`: blanked, the converter reading them back as a type's
 *     (`_<T>`) and calling the instantiation expression they make, `f<T>`, as TypeScript reads it.
 * 12. **Names it reads as keywords**: a name or a member `accessor`, `abstract` (`abstract.x`, `abstract = 1`,
 *     `class C { abstract: number }`) or `using` (`using + 1`); `satisfies` and `as` declared (`let satisfies`); `type`
 *     and `as` among an import's or an export's specifiers (`export { type }`, `export { type as x }`,
 *     `import { type as }`, `import { type as as x }`); a parameter `undefined` (`undefined => 1`); a keyword type naming
 *     a namespace (`any.T`, `string.T`): the name's first character made `_`, the converter spelling it as written.
 * 13. **A mapped type without a type**, `{ [K in T] }`, `{ readonly [K in T]? }`: made a name as long, the converter
 *     reading it back with a type, `{ [K in T]: _ }`, and leaving that out.
 * 14. **`keyof readonly T[]`**: `readonly` blanked, the converter making `keyof`'s operand `readonly` again.
 * 15. **An anonymous default function's signature**, `export default function (a: T): U;`, which it reads only named:
 *     `default function` rewritten `function _`, as long, the converter making it a default without its name.
 * 16. **An escape of no character in a tagged template** (ES2018), ``tag`\unicode` ``, which a tagged template may
 *     hold: its `\` made `_`, the converter reading the template's raw text as written.
 *
 * What tree-sitter-typescript misreads, which the pre-pass rewrites:
 *
 * 17. **A tagged template's type arguments** (2.9), ``f<T>`x` ``, which it reads as comparisons, ``f < T > `x` ``:
 *     blanked, the converter reading them back as a type's into the `taggedtemplateexpression`'s `typeArguments`.
 * 18. **`using`, `abstract` and `accessor` a line ends**, `using\nx = 1` (`using; x = 1;`), `abstract\nclass C {}`, a
 *     class member `accessor` or `abstract` on a line of its own, which it reads as the declaration or the modifier they
 *     are only on the line of what they declare or modify; and **`using [a] = b`**, which it reads as a `using`
 *     declaration, where JavaScript assigns `using[a]`: the name's first character made `_`, as in 12. `abstract` before
 *     `new` stays one: `abstract\nnew () => T` is a type.
 * 19. **Line terminators it reads as none**: a `\r` alone, U+2028 and U+2029, which end a line, a `//` comment and a
 *     hashbang (ES2023): rewritten `\n` where they stand between tokens or end a hashbang, which tree-sitter reads to
 *     the next `\n`; within strings, templates and regular expressions they stay. A hashbang ended by `\r\n` is read
 *     without its `\r`, a converter's correction.
 * 20. **A block comment that is the only line end between two tokens**, `return /*\n*\/ x` (`return; x;`), `a /*\n*\/ b`,
 *     which it reads as no line end: blanked but for its line ends, the converter listing it as a comment again where
 *     statements and members are listed.
 *
 * What tree-sitter-typescript misreads, which the converter corrects:
 *
 * 21. **The grouping of `as` and `satisfies`** (4.9), which bind as the relational operators do: tree-sitter groups
 *     `a ?? b as T` as `(a ?? b) as T` and `a || b as T && c` as `((a || b) as T) && c`; the converter moves `as` onto
 *     the last operand that binds tighter, and an operator that binds tighter than its left operand's onto that.
 * 22. **The non-null assertion `!`**, `a ?? b!`, which it groups as `(a ?? b)!`: regrouped `a ?? (b!)`.
 * 23. **`readonly` types**, `readonly A[] | B`, which it groups as `readonly (A[] | B)`: regrouped `(readonly A[]) | B`.
 * 24. **`x as A.B.C`**, which it reads as `(x as A.B).C`: the names are the type's.
 * 25. **`using` declarations** (5.2) with several declarators, `using a = f(), b = g()`, and in a `for`'s initializer,
 *     `for (using a = f(); ; )`, which it reads as assignments holding a `using` token: `using` (`await using`)
 *     declarations. Such an assignment anywhere else is invalid syntax.
 * 26. **`static`, `get` and `set` on a line of their own** before a class member, which it reads as members of those
 *     names: they modify the member that follows, as no line ends them (`static\nx = 1` is `static x = 1`).
 * 27. **`namespace A {}`**, which it reads as an expression statement: a `TSModuleDeclaration`.
 * 28. **`global { ... }`**, which it reads as an error and a block: a `TSModuleDeclaration`, its `moduleKind`
 *     `global`.
 * 29. **`declare module "m";`**, whose `;` it reads as an empty statement of its own: none.
 * 30. **`bigint` as a type**, which it reads as a type's name: `TSBigIntKeyword`.
 * 31. **`<const>x`**, whose `const` it reads as a token and no type: the type `const`, as `x as const`'s.
 * 32. **`new a!.b()`**, which it reads as `(new a)!.b()`: a `new` of `a!.b`, the call's arguments its own.
 * 33. **`new new a()()`**, which it reads as `new ((new a())())`: `new (new a())()`.
 *
 * What tree-sitter-typescript reads but TypeScript rejects, which the converter keeps invalid syntax (an `Error` or an
 * `error` term, below):
 *
 * 34. **What its recovery leaves where an enum member stands**, `enum E { A = , B }`, an `ERROR` it would read as a
 *     member named `=`.
 * 35. **An optional chain as a tag or a constructor**, ``a?.b`x` ``, `new a?.b()`.
 * 36. **A line end before an arrow's `=>`, or after its `async`**.
 * 37. **A `using` declaration of a pattern**, `using { a } = f()`: it binds names alone.
 * 38. **`export default` of what has no default**, `export default enum E {}`, `export default const x = 1`.
 * 39. **A hole among a call's arguments**, `f(a,,b)`; **Flow's types**, `(a: T)` and `?T`; **an optional chain as an
 *     assignment's target**, `a?.b = 1`.
 * 40. **Literals TypeScript rejects**: a legacy octal number or one with a leading zero (`010`, `08`, `0_1`), and a
 *     legacy octal escape, `\8` or `\9` in a string or a template no tag holds (`"\01"`, `` `\1` ``).
 *
 * What stays as tree-sitter-typescript reads it:
 *
 * 41. **`await`, `yield` and `interface` as names** (`function f(yield) {}`, `x = yield + 1`, `x = await;`,
 *     `interface\nx`): tree-sitter cannot parse some and reads others as `await` or `yield` expressions. TypeScript's
 *     parser reads `yield` as a name outside a generator, and `await` as one outside an async function but at a module's
 *     top level; which a text is depends on the function that holds it and on whether the file is a module, which
 *     TypeScript decides by its imports and exports and by its `moduleDetection` option, outside the text. The pre-pass
 *     reads tokens, not functions, nor the option: kept as tree-sitter reads them, invalid syntax or those expressions.
 * 42. **`get` or `set` on a line of its own before a field**, `get\nx = 1`, which TypeScript rejects (an accessor takes
 *     parameters): kept as tree-sitter reads it, two fields.
 * 43. **A regular expression TypeScript rejects** (TypeScript 5.5 checks a regular expression's syntax), which it reads
 *     as any other: a flag ECMAScript has not or one twice, or `u` and `v` together (`/a/zz`, `/a/gg`, `/a/uv`), a
 *     pattern its flags' grammar rejects (`/(/`, `/a{/u`), a line terminator within it, which ends a literal (a `\r`
 *     alone, U+2028, which 19 leaves there), and `/*a/`, which JavaScript reads as a comment no `*\/` ends: a `constant`
 *     with its `pattern`, `flags` and `text`, without its `regexp`, which the dialect holds only where they parse.
 *
 * Decided here *(agent, for review)*:
 *
 * - **The grammar by the path.** A path ending `.tsx` is read with tree-sitter-typescript's `tsx` grammar, any other with
 *   its `typescript` grammar, as TypeScript itself decides by the file's extension: JSX is read only in a `.tsx` file,
 *   and `<T>x` is a type assertion only in another.
 * - **Schemas, resolved through the transaction or the store**, as Python3's `Parse`: `parse(text, path, store)` for a
 *   bare builder.
 * - **What is absent is absent.** A property tree-sitter's tree gives no value, an empty list, or a flag that is false
 *   is not written; a kind's word (`importKind`, `exportKind`, `declarationKind`, `methodKind`, `propertyKind`) is
 *   always written, as typescript-estree has it.
 * - **A literal's value** is what JavaScript reads its spelling as: a string's, its escapes decoded, a number's (a float),
 *   a bigint's (an int), a boolean's. `base` is written for a number spelled as an integer and for a bigint, 10 where it
 *   has no prefix; `separators` where its digits are grouped by `_`. A JSX attribute's string is its text between its
 *   quotes, which JSX does not unescape. `null` and a regular expression are `constant`s: its `singleton`, or its
 *   `pattern` and `flags` as written, with its `text`, and a regular expression's `regexp`, the `TypeScript RegExp`
 *   term its pattern and flags encode, as `RegExp` reads them (ECMA-262's pattern grammar, in the `u` and `v` modes and
 *   Annex B's without them, as regexpp reads it), absent where they do not parse, as the dialect has it (43).
 * - **Positions**: each statement's, clause's, class member's (but an index signature's, which `TypeScript Types` gives
 *   none), enum member's and error's line is written as its `line`; an expression has none. A statement's line is where
 *   its node starts: a decorated class's, its first decorator's.
 *
 * Invalid syntax is kept, never raised, as the user decided for every language (a statement-level
 * `Programs.Framework.Error`, "(a)"; "always keep, never raise", "(a)"), as far as tree-sitter-typescript's recovery
 * allows; what the pre-pass rewrites is no longer invalid, and what remains after it is:
 *
 * - **Where a statement, a switch's case, a class member or an enum member stands**, an `Error`
 *   (`Programs.TypeScript5.Error`), with its line: tree-sitter skipped it (`ERROR`), or it holds invalid syntax no term
 *   holds (a `MISSING` token, as in `if (a {}`), or it is a construct the converter cannot hold (a mapped type as a class
 *   member). Its `text` is as written, before the pre-pass; its `body`, the statements tree-sitter read within it, each
 *   block's statements among them, flattened *(agent, as Python3's)*. A statement whose `catch` clause or interface
 *   member is invalid is an `Error` as a whole *(agent)*.
 * - **Within an expression, a type or a pattern**, its dialect's `error` term, the innermost that holds an `ERROR` or a
 *   construct its dialect cannot hold (a type annotation in parentheses, Flow's `?T`, an optional chain as an assignment's
 *   target, a hole among a call's arguments, an escape of no character): its `text` as written, its `terms` each
 *   `TypeScript5` expression tree-sitter read within it.
 * - **`MISSING`**: where an expression or a type stands, its dialect's `missing` term, its `kind` the node type
 *   tree-sitter expected; a token makes what holds it invalid as above.
 * - **`ParseError`** is raised only for text that is no text, a lone surrogate, which no encoding writes.
 */

import { Schemas } from "@mbse/schemas/Framework";
import type { Node as TS, Parser } from "web-tree-sitter";

import { ParseError } from "../Framework/Errors.js";
import { WORKSPACE } from "../Framework/Model.js";
import { parser } from "../Framework/_TreeSitter.js";
import * as RegExp from "./RegExp.js";

export { ParseError, WORKSPACE };

const PARSERS = new Map<boolean, Parser>([
  [false, await parser("tree-sitter-typescript/tree-sitter-typescript.wasm")],
  [true, await parser("tree-sitter-typescript/tree-sitter-tsx.wasm")]]);

const EXTRAS = new Set(["comment", "html_comment"]);
const KEYWORD_TYPES = new Map(Object.entries({
  any: "tsanykeyword", unknown: "tsunknownkeyword", number: "tsnumberkeyword", bigint: "tsbigintkeyword",
  boolean: "tsbooleankeyword", string: "tsstringkeyword", symbol: "tssymbolkeyword",
  object: "tsobjectkeyword", never: "tsneverkeyword", void: "tsvoidkeyword",
  undefined: "tsundefinedkeyword", null: "tsnullkeyword", intrinsic: "tsintrinsickeyword",
}));
/** Operators that bind less than `as` and `satisfies`, which bind as the relational operators do. */
const LOOSER_THAN_AS = new Set(["==", "!=", "===", "!==", "&", "^", "|", "&&", "||", "??"]);
/** How tightly each binary operator binds. */
const BINDS = new Map(Object.entries({
  "??": 1, "||": 1, "&&": 2, "|": 3, "^": 4, "&": 5, "==": 6, "!=": 6, "===": 6, "!==": 6, "<": 7, "<=": 7,
  ">": 7, ">=": 7, in: 7, instanceof: 7, "<<": 8, ">>": 8, ">>>": 8, "+": 9, "-": 9, "*": 10, "/": 10,
  "%": 10, "**": 11 }));
/** The declarations `export default` takes. */
const DEFAULTS = ["function_declaration", "generator_function_declaration", "function_signature", "class_declaration",
  "abstract_class_declaration", "interface_declaration"];
/** The members a class's `static` may modify. */
const MEMBERS = ["public_field_definition", "method_definition", "method_signature", "abstract_method_signature",
  "index_signature"];
/** The terms `TypeScript Patterns` lists, which an assignment's target may be. */
const PATTERNS = new Set(["arraypattern", "objectpattern", "assignmentpattern", "restelement", "identifier",
  "memberexpression", "parenthesizedexpression", "tsasexpression", "tssatisfiesexpression", "tstypeassertion",
  "tsnonnullexpression", "error", "missing"]);
const LANGUAGE = "Programs.TypeScript5";
const TERM = "Expressions.Framework.Term"; // the framework's union of dialects, which an `error` term's `terms` hold

/** A construct the converter cannot hold, which it keeps as invalid syntax: an `Error` or an `error` term. */
class Invalid extends Error {
  /** Where tree-sitter found nothing invalid, only an `Invalid` is kept, as Python's `except _Invalid` keeps it: what a
   * converter throws is read as one, and anything else, a fault of the converter's, has no `kept` and throws
   * (`TypeError`) rather than be kept *(TypeScript's catch takes no type)*. */
  kept(): void {}
}

/** `list[i]`, as Python indexes a list: from its end where `i` is negative, and throwing a `RangeError` (Python's
 * `IndexError`) where it has no such item. */
const item = <T>(list: readonly T[], i: number): T => list.with(i, list.at(i)!).at(i)!;

/** `list`, which Python unpacks into `n` names: of another length, it is undefined, which throws a `TypeError` when
 * unpacked (Python's `ValueError`). */
const unpack = <T>(list: readonly T[], n: number): readonly T[] => new Map([[n, list]]).get(list.length)!;

/** Whether `value`, a field's, is None: null, or never set. */
const none = (value: unknown): boolean => value === null || value === undefined;

// --- Source text ---

/** The text being parsed, as given and as tree-sitter parses it (`data`, the cleaned text, a JavaScript string's UTF-16
 * units), with conversions from tree-sitter's UTF-16 offsets to character offsets, and from character offsets to lines.
 * The cleaned text has the same characters as the text, but for those the pre-pass rewrote. */
class Source {
  readonly data: string;
  private readonly chars: number[] | null = null; // a unit of `data` -> its character
  private readonly units: number[] | null = null; // a character of `text` -> its first unit
  private readonly ends: number[] = []; // the character offset of each `\n` in `text`

  constructor(readonly text: string, cleaned: string | null = null) {
    this.data = cleaned ?? text;
    const characters = [...text];
    if (this.data.length !== characters.length) { // a character beyond the Basic Multilingual Plane takes two units
      this.chars = [];
      let at = 0;
      for (const ch of this.data) {
        for (let u = 0; u < ch.length; u++) this.chars.push(at);
        at++;
      }
      this.chars.push(characters.length);
    }
    if (text.length !== characters.length) {
      this.units = [];
      let unit = 0;
      for (const ch of characters) {
        this.units.push(unit);
        unit += ch.length;
      }
      this.units.push(unit);
    }
    characters.forEach((ch, i) => {
      if (ch === "\n") this.ends.push(i);
    });
  }

  offset(unit: number): number {
    return this.chars === null ? unit : this.chars[unit]!;
  }

  line(offset: number): number {
    let low = 0;
    let high = this.ends.length;
    while (low < high) { // the `\n`s before `offset`
      const middle = (low + high) >> 1;
      if (this.ends[middle]! < offset) low = middle + 1;
      else high = middle;
    }
    return low + 1;
  }

  /** The unit of `text` where the character at `offset` starts. */
  unit(offset: number): number {
    return this.units === null ? offset : this.units[Math.min(Math.max(offset, 0), this.units.length - 1)]!;
  }

  /** The text between two character offsets, as Python slices a string. */
  slice(start: number, end: number): string {
    return this.text.slice(this.unit(start), this.unit(end));
  }
}

// --- The pre-pass: what tree-sitter-typescript cannot parse, or misreads ---

/** What the pre-pass rewrote, by character offset: `accessor`s (by the offset of what follows), `in` and `out`
 * annotations (by the type parameter's name), `import defer` and `export type *` (by the statement), `import.defer`
 * (by the call), names tree-sitter-typescript reads as keywords, `using` declarations it cannot parse, `import(...)`
 * in types, the attributes of an `export ... from`, a class's static index signatures, the type arguments of a
 * tagged template and of an optional call, decorators' parenthesized expressions, comments that end lines,
 * `keyof readonly`, anonymous default functions' signatures, and mapped types without a type. */
class Prepared {
  readonly accessors = new Set<number>();
  readonly variance = new Map<number, Set<string>>();
  readonly deferred = new Set<number>(); // `import defer ...` by the statement, `import.defer(...)` by the call
  readonly type_exports = new Set<number>();
  readonly imports = new Map<number, number>(); // a placeholder's offset -> the offset of its `(`
  readonly names = new Map<number, string>(); // names tree-sitter-typescript reads as keywords, by offset
  readonly usings = new Map<number, string>(); // `using` or `await using` rewritten `const`, by the offset of `const`
  readonly attributes = new Map<number, [number, number]>(); // by the `export`: where its source starts, its `}` ends
  readonly statics = new Set<number>(); // a static index signature, by where it starts once `static` is gone
  readonly arguments = new Map<number, [number, string]>(); // type arguments by the template or `?.` after them:
  // their offset and text
  readonly decorators = new Set<number>(); // a decorator's parenthesized expression, by the offset of its `(`
  readonly readonly = new Set<number>(); // `keyof readonly T`, by the offset of `T`
  readonly anonymous = new Set<number>(); // an anonymous default function's `_`, by its offset
  readonly defaults = new Set<number>(); // its `export`, whose `default` the pre-pass rewrote
  readonly mapped = new Map<number, number>(); // a mapped type without a type, by its `{`: where its modifiers end
  readonly comments = new Map<number, number>(); // a comment, the only line end between two tokens, by where it
  // starts: where it ends
}

type Token = [number, number, string];

/** The tokens of a tree, as character spans and their text: each leaf, but each string whole, without comments. */
function tokens(source: Source, root: TS): Token[] {
  const out: Token[] = [];
  const stack = [root];
  while (stack.length > 0) {
    const ts = stack.pop()!;
    if (EXTRAS.has(ts.type) || ts.isMissing) continue; // what error recovery put in is not in the text
    if (ts.childCount === 0 || ["string", "template_string", "regex"].includes(ts.type)) {
      const start = source.offset(ts.startIndex);
      const end = source.offset(ts.endIndex);
      out.push([start, end, source.slice(start, end)]);
      continue;
    }
    stack.push(...ts.children.reverse());
  }
  return out;
}

/** Whether `text`, between two tokens, ends a line: it holds a line terminator, in a comment or not. */
function ends_line(text: string): boolean {
  return /[\n\r\u2028\u2029]/.test(text);
}

/** Whether a token starts as a name does: with a letter, `_` or `$`. */
function starts_name(word: string): boolean {
  return /^[\p{L}_$]/u.test(word);
}

/** The index of the bracket that closes the one at `found[i]`, or of the last token if none does. */
function closing(found: Token[], i: number): number {
  let depth = 0;
  for (let j = i; j < found.length; j++) {
    const word = found[j]![2];
    if (["(", "[", "{", "${"].includes(word)) {
      depth += 1;
    } else if ([")", "]", "}"].includes(word)) {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return found.length - 1;
}

/** The line terminators tree-sitter-typescript reads as none, but in a `//` comment, which they end. */
const TERMINATORS = /\r(?!\n)|[\u2028\u2029]/g;
/** A block comment. */
const BLOCK = /\/\*[\s\S]*?\*\//g;
/** Where a statement may start, by the token before it. */
const STARTS = ["", ";", "{", "}", ":"];
/** Tokens no type arguments hold, which end the search for those of a tagged template or an optional call. */
const UNTYPED = [";", "=", "==", "===", "!=", "!==", "&&", "||", "??"];
/** The tokens of an import's or an export's braces, before them the keyword. */
const SPECIFYING = [",", "{", "}", "*", "as", "type"];

/** Where the mapped type that `found[i]`, a `{`, opens ends, by the index of its `}` and the offset where its
 * modifiers end, if it has no type, `{ [K in T]? }`; else null. */
function valueless(found: Token[], i: number): [number, number] | null {
  let j = i + 1;
  while (j < found.length && ["+", "-", "readonly"].includes(found[j]![2])) j += 1;
  if (j + 2 >= found.length || found[j]![2] !== "[" || found[j + 2]![2] !== "in") return null;
  j = closing(found, j);
  let cut = found[j]![1];
  while (j + 1 < found.length && ["+", "-", "?", "+?", "-?"].includes(found[j + 1]![2])) {
    j += 1;
    cut = found[j]![1];
  }
  j += j + 1 < found.length && found[j + 1]![2] === ";" ? 1 : 0;
  return j + 1 < found.length && found[j + 1]![2] === "}" ? [j + 1, cut] : null;
}

/** Whether `found[i]` starts a specifier within the braces of an import or an export. */
function specifier(found: Token[], i: number): boolean {
  if (i === 0 || !["{", ","].includes(found[i - 1]![2])) return false;
  let j = i - 1;
  while (j > 0 && found[j]![2] !== "{") j -= 1;
  let head = j > 0 ? found[j - 1]![2] : "";
  if (head === "type" && j > 1) {
    head = found[j - 2]![2];
  } else if (head === "," && j > 2) { // `import d, { ... }`
    head = found[j - 3]![2] === "import" ? "import" : "";
  }
  return ["import", "export"].includes(head);
}

/** Each match of the global `pattern` in `text`, from the character offset `start` to `end` (as Python's `finditer`
 * with `pos` and `endpos`), with the character offset where it starts. */
function* matches(pattern: globalThis.RegExp, source: Source, start: number, end: number):
  Generator<[number, RegExpExecArray]> {
  const within = source.slice(start, end);
  let at = 0;
  let unit = 0;
  for (const match of within.matchAll(pattern)) {
    at += [...within.slice(unit, match.index)].length;
    unit = match.index;
    yield [start + at, match];
  }
}

/** The text with the constructs tree-sitter-typescript cannot parse, or misreads, rewritten, and what was
 * rewritten. What it misreads is rewritten wherever it stands; what it cannot parse only where tree-sitter found an
 * error. */
function prepare(text: string, root: TS, source: Source): [string, Prepared] {
  const found = new Prepared();
  const written = [...text];
  const chars = [...written];
  const broken = root.hasError;
  const length = written.length;

  const blank = (start: number, end: number): void => {
    for (let p = start; p < end; p++) chars[p] = " ";
  };

  const rename = (start: number, word: string): void => {
    chars[start] = "_"; // a name, as long, whose spelling the converter puts back
    found.names.set(start, word);
  };

  const list = tokens(source, root);
  const starts = list.map((t) => t[0]);
  /** The index of the last token that starts at or before `offset`, as `bisect_right(starts, offset) - 1`. */
  const preceding = (offset: number): number => {
    let low = 0;
    let high = starts.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (offset < starts[middle]!) high = middle;
      else low = middle + 1;
    }
    return low - 1;
  };

  for (const [at] of matches(TERMINATORS, source, 0, length)) {
    const k = preceding(at);
    if (k < 0 || at >= list[k]![1] || list[k]![2].startsWith("#!")) {
      // between tokens, or ending a hashbang, a line terminator tree-sitter-typescript reads as none: a `\r`
      // alone, U+2028 or U+2029
      chars[at] = "\n";
    }
  }

  for (const [at, match] of matches(BLOCK, source, 0, length)) {
    const k = preceding(at);
    if (k < 0 || k + 1 === list.length || at < list[k]![1] || !ends_line(match[0])) continue;
    const rest = source.slice(list[k]![1], list[k + 1]![0]).replace(BLOCK, "");
    if (!ends_line(rest) && !rest.includes("//")) {
      // a comment that is the only line end between two tokens, which tree-sitter-typescript reads as none:
      // blanked but for its line ends, and listed again by the converter
      const end = at + [...match[0]].length;
      for (let p = at; p < end; p++) chars[p] = ends_line(written[p]!) ? "\n" : " ";
      found.comments.set(at, end);
    }
  }

  /** Whether a line ends between `list[i]` and the token after it. */
  const newline = (i: number): boolean => i + 1 < list.length && ends_line(source.slice(list[i]![1], list[i + 1]![0]));

  list.forEach(([start, end, word], i) => {
    const before = i > 0 ? list[i - 1]![2] : "";
    const after = i + 1 < list.length ? list[i + 1]![2] : "";
    if (before === "." || before === "?.") return; // a property's name, never a keyword
    // What tree-sitter-typescript misreads
    if (word === "using" && (after === "[" || newline(i))) {
      rename(start, word); // `using [a] = b` assigns `using[a]`; a line ends a name `using`
      return;
    }
    if ((word === "abstract" || word === "accessor") && newline(i) && after !== "new") {
      rename(start, word); // a line ends a name: `abstract` and `accessor` are modifiers on one line only
      return;
    }
    if ([">", ">>", ">>>"].includes(before) && (word.startsWith("`") || word === "?." && after === "(")) {
      let depth = 0; // the angle brackets', and the other brackets' within them
      let nesting = 0;
      let j = i - 1;
      while (j > 0) {
        const inner = list[j]![2];
        nesting += [")", "]", "}"].includes(inner) ? 1 : ["(", "[", "{"].includes(inner) ? -1 : 0;
        if (nesting === 0) depth += [">", ">>", ">>>"].includes(inner) ? inner.length : inner === "<" ? -1 : 0;
        if (nesting < 0 || depth === 0 || nesting === 0 && UNTYPED.includes(inner)) break;
        j -= 1;
      }
      const lead = item(list, j - 1)[2];
      if (depth === 0 && nesting === 0 && (starts_name(lead) || lead === ")" || lead === "]")) {
        // `f<T>`x``, a tag's type arguments, which tree-sitter-typescript reads as comparisons, and
        // `f<T>?.()`'s, which it cannot read, blanked
        found.arguments.set(start, [list[j]![0], source.slice(list[j]![0], list[i - 1]![1])]);
        blank(list[j]![0], list[i - 1]![1]);
      }
      return;
    }
    if (!broken) return;
    // What tree-sitter-typescript cannot parse
    if (word === "accessor" && !["", "(", ":", "=", ";", "?", "!", "<", ",", ")", "}"].includes(after)
      && !newline(i)) {
      blank(start, end);
      found.accessors.add(list[i + 1]![0]); // where the member starts once `accessor` is gone, or its name
    } else if (word === "accessor" && ["{", ";", "}"].includes(before)) {
      rename(start, word); // a member named `accessor`
    } else if ((word === "in" || word === "out") && ["<", ",", "in", "const"].includes(before) && starts_name(after)
      && after !== "in" && after !== "of") {
      const name = item(list.slice(i + 1).filter((t) => t[2] !== "in" && t[2] !== "out"), 0);
      blank(start, end);
      if (!found.variance.has(name[0])) found.variance.set(name[0], new Set());
      found.variance.get(name[0])!.add(word);
    } else if (word === "defer" && before === "import" && (after === "*" || after === "{")) {
      blank(start, end);
      found.deferred.add(list[i - 1]![0]);
    } else if (word === "import" && after === "." && i + 3 < list.length && list[i + 2]![2] === "defer"
      && list[i + 3]![2] === "(") {
      blank(list[i + 1]![0], list[i + 2]![1]); // `import.defer("m")` becomes `import      ("m")`
      found.deferred.add(start);
    } else if (word.startsWith("`") || word.startsWith("\\")) { // a template, or an escape where tree-sitter could
      // not read one
      const escapes: [number, RegExpExecArray | null][] = word.startsWith("`")
        ? [...matches(ESCAPE, source, start, end)] : [escape_at(source, start)];
      for (const [at, match] of escapes) {
        if (match !== null && "ux".includes(match[1]![0]!) && !escaped(match[1]!)) {
          chars[at] = "_"; // `\unicode`, an escape of no character a tagged template may hold, which
          // tree-sitter-typescript cannot read, made text: its raw text is read as written
        }
      }
    } else if (word === "readonly" && before === "keyof") {
      blank(start, end); // `keyof readonly T[]`
      found.readonly.add(list[i + 1]![0]);
    } else if (word === "function" && after === "(" && before === "default" && item(list, i - 2)[2] === "export") {
      // `export default function (a): T;`, which tree-sitter-typescript reads only named, becomes
      // `export function _       (a): T;`, as long, the converter making it a default without its name
      const head = list[i - 1]![0];
      const span = list[i + 1]![0] - head;
      chars.splice(head, span, ..."function _".padEnd(span));
      found.anonymous.add(head + "function ".length);
      found.defaults.add(list[i - 2]![0]);
    } else if (word === "{" && valueless(list, i) !== null) {
      const [close, cut] = valueless(list, i)!; // `{ [K in T] }`, a mapped type without a type, which
      for (let p = start; p < list[close]![1]; p++) chars[p] = "_"; // tree-sitter-typescript cannot read, becomes a
      found.mapped.set(start, cut); // name as long, `____________`
    } else if (word === "@" && after === "(") {
      const close = closing(list, i + 1); // `@(a[0])`, a decorator's expression tree-sitter-typescript reads only
      for (let p = list[i + 1]![1]; p < list[close]![0]; p++) chars[p] = "_"; // as a name's, a member's or a
      found.decorators.add(list[i + 1]![0]); // call's, becomes a name in its parentheses, `@(____)`
    } else if (word === "type" && before === "export" && after === "*") {
      blank(start, end);
      found.type_exports.add(list[i - 1]![0]);
    } else if ((word === "with" || word === "assert") && after === "{" && i >= 2 && list[i - 2]![2] === "from"
      && (before.startsWith("'") || before.startsWith("\""))) {
      let j = i - 3;
      while (j > 0 && !["export", "import"].includes(list[j]![2]) && (SPECIFYING.includes(list[j]![2])
        || starts_name(list[j]![2]) || list[j]![2].startsWith("'") || list[j]![2].startsWith("\""))) j -= 1;
      if (item(list, j)[2] === "export") { // an `export ... from`'s attributes, which tree-sitter-typescript reads
        const close = closing(list, i + 1); // on an import's alone, blanked
        blank(start, list[close]![1]);
        found.attributes.set(item(list, j)[0], [list[i - 1]![0], list[close]![1]]);
      }
    } else if (word === "static" && (after === "[" || after === "readonly" && i + 2 < list.length
      && list[i + 2]![2] === "[")) {
      const bracket = after === "[" ? i + 1 : i + 2;
      if (bracket + 2 < list.length && starts_name(list[bracket + 1]![2]) && list[bracket + 2]![2] === ":") {
        blank(start, end); // `static [k: string]: T`, a class's index signature
        found.statics.add(list[i + 1]![0]);
      }
    } else if (word === "abstract" && ["", ";", ":", "?", "!", "(", "<", "=", ".", "?.", "++", "--", ",", ")", "]",
      "}"].includes(after)) {
      rename(start, word); // a name `abstract`, which tree-sitter-typescript reads as the modifier
    } else if ((word === "satisfies" || word === "as") && ["let", "var", "const", ","].includes(before)) {
      rename(start, word); // a name `satisfies` or `as` declared
    } else if (word === "undefined" && i + 1 < list.length && source.slice(list[i + 1]![0], list[i + 1]![0] + 2) === "=>") {
      rename(start, word); // a parameter `undefined`, before an `=>` tree-sitter-typescript may split
    } else if (KEYWORD_TYPES.has(word) && word !== "null" && word !== "void" && after === ".") {
      rename(start, word); // `any.T`: a namespace's name a keyword type's spells
    } else if (word === "type" && specifier(list, i)) {
      let words = list.slice(i + 1, i + 5).map((t) => t[2]);
      const stop = words.findIndex((w) => w === "," || w === "}");
      words = words.slice(0, stop < 0 ? words.length : stop);
      if (words.length === 0 || words.length === 2 && words[0] === "as") {
        rename(start, word); // `{ type }`, `{ type as x }`, `{ type as as }`: the name `type`
      } else if (words.length === 1 && words[0] === "as" || words.length === 3 && words[0] === "as"
        && words[1] === "as") {
        rename(list[i + 1]![0], "as"); // `{ type as }`, `{ type as as x }`: a type's name `as`
      }
    } else if (word === "using" && (before === "(" || before === "await") && i + 2 < list.length
      && list[i + 2]![2] === "of" && (before === "(" || item(list, i - 2)[2] === "(")) {
      // `for (using x of y)` becomes `for (const x of y)`, as long
      chars.splice(start, end - start, ..."const");
      let keyword = "using";
      if (before === "await") {
        blank(list[i - 1]![0], list[i - 1]![1]);
        keyword = "await using";
      }
      found.usings.set(start, keyword);
    } else if (word === "using" && starts_name(after)
      && !["in", "of", "instanceof", "as", "satisfies"].includes(after)) {
      const head = before === "await" ? i - 1 : i;
      const lead = head > 0 ? list[head - 1]![2] : "";
      if (STARTS.includes(lead) || lead === "export" || lead === "(" && head >= 2 && list[head - 2]![2] === "for") {
        // a `using` declaration, `using x: T = f()`, becomes `const x: T = f()`, as long
        chars.splice(start, end - start, ..."const");
        if (before === "await") blank(list[i - 1]![0], list[i - 1]![1]);
        found.usings.set(start, before === "await" ? "await using" : "using");
      }
    } else if (word === "using" && (!starts_name(after)
      || ["in", "of", "instanceof", "as", "satisfies"].includes(after))) {
      rename(start, word); // a name `using`: the keyword is followed by the name it binds
    } else if (word === "import" && after === "(" && before !== "") {
      // `import("m")`, which tree-sitter-typescript cannot qualify with type arguments as a type, becomes a
      // name as long, `_______m_`... the converter reads the call back from the text
      const close = list.findIndex((t, j) => j > i && t[2] === ")");
      if (close >= 0) {
        for (let p = start; p < list[close]![1]; p++) chars[p] = "_"; // one name, though the call spans lines:
        // positions are offsets, which stay
        found.imports.set(start, list[i + 1]![0]);
      }
    }
  });
  return [chars.join(""), found];
}

// --- Literals ---

const ESCAPE_SOURCE = String.raw`\\(u\{[0-9a-fA-F]*\}?|u[0-9a-fA-F]{0,4}|x[0-9a-fA-F]{0,2}|[0-9]{1,2}|\r\n|[\s\S])`;
const ESCAPE = new globalThis.RegExp(ESCAPE_SOURCE, "gu");
const ESCAPES = new Map(Object.entries({ n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "\n": "", "\r\n": "",
  "\r": "", "\u2028": "", "\u2029": "" })); // a line terminator after `\` continues the string
/** Python's `str.isdigit` of a character: a decimal digit, or another of numeric type Digit (Unicode 16's, which no
 * property of JavaScript's regular expressions names). */
const DIGIT = /^[\p{Nd}\u{B2}-\u{B3}\u{B9}\u{1369}-\u{1371}\u{19DA}\u{2070}\u{2074}-\u{2079}\u{2080}-\u{2089}\u{2460}-\u{2468}\u{2474}-\u{247C}\u{2488}-\u{2490}\u{24EA}\u{24F5}-\u{24FD}\u{24FF}\u{2776}-\u{277E}\u{2780}-\u{2788}\u{278A}-\u{2792}\u{10A40}-\u{10A43}\u{10E60}-\u{10E68}\u{11052}-\u{1105A}\u{1F100}-\u{1F10A}]/u;

/** The escape at the character offset `start` of the source's text, where it starts, as Python's `match` with `pos`;
 * null where none does. */
function escape_at(source: Source, start: number): [number, RegExpExecArray | null] {
  const sticky = new globalThis.RegExp(ESCAPE_SOURCE, "uy");
  sticky.lastIndex = source.unit(start);
  return [start, sticky.exec(source.text)];
}

/** Whether an escape, after its `\`, is one TypeScript reads: not a legacy octal one (`\1`, `\01`), `\8` or
 * `\9`, which it rejects though tree-sitter-typescript reads them, nor a `\u` or `\x` of no character. */
function escaped(escape: string): boolean {
  if (escape[0] === "u") {
    return /^(?:u[0-9a-fA-F]{4}|u\{[0-9a-fA-F]+\})$/.test(escape)
      && parseInt(escape.replace(/^[u{}]+|[u{}]+$/g, ""), 16) <= 0x10FFFF;
  }
  if (escape[0] === "x") return escape.length === 3;
  return !DIGIT.test(escape) || escape === "0";
}

/** A string's value, of the text between its quotes: its escapes decoded, a surrogate pair written as two escapes
 * joined (as JavaScript's strings join them). Throws `Invalid` for an escape TypeScript rejects. */
function unescape(body: string): string {
  return body.replace(ESCAPE, (_match, escape: string) => {
    if (!escaped(escape)) throw new Invalid(escape);
    if (ESCAPES.has(escape)) return ESCAPES.get(escape)!;
    if (escape.length > 1 && "ux".includes(escape[0]!)) {
      return String.fromCodePoint(parseInt(escape.replace(/^[ux{}]+|[ux{}]+$/g, ""), 16));
    }
    return escape === "0" ? "\0" : escape;
  });
}

/** A number's or a bigint's literal: its value, a float or an int, its spelling, and what the spelling encodes. */
function number(text: string): Node {
  let digits = text.replaceAll("_", "");
  const bigint = digits.endsWith("n");
  digits = digits.replace(/n+$/, "");
  const base = new Map([["0x", 16], ["0o", 8], ["0b", 2]]).get(digits.slice(0, 2).toLowerCase()) ?? 10;
  const integral = bigint || base !== 10 || /^[0-9]+$/.test(digits);
  let value: number | bigint = integral ? BigInt(digits) : Number(digits); // its prefix, as Python's `int` its base
  if (!bigint) value = Number(value); // beyond the largest number: JavaScript reads it as `Infinity`
  return new Node("literal", { value: scalar(value), text, base: integral ? BigInt(base) : null,
    separators: text.includes("_") });
}

/** The writer of a literal's value, a scalar. */
function scalar(value: unknown): (p: any) => any {
  return (p: any) => p.as_scalar(value);
}

// --- The tree, as written ---

/** A node of the tree, as the transaction writes it: the tag of its kind's branch (`binaryexpression`,
 * `ifstatement`), and its properties, read and set as fields, as 0.3's nodes were, absent ones read as undefined (None). */
class Node {
  declare readonly branch: string;
  [field: string]: any;

  constructor(branch: string, fields: Record<string, any> = {}) {
    Object.defineProperty(this, "branch", { value: branch, enumerable: false });
    Object.assign(this, fields);
  }
}

/** A branch of a union that names what it holds rather than its kind: a `for`'s `init` (`expression`), a `for ...
 * in`'s `left` (`pattern`), an export default's `declaration` (`statement`, `expression`). */
class Branch {
  constructor(readonly tag: string, readonly node: Node) {}
}

/** The writer of what a property holds: a node, written to a union as its branch and to a value object's
 * property as its properties; a list of nodes; a branch; or a scalar, or a scalar's writer, as it is. */
function write(value: any): any {
  if (Array.isArray(value)) return value.map(write);
  if (value instanceof Branch) {
    const tag = value.tag;
    const inner = write(value.node);
    return (union: any) => union[tag](inner);
  }
  if (!(value instanceof Node)) return value;
  const given = Object.entries(value).filter(([, v]) => !none(v) && !(Array.isArray(v) && v.length === 0) && v !== false)
    .map(([name, v]) => [name, write(v)] as const);
  const tag = value.branch;

  const record = (r: any): any => {
    for (const [name, v] of given) r[name](v);
    return r;
  };

  const visit = (visitor: any): any => {
    const schema = visitor.as_schema();
    if (schema instanceof Schemas.OfProperty.Data) return visitor.as_value(visit); // a property: its value's visitor
    // writes it
    if (!(schema instanceof Schemas.OfUnion.Data)) return record(visitor);
    if (schema.name === TERM) return visitor.typescript5(visit); // a term recovered within an `error` term:
    // TypeScript5's
    return visitor[tag](record);
  };

  return visit;
}

// --- The converter ---

type Method = (self: Converter, ts: TS) => any;

/** Rewrites a tree-sitter-typescript tree into statements and terms. `shift` and `origin` place a tree parsed from
 * a part of the text: its offsets are `shift` past those of the part, and its text as written is `origin`'s. */
class Converter {
  readonly consumed = new Set<number>();
  readonly origin: Source;

  constructor(readonly source: Source, readonly pre: Prepared, readonly shift = 0, origin: Source | null = null) {
    this.origin = origin ?? source;
  }

  // Helpers

  at(ts: TS): number {
    return this.shift + this.source.offset(ts.startIndex);
  }

  text(ts: TS): string {
    return this.source.data.slice(ts.startIndex, ts.endIndex);
  }

  between(start: number, end: number): string {
    return this.source.data.slice(start, end);
  }

  /** The text between two UTF-16 offsets as the source wrote it, before the pre-pass rewrote any of it. */
  written_between(start: number, end: number): string {
    return this.origin.slice(this.shift + this.source.offset(start), this.shift + this.source.offset(end));
  }

  /** The text of `ts` as the source wrote it, before the pre-pass rewrote any of it. */
  written(ts: TS): string {
    return this.origin.slice(this.at(ts), this.shift + this.source.offset(ts.endIndex));
  }

  /** A statement, clause or member of the kind `branch`, with the line where `ts` starts. */
  new_(ts: TS, branch: string, fields: Record<string, any> = {}): Node {
    return new Node(branch, { line: BigInt(this.origin.line(this.at(ts))), ...fields });
  }

  /** The children of `ts`, without comments and what tree-sitter skipped (`ERROR`). */
  kids(ts: TS): TS[] {
    return ts.children.filter((c) => !EXTRAS.has(c.type) && c.type !== "ERROR");
  }

  /** The named children of `ts`, without comments and what tree-sitter skipped (`ERROR`), which is never taken
   * as an operand: what holds it is invalid as a whole. */
  named(ts: TS): TS[] {
    return ts.children.filter((c) => c.isNamed && !EXTRAS.has(c.type) && c.type !== "ERROR");
  }

  /** The child in the field `name`, found among the children: tree-sitter's own lookup can return a nested
   * node's (`typeof a.b.c`). */
  field(ts: TS, name: string): TS | null {
    return ts.children.find((_c, i) => ts.fieldNameForChild(i) === name) ?? null;
  }

  fields(ts: TS, name: string): TS[] {
    return ts.children.filter((_c, i) => ts.fieldNameForChild(i) === name);
  }

  has(ts: TS, token: string): boolean {
    return ts.children.some((c) => !c.isNamed && c.type === token);
  }

  /** A field the grammar requires, which tree-sitter always writes: it reports a missing one as an error. */
  require(ts: TS, name: string): TS {
    return this.field(ts, name)!;
  }

  /** The modifier keywords and marks among `ts`'s children before its field `field`. */
  tokens_before(ts: TS, field: string): Set<string> {
    const stop = this.require(ts, field).startIndex;
    return new Set(ts.children.filter((c) => c.startIndex < stop && (
      !c.isNamed || ["accessibility_modifier", "override_modifier"].includes(c.type)))
      .map((c) => (!c.isNamed ? c.type : this.text(c))));
  }

  /** A name's spelling, which the pre-pass may have changed: a name tree-sitter-typescript reads as a keyword. */
  spelling(ts: TS): string {
    return this.pre.names.get(this.at(ts)) ?? this.text(ts);
  }

  identifier(ts: TS): Node {
    return new Node("identifier", { name: this.spelling(ts) });
  }

  /** A literal, with its spelling: a string, a number or a bigint, `true` or `false`; or a `constant`, `null` or a
   * regular expression. */
  literal(ts: TS): Node {
    const text = this.text(ts);
    if (ts.type === "string") {
      let value: string;
      try {
        value = unescape(text.slice(1, -1));
      } catch {
        throw new Invalid(text); // an escape TypeScript rejects: of no character, `\u{110000}`, or octal, `\1`
      }
      return new Node("literal", { value: scalar(value), text, quote: text[0] });
    }
    if (ts.type === "number") {
      if (/^0[0-9_]/.test(text)) throw new Invalid(text); // `010`, `08`, `0_1`, which TypeScript rejects
      return number(text);
    }
    if (ts.type === "null") return new Node("constant", { singleton: "null", text });
    if (ts.type === "regex") {
      const flags = this.field(ts, "flags");
      const pattern = this.text(this.require(ts, "pattern"));
      const spelled = flags === null ? "" : this.text(flags);
      return new Node("constant", { pattern, flags: spelled || null, text, regexp: RegExp.read(pattern, spelled) });
    }
    return new Node("literal", { value: scalar(text === "true"), text });
  }

  // Invalid syntax

  /** Whether `ts` holds invalid syntax (an `ERROR` or a `MISSING` node) below it that nothing made holds: no
   * `error` or `missing` term, and no statement or member, which keeps its own. */
  unconsumed(ts: TS): boolean {
    const stack = [...ts.children];
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (this.consumed.has(node.id)) continue;
      if (node.type === "ERROR" || node.isMissing) return true;
      stack.push(...node.children);
    }
    return false;
  }

  /** An expression, type or pattern that is invalid syntax as a whole: an `error` term, its text as written,
   * and the terms recovered within it, each expression tree-sitter read there, in source order. */
  invalid(ts: TS): Node {
    const terms = this.recovered_terms(ts);
    this.consumed.add(ts.id);
    return new Node("error", { text: this.written(ts), terms });
  }

  recovered_terms(ts: TS): Node[] {
    const out: Node[] = [];
    for (const c of ts.children) {
      if (c.isNamed && EXPRESSIONS.has(c.type)) out.push(this.expression(c));
      else out.push(...this.recovered_terms(c));
    }
    return out;
  }

  /** The statements tree-sitter read within invalid syntax, in source order: each statement, and each block's. */
  recovered(ts: TS): Node[] {
    const out: Node[] = [];
    for (const c of ts.children) {
      if (c.type === "statement_block") out.push(...this.listed(c.children, (s) => this.statement(s), item(c.children, 0)));
      else if (STATEMENTS.has(c.type)) out.push(this.statement(c));
      else out.push(...this.recovered(c));
    }
    return out;
  }

  /** What `convert` makes of `ts`, a statement, a switch's case or a class or enum member, or, where it is invalid
   * syntax, an `Error`: tree-sitter skipped it (`ERROR`) or found it incomplete, or it holds what no `error` or
   * `missing` term does, or it is a construct the converter cannot hold. The error's text is the node's, as
   * written, and its body the statements recovered within it. */
  guarded(ts: TS, convert: (ts: TS) => any): any {
    this.consumed.add(ts.id);
    try {
      const made = convert(ts);
      if (!(ts.hasError && this.unconsumed(ts))) return made;
    } catch (thrown) {
      if (!ts.hasError) (thrown as Invalid).kept(); // what tree-sitter recovered, shaped as no grammar rule is
    }
    return this.new_(ts, "error", { text: this.written(ts), body: this.recovered(ts) });
  }

  /** The term of the expression or type `ts`, by `methods`: a `missing` term where tree-sitter expected one and
   * found none, an `error` term where `ts` is invalid syntax (`invalid`), else its kind's. */
  term(ts: TS, methods: Map<string, Method>): Node {
    if (ts.isMissing) {
      this.consumed.add(ts.id);
      return new Node("missing", { kind: ts.type });
    }
    const method = methods.get(ts.type);
    if (method === undefined) return this.invalid(ts);
    let made: Node;
    try {
      made = method(this, ts);
    } catch (thrown) {
      if (!ts.hasError) (thrown as Invalid).kept();
      return this.invalid(ts);
    }
    return ts.hasError && this.unconsumed(ts) ? this.invalid(ts) : made;
  }

  // Lists of statements and members, with their comments

  /** Whether `ts` is the `global` of `global { ... }`, which tree-sitter-typescript reads as an error followed by
   * a block. */
  global_block(ts: TS): boolean {
    const kids = ts.children.filter((c) => !c.isMissing);
    const following = ts.nextSibling;
    return ["ERROR", "expression_statement"].includes(ts.type) && kids.length === 1 && kids[0]!.type === "identifier"
      && this.text(kids[0]!) === "global" && following !== null && following.type === "statement_block"
      && ts.parent !== null && ["statement_block", "program"].includes(ts.parent.type);
  }

  /** The items among `nodes`, up to a closing brace, converted, and the comments between them: a comment is
   * trailing on the line where the item before it ends, or `header` for the first. */
  listed(nodes: TS[], convert: (ts: TS) => any, header: TS | null = null): any[] {
    const out: any[] = [];
    let previous = header;
    let skip: number | null = null;
    for (let ts of nodes) {
      if (skip !== null && ts.id === skip) {
        previous = ts;
        continue;
      }
      out.push(...this.blanked_comments(previous, ts));
      if (ts.type === "comment") {
        out.push(this.comment(ts, previous));
      } else if (ts.type === "empty_statement" && out.length > 0 && out.at(-1).branch === "tsmoduledeclaration"
        && none(out.at(-1).body) && previous !== null && previous.type !== "comment") {
        // the `;` that ends `declare module "a";`, which tree-sitter-typescript reads as a statement
      } else if (["ERROR", "expression_statement"].includes(ts.type) && this.global_block(ts)) {
        const block = ts.nextSibling!;
        this.consumed.add(ts.id);
        out.push(this.new_(ts, "tsmoduledeclaration", { moduleKind: "global",
          id: new Node("identifier", { name: "global" }), body: this.module_block(block) }));
        skip = block.id;
      } else if (ts.isNamed && ts.type !== "html_comment") {
        out.push(convert(ts));
        for (const comment of this.strays(ts)) {
          out.push(this.comment(comment, comment.previousSibling));
          ts = comment;
        }
      } else if (ts.type === "}") {
        break;
      } else {
        continue;
      }
      previous = ts;
    }
    return out;
  }

  /** The comments the pre-pass blanked after `previous` and before `ts`, as `comment` reads those tree-sitter
   * read. */
  blanked_comments(previous: TS | null, ts: TS): Node[] {
    const start = previous === null ? 0 : this.shift + this.source.offset(previous.endIndex);
    const out: Node[] = [];
    for (const [at, end] of [...this.pre.comments].sort((a, b) => a[0] - b[0])) {
      if (start <= at && at < this.at(ts)) {
        out.push(new Node("comment", { line: BigInt(this.origin.line(at)), text: this.origin.slice(at + 2, end - 2),
          block: true, trailing: previous !== null && !this.origin.slice(start, at).includes("\n") }));
      }
    }
    return out;
  }

  /** The comments after `ts` that tree-sitter-typescript puts after the closing brace of the block that ends it:
   * `m() {} // c`. */
  strays(ts: TS): TS[] {
    let out: TS[] = [];
    let node = ts;
    while (node.childCount > 0) {
      const kids = node.children;
      let i = kids.length;
      while (item(kids, i - 1).type === "comment") i -= 1; // a node holds more than comments
      if (i < kids.length && item(kids, i - 1).type === "}") out = [...kids.slice(i), ...out]; // those of an inner
      // block come first
      node = item(kids, i - 1);
    }
    return out;
  }

  /** A comment, its text without its delimiters: trailing where nothing but blanks is between it and the end of
   * `previous`, in the text as written. */
  comment(ts: TS, previous: TS | null): Node {
    const text = this.written(ts);
    const block = text.startsWith("/*");
    const trailing = previous !== null && !this.origin.slice(this.shift + this.source.offset(previous.endIndex),
      this.at(ts)).includes("\n");
    return this.new_(ts, "comment", { text: block ? text.slice(2, -2) : text.slice(2), block, trailing });
  }

  /** An interface's or a type literal's members, its comments `TypeScript Types`' own, which have no line. */
  unlined(members: Node[]): Node[] {
    for (const member of members) {
      if (member.branch === "comment") delete member.line;
    }
    return members;
  }

  /** A program's hashbang, without its `#!`, and its statements. */
  program(ts: TS): [string | null, Node[]] {
    let nodes = ts.children;
    let hashbang: string | null = null;
    if (nodes.length > 0 && nodes[0]!.type === "hash_bang_line") {
      hashbang = this.text(nodes[0]!).slice(2).replace(/\r$/, ""); // which a `\r\n` ends
      nodes = nodes.slice(1);
    }
    return [hashbang, this.listed(nodes, (s) => this.statement(s))];
  }

  block(ts: TS): Node {
    return this.new_(ts, "blockstatement", { body: this.listed(ts.children, (s) => this.statement(s),
      item(ts.children, 0)) });
  }

  // Statements

  statement(ts: TS): Node {
    return this.guarded(ts, (s) => this.convert(s));
  }

  /** The statement `ts`, with its line. */
  convert(ts: TS): Node {
    const method = STATEMENTS.get(ts.type);
    if (method === undefined) throw new Invalid(ts.type);
    const made = method(this, ts);
    made.line = BigInt(this.origin.line(this.at(ts)));
    return made;
  }

  expression_statement(ts: TS): Node {
    const inner = item(this.named(ts), 0);
    if (inner.type === "internal_module") return this.module(inner, "namespace"); // `namespace A {}`, which
    // tree-sitter-typescript reads as an expression
    const using = this.using(inner);
    if (using !== null) return using;
    return new Node("expressionstatement", { expression: this.expression(inner) });
  }

  /** `using x = f()` or `await using x = f()`, which tree-sitter-typescript reads as an assignment with a
   * `using` token, perhaps awaited, and with several declarators, `using x = f(), y = g()`, as a sequence whose
   * first expression is that and each other an assignment; null for any other expression. A declarator that is no
   * assignment is invalid syntax: each needs its value. */
  using(ts: TS): Node | null {
    const parts = ts.type === "sequence_expression" ? this.named(ts) : [ts];
    let keyword = "using";
    let first = item(parts, 0);
    if (first.type === "await_expression") {
      keyword = "await using";
      first = item(this.named(first), 0);
    }
    if (first.type !== "assignment_expression" || !this.has(first, "using")) return null;
    const declarators: Node[] = [];
    for (const part of [first, ...parts.slice(1)]) {
      if (part.type !== "assignment_expression" || this.require(part, "left").type === "object_pattern") {
        throw new Invalid(part.type); // each declarator needs its value, and binds a name
      }
      declarators.push(new Node("variabledeclarator", { id: this.binding(this.require(part, "left")),
        init: this.expression(this.require(part, "right")) }));
    }
    return new Node("variabledeclaration", { declarationKind: keyword, declarations: declarators });
  }

  declarators(ts: TS): Node[] {
    return this.named(ts).filter((d) => d.type === "variable_declarator").map((d) => this.declarator(d));
  }

  declarator(ts: TS): Node {
    const made = new Node("variabledeclarator", { id: this.binding(this.require(ts, "name")), definite: this.has(ts, "!") });
    const annotation = this.field(ts, "type");
    if (annotation !== null) made.id.typeAnnotation = this.annotation(annotation);
    const value = this.field(ts, "value");
    made.init = value === null ? null : this.expression(value);
    return made;
  }

  lexical_declaration(ts: TS): Node {
    const kind = this.require(ts, "kind"); // `const` where the pre-pass rewrote `using` or `await using`
    return new Node("variabledeclaration", { declarationKind: this.pre.usings.get(this.at(kind)) ?? this.text(kind),
      declarations: this.declarators(ts) });
  }

  variable_declaration(ts: TS): Node {
    return new Node("variabledeclaration", { declarationKind: "var", declarations: this.declarators(ts) });
  }

  return_statement(ts: TS): Node {
    const kids = this.named(ts);
    return new Node("returnstatement", { argument: kids.length > 0 ? this.expression(kids[0]!) : null });
  }

  throw_statement(ts: TS): Node {
    return new Node("throwstatement", { argument: this.expression(item(this.named(ts), 0)) });
  }

  if_statement(ts: TS): Node {
    const made = new Node("ifstatement", { test: this.condition(this.require(ts, "condition")),
      consequent: this.statement(this.require(ts, "consequence")) });
    const alternative = this.field(ts, "alternative");
    if (alternative !== null) made.alternate = this.statement(item(this.named(alternative), 0));
    return made;
  }

  /** The expression in the parentheses a statement's syntax has: `if (test)`, `while (test)`. */
  condition(ts: TS): Node {
    return this.expression(item(this.named(ts), 0));
  }

  while_statement(ts: TS): Node {
    return new Node("whilestatement", { test: this.condition(this.require(ts, "condition")),
      body: this.statement(this.require(ts, "body")) });
  }

  do_statement(ts: TS): Node {
    return new Node("dowhilestatement", { body: this.statement(this.require(ts, "body")),
      test: this.condition(this.require(ts, "condition")) });
  }

  with_statement(ts: TS): Node {
    return new Node("withstatement", { object: this.condition(this.require(ts, "object")),
      body: this.statement(this.require(ts, "body")) });
  }

  for_statement(ts: TS): Node {
    const made = new Node("forstatement", { body: this.statement(this.require(ts, "body")) });
    const init = this.require(ts, "initializer");
    let using: Node | null = null;
    if (["lexical_declaration", "variable_declaration"].includes(init.type)) {
      made.init = this.convert(init);
    } else if ((using = this.using(init)) !== null) { // `for (using x = f(); ...)`
      using.line = BigInt(this.origin.line(this.at(init)));
      made.init = using;
    } else if (init.type !== "empty_statement") {
      made.init = new Branch("expression", this.expression(init));
    }
    const conditions = this.fields(ts, "condition").filter((c) => ![";", "empty_statement"].includes(c.type));
    made.test = conditions.length > 0 ? this.expression(conditions[0]!) : null;
    const increment = this.field(ts, "increment");
    made.update = increment === null ? null : this.expression(increment);
    return made;
  }

  for_in_statement(ts: TS): Node {
    const left = this.require(ts, "left");
    const kind = this.field(ts, "kind");
    let target: any;
    if (kind !== null) {
      const declarator = new Node("variabledeclarator", { id: this.binding(left) });
      const value = this.field(ts, "value");
      if (value !== null) declarator.init = this.expression(value);
      const keyword = this.pre.usings.get(this.at(kind)) ?? this.text(kind);
      target = this.new_(kind, "variabledeclaration", { declarationKind: keyword, declarations: [declarator] });
    } else {
      target = new Branch("pattern", this.target(left));
    }
    const right = this.expression(this.require(ts, "right"));
    const body = this.statement(this.require(ts, "body"));
    if (this.text(this.require(ts, "operator")) === "in") {
      return new Node("forinstatement", { left: target, right, body });
    }
    return new Node("forofstatement", { isAwait: item(this.kids(ts), 1).type === "await", left: target, right, body });
  }

  switch_statement(ts: TS): Node {
    const cases: Node[] = [];
    let start = 0; // where the last case begins
    for (const case_ of this.require(ts, "body").children.filter((c) => c.isNamed)) {
      if (case_.type === "comment") { // after a case, which tree-sitter-typescript ends where its last statement does
        if (cases.length > 0 && cases.at(-1)!.branch === "error") { // invalid syntax: its text runs on to the
          // comment, among its statements *(agent)*
          cases.at(-1)!.text = this.written_between(start, case_.endIndex);
          cases.at(-1)!.body = [...cases.at(-1)!.body, this.comment(case_, case_.previousSibling)];
        } else if (cases.length > 0) {
          cases.at(-1)!.consequent = [...cases.at(-1)!.consequent, this.comment(case_, case_.previousSibling)];
        }
        continue;
      }
      start = case_.startIndex;
      cases.push(this.guarded(case_, (c) => this.switch_case(c)));
    }
    return new Node("switchstatement", { discriminant: this.condition(this.require(ts, "value")), cases });
  }

  switch_case(ts: TS): Node {
    const value = this.field(ts, "value");
    const body = ts.children.filter((c) => c.startIndex > (value ?? item(ts.children, 0)).endIndex);
    const colon = item(ts.children.filter((c) => c.type === ":"), 0);
    return this.new_(ts, "switchcase", { test: value === null ? null : this.expression(value),
      consequent: this.listed(body.filter((c) => c.startIndex > colon.startIndex), (s) => this.statement(s), colon) });
  }

  try_statement(ts: TS): Node {
    const made = new Node("trystatement", { block: this.block(this.require(ts, "body")) });
    const handler = this.field(ts, "handler");
    if (handler !== null) {
      const clause = this.new_(handler, "catchclause", { body: this.block(this.require(handler, "body")) });
      const parameter = this.field(handler, "parameter");
      if (parameter !== null) {
        clause.param = this.binding(parameter);
        const annotation = this.field(handler, "type");
        if (annotation !== null) clause.param.typeAnnotation = this.annotation(annotation);
      }
      made.handler = clause;
    }
    const finalizer = this.field(ts, "finalizer");
    if (finalizer !== null) made.finalizer = this.block(this.require(finalizer, "body"));
    return made;
  }

  labeled_statement(ts: TS): Node {
    return new Node("labeledstatement", { label: this.identifier(this.require(ts, "label")),
      body: this.statement(this.require(ts, "body")) });
  }

  // Functions and classes

  function_declaration(ts: TS): Node {
    const made = new Node("functiondeclaration", { isAsync: this.has(ts, "async"), generator: this.has(ts, "*"),
      id: this.function_name(ts), body: this.block(this.require(ts, "body")) });
    this.signature(ts, made);
    return made;
  }

  /** A function's name; null for the `_` the pre-pass gave an anonymous default one. */
  function_name(ts: TS): Node | null {
    const name = this.require(ts, "name");
    return this.pre.anonymous.has(this.at(name)) ? null : this.identifier(name);
  }

  /** The type parameters, parameters and return type of a function, method or signature. */
  signature(ts: TS, made: Node): void {
    const parameters = this.field(ts, "type_parameters");
    if (parameters !== null) made.typeParameters = this.type_parameters(parameters);
    made.params = this.parameters(this.require(ts, "parameters"));
    const returns = this.field(ts, "return_type") ?? (ts.type === "construct_signature" ? this.field(ts, "type") : null);
    if (returns !== null) made.returnType = this.annotation(returns);
  }

  function_signature(ts: TS): Node {
    const made = new Node("tsdeclarefunction", { isAsync: this.has(ts, "async"), generator: this.has(ts, "*"),
      id: this.function_name(ts) });
    this.signature(ts, made);
    return made;
  }

  parameters(ts: TS): Node[] {
    return this.named(ts).map((p) => this.parameter(p));
  }

  /** A `required_parameter` or `optional_parameter`: a binding, perhaps with `?`, a type and a default, or a
   * parameter property. */
  parameter(ts: TS): Node {
    const pattern = this.require(ts, "pattern"); // a parameter's, which `name` only is in a tuple type
    const binding = pattern.type === "this" ? new Node("identifier", { name: "this" }) : this.binding(pattern);
    const annotation = this.field(ts, "type");
    if (annotation !== null) binding.typeAnnotation = this.annotation(annotation);
    if (ts.type === "optional_parameter") binding.optional = true;
    const decorators = this.fields(ts, "decorator").map((d) => this.decorator(d));
    const value = this.field(ts, "value");
    let result = binding;
    if (value !== null) result = new Node("assignmentpattern", { left: binding, right: this.expression(value) });
    const modifiers = this.tokens_before(ts, "pattern");
    const accessibility = [...modifiers].find((m) => ["public", "private", "protected"].includes(m)) ?? null;
    if (accessibility !== null || modifiers.has("readonly") || modifiers.has("override")) {
      return new Node("tsparameterproperty", { decorators, accessibility, override: modifiers.has("override"),
        readonly: modifiers.has("readonly"), parameter: result });
    }
    result.decorators = decorators;
    return result;
  }

  class_declaration(ts: TS): Node {
    const made = new Node("classdeclaration", { abstract: ts.type === "abstract_class_declaration" });
    this.class_parts(ts, made);
    return made;
  }

  class_parts(ts: TS, made: Node): void {
    made.decorators = this.fields(ts, "decorator").map((d) => this.decorator(d));
    const name = this.field(ts, "name");
    made.id = name === null ? null : this.identifier(name);
    const parameters = this.field(ts, "type_parameters");
    if (parameters !== null) made.typeParameters = this.type_parameters(parameters);
    const heritage = this.named(ts).find((c) => c.type === "class_heritage") ?? null;
    if (heritage !== null) {
      for (const clause of this.named(heritage)) {
        if (clause.type === "extends_clause") {
          made.superClass = this.expression(this.require(clause, "value"));
          const typeArguments = this.field(clause, "type_arguments");
          if (typeArguments !== null) made.superTypeArguments = this.type_arguments(typeArguments);
        } else {
          made.implements = this.named(clause).map((t) => new Node("tsclassimplements", this.heritage(t)));
        }
      }
    }
    made.body = new Node("classbody", { body: this.members(this.require(ts, "body")) });
  }

  /** A class body's members and comments; decorators before a method, which tree-sitter-typescript lists
   * beside it (and beside no other member), are its own. `static`, `get` and `set` on a line before the member
   * they modify, which tree-sitter-typescript reads as members of those names (a line ends no modifier of
   * theirs), modify it. */
  members(body: TS): Node[] {
    const pending: Node[] = [];
    const first: TS[] = []; // where the pending decorators begin
    const modifiers = new Map<number, TS[]>(); // by the member they modify
    let held: TS[] = [];
    const nodes = body.children.filter((c) => !EXTRAS.has(c.type));
    nodes.slice(0, -1).forEach((ts, i) => {
      const following = nodes[i + 1]!;
      const word = ts.type === "public_field_definition" && this.kids(ts).filter((c) => c.type !== "decorator")
        .map((c) => c.type).join() === "property_identifier" ? this.text(item(this.kids(ts), -1)) : null;
      if (word === "static" && MEMBERS.includes(following.type) || (word === "get" || word === "set")
        && following.type === "method_definition") {
        held.push(ts);
      } else if (held.length > 0) {
        modifiers.set(ts.id, held);
        held = [];
      }
    });

    const member = (ts: TS): any => {
      if (ts.type === "decorator") {
        if (first.length === 0) first.push(ts);
        pending.push(this.decorator(ts));
        return null;
      }
      if ([...modifiers.values()].some((m) => m.some((c) => c.id === ts.id))) { // a modifier, its decorators the
        // member's
        const decorators = this.fields(ts, "decorator");
        if (first.length === 0) first.push(...decorators.slice(0, 1));
        pending.push(...decorators.map((d) => this.decorator(d)));
        return null;
      }
      let made = this.member(ts);
      for (const modifier of modifiers.get(ts.id) ?? []) {
        if (!none(made.line)) made.line = BigInt(this.origin.line(this.at(modifiers.get(ts.id)![0]!))); // where its
        // first modifier is
        if (this.text(item(this.kids(modifier), -1)) === "static") made.static = true;
        else made.methodKind = this.text(item(this.kids(modifier), -1));
      }
      if (pending.length > 0 && none(made.decorators)) { // an index signature, which holds no decorators: invalid
        // syntax, as written from its first decorator *(agent)*
        made = this.new_(first[0]!, "error", { text: this.written_between(first[0]!.startIndex, ts.endIndex) });
      } else if (pending.length > 0) {
        made.decorators = [...pending, ...made.decorators];
      }
      pending.length = 0;
      first.length = 0;
      return made;
    };

    const listed = this.listed(body.children, (ts) => this.guarded(ts, member), item(body.children, 0));
    return listed.filter((m) => m !== null);
  }

  /** The expression and type arguments of a type in `implements` or `extends`. */
  heritage(ts: TS): Record<string, Node> {
    if (ts.type === "generic_type") {
      return { expression: this.type_name_expression(this.require(ts, "name")),
        typeArguments: this.type_arguments(this.require(ts, "type_arguments")) };
    }
    return { expression: this.type_name_expression(ts) };
  }

  /** A type's name, as the expression `implements` and `extends` take: `a.b.C`. */
  type_name_expression(ts: TS): Node {
    if (ts.type === "nested_type_identifier") {
      return new Node("memberexpression", { object: this.type_name_expression(this.require(ts, "module")),
        property: this.identifier(this.require(ts, "name")) });
    }
    if (ts.type === "nested_identifier") {
      return new Node("memberexpression", { object: this.type_name_expression(this.require(ts, "object")),
        property: this.identifier(this.require(ts, "property")) });
    }
    return this.identifier(ts);
  }

  decorator(ts: TS): Node {
    const expression = item(this.named(ts), 0);
    if (this.pre.decorators.has(this.at(expression))) { // `@(a[0])`, which the pre-pass made a name: read it back
      const [converter, root] = this.reparsed(this.written(expression), this.at(expression));
      return new Node("decorator", { expression: converter.expression(item(converter.named(
        item(converter.named(root), 0)), 0)) });
    }
    return new Node("decorator", { expression: this.expression(expression) });
  }

  /** A member's key, and whether it is computed. */
  key(ts: TS): [Node, boolean] {
    if (ts.type === "computed_property_name") return [this.expression(item(this.named(ts), 0)), true];
    if (ts.type === "private_property_identifier") {
      return [new Node("privateidentifier", { name: this.text(ts).slice(1) }), false];
    }
    if (ts.type === "string" || ts.type === "number") return [this.literal(ts), false];
    return [this.identifier(ts), false];
  }

  /** A class member. */
  member(ts: TS): Node {
    if (ts.type === "class_static_block") {
      const body = this.require(ts, "body");
      return this.new_(ts, "staticblock", { body: this.listed(body.children, (s) => this.statement(s),
        item(body.children, 0)) });
    }
    if (ts.type === "index_signature") return this.index_signature(ts);
    if (ts.type === "public_field_definition") return this.field_definition(ts);
    return this.method(ts); // a method_definition, method_signature or abstract_method_signature
  }

  modifiers(ts: TS, made: Node, modifiers: Set<string>): void {
    made.decorators = this.fields(ts, "decorator").map((d) => this.decorator(d));
    made.accessibility = [...modifiers].find((m) => ["public", "private", "protected"].includes(m)) ?? null;
    made.static = modifiers.has("static");
    made.override = modifiers.has("override");
  }

  field_definition(ts: TS): Node {
    const modifiers = this.tokens_before(ts, "name");
    const accessor = modifiers.has("accessor") || [...this.pre.accessors].some(
      (o) => this.at(ts) <= o && o <= this.at(this.require(ts, "name")));
    const abstract = modifiers.has("abstract");
    const branch = accessor ? (abstract ? "tsabstractaccessorproperty" : "accessorproperty")
      : (abstract ? "tsabstractpropertydefinition" : "propertydefinition");
    const made = this.new_(ts, branch);
    this.modifiers(ts, made, modifiers);
    made.declare = modifiers.has("declare");
    made.readonly = modifiers.has("readonly");
    [made.key, made.computed] = this.key(this.require(ts, "name"));
    made.optional = this.has(ts, "?");
    made.definite = this.has(ts, "!");
    const annotation = this.field(ts, "type");
    if (annotation !== null) made.typeAnnotation = this.annotation(annotation);
    const value = this.field(ts, "value");
    made.value = value === null ? null : this.expression(value);
    return made;
  }

  method(ts: TS): Node {
    const modifiers = this.tokens_before(ts, "name");
    const name = this.require(ts, "name");
    const abstract = ts.type === "abstract_method_signature" || modifiers.has("abstract");
    const made = this.new_(ts, abstract ? "tsabstractmethoddefinition" : "methoddefinition");
    this.modifiers(ts, made, modifiers);
    [made.key, made.computed] = this.key(name);
    made.methodKind = modifiers.has("get") ? "get" : modifiers.has("set") ? "set" : "method";
    if (made.methodKind === "method" && !made.static && !made.computed && ["constructor", "'constructor'",
      "\"constructor\""].includes(this.text(name))) {
      made.methodKind = "constructor";
    }
    made.optional = ts.children.some((c) => c.type === "?" && c.startIndex > name.startIndex);
    const body = this.field(ts, "body");
    const value = body !== null ? new Node("functionexpression", { block: this.block(body) })
      : new Node("tsemptybodyfunctionexpression");
    value.isAsync = modifiers.has("async");
    value.generator = modifiers.has("*");
    this.signature(ts, value);
    made.value = value;
    return made;
  }

  index_signature(ts: TS): Node {
    if (this.named(ts).some((c) => c.type === "mapped_type_clause")) {
      throw new Invalid(ts.type); // a mapped type, as a member: no member holds one
    }
    const modifiers = this.tokens_before(ts, "type");
    const index = this.require(ts, "index_type");
    const parameter = this.identifier(this.require(ts, "name"));
    parameter.typeAnnotation = new Node("tstypeannotation", { typeAnnotation: this.type(index) });
    const made = new Node("tsindexsignature", { parameters: [parameter], readonly: modifiers.has("readonly"),
      static: modifiers.has("static") || this.pre.statics.has(this.at(ts)),
      typeAnnotation: this.annotation(this.require(ts, "type")) });
    made.accessibility = [...modifiers].find((m) => ["public", "private", "protected"].includes(m)) ?? null;
    return made;
  }

  // Modules

  import_statement(ts: TS): Node {
    const kind = item(this.kids(ts), 1).type === "type" ? "type" : "value";
    const required = this.named(ts).find((c) => c.type === "import_require_clause") ?? null;
    if (required !== null) {
      const reference = new Node("tsexternalmodulereference", {
        expression: this.literal(this.require(required, "source")) });
      return new Node("tsimportequalsdeclaration", { importKind: kind,
        id: this.identifier(item(this.named(required), 0)), moduleReference: reference });
    }
    const made = new Node("importdeclaration", { importKind: kind, specifiers: [],
      source: this.literal(this.require(ts, "source")) });
    if (this.pre.deferred.has(this.at(ts))) made.phase = "defer";
    const clause = this.named(ts).find((c) => c.type === "import_clause") ?? null;
    if (clause !== null) {
      for (const part of this.named(clause)) {
        if (part.type === "identifier") {
          made.specifiers.push(new Node("importdefaultspecifier", { local: this.identifier(part) }));
        } else if (part.type === "namespace_import") {
          made.specifiers.push(new Node("importnamespacespecifier",
            { local: this.identifier(item(this.named(part), 0)) }));
        } else {
          made.specifiers.push(...this.named(part).map((s) => this.import_specifier(s)));
        }
      }
    }
    const attributes = this.named(ts).find((c) => c.type === "import_attribute") ?? null;
    if (attributes !== null) made.attributes = this.attributes(attributes);
    return made;
  }

  attributes(ts: TS): Node[] {
    const out: Node[] = [];
    for (const pair of this.named(item(this.named(ts), 0))) {
      const key = this.require(pair, "key");
      out.push(new Node("importattribute", { key: key.type === "string" ? this.literal(key) : this.identifier(key),
        value: this.literal(this.require(pair, "value")) }));
    }
    return out;
  }

  import_specifier(ts: TS): Node {
    const name = this.require(ts, "name");
    const imported = name.type === "string" ? this.literal(name) : this.identifier(name);
    const alias = this.field(ts, "alias");
    const local = alias !== null ? this.identifier(alias) : this.identifier(name);
    const kind = item(this.kids(ts), 0).type === "type" ? "type" : "value";
    return new Node("importspecifier", { importKind: kind, imported, local });
  }

  import_alias(ts: TS): Node {
    const [name, reference] = unpack(this.named(ts), 2);
    return new Node("tsimportequalsdeclaration", { importKind: "value", id: this.identifier(name!),
      moduleReference: this.entity_name(reference!) });
  }

  /** `a.b.c` as a type's or a namespace's name: an `Identifier` or a `TSQualifiedName`. */
  entity_name(ts: TS): Node {
    if (ts.type === "nested_identifier" || ts.type === "member_expression") {
      return new Node("tsqualifiedname", { left: this.entity_name(this.require(ts, "object")),
        right: this.identifier(this.require(ts, "property")) });
    }
    if (ts.type === "nested_type_identifier") {
      return new Node("tsqualifiedname", { left: this.entity_name(this.require(ts, "module")),
        right: this.identifier(this.require(ts, "name")) });
    }
    if (ts.type === "this") return new Node("thisexpression");
    return this.identifier(ts);
  }

  export_statement(ts: TS): Node {
    const kids = this.kids(ts);
    const decorators = this.fields(ts, "decorator").map((d) => this.decorator(d));
    if (item(kids, 1).type === "=") {
      return new Node("tsexportassignment", { expression: this.expression(item(this.named(ts), -1)) });
    }
    if (item(kids, 1).type === "as") {
      return new Node("tsnamespaceexportdeclaration", { id: this.identifier(item(this.named(ts), -1)) });
    }
    const declaration = this.field(ts, "declaration");
    const value = this.field(ts, "value");
    if (this.has(ts, "default") || this.pre.defaults.has(this.at(ts))) {
      const target = declaration ?? this.require(ts, "value");
      let converted: Branch;
      if (["function_expression", "generator_function", "class"].includes(target.type) && value !== null) {
        converted = new Branch("statement", this.default_declaration(target));
      } else if (declaration !== null) {
        if (!DEFAULTS.includes(declaration.type)) throw new Invalid(declaration.type); // `export default enum E {}`:
        // no default
        converted = new Branch("statement", this.statement(declaration));
      } else {
        converted = new Branch("expression", this.expression(target));
      }
      if (decorators.length > 0 && converted.node.branch === "classdeclaration") {
        converted.node.decorators = [...decorators, ...converted.node.decorators];
      }
      return new Node("exportdefaultdeclaration", { declaration: converted });
    }
    const source = this.field(ts, "source");
    if (this.has(ts, "*") || ts.children.some((c) => c.type === "namespace_export")) {
      const made = new Node("exportalldeclaration", { source: this.literal(source!) });
      made.exportKind = this.pre.type_exports.has(this.at(ts)) || item(kids, 1).type === "type" ? "type" : "value";
      const namespace = this.named(ts).find((c) => c.type === "namespace_export") ?? null;
      if (namespace !== null) {
        const exported = item(this.named(namespace), 0);
        made.exported = exported.type === "string" ? this.literal(exported) : this.identifier(exported);
      }
      made.attributes = this.export_attributes(ts);
      return made;
    }
    const made = new Node("exportnameddeclaration");
    if (declaration !== null) {
      const converted = this.statement(declaration);
      if (decorators.length > 0 && converted.branch === "classdeclaration") {
        converted.decorators = [...decorators, ...converted.decorators];
      }
      made.declaration = converted;
      made.exportKind = ["tsinterfacedeclaration", "tstypealiasdeclaration"].includes(converted.branch)
        || converted.declare ? "type" : "value";
      return made;
    }
    made.exportKind = item(kids, 1).type === "type" ? "type" : "value";
    const clause = item(this.named(ts).filter((c) => c.type === "export_clause"), 0);
    made.specifiers = this.named(clause).map((s) => this.export_specifier(s));
    if (source !== null) {
      made.source = this.literal(source);
      made.attributes = this.export_attributes(ts);
    }
    return made;
  }

  /** The attributes of `export ... from "m" with { ... }`, which the pre-pass blanked: tree-sitter-typescript
   * reads an import's alone. They are read back as an import's, `import "m" with { ... }`. */
  export_attributes(ts: TS): Node[] | null {
    const written = this.pre.attributes.get(this.at(ts));
    if (written === undefined) return null;
    const [source, end] = written;
    const [converter, root] = this.reparsed("import " + this.origin.slice(source, end), source - "import ".length);
    if (root.hasError) throw new Invalid(ts.type); // attributes that do not parse, `with { a: `
    const clause = item(converter.named(item(converter.named(root), 0)).filter((c) => c.type === "import_attribute"), 0);
    return converter.attributes(clause);
  }

  /** `export default function ...` or `export default class ...`, which are declarations, unnamed: a named one
   * is a declaration to tree-sitter-typescript too. */
  default_declaration(ts: TS): Node {
    if (ts.type === "class") {
      const made = this.new_(ts, "classdeclaration");
      this.class_parts(ts, made);
      return made;
    }
    const made = this.new_(ts, "functiondeclaration", { isAsync: this.has(ts, "async"),
      generator: ts.type === "generator_function", body: this.block(this.require(ts, "body")) });
    this.signature(ts, made);
    return made;
  }

  export_specifier(ts: TS): Node {
    const name = this.require(ts, "name");
    const local = name.type === "string" ? this.literal(name) : this.identifier(name);
    const alias = this.field(ts, "alias") ?? name;
    const exported = alias.type === "string" ? this.literal(alias) : this.identifier(alias);
    const kind = item(this.kids(ts), 0).type === "type" ? "type" : "value";
    return new Node("exportspecifier", { exportKind: kind, local, exported });
  }

  /** `declare ...`, or `declare global { ... }`. */
  ambient_declaration(ts: TS): Node {
    const inner = item(this.named(ts), 0);
    if (inner.type === "statement_block") {
      return new Node("tsmoduledeclaration", { declare: true, moduleKind: "global",
        id: new Node("identifier", { name: "global" }), body: this.module_block(inner) });
    }
    const made = this.convert(inner);
    made.declare = true;
    return made;
  }

  module_block(ts: TS): Node {
    return new Node("tsmoduleblock", { body: this.listed(ts.children, (s) => this.statement(s),
      item(ts.children, 0)) });
  }

  module(ts: TS, kind: string | null = null): Node {
    const name = this.require(ts, "name");
    const keyword = kind ?? (ts.type === "internal_module" ? "namespace" : "module");
    const made = new Node("tsmoduledeclaration", { moduleKind: keyword,
      id: name.type === "string" ? this.literal(name) : this.entity_name(name) });
    const body = this.field(ts, "body");
    made.body = body === null ? null : this.module_block(body);
    return made;
  }

  module_statement(ts: TS): Node {
    return this.module(ts);
  }

  type_alias_declaration(ts: TS): Node {
    const value = this.require(ts, "value");
    const made = new Node("tstypealiasdeclaration", { id: this.identifier(this.require(ts, "name")),
      typeAnnotation: value.type === "type_identifier" && this.text(value) === "intrinsic"
        ? new Node("tsintrinsickeyword") : this.type(value) });
    const parameters = this.field(ts, "type_parameters");
    if (parameters !== null) made.typeParameters = this.type_parameters(parameters);
    return made;
  }

  interface_declaration(ts: TS): Node {
    const made = new Node("tsinterfacedeclaration", { id: this.identifier(this.require(ts, "name")) });
    const parameters = this.field(ts, "type_parameters");
    if (parameters !== null) made.typeParameters = this.type_parameters(parameters);
    const clause = this.named(ts).find((c) => c.type === "extends_type_clause") ?? null;
    if (clause !== null) made.extends = this.named(clause).map((t) => new Node("tsinterfaceheritage", this.heritage(t)));
    const body = this.require(ts, "body");
    made.body = new Node("tsinterfacebody", { body: this.unlined(this.listed(body.children,
      (m) => this.type_member(m), item(body.children, 0))) });
    return made;
  }

  enum_declaration(ts: TS): Node {
    const body = this.require(ts, "body");
    const made = new Node("tsenumdeclaration", { const: this.has(ts, "const"),
      id: this.identifier(this.require(ts, "name")) });
    made.body = new Node("tsenumbody", { members: this.listed(body.children,
      (m) => this.guarded(m, (e) => this.enum_member(e)), item(body.children, 0)) });
    return made;
  }

  enum_member(ts: TS): Node {
    if (ts.type === "ERROR") throw new Invalid(ts.type); // what tree-sitter skipped where a member stands, which
    // `key` would read as a name
    if (ts.type === "enum_assignment") {
      const [key, computed] = this.key(this.require(ts, "name"));
      return this.new_(ts, "tsenummember", { computed, id: key,
        initializer: this.expression(this.require(ts, "value")) });
    }
    const [key, computed] = this.key(ts);
    return this.new_(ts, "tsenummember", { computed, id: key });
  }

  // Bindings and patterns: `TypeScript Patterns` terms

  /** What a declaration or a parameter binds: a name or a destructuring pattern. */
  binding(ts: TS): Node {
    if (ts.type === "identifier" || ts.type === "undefined") return this.identifier(ts);
    return this.target(ts);
  }

  /** An assignment's or a binding's target, which tree-sitter-typescript writes as a pattern; an `error` term
   * where it is an expression no pattern may be (`f() = 1`). */
  target(ts: TS): Node {
    if (ts.type === "array_pattern") return new Node("arraypattern", { elements: this.elements(ts, (e) => this.target(e)) });
    if (ts.type === "object_pattern") {
      return new Node("objectpattern", { properties: this.named(ts).map((p) => this.pattern_property(p)) });
    }
    if (ts.type === "assignment_pattern") {
      return new Node("assignmentpattern", { left: this.target(this.require(ts, "left")),
        right: this.expression(this.require(ts, "right")) });
    }
    if (ts.type === "rest_pattern") return new Node("restelement", { argument: this.target(item(this.named(ts), 0)) });
    if (ts.type === "identifier" || ts.type === "undefined") return this.identifier(ts);
    const made = this.expression(ts);
    return PATTERNS.has(made.branch) ? made : this.invalid(ts);
  }

  pattern_property(ts: TS): Node {
    if (ts.type === "rest_pattern") return new Node("restelement", { argument: this.target(item(this.named(ts), 0)) });
    if (ts.type === "shorthand_property_identifier_pattern") {
      return new Node("property", { propertyKind: "init", key: this.identifier(ts), shorthand: true,
        value: this.identifier(ts) });
    }
    if (ts.type === "object_assignment_pattern") { // `{ a = 1 }`, whose left is always a shorthand name
      const left = this.require(ts, "left");
      const value = new Node("assignmentpattern", { left: this.identifier(left),
        right: this.expression(this.require(ts, "right")) });
      return new Node("property", { propertyKind: "init", key: this.identifier(left), shorthand: true, value });
    }
    const [key, computed] = this.key(this.require(ts, "key"));
    return new Node("property", { propertyKind: "init", key, computed, value: this.target(this.require(ts, "value")) });
  }

  /** The elements of an array or an array pattern, with an `elision` for each hole. */
  elements(ts: TS, convert: (ts: TS) => Node): Node[] {
    const out: Node[] = [];
    let pending = true; // a comma now leaves a hole
    for (const c of this.kids(ts).slice(1, -1)) {
      if (c.type === ",") {
        if (pending) out.push(new Node("elision"));
        pending = true;
      } else {
        out.push(convert(c));
        pending = false;
      }
    }
    return out;
  }

  // Expressions: `TypeScript5` terms

  expression(ts: TS): Node {
    return this.term(ts, EXPRESSIONS);
  }

  parenthesized(ts: TS): Node {
    if (this.field(ts, "type") !== null) throw new Invalid(ts.type); // `(a: T)`, Flow's annotation in parentheses
    return new Node("parenthesizedexpression", { expression: this.expression(item(this.named(ts), 0)) });
  }

  sequence(ts: TS): Node {
    return new Node("sequenceexpression", { expressions: this.named(ts).map((k) => this.expression(k)) });
  }

  array(ts: TS): Node {
    return new Node("arrayexpression", { elements: this.elements(ts, (e) => this.element(e)) });
  }

  element(ts: TS): Node {
    if (ts.type === "spread_element") {
      return new Node("spreadelement", { argument: this.expression(item(this.named(ts), 0)) });
    }
    return this.expression(ts);
  }

  object(ts: TS): Node {
    const properties: Node[] = [];
    for (const p of this.named(ts)) {
      if (p.type === "spread_element") {
        properties.push(this.element(p));
      } else if (p.type === "shorthand_property_identifier") {
        properties.push(new Node("property", { propertyKind: "init", key: this.identifier(p), shorthand: true,
          value: this.identifier(p) }));
      } else if (p.type === "pair") {
        const [key, computed] = this.key(this.require(p, "key"));
        properties.push(new Node("property", { propertyKind: "init", key, computed,
          value: this.expression(this.require(p, "value")) }));
      } else {
        properties.push(this.object_method(p)); // a method_definition
      }
    }
    return new Node("objectexpression", { properties });
  }

  object_method(ts: TS): Node {
    const modifiers = this.tokens_before(ts, "name");
    const [key, computed] = this.key(this.require(ts, "name"));
    const value = new Node("functionexpression", { isAsync: modifiers.has("async"), generator: modifiers.has("*"),
      block: this.block(this.require(ts, "body")) });
    this.signature(ts, value);
    const kind = modifiers.has("get") ? "get" : modifiers.has("set") ? "set" : "init";
    return new Node("property", { propertyKind: kind, key, computed, method: kind === "init", value });
  }

  function_expression(ts: TS): Node {
    const made = new Node("functionexpression", { isAsync: this.has(ts, "async"),
      generator: ts.type === "generator_function" || this.has(ts, "*"), block: this.block(this.require(ts, "body")) });
    const name = this.field(ts, "name");
    made.id = name === null ? null : this.identifier(name);
    this.signature(ts, made);
    return made;
  }

  arrow_function(ts: TS): Node {
    const kids = this.kids(ts);
    if (item(kids, 0).type === "async" && ends_line(this.between(item(kids, 0).endIndex, item(kids, 1).startIndex))) {
      throw new Invalid(ts.type); // a line ends after `async`: no arrow, but a call of `async`
    }
    const made = new Node("arrowfunctionexpression", { isAsync: this.has(ts, "async") });
    const parameter = this.field(ts, "parameter");
    if (parameter !== null) made.params = [this.identifier(parameter)];
    else this.signature(ts, made);
    const body = this.require(ts, "body");
    if (body.type === "statement_block") made.block = this.block(body);
    else made.body = this.expression(body);
    return made;
  }

  class_expression(ts: TS): Node {
    const made = new Node("classexpression");
    this.class_parts(ts, made);
    const body = made.body;
    delete made.body;
    made.classBody = body;
    return made;
  }

  /** A template; one no tag holds is invalid where an escape is one TypeScript rejects, which a tagged one may
   * hold (`tag`\unicode``). */
  template(ts: TS): Node {
    const [quasis, expressions] = this.template_parts(ts, "template_substitution", (e) => this.expression(e));
    if (ts.parent === null || ts.parent.type !== "call_expression" || this.field(ts.parent, "arguments")?.id !== ts.id) {
      if (!quasis.every((q) => [...q.raw.matchAll(ESCAPE)].every((m: RegExpExecArray) => escaped(m[1]!)))) {
        throw new Invalid(ts.type);
      }
    }
    return new Node("templateliteral", { quasis, expressions });
  }

  /** The texts of a template and what is substituted between them. */
  template_parts(ts: TS, holder: string, convert: (ts: TS) => Node): [Node[], Node[]] {
    const quasis: Node[] = [];
    const values: Node[] = [];
    let at = ts.startIndex + 1; // past the backtick, a UTF-16 unit
    for (const part of this.named(ts)) {
      if (part.type !== holder) continue;
      quasis.push(new Node("templateelement", { raw: this.written_between(at, part.startIndex) }));
      values.push(convert(item(this.named(part), 0)));
      at = part.endIndex;
    }
    quasis.push(new Node("templateelement", { raw: this.written_between(at, ts.endIndex - 1), tail: true }));
    return [quasis, values];
  }

  member_expression(ts: TS): Node {
    const typed = this.typed_member(ts);
    if (typed !== null) return typed;
    return this.link(ts);
  }

  /** `x as A.B.C`, which tree-sitter-typescript reads as `(x as A.B).C`: a member of an `as` or `satisfies`
   * expression without parentheses, whose names belong to its type. null for any other member. */
  typed_member(ts: TS): Node | null {
    const names: TS[] = [];
    let node = ts;
    while (node.type === "member_expression" && this.field(node, "optional_chain") === null) {
      names.unshift(this.require(node, "property"));
      node = this.require(node, "object");
    }
    if (!["as_expression", "satisfies_expression"].includes(node.type) || this.named(node).length !== 2) return null;
    const [expression, type_] = this.named(node) as [TS, TS];
    let last = type_; // in `x as A | B.C.D`, the names continue the last type of the union
    while (["union_type", "intersection_type"].includes(last.type)) last = item(this.named(last), -1);
    if (!["type_identifier", "nested_type_identifier"].includes(last.type)) return null;
    const converted = this.type(type_);
    let reference = converted;
    while (["tsuniontype", "tsintersectiontype"].includes(reference.branch)) reference = item(reference.types as Node[], -1);
    let name = reference.typeName;
    for (const n of names) name = new Node("tsqualifiedname", { left: name, right: this.identifier(n) });
    reference.typeName = name;
    const branch = node.type === "as_expression" ? "tsasexpression" : "tssatisfiesexpression";
    return new Node(branch, { expression: this.expression(expression), typeAnnotation: converted });
  }

  /** A member, a call or a non-null assertion, and whether an optional link (`?.`) is in its chain. */
  chain(ts: TS): [Node, boolean] {
    if (ts.type === "member_expression") {
      const [target, optional] = this.chain(this.require(ts, "object"));
      const link = this.field(ts, "optional_chain") !== null;
      const [key] = this.key(this.require(ts, "property"));
      return [new Node("memberexpression", { object: target, optional: link, property: key }), optional || link];
    }
    if (ts.type === "subscript_expression") {
      const [target, optional] = this.chain(this.require(ts, "object"));
      const link = this.field(ts, "optional_chain") !== null;
      return [new Node("memberexpression", { object: target, optional: link, computed: true,
        property: this.expression(this.require(ts, "index")) }), optional || link];
    }
    if (ts.type === "call_expression" && this.require(ts, "arguments").type !== "template_string"
      && this.require(ts, "function").type !== "import") {
      const constructed = this.constructed(ts);
      if (constructed !== null) return [constructed, false];
      let [target, optional] = this.chain(this.require(ts, "function"));
      const link = this.has(ts, "?.") || ts.children.some((c) => c.type === "optional_chain");
      const mark = ts.children.find((c) => c.type === "?." || c.type === "optional_chain");
      const blanked = mark === undefined ? null : this.blanked(mark);
      if (blanked !== null) { // `f<T>?.()`, which instantiates `f` and calls it
        target = new Node("tsinstantiationexpression", { expression: target, typeArguments: blanked });
      }
      const made = new Node("callexpression", { callee: target, optional: link,
        arguments: this.arguments(this.require(ts, "arguments")) });
      const typeArguments = this.field(ts, "type_arguments");
      if (typeArguments !== null) made.typeArguments = this.type_arguments(typeArguments);
      return [made, optional || link];
    }
    if (ts.type === "non_null_expression") {
      const inner = item(this.named(ts), 0);
      if (inner.type === "binary_expression") return [this.non_null_last(this.expression(inner)), false];
      const [target, optional] = this.chain(inner);
      return [new Node("tsnonnullexpression", { expression: target }), optional];
    }
    return [this.expression(ts), false];
  }

  /** `new a!.b()`, which tree-sitter-typescript reads as a call, `(new a)!.b()`, whose chain a `new` without
   * arguments heads: TypeScript's `new (a!.b)()`, the call's arguments the `new`'s. null for any other call. */
  constructed(ts: TS): Node | null {
    let node = this.require(ts, "function");
    while (["member_expression", "subscript_expression", "non_null_expression"].includes(node.type)) {
      node = item(this.named(node), 0);
    }
    if (node.type !== "new_expression" || this.field(node, "arguments") !== null
      || node.id === this.require(ts, "function").id) {
      return null;
    }
    const callee = this.expression(this.require(ts, "function"));
    let holder = callee;
    const held = (n: Node): string => (n.branch === "memberexpression" ? "object" : "expression");
    while (holder[held(holder)].branch !== "newexpression") holder = holder[held(holder)];
    const name = held(holder);
    const made = holder[name];
    holder[name] = made.callee;
    const typeArguments = this.field(ts, "type_arguments");
    return new Node("newexpression", { callee, arguments: this.arguments(this.require(ts, "arguments")),
      typeArguments: made.typeArguments ?? (typeArguments === null ? null : this.type_arguments(typeArguments)) });
  }

  /** A call's arguments; a hole among them, which tree-sitter-typescript reads (`f(a,,b)`), is invalid. */
  arguments(ts: TS): Node[] {
    const made = this.elements(ts, (e) => this.element(e));
    if (made.some((a) => a.branch === "elision")) throw new Invalid(ts.type);
    return made;
  }

  /** `node` with its last operand asserted non-null: `a ?? b!` is `a ?? (b!)`, which tree-sitter-typescript
   * reads as `(a ?? b)!`. */
  non_null_last(node: Node): Node {
    if (node.branch === "binaryexpression" || node.branch === "logicalexpression") {
      node.right = this.non_null_last(node.right);
      return node;
    }
    return new Node("tsnonnullexpression", { expression: node });
  }

  link(ts: TS): Node {
    const [made, optional] = this.chain(ts);
    return optional ? new Node("chainexpression", { expression: made }) : made;
  }

  call(ts: TS): Node {
    const function_ = this.require(ts, "function");
    const arguments_ = this.require(ts, "arguments");
    if (arguments_.type === "template_string") {
      if (this.optional(function_)) throw new Invalid(ts.type); // `a?.b`x``: an optional chain tags no template
      const made = new Node("taggedtemplateexpression", { tag: this.expression(function_),
        quasi: this.template(arguments_) });
      made.typeArguments = this.blanked(arguments_); // `f<T>`x``'s
      return made;
    }
    if (function_.type === "import") {
      const values = this.named(arguments_).map((a) => this.expression(a));
      return new Node("importexpression", { phase: this.pre.deferred.has(this.at(ts)) ? "defer" : null,
        source: item(values, 0), options: values.length > 1 ? values[1] : null });
    }
    return this.link(ts);
  }

  /** The type arguments before `ts`, a template or a `?.`, which the pre-pass blanked, read back as a type's,
   * `_<T>`; null where it blanked none. */
  blanked(ts: TS): Node | null {
    const blanked = this.pre.arguments.get(this.at(ts));
    if (blanked === undefined) return null;
    const [offset, written] = blanked;
    const [converter, root] = this.reparsed("type _=_" + written, offset - "type _=_".length);
    if (root.hasError) throw new Invalid(ts.type); // type arguments that do not parse, `<=>`
    const value = converter.require(item(converter.named(root), 0), "value");
    return converter.type_arguments(converter.require(value, "type_arguments"));
  }

  /** Whether an optional link (`?.`) is in the chain that `ts` ends, outside parentheses. */
  optional(ts: TS): boolean {
    while (["member_expression", "subscript_expression", "call_expression", "non_null_expression"].includes(ts.type)) {
      if (this.has(ts, "?.") || ts.children.some((c) => c.type === "optional_chain")) return true;
      ts = item(this.named(ts), 0);
    }
    return false;
  }

  new_expression(ts: TS): Node {
    const constructor = this.require(ts, "constructor");
    if (this.optional(constructor)) throw new Invalid(ts.type); // `new a?.b()`: an optional chain constructs nothing
    if (this.field(ts, "arguments") === null && constructor.type === "call_expression"
      && this.require(constructor, "function").type === "new_expression") {
      // `new new a()()`, which tree-sitter-typescript reads as `new ((new a())())`: the call's arguments are
      // the outer `new`'s, `new (new a())()`
      const made = new Node("newexpression", { callee: this.expression(this.require(constructor, "function")),
        arguments: this.arguments(this.require(constructor, "arguments")) });
      const typeArguments = this.field(constructor, "type_arguments");
      made.typeArguments = typeArguments === null ? null : this.type_arguments(typeArguments);
      return made;
    }
    const made = new Node("newexpression", { callee: this.expression(constructor) });
    const arguments_ = this.field(ts, "arguments");
    if (arguments_ !== null) made.arguments = this.arguments(arguments_);
    const typeArguments = this.field(ts, "type_arguments");
    if (typeArguments !== null) made.typeArguments = this.type_arguments(typeArguments);
    return made;
  }

  meta_property(ts: TS): Node {
    const [meta, property] = unpack(this.text(ts).replaceAll(" ", "").split("."), 2);
    return new Node("metaproperty", { meta: new Node("identifier", { name: meta }),
      property: new Node("identifier", { name: property }) });
  }

  update(ts: TS): Node {
    const operator = this.require(ts, "operator");
    const argument = this.require(ts, "argument");
    return new Node("updateexpression", { operator: this.text(operator), prefix: operator.startIndex < argument.startIndex,
      argument: this.expression(argument) });
  }

  unary(ts: TS): Node {
    return new Node("unaryexpression", { operator: this.text(this.require(ts, "operator")),
      argument: this.expression(this.require(ts, "argument")) });
  }

  binary(ts: TS): Node {
    const operator = this.text(this.require(ts, "operator"));
    const left = this.require(ts, "left");
    const converted = left.type === "private_property_identifier"
      ? new Node("privateidentifier", { name: this.text(left).slice(1) }) : this.expression(left);
    const right = this.expression(this.require(ts, "right"));
    if (left.type === "as_expression" || left.type === "satisfies_expression") {
      return this.binary_last(converted, operator, right);
    }
    return new Node(["&&", "||", "??"].includes(operator) ? "logicalexpression" : "binaryexpression",
      { left: converted, operator, right });
  }

  /** `left operator right`, where `left` was an `as` or `satisfies` expression that `typed_last` moved onto its
   * last operand: `a || b as T && c` is `a || (b as T && c)`, which tree-sitter-typescript reads as
   * `((a || b) as T) && c`. The operator applies to that last operand when it binds tighter than `left`'s. */
  binary_last(left: Node, operator: string, right: Node): Node {
    if ((left.branch === "binaryexpression" || left.branch === "logicalexpression")
      && BINDS.get(left.operator)! < BINDS.get(operator)!) {
      left.right = this.binary_last(left.right, operator, right);
      return left;
    }
    return new Node(["&&", "||", "??"].includes(operator) ? "logicalexpression" : "binaryexpression",
      { left, operator, right });
  }

  assignment(ts: TS): Node {
    if (this.has(ts, "using")) throw new Invalid(ts.type); // a `using` declaration where only an expression stands:
    // invalid syntax
    const operator = this.field(ts, "operator");
    return new Node("assignmentexpression", { left: this.target(this.require(ts, "left")),
      operator: operator === null ? "=" : this.text(operator), right: this.expression(this.require(ts, "right")) });
  }

  ternary(ts: TS): Node {
    return new Node("conditionalexpression", { test: this.expression(this.require(ts, "condition")),
      consequent: this.expression(this.require(ts, "consequence")),
      alternate: this.expression(this.require(ts, "alternative")) });
  }

  yield_(ts: TS): Node {
    const kids = this.named(ts);
    return new Node("yieldexpression", { delegate: this.has(ts, "*"),
      argument: kids.length > 0 ? this.expression(kids[0]!) : null });
  }

  /** `node` with `as type` (or `satisfies type`) applied to its last operand when that binds tighter than its
   * operator: `a ?? b as T` is `a ?? (b as T)`, which tree-sitter-typescript reads as `(a ?? b) as T`. */
  typed_last(node: Node, branch: string, type_: Node): Node {
    if ((node.branch === "binaryexpression" || node.branch === "logicalexpression")
      && LOOSER_THAN_AS.has(node.operator)) {
      node.right = this.typed_last(node.right, branch, type_);
      return node;
    }
    return new Node(branch, { expression: node, typeAnnotation: type_ });
  }

  type_assertion(ts: TS): Node {
    const [typeArguments, expression] = unpack(this.named(ts), 2) as [TS, TS];
    const written = this.named(typeArguments); // none in `<const>x`, whose `const` tree-sitter-typescript reads as a
    // token
    return new Node("tstypeassertion", { typeAnnotation: written.length > 0 ? this.type(written[0]!)
      : new Node("tstypereference", { typeName: new Node("identifier", { name: "const" }) }),
    expression: this.expression(expression) });
  }

  instantiation(ts: TS): Node {
    return new Node("tsinstantiationexpression", { expression: this.expression(item(this.named(ts), 0)),
      typeArguments: this.type_arguments(this.require(ts, "type_arguments")) });
  }

  // Types: `TypeScript Types` terms

  /** A `type_annotation` (`: type`), or a return type: `: x is T`, `: asserts x`. */
  annotation(ts: TS): Node {
    if (ts.type === "type_predicate_annotation" || ts.type === "asserts_annotation") {
      return new Node("tstypeannotation", { typeAnnotation: this.predicate(item(this.named(ts), 0)) });
    }
    return new Node("tstypeannotation", { typeAnnotation: this.type(item(this.named(ts), 0)) });
  }

  predicate(ts: TS): Node {
    if (ts.type === "asserts") {
      const inner = item(this.named(ts), 0);
      if (inner.type === "type_predicate") {
        const made = this.predicate(inner);
        made.asserts = true;
        return made;
      }
      return new Node("tstypepredicate", { asserts: true, parameterName: this.predicate_name(inner) });
    }
    const type_ = this.require(ts, "type");
    return new Node("tstypepredicate", { parameterName: this.predicate_name(this.require(ts, "name")),
      typeAnnotation: new Node("tstypeannotation", { typeAnnotation: this.type(type_) }) });
  }

  predicate_name(ts: TS): Node {
    return ts.type === "this" ? new Node("tsthistype") : this.identifier(ts);
  }

  type(ts: TS): Node {
    return this.term(ts, TYPES);
  }

  predefined(ts: TS): Node {
    const text = this.text(ts).split(/\s+/).filter((w) => w !== "").join(" ");
    if (text === "unique symbol") {
      return new Node("tstypeoperator", { operator: "unique", typeAnnotation: new Node("tssymbolkeyword") });
    }
    return new Node(KEYWORD_TYPES.get(text)!);
  }

  /** The type `keyof` applies to, `readonly` where the pre-pass blanked it: `keyof readonly T[]`. */
  keyed(ts: TS): Node {
    const made = this.type(ts);
    return this.pre.readonly.has(this.at(ts)) ? new Node("tstypeoperator", { operator: "readonly", typeAnnotation: made })
      : made;
  }

  /** A mapped type without a type, `{ [K in T] }`, which the pre-pass made a name: read back as one with a type,
   * `{ [K in T]: _ }`, without it. */
  valueless(ts: TS): Node {
    const start = this.at(ts);
    const [converter, root] = this.reparsed("type _=" + this.origin.slice(start, this.pre.mapped.get(start)!) + ":_}",
      start - "type _=".length);
    const made = converter.type(converter.require(item(converter.named(root), 0), "value"));
    made.body = null;
    return made;
  }

  type_reference(ts: TS): Node {
    if (this.pre.mapped.has(this.at(ts))) return this.valueless(ts);
    const keyword = KEYWORD_TYPES.get(this.text(ts));
    if (keyword !== undefined && this.text(ts) !== "intrinsic") return new Node(keyword); // tree-sitter-typescript
    // reads `bigint` as a name
    return this.import_or_reference(ts);
  }

  generic(ts: TS): Node {
    const name = this.require(ts, "name");
    const typeArguments = this.require(ts, "type_arguments");
    return this.import_type(name, typeArguments) ?? new Node("tstypereference", { typeName: this.entity_name(name),
      typeArguments: this.type_arguments(typeArguments) });
  }

  type_arguments(ts: TS): Node {
    return new Node("tstypeparameterinstantiation", { params: this.named(ts).map((t) => this.type(t)) });
  }

  type_parameters(ts: TS): Node {
    return new Node("tstypeparameterdeclaration", { params: this.named(ts).map((p) => this.type_parameter(p)) });
  }

  type_parameter(ts: TS): Node {
    const name = this.require(ts, "name");
    const variance = this.pre.variance.get(this.at(name)) ?? new Set<string>();
    const made = new Node("tstypeparameter", { const: this.has(ts, "const"),
      isIn: variance.has("in") || this.has(ts, "in"),
      isOut: variance.has("out") || ts.children.some((c) => c.type === "out"), name: this.identifier(name) });
    const constraint = this.field(ts, "constraint");
    if (constraint !== null) made.constraint = this.type(item(this.named(constraint), 0));
    const default_ = this.field(ts, "value");
    if (default_ !== null) made.default = this.type(item(this.named(default_), 0));
    return made;
  }

  literal_type(ts: TS): Node {
    const inner = item(this.named(ts), 0);
    if (inner.type === "unary_expression") return new Node("tsliteraltype", { literal: this.expression(inner) });
    if (inner.type === "null") return new Node("tsnullkeyword");
    if (inner.type === "undefined") return new Node("tsundefinedkeyword");
    return new Node("tsliteraltype", { literal: this.literal(inner) });
  }

  function_type(ts: TS): Node {
    const made = new Node("tsfunctiontype");
    const parameters = this.field(ts, "type_parameters");
    if (parameters !== null) made.typeParameters = this.type_parameters(parameters);
    made.params = this.parameters(this.require(ts, "parameters"));
    const returns = this.require(ts, "return_type");
    made.returnType = new Node("tstypeannotation", { typeAnnotation: ["type_predicate", "asserts"].includes(returns.type)
      ? this.predicate(returns) : this.type(returns) });
    return made;
  }

  constructor_type(ts: TS): Node {
    const made = new Node("tsconstructortype", { abstract: this.has(ts, "abstract") });
    const parameters = this.field(ts, "type_parameters");
    if (parameters !== null) made.typeParameters = this.type_parameters(parameters);
    made.params = this.parameters(this.require(ts, "parameters"));
    made.returnType = new Node("tstypeannotation", { typeAnnotation: this.type(this.require(ts, "type")) });
    return made;
  }

  tuple_type(ts: TS): Node {
    const out: Node[] = [];
    for (const element of this.named(ts)) {
      if (element.type === "required_parameter" || element.type === "optional_parameter") {
        const name = this.require(element, "name");
        const annotation = item(this.named(this.require(element, "type")), 0);
        if (name.type === "rest_pattern") {
          const member = new Node("tsnamedtuplemember", { label: this.identifier(item(this.named(name), 0)),
            elementType: this.type(annotation) });
          out.push(new Node("tsresttype", { typeAnnotation: member }));
          continue;
        }
        out.push(new Node("tsnamedtuplemember", { label: this.identifier(name),
          optional: element.type === "optional_parameter", elementType: this.type(annotation) }));
      } else {
        out.push(this.type(element));
      }
    }
    return new Node("tstupletype", { elementTypes: out });
  }

  object_type(ts: TS): Node {
    const members = this.named(ts);
    if (members.length === 1 && members[0]!.type === "index_signature"
      && this.named(members[0]!).some((c) => c.type === "mapped_type_clause")) {
      return this.mapped(members[0]!);
    }
    return new Node("tstypeliteral", { members: this.unlined(this.listed(ts.children, (m) => this.type_member(m),
      item(ts.children, 0))) });
  }

  /** A mapped type: its constraint its `value` and its type its `body`, as `TypeScript Types` has them. */
  mapped(ts: TS): Node {
    const clause = item(this.named(ts).filter((c) => c.type === "mapped_type_clause"), 0);
    const made = new Node("tsmappedtype", { key: this.identifier(this.require(clause, "name")),
      value: this.type(this.require(clause, "type")) });
    const alias = this.field(clause, "alias");
    if (alias !== null) made.nameType = this.type(alias);
    const sign = this.field(ts, "sign");
    if (this.kids(ts).some((c) => c.type === "readonly")) {
      made.readonly = (sign !== null && sign.startIndex < clause.startIndex ? this.text(sign) : "") + "readonly";
    }
    const annotation = this.require(ts, "type");
    made.optional = new Map([["adding_type_annotation", "+?"], ["omitting_type_annotation", "-?"],
      ["opting_type_annotation", "?"]]).get(annotation.type) ?? null;
    made.body = this.type(item(this.named(annotation), 0)); // tree-sitter-typescript reads none without one
    return made;
  }

  type_member(ts: TS): Node {
    if (ts.type === "property_signature") {
      const modifiers = this.tokens_before(ts, "name");
      const [key, computed] = this.key(this.require(ts, "name"));
      const made = new Node("tspropertysignature", { readonly: modifiers.has("readonly"),
        static: modifiers.has("static"), key, computed, optional: this.has(ts, "?") });
      const annotation = this.field(ts, "type");
      if (annotation !== null) made.typeAnnotation = this.annotation(annotation);
      return made;
    }
    if (ts.type === "method_signature") {
      const modifiers = this.tokens_before(ts, "name");
      const [key, computed] = this.key(this.require(ts, "name"));
      const made = new Node("tsmethodsignature", {
        methodKind: modifiers.has("get") ? "get" : modifiers.has("set") ? "set" : "method",
        key, computed, optional: this.has(ts, "?") });
      this.signature(ts, made);
      return made;
    }
    if (ts.type === "call_signature" || ts.type === "construct_signature") {
      const made = new Node(ts.type === "call_signature" ? "tscallsignaturedeclaration"
        : "tsconstructsignaturedeclaration");
      this.signature(ts, made);
      return made;
    }
    return this.index_signature(ts);
  }

  type_query(ts: TS): Node {
    const inner = item(this.named(ts), 0);
    if (inner.type === "instantiation_expression") {
      const name = item(this.named(inner), 0);
      return new Node("tstypequery", { exprName: this.import_type(name) ?? this.entity_name(name),
        typeArguments: this.type_arguments(this.require(inner, "type_arguments")) });
    }
    return new Node("tstypequery", { exprName: this.import_type(inner) ?? this.entity_name(inner) });
  }

  /** The import at the root of the dotted name `ts`, `import('m').a.b`, and the names after it; null if it has
   * none. The import is a call, or the name the pre-pass put in its place. */
  import_root(ts: TS): [TS, TS[]] | null {
    const names: TS[] = [];
    let node = ts;
    while (["member_expression", "nested_identifier", "nested_type_identifier"].includes(node.type)) {
      if (node.type === "nested_type_identifier") {
        names.unshift(this.require(node, "name"));
        node = this.require(node, "module");
      } else {
        names.unshift(this.require(node, "property"));
        node = this.require(node, "object");
      }
    }
    if (node.type === "call_expression" && this.require(node, "function").type === "import") return [node, names];
    if ((node.type === "identifier" || node.type === "type_identifier") && this.pre.imports.has(this.at(node))) {
      return [node, names];
    }
    return null;
  }

  /** `import('m').a.b<arguments>` as a type; null if `ts` is not rooted at an import. */
  import_type(ts: TS, typeArguments: TS | null = null): Node | null {
    const root = this.import_root(ts);
    if (root === null) return null;
    const [call, names] = root;
    const made = new Node("tsimporttype", this.import_call(call));
    let qualifier: Node | null = null;
    for (const name of names) {
      const right = this.identifier(name);
      qualifier = qualifier === null ? right : new Node("tsqualifiedname", { left: qualifier, right });
    }
    made.qualifier = qualifier;
    if (typeArguments !== null) made.typeArguments = this.type_arguments(typeArguments);
    return made;
  }

  /** The source and options of `import(source, options)`: a call, or the name the pre-pass put in its place,
   * whose text is parsed again. */
  import_call(ts: TS): Record<string, Node | null> {
    if (ts.type === "call_expression") {
      const values = this.named(this.require(ts, "arguments"));
      return { source: this.expression(item(values, 0)),
        options: values.length > 1 ? this.expression(values[1]!) : null };
    }
    const [converter, root] = this.reparsed(this.written(ts), this.at(ts));
    const call = item(converter.named(item(converter.named(root), 0)), 0);
    return converter.import_call(call);
  }

  /** `text`, written for a part of the source, parsed as a program of its own: the converter that places it where
   * the part was written, `shift` past its own offsets, and the program's tree. */
  reparsed(text: string, shift: number): [Converter, TS] {
    const source = new Source(text);
    const tree = PARSERS.get(false)!.parse(source.data)!;
    return [new Converter(source, new Prepared(), shift, this.origin), tree.rootNode];
  }

  /** A type that is `import('m').a.b`, or a type reference. */
  import_or_reference(ts: TS): Node {
    return this.import_type(ts) ?? new Node("tstypereference", { typeName: this.entity_name(ts) });
  }

  template_type(ts: TS): Node {
    const [quasis, types] = this.template_parts(ts, "template_type", (t) => this.type(t));
    return new Node("tstemplateliteraltype", { quasis, types });
  }

  infer(ts: TS): Node {
    const kids = this.named(ts);
    const parameter = new Node("tstypeparameter", { name: this.identifier(item(kids, 0)) });
    if (kids.length > 1) parameter.constraint = this.type(kids[1]!);
    return new Node("tsinfertype", { typeParameter: parameter });
  }

  lookup(ts: TS): Node {
    const [objectType, indexType] = unpack(this.named(ts), 2) as [TS, TS];
    return new Node("tsindexedaccesstype", { objectType: this.type(objectType), indexType: this.type(indexType) });
  }

  /** `readonly T`, which binds tighter than `|` and `&`: tree-sitter-typescript reads `readonly A[] | B` as
   * `readonly (A[] | B)`. */
  readonly(ts: TS): Node {
    const inner = item(this.named(ts), 0);
    if (inner.type === "union_type" || inner.type === "intersection_type") return this.readonly_first(inner);
    return new Node("tstypeoperator", { operator: "readonly", typeAnnotation: this.type(inner) });
  }

  /** The union or intersection `ts`, with its first member made readonly. */
  readonly_first(ts: TS): Node {
    const members = this.named(ts);
    const branch = ts.type === "union_type" ? "tsuniontype" : "tsintersectiontype";
    let types: Node[];
    if (item(members, 0).type === ts.type) {
      types = this.readonly_first(members[0]!).types;
    } else {
      types = [new Node("tstypeoperator", { operator: "readonly", typeAnnotation: this.type(members[0]!) })];
    }
    types.push(...members.slice(1).map((m) => this.type(m))); // a union groups to the left: only its first may be one
    return new Node(branch, { types });
  }

  // JSX: `TypeScript5`'s JSX kinds and their helpers

  jsx_element(ts: TS): Node {
    if (ts.type === "jsx_self_closing_element") {
      const opening = new Node("jsxopeningelement", { selfClosing: true });
      this.jsx_tag(ts, opening);
      return new Node("jsxelement", { openingElement: opening });
    }
    const open_tag = this.require(ts, "open_tag");
    const close_tag = this.require(ts, "close_tag");
    const children = this.jsx_children(open_tag, close_tag, this.named(ts).filter((c) => c.id !== open_tag.id
      && c.id !== close_tag.id && c.type !== "jsx_text" && c.type !== "html_character_reference"));
    if (this.field(open_tag, "name") === null) {
      return new Node("jsxfragment", { openingFragment: new Node("jsxopeningfragment"), children,
        closingFragment: new Node("jsxclosingfragment") });
    }
    const opening = new Node("jsxopeningelement");
    this.jsx_tag(open_tag, opening);
    const closing = new Node("jsxclosingelement", { name: this.jsx_name(this.require(close_tag, "name")) });
    return new Node("jsxelement", { openingElement: opening, children, closingElement: closing });
  }

  jsx_tag(ts: TS, made: Node): void {
    made.name = this.jsx_name(this.require(ts, "name"));
    const typeArguments = this.field(ts, "type_arguments");
    if (typeArguments !== null) made.typeArguments = this.type_arguments(typeArguments);
    made.attributes = [];
    for (const attribute of this.fields(ts, "attribute")) {
      if (attribute.type === "jsx_expression") {
        made.attributes.push(new Node("jsxspreadattribute",
          { argument: this.expression(item(this.named(item(this.named(attribute), 0)), 0)) }));
        continue;
      }
      const [name, ...value] = this.named(attribute);
      const converted = new Node("jsxattribute", { name: this.jsx_name(name!) });
      if (value.length > 0) {
        const inner = value[0]!;
        converted.value = inner.type === "string" ? this.jsx_string(inner) : this.jsx_child(inner);
      }
      made.attributes.push(converted);
    }
  }

  /** An attribute's string, whose value is its text between its quotes: JSX does not unescape it. */
  jsx_string(ts: TS): Node {
    const text = this.text(ts);
    return new Node("literal", { value: scalar(text.slice(1, -1)), text, quote: text[0] });
  }

  jsx_name(ts: TS): Node {
    if (ts.type === "member_expression") {
      return new Node("jsxmemberexpression", { object: this.jsx_name(this.require(ts, "object")),
        property: this.jsx_name(this.require(ts, "property")) });
    }
    if (ts.type === "jsx_namespace_name") {
      const [namespace, name] = unpack(this.named(ts), 2) as [TS, TS];
      return new Node("jsxnamespacedname", { namespace: this.jsx_name(namespace), name: this.jsx_name(name) });
    }
    return new Node("jsxidentifier", { name: this.text(ts) });
  }

  /** An element's children: its elements and expressions, and the text between them, as written. Text is
   * whatever lies between the others: tree-sitter-typescript leaves out the text that is only whitespace, and
   * splits the rest at character references (`&amp;`). */
  jsx_children(open_tag: TS, close_tag: TS, nodes: TS[]): Node[] {
    const out: Node[] = [];
    let at = open_tag.endIndex;
    for (const ts of [...nodes, close_tag]) {
      if (ts.startIndex > at) out.push(new Node("jsxtext", { raw: this.between(at, ts.startIndex) }));
      if (ts.id !== close_tag.id) out.push(this.jsx_child(ts));
      at = ts.endIndex;
    }
    return out;
  }

  /** An element's child or an attribute's value, but text, which `jsx_children` reads. */
  jsx_child(ts: TS): Node {
    if (ts.type === "jsx_expression") {
      const inner = this.named(ts);
      if (inner.length === 0) {
        return new Node("jsxexpressioncontainer", { expression: new Node("jsxemptyexpression") });
      }
      if (inner[0]!.type === "spread_element") {
        return new Node("jsxspreadchild", { expression: this.expression(item(this.named(inner[0]!), 0)) });
      }
      return new Node("jsxexpressioncontainer", { expression: this.expression(inner[0]!) });
    }
    return this.expression(ts);
  }
}

/** Each method, as `Converter`'s, by the node type it converts. */
const methods = (table: Record<string, (this: Converter, ts: TS) => any>): Map<string, Method> =>
  new Map(Object.entries(table).map(([type, method]) => [type, (self: Converter, ts: TS) => method.call(self, ts)]));

/** A `break` or a `continue`, with its label. */
const jump = (branch: string) => function (this: Converter, ts: TS): Node {
  const label = this.field(ts, "label");
  return new Node(branch, { label: label === null ? null : this.identifier(label) });
};

/** A statement that holds nothing but its kind. */
const simple = (branch: string) => function (this: Converter, _ts: TS): Node {
  return new Node(branch);
};

/** `expression as type` or `expression satisfies type`. */
const typed = (branch: string) => function (this: Converter, ts: TS): Node {
  const kids = this.named(ts);
  const expression = item(kids, 0);
  const converted = kids.length === 1 || kids[1]!.type === "const" // `as const`
    ? new Node("tstypereference", { typeName: new Node("identifier", { name: "const" }) }) : this.type(kids[1]!);
  const inner = this.expression(expression);
  if (expression.type === "binary_expression") return this.typed_last(inner, branch, converted);
  return new Node(branch, { expression: inner, typeAnnotation: converted });
};

/** A union or an intersection, whose nested ones of the same kind flatten. */
const flat = (branch: string) => function convert(this: Converter, ts: TS): Node {
  const types: Node[] = [];
  for (const t of this.named(ts)) {
    if (t.type === ts.type) {
      types.push(...convert.call(this, t).types);
      continue;
    }
    const converted = this.type(t);
    if (t.type === "readonly_type" && converted.branch === branch) types.push(...converted.types); // its own operand
    // was a union
    else types.push(converted);
  }
  return new Node(branch, { types });
};

const C = Converter.prototype;

const STATEMENTS: Map<string, Method> = methods({
  expression_statement: C.expression_statement, lexical_declaration: C.lexical_declaration,
  variable_declaration: C.variable_declaration, return_statement: C.return_statement,
  throw_statement: C.throw_statement, if_statement: C.if_statement, while_statement: C.while_statement,
  do_statement: C.do_statement, with_statement: C.with_statement, for_statement: C.for_statement,
  for_in_statement: C.for_in_statement, switch_statement: C.switch_statement, try_statement: C.try_statement,
  labeled_statement: C.labeled_statement, break_statement: jump("breakstatement"),
  continue_statement: jump("continuestatement"), empty_statement: simple("emptystatement"),
  debugger_statement: simple("debuggerstatement"), statement_block: C.block,
  function_declaration: C.function_declaration, generator_function_declaration: C.function_declaration,
  function_signature: C.function_signature, class_declaration: C.class_declaration,
  abstract_class_declaration: C.class_declaration, import_statement: C.import_statement,
  import_alias: C.import_alias, export_statement: C.export_statement,
  ambient_declaration: C.ambient_declaration, module: C.module_statement,
  internal_module: C.module_statement, type_alias_declaration: C.type_alias_declaration,
  interface_declaration: C.interface_declaration, enum_declaration: C.enum_declaration,
});

const EXPRESSIONS: Map<string, Method> = methods({
  identifier(ts) {
    return this.pre.imports.has(this.at(ts)) ? new Node("importexpression", this.import_call(ts)) : this.identifier(ts);
  },
  undefined: (_ts) => new Node("identifier", { name: "undefined" }),
  number: C.literal, string: C.literal, true: C.literal, false: C.literal, null: C.literal, regex: C.literal,
  this: (_ts) => new Node("thisexpression"), super: (_ts) => new Node("super"),
  parenthesized_expression: C.parenthesized, sequence_expression: C.sequence, array: C.array, object: C.object,
  function_expression: C.function_expression, generator_function: C.function_expression,
  arrow_function: C.arrow_function, class: C.class_expression, template_string: C.template,
  member_expression: C.member_expression, subscript_expression: C.member_expression,
  call_expression: C.call, non_null_expression: C.link, new_expression: C.new_expression,
  meta_property: C.meta_property, update_expression: C.update, unary_expression: C.unary,
  await_expression(ts) {
    return new Node("awaitexpression", { argument: this.expression(item(this.named(ts), 0)) });
  },
  binary_expression: C.binary, assignment_expression: C.assignment, augmented_assignment_expression: C.assignment,
  ternary_expression: C.ternary, yield_expression: C.yield_,
  as_expression: typed("tsasexpression"), satisfies_expression: typed("tssatisfiesexpression"),
  type_assertion: C.type_assertion, instantiation_expression: C.instantiation,
  array_pattern: C.target, object_pattern: C.target, jsx_element: C.jsx_element, jsx_self_closing_element: C.jsx_element,
});

const TYPES: Map<string, Method> = methods({
  predefined_type: C.predefined, type_identifier: C.type_reference, identifier: C.type_reference,
  nested_type_identifier: C.import_or_reference, generic_type: C.generic, member_expression: C.import_or_reference,
  this_type: (_ts) => new Node("tsthistype"),
  parenthesized_type(ts) {
    return new Node("tsparenthesizedtype", { typeAnnotation: this.type(item(this.named(ts), 0)) });
  },
  literal_type: C.literal_type,
  array_type(ts) {
    return new Node("tsarraytype", { elementType: this.type(item(this.named(ts), 0)) });
  },
  tuple_type: C.tuple_type, union_type: flat("tsuniontype"), intersection_type: flat("tsintersectiontype"),
  function_type: C.function_type, constructor_type: C.constructor_type, object_type: C.object_type,
  index_type_query(ts) {
    return new Node("tstypeoperator", { operator: "keyof", typeAnnotation: this.keyed(item(this.named(ts), 0)) });
  },
  readonly_type: C.readonly, lookup_type: C.lookup, type_query: C.type_query, template_literal_type: C.template_type,
  conditional_type(ts) {
    return new Node("tsconditionaltype", { checkType: this.type(this.require(ts, "left")),
      extendsType: this.type(this.require(ts, "right")), trueType: this.type(this.require(ts, "consequence")),
      falseType: this.type(this.require(ts, "alternative")) });
  },
  infer_type: C.infer,
  optional_type(ts) {
    return new Node("tsoptionaltype", { typeAnnotation: this.type(item(this.named(ts), 0)) });
  },
  rest_type(ts) {
    return new Node("tsresttype", { typeAnnotation: this.type(item(this.named(ts), 0)) });
  },
  type_predicate: C.predicate, asserts: C.predicate, call_expression: C.import_or_reference,
  const: (_ts) => new Node("tstypereference", { typeName: new Node("identifier", { name: "const" }) }),
  // Python's `template_type` entry is left out: tree-sitter-typescript puts a `template_type` only within a
  // `template_literal_type`, whose parts `template_parts` reads, so no input reaches it
});

// --- The transaction ---

/** Where the first lone surrogate in `text` is, as a character offset, or null where there is none. */
function surrogate(text: string): number | null {
  const found = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.exec(text);
  return found === null ? null : [...text.slice(0, found.index)].length;
}

/** The callback of the transaction that writes `text`, TypeScript 5 source, as the program at `path` in the
 * workspace, read with the `tsx` grammar where `path` ends `.tsx`: given to `store.transaction`, or, with `store`, to
 * `store.Mutations.OfTransaction`. Throws `ParseError` only for text that is no text, a lone surrogate (which no
 * encoding writes), now, before any transaction: invalid syntax is kept (`Programs.TypeScript5.Error`, the dialects'
 * `error` and `missing`). */
export function parse(text: string, path: string, store: any = null): (txn: any) => any {
  const at = surrogate(text);
  if (at !== null) { // a lone surrogate
    const before = [...text].slice(0, at);
    const line = before.filter((ch) => ch === "\n").length + 1;
    throw new ParseError("not text: a lone surrogate", line, at - (before.lastIndexOf("\n") + 1) + 1);
  }
  let source = new Source(text);
  const parser = PARSERS.get(path.endsWith(".tsx"))!;
  let tree = parser.parse(source.data)!;
  const [cleaned, prepared] = prepare(text, tree.rootNode, source);
  if (cleaned !== text) {
    source = new Source(text, cleaned);
    tree = parser.parse(source.data)!;
  }
  const [hashbang, statements] = new Converter(source, prepared).program(tree.rootNode);
  const body = write(statements);

  return (txn: any): any => {
    const symbols = {
      ws: store !== null ? store.registered("Programs.Framework.Workspace") : txn.Programs.Framework.Workspace,
      program: store !== null ? store.registered(`${LANGUAGE}.Program`) : txn.Programs.TypeScript5.Program };
    return txn.uid(path).mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
      .symbols(symbols)
      .spec([
        (_: any) => _.ws.files({ [path]: (e: any) => e.file(_.program) }),
        (_: any) => (hashbang !== null ? _.program.body(body).hashbang(hashbang) : _.program.body(body)),
      ])]))]);
  };
}
