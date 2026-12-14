/**
 * Parse: C source text as the transaction that writes its translation unit, delegating to tree-sitter-c.
 *
 * `parse(text, path)` reads `text` at once, keeping what does not parse as invalid syntax, and gives the transaction's
 * callback, which a caller executes, `store.transaction(parse(text, path))`, or builds to write it,
 * `Plain.ToPlain(store).Transaction(store.Mutations.OfTransaction(parse(text, path, store)))`. Executed in a store holding
 * the installs (`C.INSTALLS`: mbse-expressions' `Framework`, `C`, `C Types` and `C Preprocessor`, then
 * `Programs.Framework.Model` and `Programs.C`), it is one upsert, `uid(path)`, whose symbols bind the workspace (`ws`, its
 * singleton `Programs.Framework.TheWorkspace`) and the translation unit (`unit`); its spec puts the unit in the
 * workspace's `files` by `path` and writes its tree, the unit's `body`, as one value: each declaration and statement a
 * branch of `Programs.C.Statement`, holding its properties, its line and the statements of its blocks, nested (stage 3's
 * design, "the whole tree as values"). Its frame binds the unit, and assigns it its tree.
 *
 * As the port decided ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#stage-4-c-and-cpp)),
 * the whole tree is values: statements and declarations are `Programs.C`'s kinds (`Statements`), value objects nested in
 * the unit's `body`; expressions are mbse-expressions' `C` terms, a declaration's specifiers, declarators and attributes
 * `C Types`' helpers, and directives `C Preprocessor` terms, nested values too, written through the builders with their
 * concrete syntax as far as the dialects keep it: parentheses written in the source (`parenthesizedexpression`), and a
 * literal's spelling (`text`, `prefix`, `quote`, `base`, `separators`, `suffix`). Where a term holds statements or
 * declarations, its property holds them, as the user decided ("the crossover should be modeled as a property of T_A"): a
 * statement expression's `block`, a struct's or a union's `members`, and a conditional directive's `group`.
 * tree-sitter-c builds a concrete syntax tree; `_Converter` rewrites it one node type at a time.
 *
 * Reused from mbse-programs 0.3 (`Ccpp/_Parser.py`), as it was but for tree-sitter-c's node types, which 0.3 read with
 * tree-sitter-cpp: the source and its offsets (`_Source`), counted in characters (code points), never bytes, so that every
 * implementation reports the same line; a `case` or `default` label labeling the first statement tree-sitter lists after
 * it, the others following it; comments' attachment; and specifiers in source order, declarators inside out. Its rules,
 * the user's, apply as TypeScript5's `Parse` applies them: the pre-pass (`_prepare`) and the converter's corrections,
 * extended to each place listed below.
 *
 * **Where tree-sitter-c 0.24.2 departs from C.** As the user decided, "Parser discrepancies from the language spec should
 * be clearly enumerated and have preprocessing passes as has been done elsewhere": each place where tree-sitter-c 0.24.2,
 * its latest release, reads C (ISO/IEC 9899:2011, 2018 and 2024, C11, C17 and C23, with the GNU extensions 0.3 kept)
 * otherwise than C does is listed here, with the edition that brought the construct where it is recent, and how `parse`
 * handles it. Where tree-sitter cannot parse a construct, the pre-pass rewrites the text so that it can, keeping every
 * other character where it was, records what it rewrote (`_Prepared`), and the converter puts the construct back as the
 * model holds it, reading the part it rewrote from the text as written where it is an expression, a type name or an
 * attribute. Where tree-sitter parses it wrongly, the converter corrects it, or the pre-pass rewrites it, in every text.
 * The pre-pass rewrites what tree-sitter cannot parse only where it found an error, and the text is parsed again where it
 * rewrote any. Where tree-sitter reads what C rejects, the converter keeps it invalid syntax.
 *
 * What tree-sitter-c cannot parse, which the pre-pass rewrites:
 *
 * 1. **`_BitInt(N)`** (C23), `unsigned _BitInt(8) x`: made a name as long, the converter making it a `bitintspecifier`
 *    whose `width` it reads back from the text.
 * 2. **`typeof` of an expression** (C23; GNU's `__typeof__` and `__typeof`), `typeof(a + 1) x`, `typeof_unqual(f())`,
 *    which tree-sitter takes only of a type name: the operand made a name as long, the converter reading it back as an
 *    expression.
 * 3. **`_Atomic(T)`** (C11), the atomic type specifier, which tree-sitter takes for the qualifier `_Atomic` and a cast:
 *    made a name as long, the converter making it an `atomictypespecifier` whose type it reads back.
 * 4. **Type inference** (C23), `auto x = 1;`, `static auto y = 2;`, which tree-sitter reads with `x` a type and no
 *    declarator: `auto` rewritten `int`, as long, the converter making it `auto` again.
 * 5. **Standard attributes after `struct`, `union` or `enum`** (C23), `struct [[deprecated]] s {}`, **GNU attributes
 *    between its name and its body**, `struct s __attribute__((packed)) {}`, **and standard attributes after an
 *    enumerator's name**, `A [[deprecated]] = 1`: blanked, the converter reading them back into the specifier's or the
 *    enumerator's `attributes` (which print after the keyword, where GNU's mean the same); **and standard attributes
 *    after a pointer's `*`**, `int * [[a]] p`, read back into the pointer declarator's.
 * 6. **GNU attributes after a declarator** but a function's, `int x __attribute__((aligned(16))) = 0;`: blanked, the
 *    converter reading them back into the `attributes` of the declarator they follow (the innermost but its pointers and
 *    parentheses, whose attributes print where the source wrote these).
 * 7. **`static_assert` among a struct's or a union's members** (C11): blanked, the converter listing the declaration
 *    again among the members.
 * 8. **An enumeration's underlying type of several specifiers** (C23), `enum e : unsigned char {`: made a name as long,
 *    the converter reading the type name back into the specifier's `base`.
 * 9. **GNU's case ranges**, `case 1 ... 3:`: `... 3` blanked, the converter reading the range's end back into the
 *    label's `last`.
 * 10. **A `switch` whose body is no compound statement**, `switch (x) case 1: f();`, which C allows: `switch` rewritten
 *     `while`, as long, the converter making it a `switch` again; the statements after the label's, which tree-sitter
 *     reads as the label's too, follow the `switch`.
 * 11. **GNU's computed `goto`**, `goto *p;`: `goto` blanked and `*` rewritten `+`, the converter making the expression
 *     statement it parses a `GotoStatement` whose `target` is `p`.
 * 12. **The null directive**, `#` alone on its line: blanked, the converter listing an `otherdirective` with no name
 *     again where it stood.
 * 13. **Digraphs** (C95), `<: :> <% %> %: %:%:`: rewritten as the tokens they spell, `[ ] { } # ##`, as the model holds
 *     them, as 0.3 normalized them.
 * 14. **GNU's asm label before what initializes a declarator, or before GNU attributes**, `register int r asm("r1") =
 *     3;`, `int x asm("x2") __attribute__((unused));`: blanked, the converter reading it back into the `asm` of the
 *     identifier's declarator it follows (C Types' `AsmLabel`); the attributes after it are the declarator's, as in 6.
 *     Among a struct's members, where GCC takes none, it is kept as tree-sitter reads it.
 * 15. **`_Pragma("...")` where a statement, a declaration, a member or an enumerator stands** (C99, kept by C11 to C23),
 *     without a `;` after it, `_Pragma("once") int x;`, the pragma operator, a `#pragma` directive written within a
 *     line: which it reads as a call missing its `;`, or cannot read at all among a struct's members or an enumeration's
 *     enumerators: blanked, the converter listing a `Directive` holding C Preprocessor's `pragmaexpression` where it
 *     stood, and among enumerators the term itself, as the dialect holds them *(agent: a directive, as `#pragma` is,
 *     since it stands for one)*. Within an initializer's braces, or after a label, it is kept as tree-sitter reads it.
 * 16. **`__has_include` of a header's name** (C23), `#if __has_include(<h>)`, `__has_include("h")`, in an `#if` or an
 *     `#elif`, which it reads as comparisons and errors, or an error: the header's name blanked, the converter reading it
 *     back, C Preprocessor's `hasincludeexpression` (its `path`, and `system` where it is `<h>`); of a macro,
 *     `__has_include(M)`, which it reads as a call, the `macro` of one, as C++'s `Parse` reads it (its 18).
 *
 * What tree-sitter-c misreads, which the pre-pass rewrites:
 *
 * 17. **`_Thread_local`** (C11), which it reads as a type's name: rewritten `thread_local`, as long, the converter
 *     spelling it as written.
 * 18. **`_Complex` and `_Imaginary`** (C99, kept by C11 to C23), which it reads as types' names or declarators:
 *     rewritten `const`, as long, the converter making each a `primitivetypespecifier` as written.
 *
 * What tree-sitter-c misreads, which the converter corrects:
 *
 * 19. **`typeof` of a type name** (C23), `typeof(int *) x`, which it reads as a macro's type specifier: a
 *     `typeofspecifier` holding a `typeid`.
 * 20. **Keywords and type names**: `_Bool`, `_Float16` to `_Float128x`, `_Decimal32` to `_Decimal128`, `__int128`,
 *     `__float128` and `__auto_type`, which it reads as types' names, and the library's typedefs `size_t`, `int32_t`,
 *     `char16_t` and their like, which it reads as keywords: a `primitivetypespecifier` for a keyword, a
 *     `namedtypespecifier` for a name, as 0.3 had them.
 * 21. **An unnamed bit-field**, `int : 3;`, which it reads with a missing name: a `MemberDeclarator` without a
 *     declarator.
 * 22. **A label ending a block** (C23), `l: }`, which it reads with a missing `;`: a label without a statement, as
 *     it reads `case 1: }`.
 * 23. **GNU attributes on a null statement**, `__attribute__((fallthrough));`, which it reads as an error and `;`: an
 *     `AttributedStatement`.
 * 24. **`NULL`**, which it reads as a null constant like `nullptr`: the macro's name, a `variable`; `nullptr` (C23) a
 *     `constant`.
 * 25. **A type name as a macro's argument**, `va_arg(ap, int)`, which it reads as a variable named `int`: a `typeid`,
 *     where the argument is a type's keyword.
 * 26. **`defined X`**, without parentheses, read as `defined(X)`, its one form in the model (0.3's normalization); and
 *     GNU's obsolete designator `x: 1`, read as `.x = 1`.
 * 27. **An attribute declaration** (C23), `[[fallthrough]];`, which it reads as an empty statement with attributes: an
 *     `AttributeDeclaration`, at file scope as within a block.
 * 28. **`static_assert(x, "m");` and `_Static_assert`** (C11; without a message, C23), which it reads as a call, an
 *     expression statement: a `StaticAssertDeclaration`.
 * 29. **GNU's labels as values**, `&&l`, which it reads as `&(&l)`, the address of an address: C's
 *     `labeladdressexpression`, its `label` the label's name.
 * 30. **`_Pragma("...")` within an expression**, which it reads as a call of a function named `_Pragma`: C Preprocessor's
 *     `pragmaexpression`, its `operand` the string literal, as written; with a `;` after it, where a statement stands, an
 *     `ExpressionStatement` holding it, as written.
 * 31. **GNU's asm label**, `int x asm("r1");`, `int f(void) __asm__("f2");`, which it reads as a declarator of its own
 *     after the one it labels, or within a function's declarator: the `asm` of the identifier's declarator it labels (C
 *     Types' `AsmLabel`, its `keyword` as written and its `label` the string literal).
 *
 * What tree-sitter-c reads but C rejects, which the converter keeps invalid syntax (an `Error`, or an `error` term):
 *
 * 32. **Statements at file scope**, `x = 1;`, `;`, `{}`: C's translation unit holds declarations alone.
 * 33. **C++'s linkage specification**, `extern "C" { ... }`, and **Microsoft's extensions** 0.3 did not keep: calling
 *     conventions (`__cdecl`), pointer modifiers (`__ptr32`, `__based`) and structured exceptions (`__try`).
 * 34. **Literals C rejects**: an octal one with a digit 8 or 9 (`08`), a suffix C has not (`1uu`, `1.0ff`), and an
 *     escape of no character (`'\x'`). GNU's imaginary constants (`1.0i`) tree-sitter cannot read either: an `Error`.
 * 35. **A conditional directive's closing or continuing line where none is open**, `#endif` alone, which it reads as an
 *     other directive.
 * 36. **A macro's use that is no C syntax**, `FOO(T) x;` (a macro's type specifier other than `typeof`), and a type
 *     specifier tree-sitter reads but C has not.
 * 37. **A function's definition whose declarator declares no function**, `int m { return 0; }` and `int (*m)[3] {}`,
 *     which it reads as a function's definition: an `Error`.
 * 38. **GNU's asm label on a function's definition**, `int f(void) asm("g") { ... }`, which GCC takes on a declaration
 *     alone: an `Error`; a second asm label, `int x asm("a") asm("b");`, which it cannot read, as its recovery
 *     leaves it.
 * 39. **`_Pragma` of what is no one string literal**, `_Pragma(x)`, `_Pragma("a" "b")`, and **`&&` of what is no
 *     label's name**, `&&(l)`: an `error` term within an expression, an `Error` where an item stands.
 *
 * What stays as tree-sitter-c reads it:
 *
 * 40. **Typedef names and other names**, `T * x;` (a declaration or a product), `(T)*x` (a cast or a product),
 *     `typeof(x)` and `_Alignof(x)` (of a type or of an expression): which a text is depends on whether `T` names a
 *     type, which the declarations before it decide, outside the grammar. Read as tree-sitter decides.
 * 41. **A conditional directive that splits a construct**, `#ifdef A` opening a block that `#endif` closes after it:
 *     no tree of either the directives or the statements, the preprocessor not run. Kept as tree-sitter's recovery
 *     leaves it: invalid syntax, as written.
 * 42. **Trigraphs** (`??=`), which C11 and C17 replace before all else, within strings too, and C23 removed: which a
 *     text means depends on its edition. Kept as tree-sitter reads them, invalid syntax where they spell punctuation.
 *
 * Decided here *(agent, for review)*:
 *
 * - **Schemas, resolved through the transaction or the store**, as TypeScript5's `Parse`: `parse(text, path, store)` for
 *   a bare builder.
 * - **What is absent is absent.** A property tree-sitter's tree gives no value, an empty list, or a flag that is false is
 *   not written.
 * - **A literal's value** is what C reads its spelling as: an integer's (an int, `0` octal, as C's grammar spells it), a
 *   floating literal's (a float; beyond the largest, infinity), a character's code (an int, each escape its own number,
 *   unbounded: `L'\xffffffff'` is 4294967295, whether it fits its type the ABI's to say, at the call; of several
 *   characters, each shifted in after the one before it, as GCC reads them), a string's characters, its escapes decoded
 *   (an escape beyond Unicode's last code point taken modulo it, as a string's value is text: a gap, reported), and
 *   C23's `true`
 *   and `false`, with its spelling, `text`, and what the spelling encodes: `prefix`, `quote`, `base`, `separators`,
 *   `suffix`.
 * - **Positions**: each statement's, declaration's, member declaration's, directive's, comment's and error's line is
 *   written as its `line`; an expression has none.
 *
 * Invalid syntax is kept, never raised, as the user decided for every language, as far as tree-sitter-c's recovery
 * allows; what the pre-pass rewrites is no longer invalid, and what remains after it is:
 *
 * - **Where a statement, a declaration or a member declaration stands**, an `Error` (`Programs.C.Error`), with its line:
 *   tree-sitter skipped it (`ERROR`), or it holds invalid syntax no term holds (a `MISSING` token, as in `if (a {}`), or
 *   it is a construct the converter cannot hold. Its `text` is as written, before the pre-pass; its `body`, the
 *   statements tree-sitter read within it, each block's statements among them, flattened.
 * - **Within an expression**, the dialect's `error` term, the innermost that holds an `ERROR` or a construct the dialect
 *   cannot hold: its `text` as written, its `terms` each `C` expression tree-sitter read within it.
 * - **`MISSING`**: where an expression stands, the dialect's `missing` term, its `kind` the node type tree-sitter
 *   expected; a token makes what holds it invalid as above.
 * - **`ParseError`** is raised only for text that is no text, a lone surrogate, which no encoding writes.
 *
 */

import { Expressions } from "@mbse/expressions/C/Expressions";
import { Schemas } from "@mbse/schemas/Framework";
import type { Node as TS, Parser, Tree } from "web-tree-sitter";

import { ParseError } from "../Framework/Errors.js";
import { WORKSPACE } from "../Framework/Model.js";
import { parser } from "../Framework/_TreeSitter.js";

export { ParseError, WORKSPACE };

const { SUFFIXES } = Expressions;

const PARSER: Parser = await parser("tree-sitter-c/tree-sitter-c.wasm");

const LANGUAGE = "Programs.C";
const TERM = "Expressions.Framework.Term"; // the framework's union of dialects: a condition's, an item's, a recovered term's

// C's keywords that name types, as 0.3's `PrimitiveKeyword` lists them, and GNU's `__auto_type`
const PRIMITIVES = new Set([
  "void", "char", "bool", "_Bool", "short", "int", "long", "signed", "unsigned", "float", "double", "_Complex",
  "_Imaginary", "_Decimal32", "_Decimal64", "_Decimal128", "_Float16", "_Float32", "_Float64", "_Float128",
  "_Float32x", "_Float64x", "_Float128x", "__int128", "__float128", "__auto_type"]);
const CV = new Set(["const", "volatile", "restrict", "_Atomic", "__restrict", "__restrict__", "_Nonnull", "_Nullable",
  "__const", "__volatile__"]);
const TYPEOFS = ["typeof", "typeof_unqual", "__typeof__", "__typeof"];
const ATTRIBUTES = ["__attribute__", "__attribute"];
export const _DIGRAPHS: ReadonlyMap<string, string> = new Map(Object.entries({
  "<:": "[ ", ":>": "] ", "<%": "{ ", "%>": "} ", "%:": "# ", "%:%:": "## " }));
const ASM = ["asm", "__asm__", "__asm"];
/** The words before an `asm`, or before the `(` of a `)` before it, that end no declarator. */
const NOT_DECLARATORS = new Set([...PRIMITIVES, ...CV,
  "if", "while", "for", "switch", "else", "do", "return", "goto", "case", "default", "sizeof", "_Alignof", "alignof",
  "__extension__", "struct", "union", "enum", ...ATTRIBUTES, ...ASM]);
const SPECIFIER_NODES = ["struct_specifier", "union_specifier", "enum_specifier"];
const ALTERNATIVE_DIRECTIVES = ["#else", "#elif", "#endif", "#elifdef", "#elifndef"];

/** A construct the converter cannot hold, which it keeps as invalid syntax: an `Error` or an `error` term. */
export class _Invalid extends Error {
  /** Where tree-sitter found nothing invalid, only an `_Invalid` is kept, as Python's `except _Invalid` keeps it: what
   * a converter throws is read as one, and anything else, a fault of the converter's, has no `kept` and throws
   * (`TypeError`) rather than be kept *(TypeScript's catch takes no type)*. */
  kept(): void {}
}

/** `list[i]`, as Python indexes a list: from its end where `i` is negative, and throwing a `RangeError` (Python's
 * `IndexError`) where it has no such item. */
const item = <T>(list: readonly T[], i: number): T => list.with(i, list.at(i)!).at(i)!;

/** Whether `value`, a field's, is None: null, or never set. */
const none = (value: unknown): boolean => value === null || value === undefined;

/** `pattern`'s match of the whole of `text`, as Python's `fullmatch`; null where it does not match. */
const fullmatch = (pattern: globalThis.RegExp, text: string): RegExpExecArray | null =>
  new globalThis.RegExp(`^(?:${pattern.source})$`, pattern.flags.replace(/[gy]/g, "")).exec(text);

/** `pattern`'s match at the UTF-16 offset `at` of `text`, as Python's `match` with `pos`; null where none starts
 * there. */
const matched = (pattern: globalThis.RegExp, text: string, at: number): RegExpExecArray | null => {
  const sticky = new globalThis.RegExp(pattern.source, pattern.flags.replace(/[gy]/g, "") + "y");
  sticky.lastIndex = at;
  return sticky.exec(text);
};

/** The list `map` holds at `key`, set to an empty one where it holds none, as Python's `setdefault(key, [])`. */
const setdefault = <K, V>(map: Map<K, V[]>, key: K): V[] => {
  if (!map.has(key)) map.set(key, []);
  return map.get(key)!;
};

// --- Source text ---

/** The text being parsed, as given and as tree-sitter parses it (`data`, the cleaned text, a JavaScript string's UTF-16
 * units), with conversions from tree-sitter's UTF-16 offsets to character offsets and back, and from character offsets
 * to lines. The cleaned text has the same characters as the text, but for those the pre-pass rewrote. */
export class _Source {
  readonly data: string;
  /** The text's length, in characters. */
  readonly length: number;
  private readonly chars: number[] | null = null; // a unit of `data` -> its character
  private readonly bytes: number[] | null = null; // a character of `data` -> its first unit
  private readonly units: number[] | null = null; // a character of `text` -> its first unit
  private readonly ends: number[] = []; // the character offset of each `\n` in `text`

  constructor(readonly text: string, cleaned: string | null = null) {
    this.data = cleaned ?? text;
    const characters = [...text];
    this.length = characters.length;
    if (this.data.length !== characters.length) { // a character beyond the Basic Multilingual Plane takes two units
      this.chars = [];
      this.bytes = [];
      let at = 0;
      for (const ch of this.data) {
        this.bytes.push(this.chars.length);
        for (let u = 0; u < ch.length; u++) this.chars.push(at);
        at++;
      }
      this.chars.push(characters.length);
      this.bytes.push(this.chars.length - 1);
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

  /** The unit of `data` where the character at `offset` starts. */
  byte(offset: number): number {
    return this.bytes === null ? offset : this.bytes[offset]!;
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

// --- The pre-pass: what tree-sitter-c cannot parse, or misreads ---

/** What the pre-pass rewrote, by character offset: keywords it respelled (`_Thread_local`, `_Complex`, an inferred
 * declaration's `auto`, a `switch`), constructs it made names (`_BitInt(N)`, `typeof`'s operand, `_Atomic(T)`, an
 * enumeration's underlying type), attributes it blanked, by what they follow, the ends of case ranges, computed
 * `goto`s, the items it blanked where they are listed (null directives, a struct's `static_assert`s), and the headers
 * of `__has_include` it blanked. */
export class _Prepared {
  readonly keywords = new Map<number, string>(); // by its offset: the keyword as written
  readonly names = new Map<number, [string, number, number]>(); // by the name's offset: what it stands for, and the
  // span of the text to read back (`bitint`, its width; `typeof`, its operand; `atomic` and `base`, a type name)
  readonly attributes = new Map<number, [number, number][]>(); // by the offset of the keyword or the enumerator's name
  readonly after = new Map<number, [number, number][]>(); // GNU attributes, by where the declarator before them ends
  readonly ranges = new Map<number, [number, number]>(); // by the `case`: the span of its range's end
  readonly gotos = new Map<number, number>(); // by the `+` that was `*`: the `goto`'s offset
  readonly items: [number, number, number][] = []; // an item blanked: its offset, and the span to read back (a null
  // directive's and a pragma's are empty)
  readonly pragmas = new Map<number, [number, number]>(); // a `_Pragma` blanked where an item stands, by its offset:
  // the span of its operand
  readonly labels = new Map<number, [number, number]>(); // GNU's asm labels, by where the declarator before them
  // ends: the span of each
  readonly headers = new Map<number, [string, boolean]>(); // by its offset: a `__has_include`'s header, blanked, and
  // whether it is a system header's, `<h>`
}

/** `__has_include` of a header's name, `<h>` or `"h"`, which tree-sitter-c and tree-sitter-cpp cannot parse. */
const HAS_INCLUDE = /\b__has_include[ \t]*\([ \t]*(<[^>\n]*>|"[^"\n]*")[ \t]*\)/dgu;

/** The spans to blank of the headers of each `__has_include(<h>)` and `__has_include("h")` (C23, C++17) in an `#if`
 * or an `#elif` line at `start`, each header recorded by its `__has_include`'s offset *(agent: C's, so that C++'s
 * pre-pass, which lists its directives as C's does, shares it)*. */
export function _has_includes(line: string, start: number, found: _Prepared): [number, number][] {
  const spans: [number, number][] = [];
  const at = (unit: number): number => start + [...line.slice(0, unit)].length;
  for (const match of line.matchAll(HAS_INCLUDE)) {
    const header = match[1]!;
    const [opening, closing] = match.indices![1]!;
    found.headers.set(at(match.index), [[...header].slice(1, -1).join(""), header[0] === "<"]);
    spans.push([at(opening), at(closing)]);
  }
  return spans;
}

export type Token = [number, number, string];

const PUNCTUATORS = ["%:%:", "...", "<<=", ">>=", "->", "++", "--", "<<", ">>", "<=", ">=", "==", "!=", "&&", "||",
  "*=", "/=", "%=", "+=", "-=", "&=", "^=", "|=", "##", "<:", ":>", "<%", "%>", "%:"]
  .sort((a, b) => b.length - a.length);
const NUMBER = /\.?[0-9](?:[eEpP][+-]|'[0-9A-Za-z_]|[0-9A-Za-z_.])*/u;
/** A word, as Python's `[^\W\d]\w*|\$[\w$]*` reads one: `\w` a letter, a number or `_`, and `\d` a decimal digit. */
export const _WORD = /[\p{L}\p{Nl}\p{No}_][\p{L}\p{N}_]*|\$[\p{L}\p{N}_$]*/u;
const QUOTED = /(?:u8|[uUL])?(?:'(?:\\[\s\S]|[^'\\\n])*'?|"(?:\\[\s\S]|[^"\\\n])*"?)/u;

/** The tokens of `text`, as character spans and their text, without comments and directives, and the spans of its
 * directives, each from its `#` (or `%:`) to its line's end, lines continued with `\` among it. */
export function _lex(text: string): [Token[], [number, number][]] {
  const tokens: Token[] = [];
  const directives: [number, number][] = [];
  let points: number[] | null = null; // a UTF-16 unit of `text` -> its character, where they differ
  if ([...text].length !== text.length) {
    points = [];
    let at = 0;
    for (const ch of text) {
      for (let u = 0; u < ch.length; u++) points.push(at);
      at++;
    }
    points.push(at);
  }
  const point = (unit: number): number => (points === null ? unit : points[unit]!);
  let i = 0;
  const n = text.length;
  let line_start = true;
  while (i < n) {
    const ch = String.fromCodePoint(text.codePointAt(i)!);
    if (ch === "\n") {
      line_start = true;
      i = i + 1;
    } else if (" \t\r\f\v".includes(ch) || text.startsWith("\\\n", i) || text.startsWith("\\\r\n", i)) {
      i += ch !== "\\" ? 1 : 2;
    } else if (text.startsWith("//", i)) {
      while (i < n && text[i] !== "\n") i += text.startsWith("\\\n", i) ? 2 : 1;
    } else if (text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? n : end + 2;
    } else if (line_start && (ch === "#" || text.startsWith("%:", i))) {
      const start = i;
      while (i < n && text[i] !== "\n") {
        if (text.startsWith("/*", i)) { // a comment within a directive may span lines
          const end = text.indexOf("*/", i + 2);
          i = end < 0 ? n : end + 2;
        } else {
          i += text[i] === "\\" && i + 1 < n ? 2 : 1;
        }
      }
      directives.push([point(start), point(i)]);
    } else {
      line_start = false;
      let match = "'\"uUL".includes(ch) ? matched(QUOTED, text, i) : null;
      if (match !== null && match[0]) {
        tokens.push([point(i), point(i + match[0].length), match[0]]);
        i = i + match[0].length;
        continue;
      }
      match = matched(NUMBER, text, i) ?? matched(_WORD, text, i);
      if (match !== null) {
        tokens.push([point(i), point(i + match[0].length), match[0]]);
        i = i + match[0].length;
        continue;
      }
      const word = PUNCTUATORS.find((p) => text.startsWith(p, i)) ?? ch;
      tokens.push([point(i), point(i + word.length), word]);
      i += word.length;
    }
  }
  return [tokens, directives];
}

/** The index of the bracket that closes the one at `tokens[i]`; null if none does. */
export function _closing(tokens: Token[], i: number): number | null {
  let depth = 0;
  for (let j = i; j < tokens.length; j++) {
    if (["(", "[", "{", "<:", "<%"].includes(tokens[j]![2])) {
      depth += 1;
    } else if ([")", "]", "}", ":>", "%>"].includes(tokens[j]![2])) {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return null;
}

/** The index of the bracket that opens the one at `tokens[j]`; -1 if none does. */
export function _opening(tokens: Token[], j: number): number {
  let depth = 0;
  for (let i = j; i > -1; i--) {
    if ([")", "]", "}", ":>", "%>"].includes(tokens[i]![2])) {
      depth += 1;
    } else if (["(", "[", "{", "<:", "<%"].includes(tokens[i]![2])) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Whether the `asm` at `tokens[i]` follows a declarator, which it labels: a name, `]`, or a parameter list's `)`,
 * no statement's or attribute's. */
function labeling(tokens: Token[], i: number): boolean {
  let before = i > 0 ? tokens[i - 1]![2] : "";
  if (before === ")") {
    const opening = _opening(tokens, i - 1);
    before = opening > 0 ? tokens[opening - 1]![2] : "";
    return before === ")" || fullmatch(_WORD, before) !== null && !NOT_DECLARATORS.has(before);
  }
  return before === "]" || fullmatch(_WORD, before) !== null && !NOT_DECLARATORS.has(before);
}

/** Whether the `(` at `tokens[opening]` follows what heads a block: a statement's keyword, a function's declarator
 * (a name, or a `)`), not a compound literal's type. */
function headed(tokens: Token[], opening: number): boolean {
  const before = opening > 0 ? item(tokens, opening - 1)[2] : "";
  return ["if", "while", "for", "switch", ")"].includes(before) || fullmatch(_WORD, before) !== null && (
    !NOT_DECLARATORS.has(before));
}

/** Each token's innermost brace: `enum` within an enumeration's body, `struct` within a struct's or a union's,
 * `init` within an initializer's or a compound literal's, `block` within any other braces, `` outside them. */
export function _braces(tokens: Token[]): string[] {
  const out: string[] = [];
  const stack: string[] = [];
  tokens.forEach(([, , word], i) => {
    out.push(stack.length > 0 ? stack.at(-1)! : "");
    if (["{", "<%"].includes(word)) {
      let kind = "block";
      let j = i - 1;
      while (j >= 0 && ![";", "{", "}", "=", ")", "<%", "%>"].includes(tokens[j]![2])) {
        if (["struct", "union", "enum"].includes(tokens[j]![2])) {
          kind = tokens[j]![2] === "enum" ? "enum" : "struct";
          break;
        }
        j -= 1;
      }
      const before = i > 0 ? tokens[i - 1]![2] : "";
      if (kind === "block" && (before === "=" || ["{", ",", "<%"].includes(before) && out.at(-1) === "init" || (
        before === ")" && !headed(tokens, _opening(tokens, i - 1))))) {
        kind = "init";
      }
      stack.push(kind);
    } else if (["}", "%>"].includes(word) && stack.length > 0) {
      stack.pop();
    }
  });
  return out;
}

/** Whether tree-sitter read the `typeof` at `offset` as a macro's type specifier, of a type name, without error. */
function parsed_type(root: TS, source: _Source, offset: number): boolean {
  let node = root.descendantForIndex(source.byte(offset), source.byte(offset));
  while (node !== null && !["macro_type_specifier", "ERROR", "translation_unit"].includes(node.type)) {
    node = node.parent;
  }
  return node !== null && node.type === "macro_type_specifier" && !node.hasError;
}

/** Whether the `auto` at `tokens[i]` begins a declaration whose type is inferred (C23): no type's keyword follows
 * it, but qualifiers and storage classes, before a name and its `=`. */
function inferred(tokens: Token[], i: number): boolean {
  let j = i + 1;
  const skipped = new Set([...CV, "static", "constexpr", "register", "thread_local", "_Thread_local", "extern"]);
  while (j < tokens.length && skipped.has(tokens[j]![2])) j += 1;
  return (j + 1 < tokens.length && fullmatch(_WORD, tokens[j]![2]) !== null && !PRIMITIVES.has(tokens[j]![2])
    && !["struct", "union", "enum"].includes(tokens[j]![2]) && tokens[j + 1]![2] === "=");
}

/** The text with the constructs tree-sitter-c cannot parse, or misreads, rewritten, and what was rewritten. What it
 * misreads is rewritten wherever it stands; what it cannot parse only where tree-sitter found an error. */
function prepare(text: string, root: TS, source: _Source): [string, _Prepared] {
  const found = new _Prepared();
  const written = [...text];
  const chars = [...written];
  const broken = root.hasError;
  const [tokens, directives] = _lex(text);

  const blank = (start: number, end: number): void => {
    for (let p = start; p < end; p++) chars[p] = written[p] === "\n" ? "\n" : " ";
  };

  const named = (start: number, end: number): void => {
    for (let p = start; p < end; p++) chars[p] = written[p] === "\n" ? "\n" : "_";
  };

  const respell = (start: number, word: string, spelled: string): void => {
    chars.splice(start, word.length, ...spelled.padEnd(word.length));
    found.keywords.set(start, word);
  };

  for (const [start, end] of directives) {
    const line = written.slice(start, end).join("");
    if (broken && _directive_name(line) === "" && !/^(?:\/|\\)/.test(line.replace(/^[#%: \t]+/, ""))) {
      blank(start, start + (line[0] === "#" ? 1 : 2)); // the null directive, `#` alone
      found.items.push([start, start, start]);
    } else if (line.startsWith("%:")) {
      chars.splice(start, 2, ..."# ");
    }
    if (broken && ["if", "elif"].includes(_directive_name(line))) {
      for (const span of _has_includes(line, start, found)) { // `__has_include(<h>)`, `__has_include("h")` (C23)
        blank(...span);
      }
    }
  }
  const braces = _braces(tokens);
  const labels = new Map<number, number>(); // the index of an asm label's `)`, blanked: where the declarator before
  // it ends
  const pragmas = new Set<number>(); // the index of a `_Pragma`'s `)`, blanked
  for (let i = 0; i < tokens.length; i++) {
    const [start, end, word] = tokens[i]!;
    const after = i + 1 < tokens.length ? tokens[i + 1]![2] : "";
    const before = i > 0 ? tokens[i - 1]![2] : "";
    // What tree-sitter-c misreads
    if (word === "_Thread_local") {
      respell(start, word, "thread_local");
    } else if (["_Complex", "_Imaginary"].includes(word)) {
      respell(start, word, "const");
    }
    if (!broken) continue;
    // What tree-sitter-c cannot parse
    if (_DIGRAPHS.has(word)) {
      chars.splice(start, end - start, ..._DIGRAPHS.get(word)!);
    } else if (["_BitInt", "_Atomic"].includes(word) && after === "(") {
      const close = _closing(tokens, i + 1);
      if (close === null) continue; // unclosed: nothing to read back
      named(start, tokens[close]![1]);
      found.names.set(start, [word === "_BitInt" ? "bitint" : "atomic", tokens[i + 1]![1], tokens[close]![0]]);
    } else if (TYPEOFS.includes(word) && after === "(" && !parsed_type(root, source, start)) {
      const close = _closing(tokens, i + 1);
      if (close === null) continue; // unclosed: nothing to read back
      if (close > i + 2) {
        named(tokens[i + 2]![0], tokens[close]![0]);
        found.names.set(tokens[i + 2]![0], ["typeof", tokens[i + 2]![0], tokens[close]![0]]);
      }
    } else if (word === "auto" && inferred(tokens, i)) {
      respell(start, word, "int");
    } else if (["struct", "union", "enum"].includes(word) && after === "[" && i + 2 < tokens.length
      && tokens[i + 2]![2] === "[") {
      let j = i + 1;
      while (j < tokens.length && tokens[j]![2] === "[" && j + 1 < tokens.length && tokens[j + 1]![2] === "[") {
        const close = _closing(tokens, j);
        if (close === null) break; // unclosed: nothing to read back
        setdefault(found.attributes, start).push([tokens[j]![0], tokens[close]![1]]);
        blank(tokens[j]![0], tokens[close]![1]);
        j = close + 1;
      }
    } else if (["struct", "union", "enum"].includes(word) && fullmatch(_WORD, after) && i + 2 < tokens.length && (
      ATTRIBUTES.includes(tokens[i + 2]![2]))) {
      let j = i + 2;
      while (j < tokens.length && ATTRIBUTES.includes(tokens[j]![2])) {
        const close = _closing(tokens, j + 1);
        if (close === null) break; // unclosed: nothing to read back
        const following = close + 1 < tokens.length ? tokens[close + 1]![2] : "";
        if (["{", "<%", ...ATTRIBUTES].includes(following)) { // before its body
          setdefault(found.attributes, start).push([tokens[j]![0], tokens[close]![1]]);
          blank(tokens[j]![0], tokens[close]![1]);
        }
        j = close + 1;
      }
    } else if (word === "*" && after === "[" && i + 2 < tokens.length && tokens[i + 2]![2] === "[") {
      const close = _closing(tokens, i + 1); // a pointer's attributes, `* [[a]]`
      if (close === null) continue; // unclosed: nothing to read back
      setdefault(found.attributes, start).push([tokens[i + 1]![0], tokens[close]![1]]);
      blank(tokens[i + 1]![0], tokens[close]![1]);
    } else if (braces[i] === "enum" && ["{", ",", "<%"].includes(before) && after === "[" && i + 2 < tokens.length && (
      tokens[i + 2]![2] === "[")) {
      const close = _closing(tokens, i + 1);
      if (close === null) continue; // unclosed: nothing to read back
      setdefault(found.attributes, start).push([tokens[i + 1]![0], tokens[close]![1]]);
      blank(tokens[i + 1]![0], tokens[close]![1]);
    } else if (word === "_Pragma" && after === "(" && braces[i] !== "init" && (
      ["", ";", "{", "}", "<%", "%>"].includes(before) || before === "," && braces[i] === "enum"
      || pragmas.has(i - 1))) {
      const close = _closing(tokens, i + 1); // where an item stands, without `;`
      if (close === null || close + 1 < tokens.length && tokens[close + 1]![2] === ";") continue;
      pragmas.add(close);
      found.items.push([start, start, start]);
      found.pragmas.set(start, [tokens[i + 1]![1], tokens[close]![0]]);
      blank(start, tokens[close]![1]);
    } else if (["static_assert", "_Static_assert"].includes(word) && braces[i] === "struct") {
      let stop = tokens.findIndex((t, j) => j >= i && t[2] === ";");
      if (stop < 0) stop = tokens.length - 1;
      found.items.push([start, start, tokens[stop]![1]]);
      blank(start, tokens[stop]![1]);
    } else if (word === "enum") {
      let j = i + 1;
      if (j < tokens.length && fullmatch(_WORD, tokens[j]![2])) j += 1;
      if (j < tokens.length && tokens[j]![2] === ":") {
        let stop = tokens.findIndex((t, k) => k > j && ["{", ";", "<%"].includes(t[2]));
        if (stop < 0) stop = tokens.length;
        if (stop > j + 2 || stop === j + 2 && !PRIMITIVES.has(tokens[j + 1]![2])) {
          const first = tokens[j + 1]![0]; // made `int`, as long: tree-sitter-c takes
          const last = tokens[stop - 1]![1];
          blank(first, last); // a keyword alone there
          chars.splice(first, 3, ..."int");
          found.names.set(first, ["base", first, last]);
        }
      }
    } else if (word === "switch" && after === "(") {
      const close = _closing(tokens, i + 1);
      if (close === null) continue; // unclosed: nothing to read back
      if (close + 1 < tokens.length && !["{", "<%"].includes(tokens[close + 1]![2])) respell(start, word, "while");
    } else {
      _gnu(tokens, braces, i, found, labels, chars);
    }
  }
  return [chars.join(""), found];
}

/** GNU's extensions at `tokens[i]` that tree-sitter cannot parse, rewritten in `chars` and recorded in `found`: GNU
 * attributes after a declarator (6), a case range (9), a computed `goto` (11) and an asm label before what
 * initializes a declarator (14); `labels` the index of each asm label's `)` blanked, by where the declarator before
 * it ends. Shared with `Programs.Cpp.Parse`'s pre-pass, as tree-sitter-cpp cannot parse them either *(agent: moved
 * out of `_prepare` for C++'s reuse)*. */
export function _gnu(tokens: Token[], braces: string[], i: number, found: _Prepared, labels: Map<number, number>,
  chars: string[]): void {
  const [start, end, word] = tokens[i]!;
  const after = i + 1 < tokens.length ? tokens[i + 1]![2] : "";
  const before = i > 0 ? tokens[i - 1]![2] : "";

  const blank = (first: number, last: number): void => {
    for (let p = first; p < last; p++) chars[p] = chars[p] === "\n" ? "\n" : " ";
  };

  if (ATTRIBUTES.includes(word) && after === "(" && ((fullmatch(_WORD, before) || before === "]") && (
    !PRIMITIVES.has(before) && !CV.has(before) && !["struct", "union", "enum"].includes(before)) || labels.has(i - 1))) {
    const close = _closing(tokens, i + 1);
    const following = close !== null && close + 1 < tokens.length ? tokens[close + 1]![2] : "";
    if (close !== null && ["=", ",", ";", ":"].includes(following)) { // unclosed: nothing to read back
      setdefault(found.after, labels.get(i - 1) ?? tokens[i - 1]![1]).push([start, tokens[close]![1]]);
      blank(start, tokens[close]![1]);
    }
  } else if (ASM.includes(word) && after === "(" && braces[i] !== "struct" && labeling(tokens, i)) {
    const close = _closing(tokens, i + 1);
    const following = close !== null && close + 1 < tokens.length ? tokens[close + 1]![2] : "";
    if (close !== null && ["=", ",", ";", ...ATTRIBUTES].includes(following)) { // unclosed: nothing to read back
      labels.set(close, tokens[i - 1]![1]);
      found.labels.set(tokens[i - 1]![1], [start, tokens[close]![1]]);
      blank(start, tokens[close]![1]);
    }
  } else if (word === "case") {
    let depth = 0;
    let j = i + 1;
    let last: number | null = null;
    while (j < tokens.length) {
      const inner = tokens[j]![2];
      depth += ["(", "[", "?"].includes(inner) ? 1 : [")", "]"].includes(inner) ? -1 : 0;
      if (inner === ":" && depth === 0 || [";", "{", "}"].includes(inner)) break;
      if (inner === ":") depth -= 1; // a conditional's `:`
      if (inner === "..." && depth === 0) last = j;
      j += 1;
    }
    if (last !== null && j < tokens.length && tokens[j]![2] === ":") {
      found.ranges.set(start, [tokens[last + 1]![0], tokens[j - 1]![1]]);
      blank(tokens[last]![0], tokens[j - 1]![1]);
    }
  } else if (word === "goto" && after === "*") {
    blank(start, end);
    chars[tokens[i + 1]![0]] = "+";
    found.gotos.set(tokens[i + 1]![0], start);
  }
}

/** A directive's name, the word after its `#`: `` for the null directive. */
export function _directive_name(line: string): string {
  const match = /^(?:#|%:)[ \t]*([\p{L}\p{N}_]*)/u.exec(line);
  return match !== null ? match[1]! : "";
}

// --- Literals ---

const ESCAPES = new Map(Object.entries({ n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", a: "\x07", e: "\x1b",
  "\\": "\\", "'": "'", "\"": "\"", "?": "?" }));
const ESCAPE = /\\(x[0-9a-fA-F]*|[0-7]{1,3}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[\s\S])/gu;
const INTEGER = /^(?:(0[xX](?:'?[0-9a-fA-F])+|0[bB](?:'?[01])+|0(?:'?[0-7])*|[1-9](?:'?[0-9])*)([A-Za-z]*))$/;
export const _FLOATING = new globalThis.RegExp(String.raw`((?:[0-9](?:'?[0-9])*)?\.(?:[0-9](?:'?[0-9])*)?(?:[eE][+-]?[0-9]+)?|[0-9](?:'?[0-9])*[eE][+-]?`
  + String.raw`[0-9]+|0[xX](?:[0-9a-fA-F](?:'?[0-9a-fA-F])*)?\.?(?:[0-9a-fA-F](?:'?[0-9a-fA-F])*)?[pP][+-]?`
  + String.raw`[0-9]+)([A-Za-z0-9]*)`);

/** A character of the code point `code`, as Python's `chr`: a `RangeError` (Python's `ValueError`) beyond Unicode's
 * last. */
const chr = (code: bigint): string => String.fromCodePoint(Number(code));

/** A string's characters, of the text between its quotes: its escapes decoded. `RangeError` (Python's `ValueError`)
 * for an escape of no character, `\x` without digits. */
export function _unescape(body: string): string {
  const one = (_match: string, escape: string): string => {
    if (escape[0] === "x") {
      if (escape.length === 1) throw new RangeError(escape);
      return chr(BigInt(`0x${escape.slice(1)}`) % 0x110000n);
    }
    if ("01234567".includes(escape[0]!)) return chr(BigInt(`0o${escape}`));
    if ("uU".includes(escape[0]!) && escape.length > 1) return chr(BigInt(`0x${escape.slice(1)}`));
    if (["\n", "\r"].includes(escape)) return ""; // a line continued
    return ESCAPES.get(escape) ?? escape;
  };
  return body.replaceAll("\\\r\n", "").replace(ESCAPE, one);
}

/** A character constant's values, of the text between its quotes: each character's code point, each escape's own
 * number, unbounded, as written (`'\xffffffff'` is 4294967295): whether it fits the constant's type is the ABI's to
 * say, which validation applies at the call (`Check.validate_for`), not the parser *(agent)*. `RangeError` as
 * `_unescape`. */
function units(body: string): bigint[] {
  const out: bigint[] = [];
  let at = 0;
  body = body.replaceAll("\\\r\n", "");
  const codes = (text: string): bigint[] => [...text].map((ch) => BigInt(ch.codePointAt(0)!));
  for (const match of body.matchAll(ESCAPE)) {
    out.push(...codes(body.slice(at, match.index)));
    const escape = match[1]!;
    if (escape[0] === "x" || ("uU".includes(escape[0]!) && escape.length > 1)) {
      if (escape.length === 1) throw new RangeError(escape);
      out.push(BigInt(`0x${escape.slice(1)}`));
    } else if ("01234567".includes(escape[0]!)) {
      out.push(BigInt(`0o${escape}`));
    } else if (!["\n", "\r"].includes(escape)) { // a line continued is nothing
      out.push(BigInt((ESCAPES.get(escape) ?? escape).codePointAt(0)!));
    }
    at = match.index + match[0].length;
  }
  return [...out, ...codes(body.slice(at))];
}

/** A hexadecimal floating literal's value, `0x1.8p3`, correctly rounded, as Python's `float.fromhex`; beyond the
 * largest, infinity (where Python's raises `OverflowError`). */
function fromhex(digits: string): number {
  const [, whole, fraction, exponent] = /^0[xX]([0-9a-fA-F]*)\.?([0-9a-fA-F]*)[pP]([+-]?[0-9]+)$/.exec(digits)!;
  let mantissa = BigInt(`0x0${whole}${fraction}`);
  let scale = Number(exponent) - 4 * fraction!.length;
  if (mantissa === 0n) return 0;
  const top = mantissa.toString(2).length + scale; // the value is below 2 ** top, and at least 2 ** (top - 1)
  const lowest = Math.max(top - 53, -1074); // the scale of the last bit a double keeps
  if (lowest > scale) { // rounded to that bit, half to even
    const shift = BigInt(lowest - scale);
    const half = 1n << (shift - 1n);
    const rest = mantissa & ((1n << shift) - 1n);
    mantissa >>= shift;
    if (rest > half || rest === half && (mantissa & 1n) === 1n) mantissa += 1n;
    scale = lowest;
  }
  if (top > 1024) return Infinity;
  return scale < -1022 ? Number(mantissa) * 2 ** -1022 * 2 ** (scale + 1022) : Number(mantissa) * 2 ** scale;
}

/** A number's literal: its value, an int or a float, its spelling, and what the spelling encodes. `_Invalid` for one
 * C rejects: an octal one with a digit 8 or 9, or a suffix C has not. */
function number(text: string): _Node {
  const floating = fullmatch(_FLOATING, text);
  const integer = INTEGER.exec(text);
  if (integer !== null && (floating === null || !integer[2] || SUFFIXES.integer.test(integer[2]))) {
    const digits = integer[1]!.replaceAll("'", "");
    const suffix = integer[2]!;
    const base = new Map([["0x", 16n], ["0X", 16n], ["0b", 2n], ["0B", 2n]]).get(digits.slice(0, 2))
      ?? (digits.startsWith("0") ? 8n : 10n);
    if (!SUFFIXES.integer.test(suffix)) throw new _Invalid(text);
    const prefix = new Map([[16n, "0x"], [2n, "0b"], [8n, "0o"], [10n, ""]]).get(base)!;
    const value = BigInt(prefix + ([2n, 16n].includes(base) ? digits.slice(2) : digits));
    return new _Node("literal", { value: _scalar(value), text, base, separators: text.includes("'"),
      suffix: suffix || null });
  }
  if (floating === null || floating[2] && !SUFFIXES.floating.test(floating[2])) throw new _Invalid(text);
  const digits = floating[1]!.replaceAll("'", "");
  const value = ["0x", "0X"].includes(digits.slice(0, 2)) ? fromhex(digits) : Number(digits); // beyond the
  // largest: C reads it as infinity
  return new _Node("literal", { value: _scalar(value), text, separators: text.includes("'"),
    suffix: floating[2] || null });
}

/** The writer of a literal's value, a scalar. */
export function _scalar(value: unknown): (p: any) => any {
  return (p: any) => p.as_scalar(value);
}

// --- The tree, as written ---

/** A node of the tree, as the transaction writes it: the tag of its kind's branch (`binaryexpression`,
 * `ifstatement`), its properties, read and set as fields, absent ones read as undefined (None), and, where it stands
 * for the framework's union of dialects, the dialect's branch (`c`, `c_types`, `c_preprocessor`). */
export class _Node {
  declare readonly branch: string;
  declare dialect: string;
  [field: string]: any;

  constructor(branch: string, fields: Record<string, any> = {}) {
    Object.defineProperty(this, "branch", { value: branch, enumerable: false });
    Object.defineProperty(this, "dialect", { value: "c", enumerable: false, writable: true });
    Object.assign(this, fields);
  }

  of(dialect: string): _Node {
    this.dialect = dialect;
    return this;
  }
}

/** A branch of a union that names what it holds rather than its kind: a `for`'s `initializer` (`expression`). */
export class _Branch {
  constructor(readonly tag: string, readonly node: _Node) {}
}

/** The writer of what a property holds: a node, written to a union as its branch and to a value object's
 * property as its properties; a list of nodes; a branch; or a scalar, or a scalar's writer, as it is. */
export function _write(value: any): any {
  if (Array.isArray(value)) return value.map(_write);
  if (value instanceof _Branch) {
    const tag = value.tag;
    const inner = _write(value.node);
    return (union: any) => union[tag](inner);
  }
  if (!(value instanceof _Node)) return value;
  const given = Object.entries(value).filter(([, v]) => !none(v) && !(Array.isArray(v) && v.length === 0) && v !== false)
    .map(([name, v]) => [name, _write(v)] as const);
  const tag = value.branch;
  const dialect = value.dialect;

  const record = (r: any): any => {
    for (const [name, v] of given) r[name](v);
    return r;
  };

  const write = (visitor: any): any => {
    const schema = visitor.as_schema();
    if (schema instanceof Schemas.OfProperty.Data) return visitor.as_value(write); // a property: its value's visitor
    // writes it
    if (!(schema instanceof Schemas.OfUnion.Data)) return record(visitor);
    if (schema.name === TERM) return visitor[dialect](write); // the framework's union of dialects: the node's
    // dialect's branch
    return visitor[tag](record);
  };

  return write;
}

/** The identifier's declarator within `declarator`; None within an abstract one. */
export function _identifier(declarator: _Node | null | undefined): _Node | null {
  while (!none(declarator) && declarator!.branch !== "iddeclarator") declarator = declarator!.declarator;
  return declarator ?? null;
}

/** Whether a declarator is, within its parentheses, the identifier it declares. */
function named_declarator(declarator: _Node): boolean {
  while (declarator.branch === "parenthesizeddeclarator") declarator = declarator.declarator;
  return declarator.branch === "iddeclarator";
}

/** The declarator nearest the name a declarator declares, but parentheses: a function's declarator, where it
 * declares a function, not that of the type a function returns. */
export function _binder(declarator: _Node): _Node {
  while (!none(declarator.declarator) && !named_declarator(declarator.declarator)) declarator = declarator.declarator;
  return declarator;
}

// --- The converter ---

/** A converter's method for a node type, as its tables hold it: a method of the converter's, or a function of the
 * converter and the node. */
export type Method = (this: any, ts: TS) => any;

/** Rewrites a tree-sitter-c tree into statements and terms. `shift` and `origin` place a tree parsed from a part of
 * the text: its offsets are `shift` past those of the part, and its text as written is `origin`'s. */
export class _Converter {
  static SPECIFIER_NODES: readonly string[] = SPECIFIER_NODES; // what declares alone before a `;` *(a hook
  // `Programs.Cpp` overrides)*
  static GROUPS: readonly [string, string] = ["group", "membergroup"]; // the tags of a group of statements and of
  // members *(a hook, as above)*
  static STATEMENTS = new Map<string, Method>();
  static DECLARATIONS = new Map<string, Method>();
  static EXPRESSIONS = new Map<string, Method>();

  readonly consumed = new Set<number>();
  hoisted: _Node[] = []; // what a label that is a statement's body took beyond its statement
  readonly origin: _Source;

  constructor(readonly source: _Source, readonly pre: _Prepared, readonly shift = 0, origin: _Source | null = null) {
    this.origin = origin ?? source;
  }

  /** The class's hooks and tables, as Python reads a class's attributes through its instance. */
  get SPECIFIER_NODES(): readonly string[] {
    return (this.constructor as typeof _Converter).SPECIFIER_NODES;
  }

  get GROUPS(): readonly [string, string] {
    return (this.constructor as typeof _Converter).GROUPS;
  }

  get STATEMENTS(): Map<string, Method> {
    return (this.constructor as typeof _Converter).STATEMENTS;
  }

  get DECLARATIONS(): Map<string, Method> {
    return (this.constructor as typeof _Converter).DECLARATIONS;
  }

  get EXPRESSIONS(): Map<string, Method> {
    return (this.constructor as typeof _Converter).EXPRESSIONS;
  }

  // Helpers

  /** Where `ts` starts in the text this converter parsed, as the pre-pass records it. */
  local(ts: TS): number {
    return this.source.offset(ts.startIndex);
  }

  at(ts: TS): number {
    return this.shift + this.local(ts);
  }

  text(ts: TS): string {
    return this.source.data.slice(ts.startIndex, ts.endIndex);
  }

  /** The text of `ts` as the source wrote it, before the pre-pass rewrote any of it. */
  written(ts: TS): string {
    return this.origin.slice(this.at(ts), this.shift + this.source.offset(ts.endIndex));
  }

  line(ts: TS): bigint {
    return BigInt(this.origin.line(this.at(ts)));
  }

  /** A statement, declaration or member of the kind `branch`, with the line where `ts` starts. */
  new_(ts: TS, branch: string, fields: Record<string, any> = {}): _Node {
    return new _Node(branch, { line: this.line(ts), ...fields });
  }

  /** The named children of `ts`, without comments and what tree-sitter skipped (`ERROR`), which is never taken
   * as an operand: what holds it is invalid as a whole. */
  named(ts: TS): TS[] {
    return ts.children.filter((c) => c.isNamed && !["comment", "ERROR"].includes(c.type));
  }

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

  identifier(ts: TS): _Node {
    return new _Node("identifier", { spelling: this.text(ts) });
  }

  /** The text written between `start` and `end`, offsets in the text this converter parsed, between `prefix` and
   * `suffix`, parsed (and pre-passed) as a translation unit of its own: the converter that places it where the
   * text was written, and the unit's tree. */
  reparsed(prefix: string, start: number, end: number, suffix: string): [_Converter, TS] {
    const [source, prepared, tree] = parsed(prefix + this.source.slice(start, end) + suffix);
    return [new _Converter(source, prepared, this.shift + start - prefix.length, this.origin), tree.rootNode];
  }

  // Invalid syntax

  /** Whether `ts` holds invalid syntax (an `ERROR` or a `MISSING` node) below it that nothing made holds: no
   * `error` or `missing` term, and no statement, which keeps its own. */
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

  /** An expression that is invalid syntax as a whole: an `error` term, its text as written, and the terms
   * recovered within it, each expression tree-sitter read there, in source order. */
  invalid(ts: TS): _Node {
    const terms = this.recovered_terms(ts);
    this.consumed.add(ts.id);
    return new _Node("error", { text: this.written(ts), terms });
  }

  recovered_terms(ts: TS): _Node[] {
    const out: _Node[] = [];
    for (const c of ts.children) {
      if (c.isNamed && this.EXPRESSIONS.has(c.type)) out.push(this.expression(c));
      else out.push(...this.recovered_terms(c));
    }
    return out;
  }

  /** The statements tree-sitter read within invalid syntax, in source order: each statement, and each block's. */
  recovered(ts: TS): _Node[] {
    const out: _Node[] = [];
    for (const c of ts.children) {
      if (c.type === "compound_statement") {
        out.push(...this.listed(c.children, (s) => this.statement(s), item(c.children, 0)));
      } else if (this.STATEMENTS.has(c.type) || this.DECLARATIONS.has(c.type) && c.type !== "ERROR") {
        out.push(this.statement(c));
      } else {
        out.push(...this.recovered(c));
      }
    }
    return out;
  }

  /** Invalid syntax where a statement, a declaration or a member stands: an `Error`, its text as written, and the
   * statements recovered within it. */
  error(ts: TS): _Node {
    this.consumed.add(ts.id);
    return this.new_(ts, "error", { text: this.written(ts), body: this.recovered(ts) });
  }

  /** What `convert` makes of `ts`, a statement, a declaration or a member, or, where it is invalid syntax, an
   * `Error`: tree-sitter skipped it (`ERROR`) or found it incomplete, or it holds what no `error` or `missing` term
   * does, or it is a construct the converter cannot hold. */
  guarded(ts: TS, convert: (ts: TS) => any): any {
    this.consumed.add(ts.id);
    try {
      const made = convert(ts);
      if (!(ts.hasError && this.unconsumed(ts))) return made;
    } catch (thrown) {
      if (!ts.hasError) (thrown as _Invalid).kept(); // what tree-sitter recovered, shaped as no grammar rule is
    }
    return this.error(ts);
  }

  /** The term of the expression `ts`, by `methods`: a `missing` term where tree-sitter expected one and found
   * none, an `error` term where `ts` is invalid syntax (`invalid`), else its kind's. */
  term(ts: TS, methods: Map<string, Method>): _Node {
    if (ts.isMissing) {
      this.consumed.add(ts.id);
      return new _Node("missing", { kind: ts.type });
    }
    const method = methods.get(ts.type);
    if (method === undefined) return this.invalid(ts);
    let made: _Node;
    try {
      made = method.call(this, ts);
    } catch (thrown) {
      if (!ts.hasError) (thrown as _Invalid).kept();
      return this.invalid(ts);
    }
    return ts.hasError && this.unconsumed(ts) ? this.invalid(ts) : made;
  }

  // Lists of statements, declarations and members, with their comments

  /** The items among `nodes`, up to a closing brace, converted, and the comments between them: a comment is
   * trailing on the line where the item before it ends, or `header` for the first. A struct's, a union's or an
   * enumeration's specifier and the `;` after it are one declaration; a `case` label's statements are its first
   * and those after it; GNU's attributes tree-sitter cannot read before `;` attribute it; and what the pre-pass
   * blanked among them is listed again. */
  listed(nodes: TS[], convert: (ts: TS) => any, header: TS | null = null): any[] {
    const out: any[] = [];
    let previous = header;
    const kids = nodes.filter((n) => !n.isMissing);
    const whole = nodes.length > 0 && nodes[0]!.parent !== null && nodes[0]!.parent.type === "translation_unit";
    const limit = whole || nodes.length === 0 && header === null ? this.source.length : nodes.length > 0
      ? this.source.offset(nodes.at(-1)!.endIndex) : this.after(header); // a label's empty list: nothing after its `:`
    let i = 0;
    let listed = this.after(previous); // where what the pre-pass blanked is listed up to: each item once
    while (i < kids.length) {
      let ts = kids[i]!;
      i += 1;
      out.push(...this.blanked(Math.max(this.after(previous), listed), this.local(ts)));
      listed = this.local(ts);
      if (ts.type === "comment") {
        out.push(this.comment(ts, previous));
      } else if (this.SPECIFIER_NODES.includes(ts.type) && i < kids.length && kids[i]!.type === ";") {
        out.push(this.guarded(ts, (t) => this.new_(t, "simpledeclaration", { specifiers: this.specifier(t) })));
        ts = kids[i]!;
        i += 1;
      } else if (ts.type === "case_statement") {
        const [made, next] = this.case(kids, i - 1, convert);
        i = next;
        out.push(...made);
        ts = kids[i - 1]!;
      } else if (ts.type === "ERROR" && ts.children.length === 1 && ts.children[0]!.type === "attribute_specifier"
        && i < kids.length && kids[i]!.type === "expression_statement") {
        this.consumed.add(ts.id);
        const attributes = [this.attribute(ts.children[0]!)];
        out.push(this.new_(ts, "attributedstatement", { attributes, statement: convert(kids[i]!) }));
        ts = kids[i]!;
        i += 1;
      } else if (ts.isNamed) {
        const outer = this.hoisted;
        this.hoisted = [];
        out.push(convert(ts));
        out.push(...this.hoisted);
        this.hoisted = outer;
      } else if (ts.type === "}") {
        return out;
      } else {
        continue;
      }
      previous = ts;
    }
    return [...out, ...this.blanked(Math.max(this.after(previous), listed), limit)];
  }

  /** Where the text after `previous` begins: its start, without one. */
  after(previous: TS | null): number {
    return previous === null ? 0 : this.source.offset(previous.endIndex);
  }

  /** The items the pre-pass blanked from `start` and before `end`: null directives, `_Pragma`s, and the
   * `static_assert`s of a struct's members, read back. */
  blanked(start: number, end: number): _Node[] {
    const out: _Node[] = [];
    for (const [at, first, last] of this.pre.items) {
      if (!(start <= at && at < end)) continue;
      const line = BigInt(this.origin.line(this.shift + at));
      const operand = this.pre.pragmas.get(at);
      if (operand !== undefined) {
        out.push(this.blanked_pragma(at, ...operand));
      } else if (first === last) {
        out.push(new _Node("directive", { line, directive: new _Node("otherdirective").of("c_preprocessor") }));
      } else {
        const [converter, root] = this.reparsed("", first, last, "");
        out.push(...converter.named(root).map((c) => converter.statement(c)));
      }
    }
    return out;
  }

  /** A `_Pragma` the pre-pass blanked where an item stands, at `at`, its operand between `start` and `end`: a
   * `Directive` holding it, or, of no one string literal, an `Error`. */
  blanked_pragma(at: number, start: number, end: number): _Node {
    const line = BigInt(this.origin.line(this.shift + at));
    try {
      return new _Node("directive", { line, directive: _Converter.pragma(this.part_expression(start, end)) });
    } catch (thrown) {
      if (!(thrown instanceof _Invalid)) throw thrown;
      return new _Node("error", { line, text: this.origin.slice(this.shift + at, this.shift + end + 1) });
    }
  }

  /** A comment, its text without its delimiters: trailing where nothing but blanks is between it and the end of
   * `previous`, in the text as written. */
  comment(ts: TS, previous: TS | null): _Node {
    const text = this.written(ts);
    const block = text.startsWith("/*");
    const trailing = previous !== null && !this.origin.slice(this.shift + this.source.offset(previous.endIndex),
      this.at(ts)).includes("\n");
    return this.new_(ts, "comment", { text: block ? text.slice(2, -2) : text.slice(2).replace(/\r+$/, ""), block,
      trailing });
  }

  /** The case or default label `nodes[i]`, and the index of the node after what it took: tree-sitter lists the
   * statements after a label as its children; here it labels the first, and the others follow it, the comments
   * before the first among them. A label without statements labels the next label, or ends its block (C23). */
  case(nodes: TS[], i: number, convert: (ts: TS) => any): [any[], number] {
    const ts = nodes[i]!;
    i += 1;
    this.consumed.add(ts.id);
    const value = this.field(ts, "value");
    const colon = item(ts.children.filter((c) => c.type === ":"), 0);
    const after = ts.children.findIndex((c) => c.id === colon.id) + 1;
    let held = this.listed(ts.children.slice(after), convert, colon);
    const found = held.findIndex((each) => each.branch !== "comment");
    const first = found < 0 ? null : found;
    let statement = null;
    if (first !== null) {
      statement = held.splice(first, 1)[0];
    } else if (i < nodes.length && nodes[i]!.type === "case_statement") {
      let nested: any[];
      [nested, i] = this.case(nodes, i, convert);
      statement = nested[0];
      held = [...held, ...nested.slice(1)];
    }
    for (const comment of held.slice(0, first ?? undefined)) comment.trailing = false;
    let label: _Node;
    try {
      if (ts.children.slice(0, after).some((c) => c.type === "ERROR" || c.isMissing)) throw new _Invalid(ts.type);
      if (value === null) {
        label = this.new_(ts, "defaultstatement", { statement });
      } else {
        label = this.new_(ts, "casestatement", { value: this.expression(value), statement });
        const span = this.pre.ranges.get(this.local(ts));
        if (span !== undefined) label.last = this.part_expression(...span);
      }
    } catch (thrown) {
      if (!(thrown instanceof _Invalid)) throw thrown;
      return [[this.new_(ts, "error", { text: this.written(ts), body: [statement, ...held].filter((s) => s) })], i];
    }
    return [[label, ...held], i];
  }

  /** A label that is a statement's body, `switch (x) case 1: f();`: tree-sitter lists every statement after it
   * in its block as its own, which follow the statement that holds it instead (`hoisted`). */
  case_body(ts: TS): _Node {
    const [label, ...rest] = this.case([ts], 0, (s) => this.statement(s))[0];
    this.hoisted.push(...rest);
    return label;
  }

  // Translation units, blocks and statements

  /** A translation unit's declarations; a statement other than a declaration, which C admits only within a
   * function, is invalid syntax there. */
  unit(ts: TS): _Node[] {
    return this.listed(ts.children, (s) => this.external(s));
  }

  external(ts: TS): _Node {
    if (ts.type === "attributed_statement" && item(this.named(ts), -1).type !== "expression_statement" || (
      ts.type === "attributed_statement" && this.named(item(this.named(ts), -1)).length > 0)) {
      return this.error(ts);
    }
    if (this.STATEMENTS.has(ts.type) && !["expression_statement", "attributed_statement"].includes(ts.type) || (
      ts.type === "expression_statement" && !this.asm_statement(ts))) {
      return this.error(ts);
    }
    return this.statement(ts);
  }

  /** Whether an expression statement is a declaration: `asm(...)`, or `_Static_assert(x)` read as a call. */
  asm_statement(ts: TS): boolean {
    const kids = this.named(ts);
    return kids.length === 1 && (kids[0]!.type === "gnu_asm_expression" || this.asserting(kids[0]!));
  }

  block(ts: TS): _Node {
    return this.new_(ts, "compoundstatement", { body: this.listed(ts.children, (s) => this.statement(s),
      item(ts.children, 0)) });
  }

  statement(ts: TS): _Node {
    return this.guarded(ts, (s) => this.convert(s));
  }

  /** The statement or declaration `ts`, with its line. */
  convert(ts: TS): _Node {
    const method = this.STATEMENTS.get(ts.type) ?? this.DECLARATIONS.get(ts.type);
    if (method === undefined) throw new _Invalid(ts.type);
    const made = method.call(this, ts);
    made.line = this.line(ts);
    return made;
  }

  expression_statement(ts: TS): _Node {
    const inner = this.named(ts);
    if (inner.length === 0) return new _Node("expressionstatement");
    if (inner[0]!.type === "gnu_asm_expression") return this.asm(inner[0]!);
    if (this.asserting(inner[0]!)) { // `_Static_assert(x);`, which tree-sitter-c reads as a call
      const fn = this.require(inner[0]!, "function");
      const args = this.named(this.require(inner[0]!, "arguments"));
      return new _Node("staticassertdeclaration", { keyword: this.text(fn),
        condition: this.expression(item(args, 0)),
        message: args.length === 2 ? this.expression(args[1]!) : null });
    }
    const goto = this.pre.gotos.get(this.local(inner[0]!));
    if (goto !== undefined) { // `goto *p;`, which the pre-pass made `+p;`
      return new _Node("gotostatement", { target: this.expression(this.require(inner[0]!, "argument")) });
    }
    return new _Node("expressionstatement", { expression: this.expression(inner[0]!) });
  }

  /** Whether `ts` is a call of `static_assert` or `_Static_assert` with one argument or two: a declaration. */
  asserting(ts: TS): boolean {
    if (ts.type !== "call_expression" || this.require(ts, "function").type !== "identifier") return false;
    return ["static_assert", "_Static_assert"].includes(this.text(this.require(ts, "function"))) && (
      [1, 2].includes(this.named(this.require(ts, "arguments")).length));
  }

  asm(ts: TS): _Node {
    const made = new _Node("asmdeclaration", { keyword: this.text(item(ts.children, 0)),
      template: this.expression(this.require(ts, "assembly_code")) });
    for (const q of this.named(ts)) {
      if (q.type === "gnu_asm_qualifier") made[this.text(q).replace(/^_+|_+$/g, "")] = true;
    }

    const operands = (name: string): _Node[] => {
      const found = this.field(ts, name);
      const out: _Node[] = [];
      for (const o of found !== null ? this.fields(found, "operand") : []) {
        const symbol = this.field(o, "symbol");
        out.push(new _Node("asmoperand", { name: symbol !== null ? this.identifier(symbol) : null,
          constraint: this.expression(this.require(o, "constraint")),
          value: this.expression(this.require(o, "value")) }));
      }
      return out;
    };

    made.outputs = operands("output_operands");
    made.inputs = operands("input_operands");
    const clobbers = this.field(ts, "clobbers");
    const labels = this.field(ts, "goto_labels");
    made.clobbers = clobbers !== null ? this.named(clobbers).map((c) => this.expression(c)) : [];
    made.labels = labels !== null ? this.named(labels).map((c) => this.identifier(c)) : [];
    return made;
  }

  /** A parenthesized condition's expression: the parentheses are the statement's. */
  condition(ts: TS): _Node {
    return this.expression(item(this.named(ts), 0));
  }

  if_statement(ts: TS): _Node {
    const made = new _Node("ifstatement", { condition: this.condition(this.require(ts, "condition")),
      consequence: this.statement(this.require(ts, "consequence")) });
    const alternative = this.field(ts, "alternative");
    if (alternative !== null) made.alternative = this.statement(item(this.named(alternative), 0));
    return made;
  }

  while_statement(ts: TS): _Node {
    const kind = this.pre.keywords.get(this.local(ts)) === "switch" ? "switchstatement" : "whilestatement";
    return new _Node(kind, { condition: this.condition(this.require(ts, "condition")),
      body: this.statement(this.require(ts, "body")) });
  }

  for_statement(ts: TS): _Node {
    const made = new _Node("forstatement", { body: this.statement(this.require(ts, "body")) });
    const [initializer, condition, update] = ["initializer", "condition", "update"].map((n) => this.field(ts, n));
    if (initializer !== null) {
      made.initializer = initializer!.type === "declaration" ? this.declaration(initializer!) : new _Branch(
        "expression", this.expression(initializer!));
    }
    if (condition !== null) made.condition = this.expression(condition!);
    if (update !== null) made.increment = this.expression(update!);
    return made;
  }

  labeled(ts: TS): _Node {
    const label = this.require(ts, "label");
    const body = this.named(ts).filter((c) => c.id !== label.id);
    const made = new _Node("labeledstatement", { label: this.identifier(label) });
    const statement = item(body, 0);
    if (statement.type === "expression_statement" && statement.children.length === 1
      && statement.children[0]!.isMissing) {
      this.consumed.add(statement.children[0]!.id); // a label that ends its block (C23), read with a missing `;`
    } else {
      made.statement = this.statement(statement);
    }
    return made;
  }

  attributed(ts: TS): _Node {
    const parts = this.named(ts);
    if (item(parts, -1).type === "expression_statement" && this.named(item(parts, -1)).length === 0) {
      // `[[fallthrough]];`, which tree-sitter-c reads as an empty statement with attributes: a declaration (C23)
      return new _Node("attributedeclaration", { attributes: parts.slice(0, -1).map((a) => this.attribute(a)) });
    }
    return new _Node("attributedstatement", { attributes: parts.slice(0, -1).map((a) => this.attribute(a)),
      statement: this.statement(item(parts, -1)) });
  }

  // Declarations

  /** The specifiers of a declaration-like node, in source order. Attributes before the first specifier go to
   * `attributes` when given. */
  specifiers(ts: TS, attributes: any[] | null = null): _Node[] {
    const out: _Node[] = [];
    const type_ = this.field(ts, "type");
    for (const c of ts.children) {
      if (type_ !== null && c.id === type_.id) {
        out.push(...this.specifier(c));
      } else if (!c.isNamed && ["typedef", "__extension__"].includes(c.type)) {
        out.push(new _Node("declspecifier", { keyword: c.type }));
      } else if (["attribute_declaration", "attribute_specifier", "ms_declspec_modifier"].includes(c.type)) {
        (attributes !== null && out.length === 0 ? attributes : out).push(this.attribute(c));
      } else if (["storage_class_specifier", "type_qualifier"].includes(c.type)) {
        out.push(...this.specifier(c));
      } else if (c.type === "ms_call_modifier") {
        throw new _Invalid(c.type);
      }
    }
    return out;
  }

  /** The specifiers one tree-sitter node spells. */
  specifier(ts: TS): _Node[] {
    const kind = ts.type;
    const spelling = this.text(ts);
    if (["primitive_type", "type_identifier"].includes(kind)) {
      if (this.pre.keywords.get(this.local(ts)) === "auto") { // an inferred declaration's, which the pre-pass made
        return [new _Node("declspecifier", { keyword: "auto" })]; // `int`
      }
      const name = this.pre.names.get(this.local(ts));
      if (name !== undefined) return [this.named_specifier(ts, ...name)];
      if (PRIMITIVES.has(spelling)) return [new _Node("primitivetypespecifier", { keyword: spelling })];
      return [new _Node("namedtypespecifier", { name: this.identifier(ts) })];
    }
    if (kind === "sized_type_specifier") {
      const out: _Node[] = [];
      for (const c of ts.children) {
        out.push(...(!c.isNamed ? [new _Node("primitivetypespecifier", { keyword: c.type })] : this.specifier(c)));
      }
      return out;
    }
    if (["struct_specifier", "union_specifier"].includes(kind)) return [this.class_specifier(ts)];
    if (kind === "enum_specifier") return [this.enum_specifier(ts)];
    if (kind === "macro_type_specifier") return [this.typeof(ts)];
    if (kind === "storage_class_specifier") {
      const keyword = this.pre.keywords.get(this.local(ts)) ?? spelling;
      return [new _Node("declspecifier", { keyword })];
    }
    const inner = this.named(ts); // a type qualifier, the last kind of specifier
    if (inner.length > 0) return [this.attribute(inner[0]!)];
    const keyword = this.pre.keywords.get(this.local(ts)) ?? spelling;
    if (["_Complex", "_Imaginary"].includes(keyword)) return [new _Node("primitivetypespecifier", { keyword })];
    if (CV.has(keyword)) return [new _Node("cvqualifier", { keyword })];
    return [new _Node("declspecifier", { keyword })]; // `_Noreturn`, `noreturn`, `inline`, `constexpr`
  }

  /** What the pre-pass made a name: `_BitInt(N)` or `_Atomic(T)`. */
  named_specifier(_ts: TS, kind: string, start: number, end: number): _Node {
    if (kind === "bitint") return new _Node("bitintspecifier", { width: this.part_expression(start, end) });
    return new _Node("atomictypespecifier", { type: this.part_type(start, end) });
  }

  /** The expression the text between `start` and `end` writes, read again. */
  part_expression(start: number, end: number): _Node {
    const [converter, root] = this.reparsed("int _ = (", start, end, ");");
    const declaration = item(converter.named(root), 0);
    const value = converter.require(converter.require(declaration, "declarator"), "value");
    if (root.hasError) throw new _Invalid(this.source.slice(start, end));
    return converter.expression(item(converter.named(value), 0));
  }

  /** The type name the text between `start` and `end` writes, read again. */
  part_type(start: number, end: number): _Node {
    const [converter, root] = this.reparsed("typeof(", start, end, ") _;");
    if (root.hasError || converter.pre.names.size > 0) { // no type name: an expression, which the pre-pass made a
      throw new _Invalid(this.source.slice(start, end)); // name
    }
    const declaration = item(converter.named(root), 0);
    return converter.type_id(converter.require(converter.require(declaration, "type"), "type"));
  }

  /** `typeof(operand)`, which tree-sitter reads as a macro's type specifier of a type name, and the pre-pass made
   * a name where it is an expression; another macro's type specifier is no C syntax. */
  typeof(ts: TS): _Node {
    const name = this.text(this.require(ts, "name"));
    if (!TYPEOFS.includes(name)) throw new _Invalid(name);
    const operand = this.require(ts, "type");
    const held = this.pre.names.get(this.local(operand));
    if (held !== undefined) {
      return new _Node("typeofspecifier", { keyword: name, operand: this.part_expression(held[1], held[2]) });
    }
    return new _Node("typeofspecifier", { keyword: name, operand: this.type_id(operand) });
  }

  class_specifier(ts: TS): _Node {
    const made = new _Node("classspecifier", { key: this.text(item(ts.children, 0)),
      attributes: this.blanked_attributes(this.local(ts)) });
    for (const c of this.named(ts)) {
      if (["attribute_declaration", "attribute_specifier", "ms_declspec_modifier"].includes(c.type)) {
        made.attributes.push(this.attribute(c));
      }
    }
    const name = this.field(ts, "name");
    if (name !== null) made.name = this.identifier(name);
    const body = this.field(ts, "body");
    if (body !== null) {
      made.body = true;
      made.members = new _Node("memberlist", { members: this.listed(body.children, (m) => this.member(m),
        item(body.children, 0)) });
    }
    return made;
  }

  enum_specifier(ts: TS): _Node {
    const made = new _Node("enumspecifier", { key: "enum", attributes: this.blanked_attributes(this.local(ts)) });
    made.attributes = [...made.attributes, ...this.named(ts).filter((c) => c.type === "attribute_declaration")
      .map((c) => this.attribute(c))];
    const name = this.field(ts, "name");
    const base = this.field(ts, "underlying_type");
    const body = this.field(ts, "body");
    if (name !== null) made.name = this.identifier(name);
    if (base !== null) {
      const held = this.pre.names.get(this.local(base));
      made.base = held !== undefined ? this.part_type(held[1], held[2]) : new _Node(
        "typeid", { specifiers: this.specifier(base) }).of("c_types");
    }
    if (body !== null) {
      const items = body.children.filter((c) => !c.isMissing);
      made.body = true;
      made.enumerators = this.enumerators(body.children, item(body.children, 0));
      made.trailing_comma = items.length > 2 && item(items, -2).type === ",";
    }
    return made;
  }

  /** An enumeration's items: its enumerators, and the directives and comments among them, `C Types`' and
   * `C Preprocessor`'s terms; a comment, without its line. */
  enumerators(nodes: TS[], header: TS | null): _Node[] {
    const out: _Node[] = [];
    for (let each of this.listed(nodes, (e) => this.enumerator(e), header)) {
      if (each.branch === "comment") {
        delete each.line;
        each.of("c_preprocessor");
      } else if (each.branch === "directive") {
        each = each.directive;
      }
      out.push(each);
    }
    return out;
  }

  enumerator(ts: TS): _Node {
    if (ts.type.startsWith("preproc_")) {
      return new _Node("directive", { directive: this.directive_term(ts, "enumerator") });
    }
    if (ts.type !== "enumerator") return this.invalid(ts).of("c_types");
    const value = this.field(ts, "value");
    const made = new _Node("enumerator", { name: this.identifier(this.require(ts, "name")),
      attributes: this.blanked_attributes(this.local(ts)) }).of("c_types");
    if (value !== null) made.value = this.expression(value);
    return made;
  }

  /** The standard attributes the pre-pass blanked after the keyword or the name at `at`, read again. */
  blanked_attributes(at: number): _Node[] {
    const out: _Node[] = [];
    for (const [start, end] of this.pre.attributes.get(at) ?? []) {
      if (this.source.slice(start, start + 1) === "[") {
        const [converter, root] = this.reparsed("", start, end, ";");
        out.push(...converter.named(item(converter.named(root), 0)).slice(0, -1).map((a) => converter.attribute(a)));
      } else { // GNU's
        const [converter, root] = this.reparsed("", start, end, " int _;");
        out.push(converter.attribute(item(converter.named(item(converter.named(root), 0)), 0)));
      }
    }
    return out;
  }

  attribute(ts: TS): _Node {
    const kind = ts.type;
    if (kind === "attribute_declaration") {
      return new _Node("standardattributespecifier", { attributes: this.named(ts)
        .map((a) => this.standard_attribute(a)) });
    }
    if (kind === "attribute_specifier") {
      const made = new _Node("gnuattributespecifier", { keyword: this.text(item(ts.children, 0)), attributes: [] });
      for (const a of this.named(item(this.named(ts), 0))) {
        if (a.type === "call_expression") {
          made.attributes.push(new _Node("attribute", { name: this.text(this.require(a, "function")),
            arguments: this.arguments(this.require(a, "arguments")) }));
        } else {
          made.attributes.push(new _Node("attribute", { name: this.text(a) }));
        }
      }
      return made;
    }
    if (kind === "ms_declspec_modifier") {
      return new _Node("declspecspecifier", { attributes: this.named(ts)
        .map((a) => new _Node("attribute", { name: this.text(a) })) });
    }
    const operand = item(this.named(ts), 0); // `_Alignas`, the last kind of attribute
    return new _Node("alignasspecifier", { keyword: this.text(item(ts.children, 0)), operand: operand.type
      === "type_descriptor" ? this.type_id(operand) : this.expression(operand) });
  }

  standard_attribute(ts: TS): _Node {
    const prefix = this.field(ts, "prefix");
    const args = this.named(ts).find((c) => c.type === "argument_list") ?? null;
    return new _Node("attribute", { namespace: prefix !== null ? this.text(prefix) : null,
      name: this.text(this.require(ts, "name")), arguments: args !== null ? this.arguments(args) : [] });
  }

  // Declarators

  /** A declarator, named or abstract. */
  declarator(ts: TS): _Node {
    return this.inner_declarator(ts);
  }

  /** A declaration's declarator, with the asm label and the GNU attributes the pre-pass blanked after it. */
  declared(ts: TS): _Node {
    const made = this.inner_declarator(ts);
    const label = this.pre.labels.get(this.source.offset(ts.endIndex));
    if (label !== undefined) {
      const [converter, root] = this.reparsed("int _ ", ...label, ";");
      _Converter.label(made, converter.asm_label(item(converter.named(item(converter.named(root), 0)), -1)));
    }
    const blanked = this.pre.after.get(this.source.offset(ts.endIndex));
    if (blanked !== undefined && blanked.length > 0) {
      let target = made;
      while (["pointerdeclarator", "parenthesizeddeclarator"].includes(target.branch) && !none(target.declarator)) {
        target = target.declarator;
      }
      for (const [start, end] of blanked) {
        const [converter, root] = this.reparsed("", start, end, " int _;");
        target.attributes = [...(target.attributes || []),
          converter.attribute(item(converter.named(item(converter.named(root), 0)), 0))];
      }
    }
    return made;
  }

  /** GNU's asm label, `asm("name")`: C Types' `AsmLabel`, its keyword as written and its string literal. */
  asm_label(ts: TS): _Node {
    return new _Node("asmlabel", { keyword: this.text(item(ts.children, 0)),
      label: this.expression(this.require(ts, "assembly_code")) });
  }

  /** `label` given to the identifier `declarator` declares, its `asm`: tree-sitter-c reads an asm label only
   * after a declarator, and the pre-pass blanks one only after a declarator's name, `]` or parameters, each once. */
  static label(declarator: _Node | null, label: _Node): void {
    _identifier(declarator)!.asm = label;
  }

  inner_declarator(ts: TS): _Node {
    const kind = ts.type;
    if (["identifier", "field_identifier", "type_identifier", "primitive_type"].includes(kind)) {
      if (ts.isMissing) throw new _Invalid(kind);
      return new _Node("iddeclarator", { name: this.identifier(ts) });
    }
    const inner = this.field(ts, "declarator");
    const held = inner !== null ? this.declarator(inner) : null;
    if (["pointer_declarator", "abstract_pointer_declarator"].includes(kind)) {
      const made = new _Node("pointerdeclarator", { declarator: held, qualifiers: [],
        attributes: this.blanked_attributes(this.local(ts)) });
      for (const c of this.named(ts)) {
        if (c.type === "type_qualifier") made.qualifiers.push(new _Node("cvqualifier", { keyword: this.text(c) }));
        else if (inner === null || c.id !== inner.id) throw new _Invalid(c.type); // Microsoft's pointer modifiers
      }
      return made;
    }
    if (["array_declarator", "abstract_array_declarator"].includes(kind)) {
      const size = this.field(ts, "size");
      const made = new _Node("arraydeclarator", { declarator: held, static: this.has(ts, "static"),
        qualifiers: this.named(ts).filter((c) => c.type === "type_qualifier")
          .map((c) => new _Node("cvqualifier", { keyword: this.text(c) })) });
      if (size !== null && size.type === "*") made.star = true;
      else if (size !== null) made.size = this.expression(size);
      return made;
    }
    if (["function_declarator", "abstract_function_declarator"].includes(kind)) {
      const made = new _Node("functiondeclarator", { declarator: held,
        parameters: this.parameters(this.require(ts, "parameters")), attributes: [] });
      for (const c of this.named(ts)) {
        if (["attribute_specifier", "attribute_declaration"].includes(c.type)) {
          made.attributes.push(this.attribute(c));
        } else if (c.type === "gnu_asm_expression") { // GNU's asm label, which tree-sitter-c reads as the function's
          _Converter.label(held, this.asm_label(c)); // declarator's: its identifier's (its other children are its
        }
      }
      return made; // declarator and its parameters)
    }
    if (["parenthesized_declarator", "abstract_parenthesized_declarator"].includes(kind)) {
      const parts = this.named(ts);
      if (parts.length !== 1) throw new _Invalid(kind); // a calling convention, `(__cdecl *f)`
      return new _Node("parenthesizeddeclarator", { declarator: this.declarator(parts[0]!) });
    }
    const parts = this.named(ts); // an attributed declarator, the last kind
    const made = this.declarator(item(parts, 0));
    made.attributes = [...(made.attributes || []), ...parts.slice(1).map((a) => this.attribute(a))];
    return made;
  }

  parameters(ts: TS): _Node[] {
    const out: _Node[] = [];
    for (const c of ts.children) {
      if (["variadic_parameter", "..."].includes(c.type)) {
        out.push(new _Node("ellipsisparameter"));
      } else if (c.type === "identifier") { // a K&R definition's parameter, named alone
        out.push(new _Node("parameterdeclaration", { declarator: this.declarator(c) }));
      } else if (c.type === "parameter_declaration") {
        const attributes: _Node[] = [];
        const made = new _Node("parameterdeclaration", { specifiers: this.specifiers(c, attributes), attributes });
        const declarator = this.field(c, "declarator");
        if (declarator !== null) made.declarator = this.declarator(declarator);
        out.push(made);
      } else if (c.isNamed && c.type !== "comment") {
        throw new _Invalid(c.type);
      }
    }
    return out;
  }

  /** A type_descriptor: specifiers in source order, and its abstract declarator, `C Types`' `typeid`. */
  type_id(ts: TS): _Node {
    const declarator = this.field(ts, "declarator");
    return new _Node("typeid", { specifiers: this.specifiers(ts),
      declarator: declarator !== null ? this.declarator(declarator) : null }).of("c_types");
  }

  // Declarations

  declaration(ts: TS): _Node {
    const attributes: _Node[] = [];
    const made = new _Node("simpledeclaration", { specifiers: this.specifiers(ts, attributes), attributes,
      declarators: [] });
    for (const c of this.fields(ts, "declarator")) {
      if (c.type === "init_declarator") {
        made.declarators.push(new _Node("initdeclarator", { declarator: this.declared(
          this.require(c, "declarator")), initializer: this.expression(this.require(c, "value")) }));
      } else if (c.type === "gnu_asm_expression") { // GNU's asm label, which tree-sitter-c reads as a declarator of
        _Converter.label(item(made.declarators as _Node[], -1).declarator, this.asm_label(c)); // its own, after the
        // plain one it labels
      } else {
        made.declarators.push(new _Node("initdeclarator", { declarator: this.declared(c) }));
      }
    }
    return made;
  }

  /** A function's definition; one whose declarator declares no function (`int m { ... }`), or labels it (GNU's
   * `asm` label, which GCC takes on no definition), is what C rejects. */
  function_definition(ts: TS): _Node {
    const attributes: _Node[] = [];
    const made = new _Node("functiondefinition", { specifiers: this.specifiers(ts, attributes), attributes,
      declarator: this.declarator(this.require(ts, "declarator")) });
    const binder = _binder(made.declarator);
    const named = _identifier(made.declarator);
    if (binder.branch !== "functiondeclarator" || named === null || !none(named.asm)) throw new _Invalid(ts.type);
    made.declarations = this.named(ts).filter((c) => c.type === "declaration").map((c) => this.declaration(c));
    made.body = this.block(this.require(ts, "body"));
    return made;
  }

  // Members

  member(ts: TS): _Node {
    return this.guarded(ts, (m) => this.convert_member(m));
  }

  convert_member(ts: TS): _Node {
    let made: _Node;
    if (ts.type.startsWith("preproc_")) {
      made = this.directive(ts, "member");
    } else if (ts.type !== "field_declaration") {
      throw new _Invalid(ts.type);
    } else {
      const attributes: _Node[] = [];
      made = new _Node("memberdeclaration", { specifiers: this.specifiers(ts, attributes), attributes,
        declarators: [] });
      ts.children.forEach((c, i) => {
        if (ts.fieldNameForChild(i) === "declarator") {
          if (c.isMissing) {
            this.consumed.add(c.id); // an unnamed bit-field, which tree-sitter reads with a missing name
            made.declarators.push(new _Node("memberdeclarator"));
          } else {
            made.declarators.push(new _Node("memberdeclarator", { declarator: this.declared(c) }));
          }
        } else if (c.type === "bitfield_clause") {
          item(made.declarators as _Node[], -1).bitfield = this.expression(item(this.named(c), 0));
        }
      });
    }
    made.line = this.line(ts);
    return made;
  }

  // Directives

  /** A directive, as the statement `Directive` holding its `C Preprocessor` term, where a statement or a member
   * declaration stands (`place`, `statement` or `member`). */
  directive(ts: TS, place: string): _Node {
    return new _Node("directive", { directive: this.directive_term(ts, place) });
  }

  /** A directive's `C Preprocessor` term; a conditional's lines, where `place` lists them (a statement's, a
   * member's or an enumerator's), its `group` (a `Group` or a `MemberGroup`), or, among an enumeration's
   * enumerators, its `items`. */
  directive_term(ts: TS, place: string): _Node {
    const kind = ts.type;
    if (kind === "preproc_include") {
      const directive = _directive_name(this.text(item(ts.children, 0)));
      const path = this.require(ts, "path");
      let made: _Node;
      if (path.type === "system_lib_string") {
        made = new _Node("includedirective", { directive, path: this.text(path).slice(1, -1), system: true });
      } else if (path.type === "string_literal") {
        made = new _Node("includedirective", { directive, path: this.text(path).slice(1, -1) });
      } else {
        made = new _Node("includedirective", { directive, macro: this.expression(path) });
      }
      return made.of("c_preprocessor");
    }
    if (["preproc_def", "preproc_function_def"].includes(kind)) {
      const value = this.field(ts, "value");
      const replacement = value !== null ? this.written(value).trim() : null;
      const made = new _Node("definedirective", { name: this.identifier(this.require(ts, "name")),
        replacement: replacement || null });
      const parameters = this.field(ts, "parameters");
      if (parameters !== null) {
        made.function_like = true;
        made.parameters = this.named(parameters).map((p) => this.identifier(p));
        made.variadic = this.has(parameters, "...");
      }
      return made.of("c_preprocessor");
    }
    if (kind === "preproc_call") {
      const directive = this.text(this.require(ts, "directive"));
      if (ALTERNATIVE_DIRECTIVES.includes(directive)) throw new _Invalid(directive); // a conditional's line where
      // none is open
      const argument = this.field(ts, "argument");
      const text = argument !== null ? this.written(argument).trim() : "";
      return new _Node("otherdirective", { directive: _directive_name(directive), text: text || null })
        .of("c_preprocessor");
    }
    const made = new _Node(kind.replace("preproc_", "") + "directive").of("c_preprocessor");
    let head = item(ts.children, 0);
    if (["preproc_if", "preproc_elif"].includes(kind)) {
      head = this.require(ts, "condition");
      made.condition = this.expression(head);
    } else if (["preproc_ifdef", "preproc_elifdef"].includes(kind)) {
      made.negated = this.text(item(ts.children, 0)).trimEnd().endsWith("ndef");
      head = this.require(ts, "name");
      made.name = this.identifier(head);
    }
    const alternative = this.field(ts, "alternative");
    const nodes = ts.children.slice(ts.children.findIndex((c) => c.id === head.id) + 1)
      .filter((c) => alternative === null || c.id !== alternative.id);
    if (place === "enumerator") {
      made.items = this.enumerators(nodes, head);
    } else if (place === "member") {
      made.group = new _Node(this.GROUPS[1], { members: this.listed(nodes, (m) => this.member(m), head) });
    } else {
      made.group = new _Node(this.GROUPS[0], { body: this.listed(nodes, (s) => this.statement(s), head) });
    }
    if (alternative !== null) made.alternative = this.directive_term(alternative, place);
    return made;
  }

  // Expressions

  expression(ts: TS): _Node {
    return this.term(ts, this.EXPRESSIONS);
  }

  /** A call's arguments; a type's keyword among them, `va_arg(ap, int)`, is a type name. */
  arguments(ts: TS): _Node[] {
    const out: _Node[] = [];
    for (const c of this.named(ts)) {
      if (c.type === "identifier" && PRIMITIVES.has(this.text(c))) {
        out.push(new _Node("typeid", { specifiers: [new _Node("primitivetypespecifier", { keyword: this.text(c) })] })
          .of("c_types"));
      } else {
        out.push(this.expression(c));
      }
    }
    return out;
  }

  number(ts: TS): _Node {
    return number(this.text(ts));
  }

  /** A character or a string literal, with its spelling, its prefix and its quote. */
  quoted(ts: TS): _Node {
    const text = this.text(ts);
    const quote = ts.type === "char_literal" ? "'" : "\"";
    const prefix = text.slice(0, text.indexOf(quote));
    const body = [...text].slice(prefix.length + 1, -1).join("");
    let codes: bigint[] = [];
    let value = "";
    try {
      if (quote === "'") codes = units(body);
      else value = _unescape(body);
    } catch (thrown) {
      if (!(thrown instanceof RangeError)) throw thrown;
      throw new _Invalid(text);
    }
    if (quote === "'") {
      let code = 0n;
      for (const unit of codes) { // several characters: each shifted in after the one before it, as GCC reads them
        code = codes.length > 1 ? (code << 8n | unit) : unit;
      }
      return new _Node("literal", { value: _scalar(code), text, prefix: prefix || null, quote: "'" });
    }
    return new _Node("literal", { value: _scalar(value), text, prefix: prefix || null, quote: "\"" });
  }

  null(ts: TS): _Node {
    const text = this.text(ts);
    if (text === "nullptr") return new _Node("constant", { singleton: "nullptr", text });
    return new _Node("variable", { name: text }); // `NULL`, a macro's name
  }

  parenthesized(ts: TS): _Node {
    const inner = item(this.named(ts), 0);
    if (inner.type === "compound_statement") return new _Node("statementexpression", { block: this.block(inner) });
    return new _Node("parenthesizedexpression", { expression: this.expression(inner) });
  }

  binary(ts: TS): _Node {
    return new _Node("binaryexpression", { left: this.expression(this.require(ts, "left")),
      operator: this.text(this.require(ts, "operator")), right: this.expression(this.require(ts, "right")) });
  }

  /** `a, b, c`, which tree-sitter nests to the right; the comma operator groups to the left. */
  comma(ts: TS): _Node {
    const operands = [this.require(ts, "left")];
    let right = this.require(ts, "right");
    while (right.type === "comma_expression") {
      operands.push(this.require(right, "left"));
      right = this.require(right, "right");
    }
    let made = this.expression(operands[0]!);
    for (const operand of [...operands.slice(1), right]) {
      made = new _Node("binaryexpression", { left: made, operator: ",", right: this.expression(operand) });
    }
    return made;
  }

  unary(ts: TS): _Node {
    const operator = this.text(this.require(ts, "operator"));
    const argument = this.require(ts, "argument");
    if (operator === "&" && argument.type === "pointer_expression" && this.text(
      this.require(argument, "operator")) === "&" && this.local(argument) === this.local(ts) + 1) {
      const label = this.require(argument, "argument"); // GNU's label as a value, `&&l`, which tree-sitter-c reads
      if (label.type !== "identifier") throw new _Invalid("&&"); // as `&(&l)`: of a label's name alone
      return new _Node("labeladdressexpression", { label: this.identifier(label) });
    }
    return new _Node("unaryexpression", { operator, operand: this.expression(argument) });
  }

  /** `_Pragma(operand)`, C Preprocessor's `pragmaexpression`. */
  static pragma(operand: _Node): _Node {
    if (operand.branch !== "literal" || operand.quote !== "\"") { // where an item stands, as the pre-pass read it
      throw new _Invalid("_Pragma"); // back
    }
    return new _Node("pragmaexpression", { operand }).of("c_preprocessor");
  }

  update(ts: TS): _Node {
    const operator = this.text(this.require(ts, "operator"));
    const operand = this.expression(this.require(ts, "argument"));
    if (["++", "--"].includes(item(ts.children, 0).type)) return new _Node("unaryexpression", { operator, operand });
    return new _Node("postfixexpression", { operand, operator });
  }

  /** A call; `_Pragma("...")`, which tree-sitter-c reads as one, the pragma operator, of one string literal; and
   * `__has_include`, C Preprocessor's `hasincludeexpression`. */
  call(ts: TS): _Node {
    const fn = this.require(ts, "function");
    if (fn.type === "identifier" && this.text(fn) === "_Pragma") {
      const operands = this.named(this.require(ts, "arguments"));
      if (operands.length !== 1 || operands[0]!.type !== "string_literal") throw new _Invalid(this.text(fn));
      return _Converter.pragma(this.expression(operands[0]!));
    }
    if (fn.type === "identifier" && this.text(fn) === "__has_include") {
      return this.has_include(fn, this.require(ts, "arguments"));
    }
    return new _Node("callexpression", { function: this.expression(this.require(ts, "function")),
      arguments: this.arguments(this.require(ts, "arguments")) });
  }

  /** `__has_include` (C23, C++17), C Preprocessor's `hasincludeexpression`: of the header the pre-pass blanked,
   * or of a macro, `__has_include(M)`, which tree-sitter reads as a call *(agent: C's, C++'s converter inheriting
   * it)*. */
  has_include(fn: TS, args: TS): _Node {
    const header = this.pre.headers.get(this.local(fn));
    if (header !== undefined) return new _Node("hasincludeexpression", { path: header[0], system: header[1] || null });
    const operands = this.named(args);
    if (operands.length !== 1) throw new _Invalid("__has_include");
    return new _Node("hasincludeexpression", { macro: this.expression(operands[0]!) });
  }

  field_expression(ts: TS): _Node {
    return new _Node("memberexpression", { object: this.expression(this.require(ts, "argument")),
      operator: this.text(this.require(ts, "operator")), member: this.identifier(this.require(ts, "field")) });
  }

  sizeof(ts: TS): _Node {
    const type_ = this.field(ts, "type");
    const operand = type_ !== null ? this.type_id(type_) : this.expression(this.require(ts, "value"));
    return new _Node("sizeofexpression", { operand });
  }

  initializer_list(ts: TS): _Node {
    const kids = ts.children.filter((c) => !c.isMissing && c.type !== "comment");
    const items = this.named(ts).map((c) => (c.type === "initializer_pair" ? this.designated(c) : this.expression(c)));
    return new _Node("initializerlist", { items, trailing_comma: kids.length > 2 && item(kids, -2).type === "," });
  }

  designated(ts: TS): _Node {
    const designators: _Node[] = [];
    for (const d of this.fields(ts, "designator")) {
      if (["field_designator", "field_identifier"].includes(d.type)) {
        const name = d.type === "field_designator" ? item(this.named(d), 0) : d;
        designators.push(new _Node("fielddesignator", { name: this.identifier(name) }));
      } else if (d.type === "subscript_designator") {
        designators.push(new _Node("indexdesignator", { index: this.expression(item(this.named(d), 0)) }));
      } else {
        designators.push(new _Node("indexdesignator", { index: this.expression(this.require(d, "start")),
          last: this.expression(this.require(d, "end")) }));
      }
    }
    const value = this.require(ts, "value");
    return new _Node("designatedinitializer", { designators,
      initializer: new _Node("equalinitializer", { value: this.expression(value) }) });
  }

  generic(ts: TS): _Node {
    const parts = this.named(ts);
    const made = new _Node("genericselection", { controlling: this.expression(item(parts, 0)), associations: [] });
    for (let i = 1; i < parts.length - 1; i += 2) { // type, value: `default` is a type named default to tree-sitter
      const association = parts[i]!;
      made.associations.push(new _Node("genericassociation", { type: this.text(association) !== "default"
        ? this.type_id(association) : null, value: this.expression(parts[i + 1]!) }));
    }
    return made;
  }
}

/** Each method, as the converter's, by the node type it converts. */
const methods = (table: Record<string, Method>): Map<string, Method> => new Map(Object.entries(table));

const C = _Converter.prototype;

_Converter.EXPRESSIONS = methods({
  identifier(this: _Converter, ts: TS) {
    return new _Node("variable", { name: this.text(ts) });
  },
  number_literal: C.number, char_literal: C.quoted, string_literal: C.quoted,
  concatenated_string(this: _Converter, ts: TS) {
    return new _Node("concatenatedstring", { parts: this.named(ts).map((c) => this.expression(c)) });
  },
  true: (_ts: TS) => new _Node("literal", { value: _scalar(true), text: "true" }),
  false: (_ts: TS) => new _Node("literal", { value: _scalar(false), text: "false" }),
  null: C.null, parenthesized_expression: C.parenthesized,
  comma_expression: C.comma, binary_expression: C.binary,
  assignment_expression(this: _Converter, ts: TS) {
    return new _Node("assignmentexpression", { left: this.expression(this.require(ts, "left")),
      operator: this.text(this.require(ts, "operator")), right: this.expression(this.require(ts, "right")) });
  },
  conditional_expression(this: _Converter, ts: TS) {
    return new _Node("conditionalexpression", { condition: this.expression(this.require(ts, "condition")),
      consequence: this.field(ts, "consequence") !== null ? this.expression(this.field(ts, "consequence")!) : null,
      alternative: this.expression(this.require(ts, "alternative")) });
  },
  unary_expression: C.unary, pointer_expression: C.unary,
  update_expression: C.update,
  cast_expression(this: _Converter, ts: TS) {
    return new _Node("castexpression", { type: this.type_id(this.require(ts, "type")),
      operand: this.expression(this.require(ts, "value")) });
  },
  call_expression: C.call, field_expression: C.field_expression,
  subscript_expression(this: _Converter, ts: TS) {
    return new _Node("subscriptexpression", { object: this.expression(this.require(ts, "argument")),
      indices: [this.expression(this.require(ts, "index"))] });
  },
  sizeof_expression: C.sizeof,
  alignof_expression(this: _Converter, ts: TS) {
    return new _Node("alignofexpression", { keyword: this.text(item(ts.children, 0)),
      operand: this.type_id(this.require(ts, "type")) });
  },
  offsetof_expression(this: _Converter, ts: TS) {
    return new _Node("callexpression", { function: new _Node("variable", { name: "offsetof" }),
      arguments: [this.type_id(this.require(ts, "type")), new _Node("variable", { name: this.text(
        this.require(ts, "member")) })] });
  },
  generic_expression: C.generic, initializer_list: C.initializer_list,
  compound_literal_expression(this: _Converter, ts: TS) {
    return new _Node("compoundliteralexpression", { type: this.type_id(this.require(ts, "type")),
      initializer: this.initializer_list(this.require(ts, "value")) });
  },
  extension_expression(this: _Converter, ts: TS) {
    return new _Node("extensionexpression", { operand: this.expression(item(this.named(ts), 0)) });
  },
  preproc_defined(this: _Converter, ts: TS) {
    return new _Node("definedexpression", { name: this.identifier(item(this.named(ts), 0)) });
  },
});

_Converter.STATEMENTS = methods({
  compound_statement(this: _Converter, ts: TS) {
    return this.block(ts);
  },
  expression_statement: C.expression_statement,
  if_statement: C.if_statement,
  switch_statement(this: _Converter, ts: TS) {
    return new _Node("switchstatement", { condition: this.condition(this.require(ts, "condition")),
      body: this.statement(this.require(ts, "body")) });
  },
  while_statement: C.while_statement,
  do_statement(this: _Converter, ts: TS) {
    return new _Node("dostatement", { body: this.statement(this.require(ts, "body")),
      condition: this.condition(this.require(ts, "condition")) });
  },
  for_statement: C.for_statement,
  return_statement(this: _Converter, ts: TS) {
    return new _Node("returnstatement", { value: this.named(ts).length > 0 ? this.expression(this.named(ts)[0]!)
      : null });
  },
  break_statement: (_ts: TS) => new _Node("breakstatement"),
  continue_statement: (_ts: TS) => new _Node("continuestatement"),
  goto_statement(this: _Converter, ts: TS) {
    return new _Node("gotostatement", { label: this.identifier(this.require(ts, "label")) });
  },
  labeled_statement: C.labeled,
  case_statement: C.case_body, attributed_statement: C.attributed,
});

/** A directive where a statement stands. */
function directive_statement(this: _Converter, ts: TS): _Node {
  return this.directive(ts, "statement");
}

_Converter.DECLARATIONS = methods({
  declaration: C.declaration, type_definition: C.declaration,
  function_definition: C.function_definition,
  ...Object.fromEntries(["preproc_include", "preproc_def", "preproc_function_def", "preproc_call", "preproc_if",
    "preproc_ifdef"].map((kind) => [kind, directive_statement])),
});

// --- The transaction ---

/** `text` parsed, pre-passed and parsed again where the pre-pass rewrote it: its source, what the pre-pass rewrote,
 * and tree-sitter's tree. */
function parsed(text: string): [_Source, _Prepared, Tree] {
  let source = new _Source(text);
  let tree = PARSER.parse(source.data)!;
  const [cleaned, prepared] = prepare(text, tree.rootNode, source);
  if (cleaned !== text) {
    source = new _Source(text, cleaned);
    tree = PARSER.parse(source.data)!;
  }
  return [source, prepared, tree];
}

/** Where the first lone surrogate in `text` is, as a character offset, or null where there is none. */
function surrogate(text: string): number | null {
  const found = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.exec(text);
  return found === null ? null : [...text.slice(0, found.index)].length;
}

/** The callback of the transaction that writes `text`, C source, as the translation unit at `path` in the
 * workspace: given to `store.transaction`, or, with `store`, to `store.Mutations.OfTransaction`. Throws `ParseError`
 * only for text that is no text, a lone surrogate (which no encoding writes), now, before any transaction: invalid
 * syntax is kept (`Programs.C.Error`, the dialects' `error` and `missing`). */
export function parse(text: string, path: string, store: any = null): (txn: any) => any {
  const at = surrogate(text);
  if (at !== null) { // a lone surrogate
    const before = [...text].slice(0, at);
    const line = before.filter((ch) => ch === "\n").length + 1;
    throw new ParseError("not text: a lone surrogate", line, at - (before.lastIndexOf("\n") + 1) + 1);
  }
  const [source, prepared, tree] = parsed(text);
  const body = _write(new _Converter(source, prepared).unit(tree.rootNode));

  return (txn: any): any => {
    const symbols = {
      ws: store !== null ? store.registered("Programs.Framework.Workspace") : txn.Programs.Framework.Workspace,
      unit: store !== null ? store.registered(`${LANGUAGE}.TranslationUnit`) : txn.Programs.C.TranslationUnit };
    return txn.uid(path).mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
      .symbols(symbols)
      .spec([
        (_: any) => _.ws.files({ [path]: (e: any) => e.file(_.unit) }),
        (_: any) => _.unit.body(body),
      ])]))]);
  };
}
