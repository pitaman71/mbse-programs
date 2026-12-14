/**
 * Parse: C++ source text as the transaction that writes its translation unit, delegating to tree-sitter-cpp.
 *
 * `parse(text, path)` reads `text` at once, keeping what does not parse as invalid syntax, and gives the transaction's
 * callback, which a caller executes, `store.transaction(parse(text, path))`, or builds to write it,
 * `Plain.ToPlain(store).Transaction(store.Mutations.OfTransaction(parse(text, path, store)))`. Executed in a store holding
 * the installs (`Cpp.INSTALLS`: C's, then mbse-expressions' `Cpp` and `Cpp Types` and `Programs.Cpp`), it is one upsert,
 * `uid(path)`, whose symbols bind the workspace (`ws`) and the translation unit (`unit`); its spec puts the unit in the
 * workspace's `files` by `path` and writes its tree, the unit's `body`, as one value, each declaration and statement a
 * branch of `Programs.Cpp.Statement` (stage 3's design, "the whole tree as values").
 *
 * Expressions are mbse-expressions' `Cpp` terms, a declaration's specifiers, declarators and attributes its helpers, type
 * subterms `Cpp Types`' `typeid`, and directives `C Preprocessor` terms, nested values written through the builders with
 * their concrete syntax as far as the dialects keep it. Where a term holds statements or declarations, its property holds
 * them, as the user decided ("the crossover should be modeled as a property of T_A"): a lambda's and a statement
 * expression's `block`, a class's `members`, and a conditional directive's `group`.
 *
 * tree-sitter-cpp builds a concrete syntax tree, tree-sitter-c's extended, so `_Converter` is C's
 * (`Programs.C.Parse._Converter`), where tree-sitter-cpp writes the node types tree-sitter-c writes, and C++'s own, ported
 * from mbse-programs 0.3's Ccpp parser (`Ccpp/_Parser.py`), which read C++ with tree-sitter-cpp: names, declarators,
 * lambdas, requires-expressions, templates, classes, namespaces, modules. C's source and its offsets (`_Source`), its
 * literals, comments, labels, directives, invalid syntax and its rules for what is absent are C++'s too.
 *
 * What C++ adds that mbse-expressions' C++ holds in kinds of its own, `parse` reads into them as tree-sitter-cpp reads
 * it: a structured binding (C++17), `auto [a, b] = p;`, `for (auto &[k, v] : m)`, a `structuredbindingdeclarator` whose
 * `bindings` are its names, within a `referencedeclarator` where it is one; `explicit`, and C++20's `explicit(N > 1)`, an
 * `explicitspecifier` holding its `condition` where it has one; and a user-defined literal of adjacent strings,
 * `"a" "b"_s`, a `userdefinedliteral` whose `concatenation` holds them. `__has_include` (C++17), C Preprocessor's
 * `hasincludeexpression`, tree-sitter-cpp cannot parse (18).
 *
 * **Where tree-sitter-cpp 0.23.4 departs from C++.** As the user decided, "Parser discrepancies from the language spec
 * should be clearly enumerated and have preprocessing passes as has been done elsewhere": each place where
 * tree-sitter-cpp 0.23.4, the version pinned, reads C++ (ISO/IEC 14882:2017, 2020 and 2024, C++17, C++20 and C++23, with
 * the GNU extensions 0.3 kept) otherwise than C++ does is listed here, with the edition that brought the construct where
 * it is recent, and how `parse` handles it, as C's `Parse` lists tree-sitter-c's. Where tree-sitter cannot parse a
 * construct, the pre-pass rewrites the text so that it can, keeping every other character where it was, records what it
 * rewrote (`_Prepared`), and the converter puts the construct back as the model holds it; where tree-sitter parses it
 * wrongly, the converter corrects it; where tree-sitter reads what C++ rejects, the converter keeps it invalid syntax.
 *
 * What tree-sitter-cpp cannot parse, or misreads wherever it stands, which the pre-pass rewrites:
 *
 * 1. **Module declarations** (C++20), `module;`, `export module m.n:p;`, `module :private;`, `import std;`,
 *    `export import :p;`, `import <h>;`, `import "h";`, which it reads as an expression statement, a declaration, a
 *    label or a template's name, or cannot read: blanked, each made as it stood (`GlobalModuleFragment`,
 *    `ModuleDeclaration`, `PrivateModuleFragment`, `ImportDeclaration`), listed again where it stood; one that names
 *    no module, an `Error`.
 * 2. **`export`** (C++20) before a declaration or a block: blanked, the converter making an `ExportDeclaration` of what
 *    follows it, `braced` for a block.
 * 3. **`extern template`** (C++11), the explicit instantiation declaration: `extern` blanked, the converter making the
 *    `ExplicitInstantiation` `extern`.
 * 4. **`if consteval` and `if !consteval`** (C++23): rewritten `if (1)`, as long, the converter making the `if`
 *    `consteval` (and `negated`), with no condition.
 *
 * What tree-sitter-cpp cannot parse, which the pre-pass rewrites where it found an error:
 *
 * 5. **An explicit object parameter** (C++23), `void f(this S &self)`: `this` blanked, the converter making the
 *    parameter's `this_keyword`.
 * 6. **A using-declaration of several declarators** (C++17), `using std::a, std::b;`, **or a declarator `typename`
 *    introduces**, `using typename T::b;`: the declarators after the first, and `typename`, blanked, the converter
 *    reading each back, `typename_keyword` where it was written.
 * 7. **A bit-field's default member initializer** (C++20), `int x : 4 = 1;`, `int y : 2 {3};`: blanked, the converter
 *    reading it back into the member's declarator's `initializer`.
 * 8. **An attribute-using-prefix** (C++17), `[[using gnu: hot, cold]]`: `using gnu:` blanked, the converter giving the
 *    attribute specifier its `using_namespace`.
 * 9. **Attributes after an enumerator's name** (C++17), `A [[deprecated]] = 1`, **or after a pointer's `*`**, `int *
 *    [[a]] p`: blanked, the converter reading them back into the enumerator's or the pointer declarator's `attributes`.
 * 10. **A label ending a block** (C++23), `l: }` and `case 1: }`: a `;` written in the blank after its `:`, which the
 *     converter drops: a label without a statement. Without a blank between, `l:}`, kept as tree-sitter's recovery
 *     leaves it, invalid syntax.
 * 11. **`_Pragma("...")` where a declaration, a statement, a member or an enumerator stands** (C++11), without a `;`
 *     after it: blanked, the converter listing a `Directive` holding C Preprocessor's `pragmaexpression` where it stood,
 *     as C's `Parse` does (its 15).
 * 12. **The null directive**, `#` alone on its line: blanked, the converter listing an `otherdirective` with no name
 *     where it stood, as C's does (its 12).
 * 13. **Digraphs**, `<: :> <% %> %: %:%:`: rewritten as the tokens they spell, as the model holds them; and **`->*`**,
 *     which it reads as `->` and an error: rewritten `.*`, the converter making it `->*` again.
 * 14. **An alias declaration as a `for` statement's init-statement** (C++23), `for (using T = int; ;)`: blanked but its
 *     `;`, the converter reading it back, an `AliasDeclaration`, as the statement's `initializer`; an `if`'s, a
 *     `switch`'s and a range-based `for`'s it parses.
 * 15. **A static lambda** (C++23), `[]() static {}`: `static` blanked, the converter giving the lambda's declarator the
 *     specifier `static` where it stood; without parameters, `[] static {}`, `static` rewritten `()`, as long, so that it
 *     prints `[]() static {}`, which C++23 reads the same *(agent: the model holds no lambda's specifiers without its
 *     declarator)*; **and a lambda's attributes** (C++23), `[] [[nodiscard]] () {}`: blanked, the converter reading them
 *     back into the lambda's `attributes`.
 * 16. **A conversion function's name within an expression**, `x.operator int()`, `p->operator T *()`, and, within a
 *     function's body or an initializer, `operator bool()`: made a name as long, the converter reading its type back, a
 *     `conversionname`. Qualified, `&S::operator int`, it parses as it is.
 * 17. **GNU's extensions**, as C's `Parse` rewrites them for tree-sitter-c (its 6, 9, 11 and 14, the same pre-pass,
 *     `Programs.C.Parse._gnu`): GNU attributes after a declarator, `int x __attribute__((aligned(16))) = 0;`, read back
 *     into its `attributes`; a case range, `case 1 ... 3:`, its end read back into the label's `last`; a computed `goto`,
 *     `goto *p;`, a `GotoStatement` whose `target` is `p`; and an asm label before what initializes a declarator, or
 *     before GNU attributes, `register int r asm("r1") = 3;`, read back into its identifier's `asm`.
 * 18. **`__has_include`** (C++17), `#if __has_include(<h>)`, `__has_include("h")`, in an `#if` or an `#elif`: the
 *     header's name blanked, the converter reading it back, C Preprocessor's `hasincludeexpression` (its `path`, and
 *     `system` where it is `<h>`); of a macro, `__has_include(M)`, which it reads as a call, the `macro` of one: C's
 *     pre-pass and converter, as C's `Parse` reads it (its 16).
 * 19. **A user-defined string literal before an adjacent string**, `"a"_s "b"`: the suffix blanked, the converter
 *     reading the adjacent strings back as the user-defined literal's `concatenation`, its suffix the one they share
 *     (`"a" "b"_s`, as C++ joins them before it applies it); suffixes that differ, `"a"_s "b"_t`, kept invalid syntax.
 *
 * What tree-sitter-cpp misreads, which the converter corrects:
 *
 * 20. **An explicit instantiation definition**, `template class V<int>;`, which it reads with a missing declarator: an
 *     `ExplicitInstantiation` of the class.
 * 21. **`typeid` of a type-id**, `typeid(int)`, which it reads as a call holding an error: a `typeidexpression` whose
 *     operand is the type-id, read again; and `typeid(x)`, `noexcept(x)` and `_Pragma("...")`, which it reads as calls:
 *     a `typeidexpression`, a `noexceptexpression` and C Preprocessor's `pragmaexpression`.
 * 22. **A function deleted or defaulted outside a class**, `int f() = delete;`, `S::S() = default;`, which it reads as
 *     a declarator initialized by a `delete` expression missing its operand, or by a variable named `default`: a
 *     `FunctionDefinition` whose body is a `DeletedBody` or a `DefaultedBody`.
 * 23. **An unnamed bit-field**, `int : 3;`, which it reads with a missing name: a `MemberDeclarator` without a
 *     declarator.
 * 24. **Alternative tokens**, `and`, `or`, `not`, `bitand`, `not_eq` and their like, which it keeps as spelled: the
 *     tokens they spell, `&&`, `||`, `!`, `&`, `!=`, as 0.3 normalized them.
 * 25. **Casts it reads as calls**: `int(x)`, a call of a type's keyword, a `functionalcastexpression`;
 *     `static_cast<T>(x)` and its siblings, a call of a template, a `namedcastexpression`; and `T{x}`, which it reads as
 *     a compound literal, a `functionalcastexpression`.
 * 26. **`.*` and `->*`**, which it reads as a member access: a `binaryexpression`.
 * 27. **`NULL`**, which it reads as a null constant like `nullptr`: the macro's name, an `idexpression`; `nullptr` a
 *     `constant`.
 * 28. **A conversion function's declarator**, `operator T *()`, which it nests within the conversion type's pointers:
 *     a function's declarator whose name is a `conversionname` of the type and its pointers.
 * 29. **A declarator's trailing requires-clause and virt-specifiers**, which it reads as its function declarator's:
 *     the `requires` and `virt_specifiers` of the declarator or the function's definition that holds it.
 * 30. **The pure-specifier**, `= 0`, which it reads as initializing a member function with `0`: the member
 *     declarator's `pure`.
 * 31. **An attribute declaration**, `[[fallthrough]];`, which it reads as an attributed empty statement: an
 *     `AttributeDeclaration`; and GNU's attributes on a null statement, `__attribute__((fallthrough));`, which it reads as
 *     an error and `;`, an `AttributedStatement`, as C's does (its 23).
 * 32. **A condition's declaration**, `if (int x = f())`, whose initializer it reads as the declaration's: its
 *     declarator's.
 * 33. **GNU's asm label**, `int f(void) asm("g");`, which it reads as a declarator of its own: the `asm` of the
 *     identifier's declarator it follows; and GNU's `__restrict`, which it reads as Microsoft's pointer modifier, a
 *     cv-qualifier.
 * 34. **A pointer to member's declarator**, `int C::*p`, which it reads as a qualified name ending in a pointer's
 *     declarator: a `pointerdeclarator` whose `scope` is the class.
 * 35. **A constraint**, the parenthesized conjunctions and disjunctions it reads as tokens within a requires-clause: a
 *     term, `&&` and `||` binary expressions of primary expressions.
 * 36. **`defined X`**, without parentheses, read as `defined(X)`, its one form in the model, and GNU's labels as values,
 *     `&&l`, as C's `Parse` reads them (its 26 and 29).
 * 37. **A type's keyword as a macro's argument**, `va_arg(ap, int)`, which it reads as an error: a `typeid`, as C's
 *     `Parse` reads it (its 25).
 * 38. **`auto(x)` and `auto{x}`** (C++23), which it reads as a call of a function named `auto` and a cast to a type named
 *     `auto`: a `functionalcastexpression` whose type is a `placeholdertypespecifier`.
 *
 * What tree-sitter-cpp reads but C++ rejects, which the converter keeps invalid syntax (an `Error`, or an `error` term):
 *
 * 39. **Statements at namespace scope**, `x = 1;`, `{}`: a translation unit, a namespace, a linkage specification and an
 *     `export` hold declarations alone (`;` alone is an `EmptyDeclaration`).
 * 40. **C's constructs**: `_Generic`, a compound literal of a type-id, `(struct p){1}`, C's index designators, `[0] = 1`,
 *     an array declarator's `static`, qualifiers and `[*]`, K&R definitions, and the keywords `restrict`, `_Atomic`,
 *     `_Noreturn`, `_Thread_local` and `_Alignas`.
 * 41. **Literals C++ rejects**: an escape of no character (`'\x'`), and an octal one with a digit 8 or 9 (`08`), which
 *     it reads as two; a suffix C++'s literals have not, `1uu`, `1e`, `0x`, it reads as a user-defined literal's,
 *     kept as it reads them.
 * 42. **A conditional directive's closing or continuing line where none is open**, `#endif` alone.
 * 43. **Virt-specifiers where no member is declared**, `int f() override;` at namespace scope, and a function's
 *     definition whose declarator declares no function.
 * 44. **Microsoft's extensions** 0.3 did not keep: calling conventions (`__cdecl`), pointer modifiers (`__ptr32`).
 * 45. **`_Pragma` of what is no one string literal**, `_Pragma(x)`.
 *
 * What stays as tree-sitter-cpp reads it, each left with its reason:
 *
 * 46. **Typedef names and other names**, `T * x;`, `T(x);`, `(T)*x`, **template names and other names**, `a<b>(c)`, and
 *     **concepts and types**, `template <Number T>`, read as a constant parameter of the type `Number`: which a text is
 *     depends on what `T`, `a` and `Number` name, which the declarations before it decide, outside the grammar. Read as
 *     tree-sitter decides.
 * 47. **A conditional directive that splits a construct**, `#ifdef A` opening a block that `#endif` closes after it: no
 *     tree of either, the preprocessor not run. Kept as tree-sitter's recovery leaves it, invalid syntax.
 *
 * Decided here *(agent, for review)*, as C's `Parse` decides: schemas resolved through the transaction or the store;
 * what is absent is absent; a literal's value what C++ reads its spelling as, a raw string's its characters between its
 * delimiter's parentheses, a user-defined literal's its literal's, or, of adjacent strings, none, its `concatenation`
 * holding them; each statement's, declaration's, member's, clause's,
 * directive's, comment's and error's line its `line`. Invalid syntax is kept, never raised, as the user decided for every
 * language: an `Error` where a statement, a declaration or a member stands, an `error` or a `missing` term within an
 * expression; `ParseError` only for text that is no text, a lone surrogate.
 *
 */

import { Expressions } from "@mbse/expressions/Cpp/Expressions";
import type { Node as TS, Parser, Tree } from "web-tree-sitter";

import * as C from "../C/Parse.js";
import { _Branch, _Invalid, _Node, _Source, _scalar, _unescape } from "../C/Parse.js";
import type { Method, Token } from "../C/Parse.js";
import { ParseError } from "../Framework/Errors.js";
import { WORKSPACE } from "../Framework/Model.js";
import { parser } from "../Framework/_TreeSitter.js";

export { ParseError, WORKSPACE };

const { SUFFIXES } = Expressions;

const PARSER: Parser = await parser("tree-sitter-cpp/tree-sitter-cpp.wasm");

const LANGUAGE = "Programs.Cpp";

/** C++'s alternative tokens, normalized to the tokens they spell, as 0.3 normalized them. */
const ALTERNATIVES = new Map(Object.entries({ and: "&&", or: "||", not: "!", compl: "~", bitand: "&", bitor: "|",
  xor: "^", and_eq: "&=", or_eq: "|=", xor_eq: "^=", not_eq: "!=" }));
const PRIMITIVES = new Set(["void", "char", "char8_t", "char16_t", "char32_t", "wchar_t", "bool", "short", "int",
  "long", "signed", "unsigned", "float", "double", "__int128", "__float128", "_Float16", "_Float32", "_Float64",
  "_Float128"]);
const CV = new Set(["const", "volatile", "__restrict", "__restrict__"]);
/** C's keywords tree-sitter-cpp reads as qualifiers and specifiers, which C++ has not. */
const C_ONLY = new Set(["restrict", "_Atomic", "_Noreturn", "_Thread_local", "_Alignas"]);
const CASTS = new Set(["static_cast", "dynamic_cast", "const_cast", "reinterpret_cast"]);
const NAMES = new Set(["identifier", "field_identifier", "type_identifier", "namespace_identifier",
  "statement_identifier"]);
const ATTRIBUTES = new Set(["attribute_declaration", "attribute_specifier", "ms_declspec_modifier",
  "alignas_qualifier"]);
const DIALECTS = new Map(Object.entries({ c: "cpp", c_types: "cpp_types" }));
const ACCESS = ["public", "protected", "private"];

/** `list[i]`, as Python indexes a list: from its end where `i` is negative, and throwing a `RangeError` (Python's
 * `IndexError`) where it has no such item. */
const item = <T>(list: readonly T[], i: number): T => list.with(i, list.at(i)!).at(i)!;

/** Whether `value`, a field's, is None: null, or never set. */
const none = (value: unknown): boolean => value === null || value === undefined;

/** `pattern`'s match of the whole of `text`, as Python's `fullmatch`; null where it does not match. */
const fullmatch = (pattern: globalThis.RegExp, text: string): RegExpExecArray | null =>
  new globalThis.RegExp(`^(?:${pattern.source})$`, pattern.flags.replace(/[gy]/g, "")).exec(text);

/** The list `map` holds at `key`, set to an empty one where it holds none, as Python's `setdefault(key, [])`. */
const setdefault = <K, V>(map: Map<K, V[]>, key: K): V[] => {
  if (!map.has(key)) map.set(key, []);
  return map.get(key)!;
};

// --- The pre-pass: what tree-sitter-cpp cannot parse, or misreads ---

/** What the pre-pass rewrote, by character offset: C's (`Programs.C.Parse._Prepared`: the keywords it respelled, the
 * attributes it blanked, the items it blanked where they are listed and the `_Pragma`s among them, and the headers of
 * `__has_include`), and C++'s: the module declarations it blanked, each made already, the declarations and blocks
 * `export` introduced, the `extern` of an `extern template`, the explicit object parameters (`this`), a
 * using-declaration's further declarators, a bit-field's initializer, an attribute specifier's `using` namespace, the
 * `;` it wrote after a label ending a block, an alias declaration where an init-statement stands, a lambda's `static`
 * and attributes, and a conversion function's name made a name. */
class Prepared extends C._Prepared {
  readonly modules = new Map<number, _Node>(); // by its offset: the module or import declaration
  readonly exported = new Set<number>(); // the offset of a declaration `export` introduced
  readonly export_blocks = new Set<number>(); // the offset of a block `export` introduced
  readonly extern = new Set<number>(); // the offset of the `template` of an `extern template`
  readonly this = new Set<number>(); // the offset of a parameter's first specifier, after its `this`
  readonly usings = new Map<number, [number, number][]>(); // by the `using`: the span of each further declarator
  readonly bitfields = new Map<number, [number, number]>(); // by where a bit-field's width ends: its initializer's
  // span
  readonly namespaces = new Map<number, string>(); // by the `[[`: its `using` namespace
  readonly empties = new Set<number>(); // the offset of a `;` written after a label ending a block
  readonly typenames = new Set<number>(); // the offset of a using-declarator's name, after its `typename`
  readonly aliases = new Map<number, [number, number]>(); // by the `(` before it: an alias declaration's span, before
  // its `;`, blanked where an init-statement stands
  readonly statics = new Map<number, number>(); // by its lambda's `(`: the offset of a lambda's `static`
  readonly lambdas = new Map<number, [number, number][]>(); // by its lambda's `[`: the span of each of its attributes
  readonly conversions = new Map<number, [number, number]>(); // by its offset: a conversion function's name made a
  // name, and the span of its type
  readonly suffixes = new Map<number, string>(); // by its string's offset: a string's suffix blanked before an
  // adjacent string
}

/** The start of a string literal's token. */
const STRING = /^(?:u8|[uUL])?R?"/;

/** `text` with each raw string's characters between its quotes blanked, so that `Programs.C.Parse._lex` reads it as
 * one string literal. */
function masked(text: string): string {
  const written = [...text];
  const out = [...written];
  const at = (unit: number): number => [...text.slice(0, unit)].length;
  for (const match of text.matchAll(/(?:u8|[uUL])?R"([^ ()\\\t\v\f\n]{0,16})\(/gu)) {
    const delimiter = match[1]!;
    const after = match.index + match[0].length;
    const end = text.indexOf(")" + delimiter + "\"", after);
    const stop = end < 0 ? out.length : at(end) + [...delimiter].length + 1;
    for (let p = at(after) - [...delimiter].length - 1; p < stop; p++) out[p] = written[p] === "\n" ? "\n" : "x";
  }
  return out.join("");
}

/** The module or import declaration whose words after its keyword, before its `;`, are `words`, `written` as they
 * are; `_Invalid` for one that names no module. */
function module_(words: string[], written: string, keyword: string, exported: boolean): _Node {
  const dotted = (parts: string[]): string => {
    if (parts.length % 2 === 0 || parts.some((p, i) => i % 2 === 1 && p !== ".")
      || !parts.every((p, i) => i % 2 === 1 || fullmatch(C._WORD, p))) {
      throw new _Invalid(keyword);
    }
    return parts.join("");
  };

  /** `name`, `name:partition` or `:partition`. */
  const named = (parts: string[]): [string | null, string | null] => {
    const at = parts.includes(":") ? parts.indexOf(":") : parts.length;
    return [at > 0 ? dotted(parts.slice(0, at)) : null, at < parts.length ? dotted(parts.slice(at + 1)) : null];
  };

  if (keyword === "module") {
    if (words.length === 0 && !exported) return new _Node("globalmodulefragment");
    if (words.length === 2 && words[0] === ":" && words[1] === "private" && !exported) {
      return new _Node("privatemodulefragment");
    }
    const [name, partition] = named(words);
    if (name === null) throw new _Invalid(keyword);
    return new _Node("moduledeclaration", { export: exported, name, partition });
  }
  if (keyword === "import" && words.length > 0 && (words[0] === "<" && words.at(-1) === ">" || words.length === 1
    && words[0]!.slice(0, 1) === "\"")) {
    return new _Node("importdeclaration", { export: exported, header: [...written].slice(1, -1).join(""),
      system: words[0] === "<" });
  }
  const [name, partition] = named(words);
  return new _Node("importdeclaration", { export: exported, name, partition });
}

/** How deep `tokens[at]` is within the brackets and angle brackets opened from `tokens[start]` on. */
function depth_(tokens: Token[], start: number, at: number): number {
  let depth = 0;
  for (const [, , w] of tokens.slice(start, at)) {
    depth += ["(", "[", "{", "<"].includes(w) ? 1 : [")", "]", "}", ">"].includes(w) ? -1 : w === ">>" ? -2 : 0;
  }
  return depth;
}

/** The words of the member or the statement `tokens[at]` is within, before it. */
function heads(tokens: Token[], at: number): Set<string> {
  let start = at;
  while (start > 0 && ![";", "{", "}"].includes(tokens[start - 1]![2])) start -= 1;
  return new Set(tokens.slice(start, at).map(([, , w]) => w));
}

/** The text with the constructs tree-sitter-cpp cannot parse, or misreads, rewritten, and what was rewritten: what
 * it misreads wherever it stands, what it cannot parse only where tree-sitter found an error. */
function prepare(text: string, root: TS, _source: _Source): [string, Prepared] {
  const found = new Prepared();
  const written = [...text];
  const chars = [...written];
  const broken = root.hasError;
  const slice = (start: number, end: number): string => written.slice(start, end).join("");
  const [lexed, directives] = C._lex(masked(text));
  const tokens: Token[] = lexed.map(([start, end]) => [start, end, slice(start, end)]);

  const blank = (start: number, end: number): void => {
    for (let p = start; p < end; p++) chars[p] = written[p] === "\n" ? "\n" : " ";
  };

  const word = (k: number): string => (0 <= k && k < tokens.length ? tokens[k]![2] : "");

  for (const [start, end] of directives) {
    const line = slice(start, end);
    if (broken && C._directive_name(line) === "" && !/^(?:\/|\\)/.test(line.replace(/^[#%: \t]+/, ""))) {
      blank(start, start + (line[0] === "#" ? 1 : 2)); // the null directive, `#` alone
      found.items.push([start, start, start]);
    } else if (broken && line.startsWith("%:")) {
      chars.splice(start, 2, ..."# ");
    }
    if (broken && ["if", "elif"].includes(C._directive_name(line))) {
      for (const span of C._has_includes(line, start, found)) { // `__has_include(<h>)`, `__has_include("h")` (C++17)
        blank(...span);
      }
    }
  }
  const braces = C._braces(tokens);
  const labels = new Map<number, number>(); // the index of an asm label's `)`, blanked: where the declarator before
  // it ends
  const pragmas = new Set<number>(); // the index of a `_Pragma`'s `)`, blanked
  let statement = true; // whether a declaration may begin at the token
  let i = 0;
  while (i < tokens.length) {
    const [start, end, w] = tokens[i]!;
    const before = word(i - 1);
    const after = word(i + 1);
    const begins = statement || pragmas.has(i - 1);
    statement = [";", "{", "}"].includes(w);
    i += 1;
    // What tree-sitter-cpp misreads, or cannot parse, wherever it stands: C++20's modules, `export`, `extern
    // template`, `if consteval`
    if (begins && braces[i - 1] === "" && ["export", "module", "import"].includes(w)) {
      const exported = w === "export";
      const k = exported ? i : i - 1;
      if (["module", "import"].includes(word(k)) && !["=", "(", "::", ".", "->", "[", ";"].includes(word(k + 1)) || (
        word(k) === "module" && word(k + 1) === ";")) {
        const stop = tokens.findIndex((t, j) => j > k && t[2] === ";");
        if (stop < 0) continue; // unclosed: tree-sitter's recovery keeps it
        try {
          found.modules.set(start, module_(tokens.slice(k + 1, stop).map((t) => t[2]), stop > k + 1
            ? slice(tokens[k + 1]![0], tokens[stop - 1]![1]) : "", word(k), exported));
        } catch (thrown) {
          if (!(thrown instanceof _Invalid)) throw thrown;
          found.modules.set(start, new _Node("error", { text: slice(start, tokens[stop]![1]) }));
        }
        found.items.push([start, start, start]);
        blank(start, tokens[stop]![1]);
        i = stop + 1;
        statement = true;
        continue;
      }
      if (exported && after) {
        blank(start, end);
        (after === "{" ? found.export_blocks : found.exported).add(tokens[i]![0]);
        statement = true;
        continue;
      }
    }
    if (w === "extern" && after === "template" && word(i + 1) !== "<") {
      blank(start, end);
      found.extern.add(tokens[i]![0]);
      continue;
    }
    if (w === "if" && (after === "consteval" || after === "!" && word(i + 1) === "consteval")) {
      const last = i + (after === "consteval" ? 1 : 2);
      chars.splice(tokens[i]![0], tokens[last - 1]![1] - tokens[i]![0],
        ..."(1)".padEnd(tokens[last - 1]![1] - tokens[i]![0]));
      found.keywords.set(tokens[i]![0], after === "consteval" ? "consteval" : "!consteval");
      i = last;
      continue;
    }
    if (!broken) continue;
    // What tree-sitter-cpp cannot parse
    if (STRING.test(w) && fullmatch(C._WORD, after) && tokens[i]![0] === end && STRING.test(word(i + 1))) {
      found.suffixes.set(start, after); // a user-defined string literal before an adjacent string, `"a"_s "b"`
      blank(tokens[i]![0], tokens[i]![1]);
      i += 1;
    } else if (C._DIGRAPHS.has(w)) {
      chars.splice(start, end - start, ...C._DIGRAPHS.get(w)!);
    } else if (w === "->" && after === "*" && tokens[i]![0] === end) {
      chars.splice(start, end + 1 - start, ...".* "); // `->*`, which it reads as `->` and an error
      found.keywords.set(start, "->*");
    } else if (w === "this" && ["(", ","].includes(before) && (fullmatch(C._WORD, after) || after === "::") && (
      !["this"].includes(after))) {
      blank(start, end); // an explicit object parameter (C++23), `this S &self`
      found.this.add(tokens[i]![0]);
    } else if (w === "typename" && ["using", ","].includes(before) && heads(tokens, i - 1).has("using") && (
      !heads(tokens, i - 1).has("="))) {
      blank(start, end); // a using-declarator's `typename`, `using typename T::b;`
      found.typenames.add(tokens[i]![0]);
    } else if (w === "using" && before === "(" && word(i - 3) === "for") {
      let stop = tokens.findIndex((t, j) => j >= i && t[2] === ";" && depth_(tokens, i, j) === 0);
      if (stop < 0) stop = tokens.length; // an alias declaration as an init-statement (C++23), `for (using T = int; ;)`
      if (stop < tokens.length && tokens.slice(i, stop).some((t) => t[2] === "=")) {
        found.aliases.set(tokens[i - 2]![0], [start, tokens[stop - 1]![1]]);
        blank(start, tokens[stop - 1]![1]);
        i = stop;
      }
    } else if (w === "[" && after === "[" && before === "]" && introducer(tokens, i - 2)) {
      const opening = C._opening(tokens, i - 2); // a lambda's attributes (C++23), `[] [[nodiscard]] ()`
      let j = i - 1;
      let close: number | null;
      while (word(j) === "[" && word(j + 1) === "[" && (close = C._closing(tokens, j)) !== null) {
        setdefault(found.lambdas, tokens[opening]![0]).push([tokens[j]![0], tokens[close]![1]]);
        blank(tokens[j]![0], tokens[close]![1]);
        j = close + 1;
      }
      i = Math.max(i, j); // unclosed: nothing to read back
    } else if (w === "static" && lambda_static(tokens, i - 1)) {
      let opening = C._opening(tokens, i - 2); // a static lambda (C++23), `[]() static {}`; `[] static {}` given
      if (before === "]") { // its `()`
        chars.splice(start, end - start, ..."()".padEnd(end - start));
        opening = i - 1;
      } else {
        blank(start, end);
      }
      found.statics.set(tokens[opening]![0], start);
    } else if (w === "operator" && (["." , "->"].includes(before) || ["block", "init"].includes(braces[i - 1]!)
      && before !== "::") && (fullmatch(C._WORD, after) && !["new", "delete", "co_await"].includes(after))) {
      const stop = conversion_type(tokens, i); // a conversion function's name in an expression, `x.operator int()`
      found.conversions.set(start, [tokens[i]![0], tokens[stop - 1]![1]]);
      chars.splice(start, tokens[stop - 1]![1] - start, ..."_".repeat(tokens[stop - 1]![1] - start)); // a line's end
      i = stop; // within it too, as the source's lines are counted in the text as written
    } else if (w === "using" && !["namespace", "enum"].includes(after) && begins) {
      let stop = tokens.findIndex((t, j) => j >= i && [";", "=", "{", "}"].includes(t[2]));
      if (stop < 0) stop = tokens.length;
      const commas: number[] = [];
      for (let j = i; j < stop; j++) if (tokens[j]![2] === "," && depth_(tokens, i, j) === 0) commas.push(j);
      if (stop < tokens.length && tokens[stop]![2] === ";" && commas.length > 0) {
        const ends = [...commas.slice(1), stop];
        found.usings.set(start, commas.map((a, n) => [tokens[a + 1]![0], tokens[ends[n]! - 1]![1]]));
        blank(tokens[commas[0]!]![0], tokens[stop - 1]![1]);
        i = stop;
      }
    } else if (w === ":" && braces[i - 1] === "struct" && fullmatch(C._WORD, before) && !ACCESS.includes(before)
      && ![...heads(tokens, i - 1)].some((h) => ["case", "?", "enum", "class", "struct", "union", "try"].includes(h))) {
      let depth = 0; // a bit-field's width, and the initializer after it (C++20)
      let j = i;
      while (j < tokens.length && !(depth === 0 && [";", ",", "=", "{"].includes(tokens[j]![2]))) {
        depth += ["(", "["].includes(tokens[j]![2]) ? 1 : [")", "]"].includes(tokens[j]![2]) ? -1 : 0;
        j += 1;
      }
      if (j < tokens.length && ["=", "{"].includes(tokens[j]![2]) && j > i) {
        let stop = tokens.findIndex((t, k) => k >= j && [";", ","].includes(t[2]) && depth_(tokens, j, k) === 0);
        if (stop < 0) stop = tokens.length;
        if (stop < tokens.length) {
          found.bitfields.set(tokens[j - 1]![1], [tokens[j]![0], tokens[stop - 1]![1]]);
          blank(tokens[j]![0], tokens[stop - 1]![1]);
          i = stop;
        }
      }
    } else if (w === "[" && after === "[" && word(i + 1) === "using" && word(i + 3) === ":") {
      found.namespaces.set(start, word(i + 2)); // `[[using gnu: hot]]` (C++17)
      blank(tokens[i + 1]![0], tokens[i + 3]![1]);
      i += 4;
    } else if (w === "*" && after === "[" && word(i + 1) === "[") {
      const close = C._closing(tokens, i); // a pointer's attributes, `* [[a]]`
      if (close === null) continue; // unclosed: nothing to read back
      setdefault(found.attributes, start).push([tokens[i]![0], tokens[close]![1]]);
      blank(tokens[i]![0], tokens[close]![1]);
    } else if (braces[i - 1] === "enum" && ["{", ",", "<%"].includes(before) && after === "[" && word(i + 1) === "[") {
      const close = C._closing(tokens, i);
      if (close === null) continue; // unclosed: nothing to read back
      setdefault(found.attributes, start).push([tokens[i]![0], tokens[close]![1]]);
      blank(tokens[i]![0], tokens[close]![1]);
    } else if (w === ":" && after === "}" && braces[i - 1] === "block" && tokens[i]![0] > end) {
      chars[end] = ";"; // a label ending a block (C++23), `l: }`, with a blank after its `:`
      found.empties.add(end);
    } else if (w === "_Pragma" && after === "(" && braces[i - 1] !== "init" && (
      ["", ";", "{", "}", "<%", "%>"].includes(before) || before === "," && braces[i - 1] === "enum" || (
        pragmas.has(i - 2)))) {
      const close = C._closing(tokens, i); // where an item stands, without `;`
      if (close === null || word(close + 1) === ";") continue;
      pragmas.add(close);
      found.items.push([start, start, start]);
      found.pragmas.set(start, [tokens[i]![1], tokens[close]![0]]);
      blank(start, tokens[close]![1]);
    } else {
      C._gnu(tokens, braces, i - 1, found, labels, chars); // GNU's extensions, as C's pre-pass rewrites them
    }
  }
  return [chars.join(""), found];
}

/** Whether the `static` at `tokens[at]` is a lambda's (C++23): after its parameters, whose `(` follows its captures'
 * `]` or its template parameters' `>`, or after its captures, `[] static`, which no attribute's `]]` and no
 * subscript's `]` is. */
function lambda_static(tokens: Token[], at: number): boolean {
  const before = at > 0 ? tokens[at - 1]![2] : "";
  if (before === ")") {
    const opening = C._opening(tokens, at - 1);
    return opening > 0 && ["]", ">"].includes(tokens[opening - 1]![2]);
  }
  return before === "]" && introducer(tokens, at - 1);
}

/** Whether the `]` at `tokens[close]` closes a lambda's captures: its `[` follows no name, `)` or `]` (a
 * subscript's), but `return` and its like, and opens no attribute's `[[`. */
function introducer(tokens: Token[], close: number): boolean {
  const opening = C._opening(tokens, close);
  const previous = opening > 0 ? item(tokens, opening - 1)[2] : "";
  const following = opening + 1 < tokens.length ? item(tokens, opening + 1)[2] : "";
  return following !== "[" && ![")", "]", "["].includes(previous) && !(
    fullmatch(C._WORD, previous) && !["return", "co_return", "co_yield", "throw"].includes(previous));
}

/** The index of the token after the conversion type that begins at `tokens[first]`: its words, its qualifiers' `:`s,
 * its pointers' and references' operators, and its template arguments in angle brackets. */
function conversion_type(tokens: Token[], first: number): number {
  let depth = 0;
  let j = first;
  while (j < tokens.length) {
    const w = tokens[j]![2];
    if (w === "<") {
      depth += 1;
    } else if ([">", ">>"].includes(w) && depth > 0) {
      depth = Math.max(0, depth - w.length);
    } else if (depth === 0 && !(fullmatch(C._WORD, w) || [":", "*", "&", "&&"].includes(w))) {
      break;
    }
    j += 1;
  }
  return j;
}

// --- Literals ---

const INTEGER = /^(?:(0[xX](?:'?[0-9a-fA-F])+|0[bB](?:'?[01])+|0(?:'?[0-7])*|[1-9](?:'?[0-9])*)([A-Za-z_][\p{L}\p{N}_]*)?)$/u;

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

/** A number's literal: its value, an int or a float, its spelling, and what the spelling encodes. */
function number(text: string): _Node {
  const integer = INTEGER.exec(text);
  const floating = fullmatch(C._FLOATING, text);
  if (integer !== null && SUFFIXES.integer.test(integer[2] || "")) {
    const digits = integer[1]!.replaceAll("'", "");
    const suffix = integer[2] || "";
    const base = new Map([["0x", 16n], ["0X", 16n], ["0b", 2n], ["0B", 2n]]).get(digits.slice(0, 2))
      ?? (digits.startsWith("0") ? 8n : 10n);
    const prefix = new Map([[16n, "0x"], [2n, "0b"], [8n, "0o"], [10n, ""]]).get(base)!;
    const value = BigInt(prefix + ([2n, 16n].includes(base) ? digits.slice(2) : digits));
    return new _Node("literal", { value: _scalar(value), text, base, separators: text.includes("'"),
      suffix: suffix || null });
  }
  const digits = floating![1]!.replaceAll("'", ""); // tree-sitter reads no other number, nor a suffix but C++'s
  const value = ["0x", "0X"].includes(digits.slice(0, 2)) ? fromhex(digits) : Number(digits); // beyond the largest:
  // read as infinity
  return new _Node("literal", { value: _scalar(value), text, separators: text.includes("'"),
    suffix: floating![2] || null });
}

/** `value`, each of its nodes of C's dialects made C++'s (`cpp`, `cpp_types`): the branch it takes where the
 * framework's union of dialects holds it (a directive's condition, a term recovered within invalid syntax). */
function cpp(value: any): any {
  if (Array.isArray(value)) return value.map(cpp);
  if (value instanceof _Branch) return new _Branch(value.tag, cpp(value.node));
  if (value instanceof _Node) {
    value.dialect = DIALECTS.get(value.dialect) ?? value.dialect;
    for (const v of Object.values(value)) cpp(v);
  }
  return value;
}

// --- The converter ---

/** Rewrites a tree-sitter-cpp tree into statements and terms: C's converter (`Programs.C.Parse._Converter`), where
 * tree-sitter-cpp writes the node types tree-sitter-c writes, and C++'s own. */
class Converter extends C._Converter {
  static override SPECIFIER_NODES: readonly string[] = ["struct_specifier", "union_specifier", "enum_specifier",
    "class_specifier"];
  static override GROUPS: readonly [string, string] = ["cpp_group", "cpp_membergroup"];
  static override EXPRESSIONS = new Map<string, Method>();
  static override STATEMENTS = new Map<string, Method>();
  static override DECLARATIONS = new Map<string, Method>();

  declare readonly pre: Prepared;
  lifted!: Record<string, any>;
  member_context = false;

  override reparsed(prefix: string, start: number, end: number, suffix: string): [Converter, TS] {
    const [source, prepared, tree] = parsed(prefix + this.source.slice(start, end) + suffix);
    return [new Converter(source, prepared, this.shift + start - prefix.length, this.origin), tree.rootNode];
  }

  /** The items the pre-pass blanked from `start` and before `end`: C's, and C++20's module declarations. */
  override blanked(start: number, end: number): _Node[] {
    const out: _Node[] = [];
    const order = (a: [number, number, number], b: [number, number, number]): number =>
      a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
    for (const [at] of [...this.pre.items].sort(order)) {
      if (start <= at && at < end && this.pre.modules.has(at)) {
        const made = this.pre.modules.get(at)!;
        made.line = BigInt(this.origin.line(this.shift + at));
        out.push(made);
      } else if (start <= at && at < end) {
        out.push(...super.blanked(at, at + 1));
      }
    }
    return out;
  }

  /** The type-id the text between `start` and `end` writes, read again. */
  override part_type(start: number, end: number): _Node {
    const [converter, root] = this.reparsed("using _ = ", start, end, ";");
    if (root.hasError) throw new _Invalid(this.source.slice(start, end));
    return converter.type_id(converter.require(item(converter.named(root), 0), "type"));
  }

  // Lists of statements

  override unit(ts: TS): _Node[] {
    return this.listed(ts.children, (s) => this.external(s));
  }

  /** A declaration where a translation unit, a namespace's body, a linkage specification's or an `export`
   * lists them; a statement other than a declaration is invalid syntax there, and `;` alone an empty
   * declaration. */
  override external(ts: TS): _Node {
    if (ts.type === "expression_statement" && this.named(ts).length === 0 && !ts.hasError) {
      return this.new_(ts, "emptydeclaration");
    }
    if (ts.type === "attributed_statement" && this.named(item(this.named(ts), -1)).length === 0) {
      return this.statement(ts); // an attribute declaration
    }
    if (this.STATEMENTS.has(ts.type) && !["expression_statement", "compound_statement"].includes(ts.type) || (
      ts.type === "expression_statement" && !this.asm_statement(ts)) || (
      ts.type === "compound_statement" && !this.pre.export_blocks.has(this.local(ts)))) {
      return this.error(ts);
    }
    return this.statement(ts);
  }

  /** The statement or declaration `ts`, with its line; `export`ed where `export` introduced it. */
  override convert(ts: TS): _Node {
    const at = this.local(ts);
    if (ts.type === "compound_statement" && this.pre.export_blocks.has(at)) {
      return this.new_(ts, "exportdeclaration", { braced: true, body: this.listed(
        ts.children, (s) => this.external(s), item(ts.children, 0)) });
    }
    const made = super.convert(ts);
    if (this.pre.exported.has(at)) return this.new_(ts, "exportdeclaration", { body: [made] });
    return made;
  }

  /** C's lists, but for the `;` the pre-pass wrote after a label ending a block, which is no statement. */
  override listed(nodes: TS[], convert: (ts: TS) => any, header: TS | null = null): any[] {
    const kept = nodes.filter((n) => !(n.type === "expression_statement" && this.named(n).length === 0
      && this.pre.empties.has(this.source.offset(n.startIndex))));
    return super.listed(kept, convert, header);
  }

  override expression_statement(ts: TS): _Node {
    const inner = this.named(ts);
    if (inner.length > 0 && inner[0]!.type === "gnu_asm_expression") return this.asm(inner[0]!);
    if (inner.length === 0) return new _Node("expressionstatement");
    if (this.pre.gotos.has(this.local(inner[0]!))) { // `goto *p;`, which the pre-pass made `+p;`
      return new _Node("gotostatement", { target: this.expression(this.require(inner[0]!, "argument")) });
    }
    return new _Node("expressionstatement", { expression: this.expression(inner[0]!) });
  }

  override asserting(_ts: TS): boolean {
    return false; // tree-sitter-cpp reads `static_assert` as a declaration
  }

  override labeled(ts: TS): _Node {
    const label = this.require(ts, "label");
    const made = new _Node("labeledstatement", { label: this.identifier(label) });
    const body = this.named(ts).filter((c) => c.id !== label.id);
    if (body.length > 0 && !(body[0]!.type === "expression_statement" && this.named(body[0]!).length === 0
      && this.pre.empties.has(this.local(body[0]!)))) {
      made.statement = this.statement(body[0]!);
    }
    return made;
  }

  override attributed(ts: TS): _Node {
    const parts = this.named(ts);
    if (item(parts, -1).type === "expression_statement" && this.named(item(parts, -1)).length === 0) {
      return new _Node("attributedeclaration", { attributes: parts.slice(0, -1).map((a) => this.attribute(a)) });
    }
    return new _Node("attributedstatement", { attributes: parts.slice(0, -1).map((a) => this.attribute(a)),
      statement: this.statement(item(parts, -1)) });
  }

  // Statements C++ restates or adds

  /** An init-statement: a declaration, an alias declaration (C++23), or a term. */
  init_statement(ts: TS): any {
    if (ts.type === "declaration") return this.declaration(ts);
    if (ts.type === "alias_declaration") return this.alias(ts);
    if (ts.type === "expression_statement") return new _Branch("expression", this.expression(item(this.named(ts), 0)));
    return new _Branch("expression", this.expression(ts));
  }

  /** The alias declaration the pre-pass blanked where an init-statement stands after `opening`, a `(`, read
   * again (C++23); None where it blanked none. */
  aliased(opening: TS): _Node | null {
    const span = this.pre.aliases.get(this.local(opening));
    if (span === undefined) return null;
    const [converter, root] = this.reparsed("", ...span, ";");
    if (root.hasError) throw new _Invalid("using");
    return converter.alias(item(converter.named(root), 0));
  }

  /** `made`, given its initializer and its condition from a condition_clause. */
  conditioned(ts: TS, made: _Node): _Node {
    const initializer = this.field(ts, "initializer");
    if (initializer !== null) {
      made.initializer = this.init_statement(initializer.type === "init_statement"
        ? item(this.named(initializer), 0) : initializer);
    }
    const value = this.require(ts, "value");
    made.condition = value.type === "declaration" ? this.declaration(value) : new _Branch(
      "expression", this.expression(value));
    return made;
  }

  override if_statement(ts: TS): _Node {
    const made = new _Node("ifstatement", { constexpr: this.has(ts, "constexpr"),
      consequence: this.statement(this.require(ts, "consequence")) });
    const condition = this.require(ts, "condition");
    const keyword = this.pre.keywords.get(this.local(condition));
    if (keyword !== undefined) { // `if consteval`, `if !consteval`, which the pre-pass made `if (1)`
      made.consteval = true;
      made.negated = keyword.startsWith("!");
    } else {
      this.conditioned(condition, made);
    }
    const alternative = this.field(ts, "alternative");
    if (alternative !== null) made.alternative = this.statement(item(this.named(alternative), 0));
    return made;
  }

  switch_statement(ts: TS): _Node {
    return this.conditioned(this.require(ts, "condition"), new _Node(
      "switchstatement", { body: this.statement(this.require(ts, "body")) }));
  }

  override while_statement(ts: TS): _Node {
    return this.conditioned(this.require(ts, "condition"), new _Node(
      "whilestatement", { body: this.statement(this.require(ts, "body")) }));
  }

  do_statement(ts: TS): _Node {
    return new _Node("dostatement", { body: this.statement(this.require(ts, "body")),
      condition: this.condition(this.require(ts, "condition")) });
  }

  override for_statement(ts: TS): _Node {
    const made = new _Node("forstatement", { body: this.statement(this.require(ts, "body")) });
    const [initializer, condition, update] = ["initializer", "condition", "update"].map((n) => this.field(ts, n));
    made.initializer = this.aliased(item(ts.children, 1));
    if (initializer !== null) made.initializer = this.init_statement(initializer!);
    if (condition !== null) {
      made.condition = condition!.type === "declaration" ? this.declaration(condition!) : new _Branch(
        "expression", this.expression(condition!));
    }
    if (update !== null) made.increment = this.expression(update!);
    return made;
  }

  range_for(ts: TS): _Node {
    const attributes: _Node[] = [];
    const declaration = new _Node("simpledeclaration", { specifiers: this.specifiers(ts, attributes), attributes,
      declarators: [new _Node("initdeclarator", { declarator: this.declarator(
        this.require(ts, "declarator")) })] });
    const made = new _Node("rangeforstatement", { declaration, body: this.statement(this.require(ts, "body")) });
    const right = this.require(ts, "right");
    made.range = this.expression(right);
    const initializer = this.field(ts, "initializer");
    made.initializer = this.aliased(item(ts.children, 1));
    if (none(made.initializer) && initializer !== null) {
      made.initializer = this.init_statement(initializer.type === "init_statement"
        ? item(this.named(initializer), 0) : initializer);
    }
    return made;
  }

  co_return(ts: TS): _Node {
    const value = this.named(ts);
    return new _Node("coreturnstatement", { value: value.length > 0 ? this.expression(value[0]!) : null });
  }

  co_yield(ts: TS): _Node {
    return new _Node("expressionstatement", { expression: new _Node("yieldexpression", { operand: this.expression(
      item(this.named(ts), 0)) }) });
  }

  throw(ts: TS): _Node {
    const value = this.named(ts);
    return new _Node("expressionstatement", { expression: new _Node("throwexpression", { operand: value.length > 0
      ? this.expression(value[0]!) : null }) });
  }

  try_statement(ts: TS): _Node {
    const made = new _Node("trystatement", { body: this.block(this.require(ts, "body")), handlers: [] });
    for (const c of this.named(ts)) {
      if (c.type === "catch_clause") {
        const parameters = this.parameters(this.require(c, "parameters"));
        if (parameters.length !== 1) throw new _Invalid(c.type);
        made.handlers.push(this.new_(c, "handler", { parameter: parameters[0],
          body: this.block(this.require(c, "body")) }));
      }
    }
    return made;
  }

  // Declarations

  /** The specifiers of a declaration-like node, in source order. Attributes before the first specifier go to
   * `attributes` when given. */
  override specifiers(ts: TS, attributes: any[] | null = null): _Node[] {
    const out: _Node[] = [];
    const type_ = this.field(ts, "type");
    ts.children.forEach((c, i) => {
      const name = ts.fieldNameForChild(i);
      if (type_ !== null && c.id === type_.id) {
        out.push(...this.specifier(c));
      } else if (ATTRIBUTES.has(c.type) && name === null) {
        (attributes !== null && out.length === 0 ? attributes : out).push(this.attribute(c));
      } else if (["storage_class_specifier", "type_qualifier", "virtual", "explicit_function_specifier"]
        .includes(c.type) || (!c.isNamed && ["typedef", "__extension__", "friend"].includes(c.type))) {
        out.push(...this.specifier(c));
      }
    });
    return out;
  }

  /** The specifiers one tree-sitter node spells. */
  override specifier(ts: TS): _Node[] {
    const kind = ts.type;
    const spelling = this.text(ts);
    if (["identifier", "type_identifier"].includes(kind) && spelling === "auto") { // `auto(x)`, `auto{x}` (C++23)
      return [new _Node("placeholdertypespecifier", { decltype: false })];
    }
    if (kind === "primitive_type" || kind === "type_identifier" && PRIMITIVES.has(spelling)) {
      return [new _Node("primitivetypespecifier", { keyword: spelling })];
    }
    if (kind === "sized_type_specifier") {
      const out: _Node[] = [];
      for (const c of ts.children) {
        out.push(...(!c.isNamed ? [new _Node("primitivetypespecifier", { keyword: c.type })] : this.specifier(c)));
      }
      return out;
    }
    if (["type_identifier", "qualified_identifier", "template_type"].includes(kind)) {
      return [new _Node("namedtypespecifier", { name: this.name(ts) })];
    }
    if (kind === "dependent_type") {
      return [new _Node("typenamespecifier", { name: item(this.specifier(item(this.named(ts), 0)), 0).name })];
    }
    if (kind === "placeholder_type_specifier") {
      const constraint = this.field(ts, "constraint");
      return [new _Node("placeholdertypespecifier", { constraint: constraint !== null ? this.name(constraint) : null,
        decltype: this.named(ts).some((c) => c.type === "decltype") })];
    }
    if (kind === "decltype") {
      return [new _Node("decltypespecifier", { expression: this.expression(item(this.named(ts), 0)) })];
    }
    if (["class_specifier", "struct_specifier", "union_specifier"].includes(kind)) return [this.class_specifier(ts)];
    if (kind === "enum_specifier") return [this.enum_specifier(ts)];
    if (["storage_class_specifier", "virtual", "typedef", "__extension__", "friend"].includes(kind)) {
      return [new _Node("declspecifier", { keyword: spelling })];
    }
    if (kind === "explicit_function_specifier") { // `explicit`, or `explicit(condition)` (C++20)
      const condition = this.named(ts);
      return [new _Node("explicitspecifier", { condition: condition.length > 0 ? this.expression(condition[0]!)
        : null })];
    }
    const inner = this.named(ts); // a type qualifier, the last kind of specifier
    if (inner.length > 0) return [this.attribute(inner[0]!)];
    if (C_ONLY.has(spelling)) throw new _Invalid(spelling);
    if (CV.has(spelling)) return [new _Node("cvqualifier", { keyword: spelling })];
    return [new _Node("declspecifier", { keyword: spelling })]; // `constexpr`, `consteval`, `constinit`, `mutable`
  }

  override class_specifier(ts: TS): _Node {
    const made = new _Node("classspecifier", { key: this.text(item(ts.children, 0)), attributes: [] });
    const name = this.field(ts, "name");
    if (name !== null) made.name = this.name(name);
    for (const c of this.named(ts)) {
      if (ATTRIBUTES.has(c.type)) made.attributes.push(this.attribute(c));
      else if (c.type === "virtual_specifier") made.final = true;
      else if (c.type === "base_class_clause") made.bases = this.bases(c);
    }
    const body = this.field(ts, "body");
    if (body !== null) {
      made.body = true;
      made.members = new _Node("memberlist", { members: this.listed(body.children, (m) => this.member(m),
        item(body.children, 0)) });
    }
    return made;
  }

  bases(ts: TS): _Node[] {
    const out: _Node[] = [];
    let current: _Node | null = null;
    for (const c of ts.children.slice(1)) {
      if (c.type === "comment") continue;
      if (current === null) current = new _Node("basespecifier", { attributes: [] });
      if (c.type === ",") {
        out.push(current);
        current = null;
      } else if (c.type === "virtual") {
        current.virtual = true;
      } else if (c.type === "access_specifier") {
        current.access = this.text(c);
      } else if (c.type === "...") {
        current.pack = true;
      } else if (ATTRIBUTES.has(c.type)) {
        current.attributes.push(this.attribute(c));
      } else {
        current.type = this.name(c);
      }
    }
    return [...out, current!];
  }

  override enum_specifier(ts: TS): _Node {
    let key = "enum";
    if (ts.children.length > 1 && ["class", "struct"].includes(ts.children[1]!.type)) {
      key = `enum ${ts.children[1]!.type}`;
    }
    const made = new _Node("enumspecifier", { key, attributes: this.named(ts).filter((c) => ATTRIBUTES.has(c.type))
      .map((c) => this.attribute(c)) });
    const name = this.field(ts, "name");
    const base = this.field(ts, "base");
    const body = this.field(ts, "body");
    if (name !== null) made.name = this.name(name);
    if (base !== null) made.base = new _Node("typeid", { specifiers: this.specifier(base) });
    if (body !== null) {
      const items = body.children.filter((c) => !c.isMissing && c.type !== "comment");
      made.body = true;
      made.enumerators = this.enumerators(body.children, item(body.children, 0));
      made.trailing_comma = items.length > 2 && item(items, -2).type === ",";
    }
    return made;
  }

  override attribute(ts: TS): _Node {
    if (ts.type === "alignas_qualifier") {
      const operand = item(this.named(ts), 0);
      return new _Node("alignasspecifier", { keyword: this.text(item(ts.children, 0)), operand: operand.type
        === "type_descriptor" ? this.type_id(operand) : this.expression(operand) });
    }
    const made = super.attribute(ts);
    if (ts.type === "attribute_declaration") made.using_namespace = this.pre.namespaces.get(this.local(ts));
    return made;
  }

  override standard_attribute(ts: TS): _Node {
    const prefix = this.field(ts, "prefix");
    const args = this.named(ts).find((c) => c.type === "argument_list") ?? null;
    return new _Node("attribute", { namespace: prefix !== null ? this.text(prefix) : null,
      name: this.text(this.require(ts, "name")),
      arguments: args !== null ? this.named(args).map((c) => this.argument(c)) : [] });
  }

  /** A call's arguments; a type's keyword among them, `va_arg(ap, int)`, which tree-sitter-cpp reads as an
   * error, a type-id, as C's `Parse` reads it. */
  override arguments(ts: TS): _Node[] {
    const out: _Node[] = [];
    for (const c of ts.children) {
      const kept = this.named(c);
      if (c.type === "ERROR" && kept.length === 1 && kept[0]!.type === "primitive_type") {
        for (const n of [c, ...c.children]) this.consumed.add(n.id);
        out.push(new _Node("typeid", { specifiers: this.specifier(kept[0]!) }));
      } else if (c.isNamed && !["comment", "ERROR"].includes(c.type)) {
        out.push(this.argument(c));
      }
    }
    return out;
  }

  /** An argument: an expression, or a type-id, where tree-sitter reads one (a template's, an attribute's). */
  argument(ts: TS): _Node {
    if (ts.type === "type_descriptor") return this.type_id(ts);
    if (ts.type === "initializer_list") return this.initializer_list(ts);
    return this.expression(ts);
  }

  // Names

  name(ts: TS): _Node {
    const kind = ts.type;
    const span = this.pre.conversions.get(this.local(ts));
    if (span !== undefined) return new _Node("conversionname", { type: this.part_type(...span) }); // `x.operator
    // int`, which the pre-pass made a name
    if (NAMES.has(kind) || kind === "primitive_type") return this.identifier(ts);
    if (["template_type", "template_function", "template_method"].includes(kind)) {
      return new _Node("templateid", { name: this.name(this.require(ts, "name")), arguments: this.named(
        this.require(ts, "arguments")).map((c) => this.argument(c)) });
    }
    if (kind === "dependent_name") {
      const made = this.name(item(this.named(ts), 0));
      made.template_keyword = true;
      return made;
    }
    if (kind === "qualified_identifier") {
      const [global_scope, qualifiers, last] = this.qualified_parts(ts);
      return new _Node("qualifiedname", { global_scope, qualifiers, name: this.name(last) });
    }
    if (kind === "destructor_name") return new _Node("destructorname", { type: this.name(item(this.named(ts), 0)) });
    if (kind === "decltype") return item(this.specifier(ts), 0);
    const parts = ts.children.slice(1).filter((c) => c.type !== "comment").map((c) => this.text(c)); // operator_name,
    // the last kind of name
    if (parts.length > 0 && parts[0]!.startsWith("\"\"")) {
      return new _Node("literaloperatorname", { suffix: parts.length > 1 ? parts.at(-1) : parts[0]!.slice(2) });
    }
    return new _Node("operatorname", { operator: ALTERNATIVES.get(parts.join("")) ?? parts.join("") });
  }

  /** A qualified_identifier, which tree-sitter nests: whether it starts with `::`, its qualifiers, and its last
   * name's node. */
  qualified_parts(ts: TS): [boolean, _Node[], TS] {
    const qualifiers: _Node[] = [];
    let node = ts;
    while (node.type === "qualified_identifier") {
      const scope = this.field(node, "scope");
      if (scope !== null) qualifiers.push(this.name(scope));
      node = item(this.fields(node, "name").filter((n) => n.isNamed), 0);
    }
    return [this.field(ts, "scope") === null, qualifiers, node];
  }

  // Declarators

  override declarator(ts: TS): _Node {
    return this.inner_declarator(ts);
  }

  override inner_declarator(ts: TS): _Node {
    const kind = ts.type;
    if (kind === "qualified_identifier") {
      const [global_scope, qualifiers, last] = this.qualified_parts(ts);
      if (last.type === "pointer_type_declarator") { // `C::* declarator`
        const made = this.declarator(last);
        const scope = qualifiers.pop()!;
        made.scope = qualifiers.length > 0 || global_scope ? new _Node("qualifiedname", { global_scope, qualifiers,
          name: scope }) : scope;
        return made;
      }
      if (last.type === "operator_cast") {
        return this.conversion(last, new _Node("qualifiedname", { global_scope, qualifiers }));
      }
    }
    if (NAMES.has(kind) || ["qualified_identifier", "template_function", "template_method", "template_type",
      "destructor_name", "operator_name", "primitive_type"].includes(kind)) {
      return new _Node("iddeclarator", { name: this.name(ts) });
    }
    const inner = this.field(ts, "declarator");
    if (["pointer_declarator", "abstract_pointer_declarator", "pointer_type_declarator"].includes(kind)) {
      const made = new _Node("pointerdeclarator", { declarator: inner !== null ? this.declarator(inner) : null,
        qualifiers: [], attributes: this.blanked_attributes(this.local(ts)) });
      for (const c of this.named(ts)) {
        if (c.type === "type_qualifier" && !C_ONLY.has(this.text(c)) || (
          c.type === "ms_pointer_modifier" && CV.has(this.text(c)))) { // GNU's `__restrict`, which
          made.qualifiers.push(new _Node("cvqualifier", { keyword: this.text(c) })); // it reads as Microsoft's
        } else if (inner === null || c.id !== inner.id) {
          throw new _Invalid(c.type); // Microsoft's pointer modifiers
        }
      }
      return made;
    }
    if (["reference_declarator", "abstract_reference_declarator"].includes(kind)) {
      const parts = this.named(ts);
      return new _Node("referencedeclarator", { rvalue: this.has(ts, "&&"),
        declarator: parts.length > 0 ? this.declarator(parts[0]!) : null });
    }
    if (["array_declarator", "abstract_array_declarator"].includes(kind)) {
      const size = this.field(ts, "size");
      if (this.has(ts, "static") || this.named(ts).some((c) => c.type === "type_qualifier") || (
        size !== null && size.type === "*")) {
        throw new _Invalid(kind); // C's array declarators, which C++ has not
      }
      return new _Node("arraydeclarator", { declarator: inner !== null ? this.declarator(inner) : null,
        size: size !== null ? this.expression(size) : null });
    }
    if (["function_declarator", "abstract_function_declarator"].includes(kind)) return this.function_declarator(ts);
    if (["parenthesized_declarator", "abstract_parenthesized_declarator"].includes(kind)) {
      return new _Node("parenthesizeddeclarator", { declarator: this.declarator(item(this.named(ts), -1)) }); // after
      // a calling convention, `(__cdecl *f)`, which tree-sitter reads as an error
    }
    if (kind === "attributed_declarator") {
      const parts = this.named(ts);
      const made = this.declarator(item(parts, 0));
      made.attributes = [...(made.attributes || []), ...parts.slice(1).map((a) => this.attribute(a))];
      return made;
    }
    if (kind === "variadic_declarator") {
      const parts = this.named(ts);
      return new _Node("packdeclarator", { declarator: parts.length > 0 ? this.declarator(parts[0]!) : null });
    }
    if (kind === "structured_binding_declarator") { // `[a, b]` (C++17)
      return new _Node("structuredbindingdeclarator", { bindings: this.named(ts).map((c) => this.identifier(c)) });
    }
    return this.conversion(ts, null); // an `operator_cast`, the last kind of declarator
  }

  /** A function's declarator; its trailing requires-clause and virt-specifiers, the declaration's, are kept
   * apart, `lifted`. */
  function_declarator(ts: TS): _Node {
    const inner = this.field(ts, "declarator");
    const made = new _Node("functiondeclarator", { declarator: inner !== null ? this.declarator(inner) : null,
      parameters: this.parameters(this.require(ts, "parameters")), qualifiers: [], attributes: [] });
    for (const c of this.named(ts)) {
      if (c.type === "parameter_list" || inner !== null && c.id === inner.id) continue;
      if (c.type === "type_qualifier") {
        made.qualifiers.push(new _Node("cvqualifier", { keyword: this.text(c) }));
      } else if (c.type === "ref_qualifier") {
        made.ref_qualifier = this.text(c);
      } else if (["noexcept", "throw_specifier"].includes(c.type)) {
        made.exception = this.exception(c);
      } else if (c.type === "trailing_return_type") {
        made.trailing_return = this.type_id(item(this.named(c), 0));
      } else if (ATTRIBUTES.has(c.type)) {
        made.attributes.push(this.attribute(c));
      } else if (c.type === "requires_clause") {
        const clause = this.requires_clause(c);
        if (!("requires" in this.lifted)) this.lifted.requires = clause;
      } else { // a virt-specifier, the last kind of part
        (this.lifted.virt_specifiers ??= []).push(this.text(c));
      }
    }
    return made;
  }

  /** `operator type`, a conversion function's name, of its type and the pointers and references after it. */
  conversion_name(ts: TS): _Node {
    const wrappers: TS[] = [];
    let node = this.field(ts, "declarator");
    while (node !== null && ["abstract_pointer_declarator", "abstract_reference_declarator"].includes(node.type)) {
      wrappers.push(node);
      node = this.named(node).length > 0 ? item(this.named(node), -1) : null;
    }
    let declarator: _Node | null = null;
    for (const w of [...wrappers].reverse()) {
      if (w.type === "abstract_pointer_declarator") {
        declarator = new _Node("pointerdeclarator", { declarator, qualifiers: this.named(w)
          .filter((c) => c.type === "type_qualifier").map((c) => new _Node("cvqualifier", { keyword: this.text(c) })) });
      } else {
        declarator = new _Node("referencedeclarator", { rvalue: this.has(w, "&&"), declarator });
      }
    }
    return new _Node("conversionname", { type: new _Node("typeid", { specifiers: this.specifiers(ts), declarator }) });
  }

  /** `operator type ()`, a conversion function's declarator, which tree-sitter nests within the conversion type's
   * pointers: the function's declarator, its name the conversion's. */
  conversion(ts: TS, qualified: _Node | null): _Node {
    let node = this.require(ts, "declarator");
    while (["abstract_pointer_declarator", "abstract_reference_declarator"].includes(node.type)) {
      node = item(this.named(node), -1);
    }
    let name = this.conversion_name(ts);
    if (qualified !== null) {
      qualified.name = name;
      name = qualified;
    }
    const made = this.function_declarator(node);
    made.declarator = new _Node("iddeclarator", { name });
    return made;
  }

  exception(ts: TS): _Node {
    if (ts.type === "noexcept") {
      const condition = this.named(ts);
      return new _Node("noexceptspecifier", { condition: condition.length > 0 ? this.expression(condition[0]!)
        : null });
    }
    return new _Node("throwspecifier", { types: this.named(ts).map((c) => this.type_id(c)) });
  }

  override parameters(ts: TS): _Node[] {
    const out: _Node[] = [];
    for (const c of ts.children) {
      if (["...", "variadic_parameter"].includes(c.type)) {
        out.push(new _Node("ellipsisparameter"));
      } else if (["parameter_declaration", "optional_parameter_declaration", "variadic_parameter_declaration"]
        .includes(c.type)) {
        out.push(this.parameter(c));
      } else if (c.isNamed && c.type !== "comment") {
        throw new _Invalid(c.type);
      }
    }
    return out;
  }

  parameter(ts: TS): _Node {
    const attributes: _Node[] = [];
    const made = new _Node("parameterdeclaration", { specifiers: this.specifiers(ts, attributes), attributes,
      this_keyword: this.pre.this.has(this.local(ts)) });
    const declarator = this.field(ts, "declarator");
    if (declarator !== null) made.declarator = this.declarator(declarator);
    const default_ = this.field(ts, "default_value");
    if (default_ !== null) made.default = this.argument(default_);
    return made;
  }

  template_parameters(ts: TS): _Node[] {
    const out: _Node[] = [];
    for (const c of this.named(ts)) {
      const kind = c.type;
      if (["type_parameter_declaration", "variadic_type_parameter_declaration",
        "optional_type_parameter_declaration"].includes(kind)) {
        out.push(this.type_parameter(c));
      } else if (kind === "template_template_parameter_declaration") {
        const inner = this.type_parameter(item(this.named(c), -1));
        const made = new _Node("templatetemplateparameter", { parameters: this.template_parameters(
          this.require(c, "parameters")), key: inner.key, pack: inner.pack, name: inner.name });
        if (!none(inner.default)) made.default = item(inner.default.specifiers as _Node[], 0).name;
        out.push(made);
      } else { // a constant's parameter, the last kind
        out.push(this.parameter(c));
      }
    }
    return out;
  }

  type_parameter(ts: TS): _Node {
    const first = item(ts.children, 0);
    const made = new _Node("typeparameter", { key: first.type, pack: this.has(ts, "...") });
    const name = this.field(ts, "name") ?? this.named(ts).find((c) => c.type === "type_identifier" && (
      c.id !== first.id)) ?? null;
    if (name !== null) made.name = this.identifier(name);
    const default_ = this.field(ts, "default_type");
    if (default_ !== null) made.default = new _Node("typeid", { specifiers: this.specifier(default_) });
    return made;
  }

  /** A type_descriptor: specifiers in source order, and its abstract declarator, Cpp Types' `typeid`. */
  override type_id(ts: TS): _Node {
    const declarator = this.field(ts, "declarator");
    return new _Node("typeid", { specifiers: this.specifiers(ts), declarator: declarator !== null
      ? this.declarator(declarator) : null });
  }

  // Declarations

  override declaration(ts: TS): _Node {
    const attributes: _Node[] = [];
    const made = new _Node("simpledeclaration", { specifiers: this.specifiers(ts, attributes), attributes,
      declarators: [] });
    const defined = this.defined(ts);
    if (defined !== null) return defined;
    ts.children.forEach((c, i) => {
      const field = ts.fieldNameForChild(i);
      if (field === "declarator" && c.type === "gnu_asm_expression") { // GNU's asm label, which tree-sitter-cpp
        C._identifier(item(made.declarators as _Node[], -1).declarator)!.asm = this.asm_label(c); // reads as a
        // declarator
      } else if (field === "declarator") {
        made.declarators.push(this.init_declarator(c, "initdeclarator"));
      } else if (field === "value") { // a condition's declarator's, which tree-sitter reads as the declaration's
        item(made.declarators as _Node[], -1).initializer = this.initializer(c, item(ts.children, i - 1).type === "=");
      }
    });
    return made;
  }

  /** A function's declaration `= delete` or `= default` outside a class, which tree-sitter-cpp reads as a
   * declarator initialized by a `delete` expression missing its operand, or by a variable named `default`: a
   * function's definition; None for any other declaration. */
  defined(ts: TS): _Node | null {
    const declarators = this.fields(ts, "declarator");
    if (declarators.length !== 1 || declarators[0]!.type !== "init_declarator") return null;
    const value = this.require(declarators[0]!, "value");
    const named = this.named(value);
    const deleted = value.type === "delete_expression" && named.length === 1 && named[0]!.isMissing;
    if (!(deleted || value.type === "identifier" && this.text(value) === "default")) return null;
    this.lifted = {};
    const attributes: _Node[] = [];
    const made = new _Node("functiondefinition", { specifiers: this.specifiers(ts, attributes), attributes,
      declarator: this.declarator(this.require(declarators[0]!, "declarator")),
      body: new _Node(deleted ? "deletedbody" : "defaultedbody") });
    made.virt_specifiers = this.lifted.virt_specifiers;
    made.requires = this.lifted.requires;
    if (C._binder(made.declarator).branch !== "functiondeclarator") throw new _Invalid(ts.type);
    for (const n of named) this.consumed.add(n.id);
    return made;
  }

  /** A declarator, with what initializes it, its trailing `requires` (and, a member's, its virt-specifiers). */
  init_declarator(ts: TS, kind: string): _Node {
    this.lifted = {};
    let made: _Node;
    if (ts.type === "init_declarator") {
      made = new _Node(kind, { declarator: this.declared(this.require(ts, "declarator")) });
      made.initializer = this.initializer(this.require(ts, "value"), this.has(ts, "="));
    } else {
      made = new _Node(kind, { declarator: this.declared(ts) });
    }
    made.requires = this.lifted.requires;
    if (this.lifted.virt_specifiers?.length) {
      if (kind !== "memberdeclarator") throw new _Invalid("virt-specifier");
      made.virt_specifiers = this.lifted.virt_specifiers;
    }
    return made;
  }

  /** What initializes a declarator: `= value`, `(arguments)` or `{items}`. */
  initializer(ts: TS, equals: boolean): _Node {
    if (ts.type === "argument_list") return new _Node("parenthesizedinitializer", { arguments: this.arguments(ts) });
    if (!equals && ts.type === "initializer_list") return this.initializer_list(ts);
    return new _Node("equalinitializer", { value: this.argument(ts) });
  }

  override function_definition(ts: TS): _Node {
    this.lifted = {};
    const attributes: _Node[] = [];
    const made = new _Node("functiondefinition", { specifiers: this.specifiers(ts, attributes), attributes,
      declarator: this.declarator(this.require(ts, "declarator")) });
    made.virt_specifiers = this.lifted.virt_specifiers;
    made.requires = this.lifted.requires;
    if (C._binder(made.declarator).branch !== "functiondeclarator" || C._identifier(made.declarator) === null) {
      throw new _Invalid(ts.type);
    }
    const clauses = new Map(this.named(ts).map((c) => [c.type, c]));
    const body = this.field(ts, "body") ?? clauses.get("try_statement") ?? null;
    if (clauses.has("field_initializer_list")) {
      made.initializers = this.member_initializers(clauses.get("field_initializer_list")!);
    }
    if (body !== null && body.type === "try_statement") {
      const inner = this.named(body).find((c) => c.type === "field_initializer_list") ?? null;
      if (inner !== null) made.initializers = this.member_initializers(inner);
      made.body = this.new_(body, "trystatement", { ...this.try_statement(body) });
    } else if (body !== null) {
      made.body = this.block(body);
    } else if (clauses.has("default_method_clause")) {
      made.body = new _Node("defaultedbody");
    } else { // `= delete`: tree-sitter requires a body or one of these clauses
      made.body = new _Node("deletedbody");
    }
    return made;
  }

  member_initializers(ts: TS): _Node[] {
    const out: _Node[] = [];
    for (const c of this.named(ts)) {
      const parts = this.named(c);
      const value = item(parts, -1);
      const initializer = value.type === "argument_list" ? new _Node("parenthesizedinitializer", {
        arguments: this.arguments(value) }) : this.initializer_list(value);
      out.push(new _Node("memberinitializer", { member: this.name(item(parts, 0)), initializer,
        pack: this.has(c, "...") }));
    }
    return out;
  }

  template_declaration(ts: TS): _Node {
    const parameters = this.require(ts, "parameters");
    const made = new _Node("templatedeclaration", { parameters: this.template_parameters(parameters) });
    for (const c of this.named(ts)) {
      if (c.id === parameters.id) continue;
      if (c.type === "requires_clause") made.requires = this.requires_clause(c);
      else made.declaration = this.templated(c); // what it declares, its one other part
    }
    return made;
  }

  /** What a template declares: a declaration, or, within a class, a member's declaration. */
  templated(ts: TS): _Node {
    if (ts.type === "field_declaration" || ts.type === "declaration" && this.member_context) {
      return this.convert_member(ts);
    }
    if (["class_specifier", "struct_specifier", "union_specifier", "enum_specifier"].includes(ts.type)) {
      return new _Node("simpledeclaration", { specifiers: this.specifier(ts) });
    }
    return this.convert(ts); // tree-sitter-cpp's grammar templates declarations, aliases, concepts and templates
  }

  template_instantiation(ts: TS): _Node {
    const attributes: _Node[] = [];
    const declaration = new _Node("simpledeclaration", { specifiers: this.specifiers(ts, attributes), attributes,
      declarators: [] });
    const declarator = this.require(ts, "declarator");
    if (declarator.isMissing) { // `template class V<int>;`, read with a missing name
      this.consumed.add(declarator.id);
    } else {
      declaration.declarators.push(this.init_declarator(declarator, "initdeclarator"));
    }
    return new _Node("explicitinstantiation", { extern: this.pre.extern.has(this.local(ts)), declaration });
  }

  friend(ts: TS): _Node {
    const inner = this.named(ts);
    if (inner.length > 0 && ["declaration", "function_definition", "field_declaration"].includes(inner[0]!.type)) {
      const made = this.member_context ? this.convert_member(inner[0]!) : this.convert(inner[0]!);
      made.specifiers = [new _Node("declspecifier", { keyword: "friend" }), ...made.specifiers];
      return made;
    }
    const key = ts.children.find((c) => ["class", "struct", "union"].includes(c.type))?.type ?? null;
    const specifier = key !== null ? new _Node("classspecifier", { key, name: this.name(item(inner, 0)) }) : (
      item(this.specifier(item(inner, 0)), 0));
    return new _Node(this.member_context ? "memberdeclaration" : "simpledeclaration", { specifiers: [
      new _Node("declspecifier", { keyword: "friend" }), specifier] });
  }

  alias(ts: TS): _Node {
    return new _Node("aliasdeclaration", { name: this.identifier(this.require(ts, "name")),
      attributes: this.named(ts).filter((c) => ATTRIBUTES.has(c.type)).map((c) => this.attribute(c)),
      type: this.type_id(this.require(ts, "type")) });
  }

  using(ts: TS): _Node {
    const target = this.name(item(this.named(ts), -1));
    if (this.has(ts, "namespace")) {
      return new _Node("usingdirective", { name: target, attributes: this.named(ts)
        .filter((c) => ATTRIBUTES.has(c.type)).map((c) => this.attribute(c)) });
    }
    if (this.has(ts, "enum")) return new _Node("usingenumdeclaration", { type: target });
    const made = new _Node("usingdeclaration", { declarators: [new _Node("usingdeclarator", {
      typename_keyword: this.has(ts, "typename") || this.pre.typenames.has(this.local(item(this.named(ts), -1))),
      name: target })] });
    for (const [start, end] of this.pre.usings.get(this.local(ts)) ?? []) {
      const [converter, root] = this.reparsed("using ", start, end, ";");
      if (root.hasError) throw new _Invalid("using");
      made.declarators = [...made.declarators, ...converter.using(item(converter.named(root), 0)).declarators];
    }
    return made;
  }

  namespace(ts: TS): _Node {
    const made = new _Node("namespacedefinition", { inline: this.has(ts, "inline"),
      attributes: this.named(ts).filter((c) => ATTRIBUTES.has(c.type)).map((c) => this.attribute(c)) });
    const name = this.field(ts, "name");
    made.names = name !== null ? this.namespace_names(name).map(([inline, n]) => new _Node("namespacename", {
      inline, name: this.identifier(n) })) : [];
    const body = this.require(ts, "body");
    made.body = this.listed(body.children, (s) => this.external(s), item(body.children, 0));
    return made;
  }

  /** The names of a namespace_identifier or nested_namespace_specifier, which tree-sitter nests, each with
   * whether `inline` precedes it. */
  namespace_names(ts: TS): [boolean, TS][] {
    if (ts.type === "namespace_identifier") return [[false, ts]];
    const out: [boolean, TS][] = [];
    let inline = false;
    for (const c of ts.children) {
      if (c.type === "inline") {
        inline = true;
      } else if (c.isNamed) {
        const found = this.namespace_names(c);
        out.push([inline || item(found, 0)[0], item(found, 0)[1]]);
        out.push(...found.slice(1));
        inline = false;
      }
    }
    return out;
  }

  namespace_alias(ts: TS): _Node {
    const name = this.require(ts, "name");
    const target = item(this.named(ts).filter((c) => c.id !== name.id), 0);
    let resolved: _Node;
    if (target.type === "nested_namespace_specifier") {
      const parts = this.namespace_names(target).map(([, n]) => this.identifier(n));
      resolved = new _Node("qualifiedname", { qualifiers: parts.slice(0, -1), name: item(parts, -1),
        global_scope: item(target.children, 0).type === "::" });
    } else {
      resolved = this.name(target);
    }
    return new _Node("namespacealiasdefinition", { name: this.identifier(name), target: resolved });
  }

  static_assert(ts: TS): _Node {
    const message = this.field(ts, "message");
    return new _Node("staticassertdeclaration", { keyword: this.text(item(ts.children, 0)),
      condition: this.expression(this.require(ts, "condition")),
      message: message !== null ? this.expression(message) : null });
  }

  linkage(ts: TS): _Node {
    const body = this.require(ts, "body");
    const language = [...this.text(this.require(ts, "value"))].slice(1, -1).join("");
    if (body.type === "declaration_list") {
      return new _Node("linkagespecification", { language, braced: true, body: this.listed(
        body.children, (s) => this.external(s), item(body.children, 0)) });
    }
    return new _Node("linkagespecification", { language, body: [this.external(body)] });
  }

  concept(ts: TS): _Node {
    const name = this.require(ts, "name");
    return new _Node("conceptdefinition", { name: this.identifier(name), attributes: [], constraint: this.expression(
      item(this.named(ts).filter((c) => c.id !== name.id), 0)) });
  }

  // Members

  override convert_member(ts: TS): _Node {
    const outer = this.member_context;
    this.member_context = true;
    let made: _Node;
    try {
      made = this.member_kind(ts);
    } finally {
      this.member_context = outer;
    }
    made.line = this.line(ts);
    return made;
  }

  member_kind(ts: TS): _Node {
    const kind = ts.type;
    if (kind.startsWith("preproc_")) return this.directive(ts, "member");
    if (kind === "access_specifier") return new _Node("accessspecifier", { access: this.text(ts) });
    if (["field_declaration", "declaration", "type_definition"].includes(kind)) {
      const attributes: _Node[] = [];
      const made = new _Node("memberdeclaration", { specifiers: this.specifiers(ts, attributes), attributes,
        declarators: [] });
      const kids = ts.children;
      kids.forEach((c, i) => {
        const field = ts.fieldNameForChild(i);
        if (field === "declarator") {
          if (c.isMissing) { // an unnamed bit-field, which tree-sitter reads with a missing name
            this.consumed.add(c.id);
            made.declarators.push(new _Node("memberdeclarator"));
          } else {
            made.declarators.push(this.init_declarator(c, "memberdeclarator"));
          }
        } else if (field === "default_value") {
          const equals = item(kids, i - 1).type === "=";
          const value = this.initializer(c, equals);
          if (equals && c.type === "number_literal" && this.text(c) === "0" && (
            C._binder(item(made.declarators as _Node[], -1).declarator).branch === "functiondeclarator")) {
            item(made.declarators as _Node[], -1).pure = true; // `= 0`, the pure-specifier
          } else {
            item(made.declarators as _Node[], -1).initializer = value;
          }
        } else if (c.type === "bitfield_clause") {
          item(made.declarators as _Node[], -1).bitfield = this.expression(item(this.named(c), 0));
          const span = this.pre.bitfields.get(this.source.offset(c.endIndex));
          if (span !== undefined) { // its initializer (C++20), which the pre-pass blanked
            const [converter, root] = this.reparsed("int _ ", ...span, ";");
            const declarator = item(converter.named(root), 0);
            if (root.hasError) throw new _Invalid("bitfield");
            const value = converter.require(converter.require(declarator, "declarator"), "value");
            item(made.declarators as _Node[], -1).initializer = converter.initializer(
              value, converter.has(converter.require(declarator, "declarator"), "="));
          }
        }
      });
      return made;
    }
    const made = this.convert(ts);
    if (!["functiondefinition", "usingdeclaration", "usingenumdeclaration", "aliasdeclaration",
      "staticassertdeclaration", "templatedeclaration", "emptydeclaration", "memberdeclaration", "comment"]
      .includes(made.branch)) {
      throw new _Invalid(kind);
    }
    return made;
  }

  // Expressions

  identifier_expression(ts: TS): _Node {
    return new _Node("idexpression", { name: this.name(ts) });
  }

  override null(ts: TS): _Node {
    const text = this.text(ts);
    if (text === "nullptr") return new _Node("constant", { singleton: "nullptr", text });
    return new _Node("idexpression", { name: this.identifier(ts) }); // `NULL`, a macro's name
  }

  override number(ts: TS): _Node {
    return number(this.text(ts));
  }

  override quoted(ts: TS): _Node {
    if (ts.type === "raw_string_literal") {
      const text = [...this.text(ts)];
      const quote = text.indexOf("\"");
      const opening = text.indexOf("(", quote);
      const delimiter = text.slice(quote + 1, opening).join("");
      return new _Node("literal", { value: _scalar(text.slice(opening + 1, text.length - [...delimiter].length - 2)
        .join("")), text: text.join(""), prefix: text.slice(0, quote - 1).join("") || null, quote: "\"",
        raw: true, delimiter: delimiter || null });
    }
    return super.quoted(ts);
  }

  user_defined(ts: TS): _Node {
    const [literal, suffix] = this.named(ts);
    const text = this.text(literal!);
    if (literal!.type === "concatenated_string") { // of adjacent strings, `"a" "b"_s`
      const [made, blanked] = this.adjacent(literal!);
      if ([...blanked].some((s) => s !== this.text(suffix!))) throw new _Invalid(ts.type);
      return new _Node("userdefinedliteral", { concatenation: made, suffix: this.text(suffix!) });
    }
    const made = literal!.type === "number_literal" ? number(text) : this.expression(literal!);
    return new _Node("userdefinedliteral", { literal: made, suffix: this.text(suffix!) });
  }

  /** Adjacent strings, and the suffixes the pre-pass blanked among them. */
  adjacent(ts: TS): [_Node, Set<string>] {
    const strings = this.named(ts);
    return [new _Node("concatenatedstring", { parts: strings.map((c) => this.expression(c)) }), new Set(
      strings.filter((c) => this.pre.suffixes.has(this.local(c))).map((c) => this.pre.suffixes.get(this.local(c))!))];
  }

  /** Adjacent strings, or a user-defined literal's where the pre-pass blanked the suffixes before the last
   * (`"a"_s "b"`), each the same. */
  concatenated(ts: TS): _Node {
    const [made, blanked] = this.adjacent(ts);
    if (blanked.size === 0) return made;
    if (blanked.size > 1) throw new _Invalid(ts.type);
    return new _Node("userdefinedliteral", { concatenation: made, suffix: [...blanked][0] });
  }

  override binary(ts: TS): _Node {
    const operator = this.text(this.require(ts, "operator"));
    return new _Node("binaryexpression", { left: this.expression(this.require(ts, "left")),
      operator: ALTERNATIVES.get(operator) ?? operator, right: this.expression(this.require(ts, "right")) });
  }

  assignment(ts: TS): _Node {
    const operator = this.text(this.require(ts, "operator"));
    return new _Node("assignmentexpression", { left: this.expression(this.require(ts, "left")),
      operator: ALTERNATIVES.get(operator) ?? operator, right: this.argument(this.require(ts, "right")) });
  }

  override unary(ts: TS): _Node {
    const made = super.unary(ts);
    if (made.branch === "unaryexpression") made.operator = ALTERNATIVES.get(made.operator) ?? made.operator;
    return made;
  }

  override call(ts: TS): _Node {
    const fn = this.require(ts, "function");
    const args = this.require(ts, "arguments");
    if (fn.type === "primitive_type" || fn.type === "identifier" && this.text(fn) === "auto") {
      return new _Node("functionalcastexpression", { type: item(this.specifier(fn), 0), // `int(x)`, `auto(x)`
        initializer: new _Node("parenthesizedinitializer", { arguments: this.arguments(args) }) });
    }
    if (fn.type === "identifier" && ["typeid", "noexcept", "_Pragma"].includes(this.text(fn))) {
      return this.operator_call(this.text(fn), args);
    }
    if (fn.type === "identifier" && this.text(fn) === "__has_include") return this.has_include(fn, args);
    if (fn.type === "template_function") {
      const name = this.text(this.require(fn, "name"));
      const types = this.named(this.require(fn, "arguments"));
      if (CASTS.has(name) && types.length === 1 && types[0]!.type === "type_descriptor") {
        const operands = this.named(args);
        if (operands.length !== 1) throw new _Invalid(name);
        return new _Node("namedcastexpression", { operator: name, type: this.type_id(types[0]!),
          operand: this.expression(operands[0]!) });
      }
    }
    return new _Node("callexpression", { function: this.expression(fn), arguments: this.arguments(args) });
  }

  /** `typeid(x)`, `noexcept(x)` and `_Pragma("...")`, which tree-sitter-cpp reads as calls: `typeid` of a
   * type-id, which it cannot read there, read again as one. */
  operator_call(keyword: string, args: TS): _Node {
    const operands = this.named(args);
    if (keyword === "_Pragma") {
      if (operands.length !== 1 || operands[0]!.type !== "string_literal") throw new _Invalid(keyword);
      return C._Converter.pragma(this.expression(operands[0]!));
    }
    if (keyword === "typeid" && args.hasError) {
      for (const c of args.children) this.consumed.add(c.id);
      const operand = this.part_type(this.local(args) + 1, this.source.offset(args.endIndex) - 1);
      return new _Node("typeidexpression", { operand });
    }
    if (operands.length !== 1) throw new _Invalid(keyword);
    return new _Node(keyword === "typeid" ? "typeidexpression" : "noexceptexpression", {
      operand: this.argument(operands[0]!) });
  }

  override field_expression(ts: TS): _Node {
    let operator = this.text(this.require(ts, "operator"));
    const member = this.require(ts, "field");
    operator = this.pre.keywords.get(this.local(this.require(ts, "operator"))) ?? operator; // `->*`, made `.*`
    if ([".*", "->*"].includes(operator)) {
      return new _Node("binaryexpression", { left: this.expression(this.require(ts, "argument")), operator,
        right: this.expression(member) });
    }
    const keyword = member.type === "dependent_name"; // `object.template name<...>`: the keyword is the access's
    return new _Node("memberexpression", { object: this.expression(this.require(ts, "argument")), operator,
      template_keyword: keyword, member: this.name(keyword ? item(this.named(member), 0) : member) });
  }

  subscript(ts: TS): _Node {
    return new _Node("subscriptexpression", { object: this.expression(this.require(ts, "argument")),
      indices: this.arguments(this.require(ts, "indices")) });
  }

  override sizeof(ts: TS): _Node {
    const type_ = this.field(ts, "type");
    if (type_ !== null) return new _Node("sizeofexpression", { operand: this.type_id(type_) });
    const value = this.require(ts, "value");
    if (this.has(ts, "...")) return new _Node("sizeofpackexpression", { pack: this.identifier(value) });
    return new _Node("sizeofexpression", { operand: this.expression(value) });
  }

  new_expression(ts: TS): _Node {
    const type_ = this.require(ts, "type");
    let declarator: _Node | null = null;
    let node = this.field(ts, "declarator");
    while (node !== null) {
      declarator = new _Node("arraydeclarator", { declarator, size: this.expression(this.require(node, "length")) });
      node = this.named(node).find((c) => c.type === "new_declarator") ?? null;
    }
    const placement = this.field(ts, "placement");
    const args = this.field(ts, "arguments");
    const made = new _Node("newexpression", { global_scope: this.has(ts, "::"),
      placement: placement !== null ? this.arguments(placement) : [],
      type: new _Node("typeid", { specifiers: this.specifier(type_), declarator }) });
    if (args !== null) made.initializer = this.initializer(args, false);
    return made;
  }

  delete(ts: TS): _Node {
    return new _Node("deleteexpression", { global_scope: this.has(ts, "::"), array: this.has(ts, "["),
      operand: this.expression(item(this.named(ts), 0)) });
  }

  fold(ts: TS): _Node {
    const left = this.require(ts, "left");
    const right = this.require(ts, "right");
    const operator = this.text(this.require(ts, "operator"));
    return new _Node("foldexpression", { left: left.isNamed ? this.expression(left) : null,
      operator: ALTERNATIVES.get(operator) ?? operator, right: right.isNamed ? this.expression(right) : null });
  }

  pack_expansion(ts: TS): _Node {
    return new _Node("packexpansion", { pattern: this.argument(this.require(ts, "pattern")) });
  }

  override initializer_list(ts: TS): _Node {
    const kids = ts.children.filter((c) => !c.isMissing && c.type !== "comment");
    const items = this.named(ts).map((c) => (c.type === "initializer_pair" ? this.designated(c) : this.argument(c)));
    return new _Node("initializerlist", { items, trailing_comma: kids.length > 2 && item(kids, -2).type === "," });
  }

  override designated(ts: TS): _Node {
    const designators: _Node[] = [];
    for (const d of this.fields(ts, "designator")) {
      if (!["field_designator", "field_identifier"].includes(d.type)) {
        throw new _Invalid(d.type); // C's index designators, which C++ has not
      }
      designators.push(new _Node("fielddesignator", { name: this.identifier(
        d.type === "field_designator" ? item(this.named(d), 0) : d) }));
    }
    const value = this.require(ts, "value");
    const initializer = value.type === "initializer_list" && !this.has(ts, "=") ? this.initializer_list(value) : (
      new _Node("equalinitializer", { value: this.argument(value) }));
    return new _Node("designatedinitializer", { designators, initializer });
  }

  compound_literal(ts: TS): _Node {
    const type_ = this.require(ts, "type");
    if (type_.type === "type_descriptor") throw new _Invalid(ts.type); // C's compound literal, which C++ has not
    return new _Node("functionalcastexpression", { type: item(this.specifier(type_), 0),
      initializer: this.initializer_list(this.require(ts, "value")) });
  }

  lambda_(ts: TS): _Node {
    const made = new _Node("lambdaexpression", { captures: [], block: this.block(this.require(ts, "body")) });
    made.attributes = [];
    for (const [start, end] of this.pre.lambdas.get(this.local(ts)) ?? []) { // which the pre-pass blanked (C++23)
      const [converter, root] = this.reparsed("", start, end, " int _;");
      made.attributes.push(converter.attribute(item(converter.named(item(converter.named(root), 0)), 0)));
    }
    const captures = this.require(ts, "captures").children.filter((c) => c.type !== "comment");
    let i = 1;
    while (i < captures.length - 1) {
      const c = captures[i]!;
      i += 1;
      if (c.type === ",") continue;
      if (c.type === "lambda_default_capture") {
        made.captures.push(new _Node("defaultcapture", { mode: this.text(c) }));
      } else if (c.type === "&") {
        const target = item(captures, i);
        i += 1;
        const pack = target.type === "parameter_pack_expansion";
        made.captures.push(new _Node("simplecapture", { by_reference: true, pack, name: this.identifier(
          pack ? this.require(target, "pattern") : target) }));
      } else if (c.type === "*") {
        made.captures.push(new _Node("thiscapture", { copy: true }));
        i += 1;
      } else if (c.type === "this") {
        made.captures.push(new _Node("thiscapture"));
      } else if (c.type === "lambda_capture_initializer") {
        const value = this.require(c, "right");
        made.captures.push(new _Node("initcapture", { by_reference: this.has(c, "&"), pack: this.has(c, "..."),
          name: this.identifier(this.require(c, "left")), initializer: this.initializer(value, this.has(c, "=")) }));
      } else if (c.type === "parameter_pack_expansion") {
        made.captures.push(new _Node("simplecapture", { name: this.identifier(this.require(c, "pattern")),
          pack: true }));
      } else { // a name, the last kind of capture
        made.captures.push(new _Node("simplecapture", { name: this.identifier(c) }));
      }
    }
    const parameters = this.field(ts, "template_parameters");
    if (parameters !== null) made.template_parameters = this.template_parameters(parameters);
    const constraint = this.field(ts, "constraint");
    if (constraint !== null) made.template_requires = this.requires_clause(constraint);
    const declarator = this.field(ts, "declarator");
    if (declarator !== null) made.declarator = this.lambda_declarator(declarator);
    return made;
  }

  lambda_declarator(ts: TS): _Node {
    const parameters = this.require(ts, "parameters");
    const made = new _Node("lambdadeclarator", { parameters: this.parameters(parameters), specifiers: [],
      attributes: [] });
    let static_ = this.pre.statics.get(this.local(parameters)); // `static` (C++23), which the pre-pass blanked
    for (const c of this.named(ts)) {
      if (static_ !== undefined && this.local(c) > static_) {
        made.specifiers.push(new _Node("declspecifier", { keyword: "static" }));
        static_ = undefined;
      }
      if (c.type === "parameter_list") continue;
      if (["type_qualifier", "storage_class_specifier"].includes(c.type)) {
        made.specifiers.push(new _Node("declspecifier", { keyword: this.text(c) }));
      } else if (["noexcept", "throw_specifier"].includes(c.type)) {
        made.exception = this.exception(c);
      } else if (c.type === "trailing_return_type") {
        made.trailing_return = this.type_id(item(this.named(c), 0));
      } else if (c.type === "requires_clause") {
        made.requires = this.requires_clause(c);
      } else { // an attribute specifier, the last kind of part
        made.attributes.push(this.attribute(c));
      }
    }
    if (static_ !== undefined) made.specifiers.push(new _Node("declspecifier", { keyword: "static" }));
    return made;
  }

  requires_expression(ts: TS): _Node {
    const parameters = this.field(ts, "parameters");
    const made = new _Node("requiresexpression", { parameters: parameters !== null ? this.parameters(parameters) : [],
      requirements: [] });
    for (const r of this.named(this.require(ts, "requirements"))) {
      if (r.type !== "simple_requirement" || this.named(r).length > 0) { // tree-sitter reads `;` after some as
        made.requirements.push(this.requirement(r)); // empty ones
      }
    }
    return made;
  }

  requirement(ts: TS): _Node {
    if (ts.type === "simple_requirement") {
      const inner = this.named(ts);
      if (item(inner, 0).type === "requires_clause") { // `requires constraint;`
        return new _Node("nestedrequirement", { constraint: this.requires_clause(inner[0]!) });
      }
      return new _Node("simplerequirement", { expression: this.expression(item(inner, 0)) });
    }
    if (ts.type === "type_requirement") return new _Node("typerequirement", { name: this.name(item(this.named(ts), 0)) });
    const parts = this.named(ts);
    const made = new _Node("compoundrequirement", { expression: this.expression(item(parts, 0)),
      noexcept: this.has(ts, "noexcept") });
    for (const p of parts.slice(1)) made.return_type = this.name(this.require(item(this.named(p), 0), "type"));
    return made;
  }

  requires_clause(ts: TS): _Node {
    return this.constraint(this.fields(ts, "constraint"));
  }

  /** A constraint expression from tree-sitter's constraint fields, which hold parentheses as tokens. */
  constraint(parts: TS[]): _Node {
    if (item(parts, 0).type === "(") {
      return new _Node("parenthesizedexpression", { expression: this.constraint(parts.slice(1, -1)) });
    }
    const ts = parts[0]!;
    if (["constraint_conjunction", "constraint_disjunction"].includes(ts.type)) {
      const operator = this.text(this.require(ts, "operator"));
      return new _Node("binaryexpression", { left: this.constraint(this.fields(ts, "left")),
        operator: ALTERNATIVES.get(operator) ?? operator, right: this.constraint(this.fields(ts, "right")) });
    }
    if (["template_type", "type_identifier"].includes(ts.type)) return new _Node("idexpression", { name: this.name(ts) });
    return this.expression(ts);
  }
}

const _C = C._Converter;

/** C's converter's table, each method in it this converter's, which may override C's. */
function virtual(table: Map<string, Method>): Map<string, Method> {
  const own = (method: Method): boolean => (_C.prototype as any)[method.name] === method;
  return new Map([...table].map(([kind, method]) => [kind, own(method)
    ? (Converter.prototype as any)[method.name] : method]));
}

/** Each method, as the converter's, by the node type it converts. */
const methods = (table: Record<string, Method>): [string, Method][] => Object.entries(table);

const X = Converter.prototype;

Converter.EXPRESSIONS = new Map([
  ...[...virtual(_C.EXPRESSIONS)].filter(([k]) => !["identifier", "generic_expression", "offsetof_expression",
    "compound_literal_expression"].includes(k)),
  ...[...NAMES, "qualified_identifier", "template_function", "template_method", "dependent_name", "destructor_name",
    "operator_name"].map((n): [string, Method] => [n, X.identifier_expression]),
  ...methods({
    number_literal: X.number, char_literal: X.quoted, string_literal: X.quoted,
    raw_string_literal: X.quoted, user_defined_literal: X.user_defined,
    concatenated_string: X.concatenated,
    null: X.null, this: (_ts: TS) => new _Node("thisexpression"),
    binary_expression: X.binary, assignment_expression: X.assignment,
    unary_expression: X.unary, pointer_expression: X.unary,
    cast_expression(this: Converter, ts: TS) {
      return new _Node("castexpression", { type: this.type_id(this.require(ts, "type")),
        operand: this.expression(this.require(ts, "value")) });
    },
    call_expression: X.call, field_expression: X.field_expression,
    subscript_expression: X.subscript, sizeof_expression: X.sizeof,
    alignof_expression(this: Converter, ts: TS) {
      return new _Node("alignofexpression", { keyword: this.text(item(ts.children, 0)),
        operand: this.type_id(this.require(ts, "type")) });
    },
    new_expression: X.new_expression, delete_expression: X.delete, fold_expression: X.fold,
    parameter_pack_expansion: X.pack_expansion, initializer_list: X.initializer_list,
    compound_literal_expression: X.compound_literal, lambda_expression: X.lambda_,
    requires_expression: X.requires_expression, requires_clause: X.requires_clause,
    co_await_expression(this: Converter, ts: TS) {
      return new _Node("awaitexpression", { operand: this.expression(this.require(ts, "argument")) });
    },
    conditional_expression(this: Converter, ts: TS) {
      return new _Node("conditionalexpression", { condition: this.expression(this.require(ts, "condition")),
        consequence: this.field(ts, "consequence") !== null ? this.expression(this.field(ts, "consequence")!) : null,
        alternative: this.argument(this.require(ts, "alternative")) });
    },
  }),
]);

Converter.STATEMENTS = new Map([
  ...virtual(_C.STATEMENTS),
  ...methods({
    if_statement: X.if_statement, switch_statement: X.switch_statement,
    while_statement: X.while_statement, do_statement: X.do_statement,
    for_statement: X.for_statement, for_range_loop: X.range_for,
    co_return_statement: X.co_return, co_yield_statement: X.co_yield,
    throw_statement: X.throw, try_statement: X.try_statement,
  }),
]);

/** A directive where a statement stands. */
function directive_statement(this: Converter, ts: TS): _Node {
  return this.directive(ts, "statement");
}

Converter.DECLARATIONS = new Map([
  ...virtual(_C.DECLARATIONS),
  ...methods({
    type_definition: X.declaration, function_definition: X.function_definition,
    template_declaration: X.template_declaration,
    template_instantiation: X.template_instantiation, friend_declaration: X.friend,
    alias_declaration: X.alias, using_declaration: X.using,
    namespace_definition: X.namespace, namespace_alias_definition: X.namespace_alias,
    static_assert_declaration: X.static_assert, linkage_specification: X.linkage,
    concept_definition: X.concept,
    ...Object.fromEntries(["preproc_include", "preproc_def", "preproc_function_def", "preproc_call", "preproc_if",
      "preproc_ifdef"].map((kind) => [kind, directive_statement])),
  }),
]);

// --- The transaction ---

/** `text` parsed, pre-passed and parsed again where the pre-pass rewrote it: its source, what the pre-pass rewrote,
 * and tree-sitter's tree. */
function parsed(text: string): [_Source, Prepared, Tree] {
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

/** The callback of the transaction that writes `text`, C++ source, as the translation unit at `path` in the
 * workspace: given to `store.transaction`, or, with `store`, to `store.Mutations.OfTransaction`. Throws `ParseError`
 * only for text that is no text, a lone surrogate (which no encoding writes), now, before any transaction: invalid
 * syntax is kept (`Programs.Cpp.Error`, the dialects' `error` and `missing`). */
export function parse(text: string, path: string, store: any = null): (txn: any) => any {
  const at = surrogate(text);
  if (at !== null) { // a lone surrogate
    const before = [...text].slice(0, at);
    const line = before.filter((ch) => ch === "\n").length + 1;
    throw new ParseError("not text: a lone surrogate", line, at - (before.lastIndexOf("\n") + 1) + 1);
  }
  const [source, prepared, tree] = parsed(text);
  const body = C._write(cpp(new Converter(source, prepared).unit(tree.rootNode)));

  return (txn: any): any => {
    const symbols = {
      ws: store !== null ? store.registered("Programs.Framework.Workspace") : txn.Programs.Framework.Workspace,
      unit: store !== null ? store.registered(`${LANGUAGE}.TranslationUnit`) : txn.Programs.Cpp.TranslationUnit };
    return txn.uid(path).mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
      .symbols(symbols)
      .spec([
        (_: any) => _.ws.files({ [path]: (e: any) => e.file(_.unit) }),
        (_: any) => _.unit.body(body),
      ])]))]);
  };
}
