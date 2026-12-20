<!-- nav -->
[← 9 · Constraints in hardware (TypeScript)](../typescript5/tutorials/09_Constraints_In_Hardware.ipynb) · [Home](../README.md) · [Conformance corpus →](../conformance/README.md)

# Equivalence of the implementations

`python3/` and `typescript5/` implement the same package, and follow mbse-schemas' rules for equivalence
([mbse-schemas' equivalence](https://github.com/pitaman71/mbse-schemas/blob/main/docs/EQUIVALENCE.md)): the same API and messages, byte-identical JSON,
interchangeable data, the same test cases under the same IDs, and full coverage in both. This document covers what is
specific to this package: the framework, the Python 3, TypeScript 5, C, C++ and SystemVerilog languages with their
standards, and the transpiler. Its deliberate differences are the list mbse-basis
[PRI-040: deliberate differences listed](../../mbse-basis/docs/PRINCIPLES.md#PRI-040) asks every repository to keep.

Equivalence is a merge criterion, as mbse-basis
[PRI-028: both implementations change together](../../mbse-basis/docs/PRINCIPLES.md#PRI-028) states it: a change merges
only when both implementations hold the same case IDs and assertions in their tests and tutorials, both are covered
100%, their corpora are byte-identical, and they differ only as listed here. Nothing is set aside from either suite,
either type-check or either coverage gate.

## How it is checked

| Check | Where |
|---|---|
| Every test case exists in both implementations, same ID, same order, the same assertions | `python3/tests/*.ipynb`, `typescript5/tests/*.ipynb` |
| Every tutorial has the same steps in both languages, with the same answers | `python3/tutorials/*.ipynb`, `typescript5/tutorials/*.ipynb`, checked by SKL-05 |
| Parsing gives the same tree, and printing the same text | each language's corpus (`c23.c`, `cpp20.cpp`, `cpp23.cpp`, `python314.py`, `typescript59.ts`, `typescript59-jsx.tsx`, `systemverilog2023.sv`): the frame of its parse and its print, compared byte for byte by P3CONF, TS5CONF, CCONF, XCONF and SVCONF |
| Errors report the same message, line and column | P3PRS-13, TS5PRS-12, CPRS-09, XPRS-09 and SVPRS-14, the same in both suites |
| Python trees mean what CPython reads | P3PRS-14, P3PRT-01 to P3PRT-05 and P3CONF-03 parse what is printed with CPython's `ast`, in the Python suite |
| Transpiling gives the same tree, which means what the source means | TRN-01 checks each translation in `conformance/transpilers/` against what both implementations write, and that it prints what the source prints; TRN-02 to TRN-08 are the same tables in both suites |
| The agent guides are current, and each case the skill links exists in both languages | the SKL suite |
| Full code coverage in both | the coverage gates below |

Each language's `typescript5/src/<Language>/Statements.ts` installs the schemas `python3/mbse/Programs/<Language>/Statements.py`
installs, kind for kind, property for property and in the same order; a kind added to one and not the other changes
the corpus' frames, and its CONF suite fails.

## Coverage

| | Python | TypeScript |
|---|---|---|
| Command | `uv run coverage run -m pytest && uv run coverage combine && uv run coverage report` | `npm run coverage` |
| Required | 100% of statements and branches | 100% of statements, branches, functions and lines |

A gap in one implementation is closed by an assertion in the shared case, in both suites, never by a one-language
test.

## Deliberate differences

Beyond mbse-schemas' own (native types, `Map` for plain data, errors, and so on):

| Area | Python | TypeScript | Why | Cases |
|---|---|---|---|---|
| Integers | `int` | `bigint` | as mbse-schemas | T01.4, P3PRS-03 |
| The parser | tree-sitter's Python binding, with the tree-sitter-c, tree-sitter-cpp, tree-sitter-python and tree-sitter-typescript wheels | web-tree-sitter, with each grammar's wasm, loaded by a top-level `await` when a language's `_Parser` is first imported; `Framework/_TreeSitter` initializes web-tree-sitter once for all | web-tree-sitter needs no native build; the wasm is the same grammar, pinned to the same version, but for tree-sitter-c, whose npm package is at 0.24.1 where PyPI's is at 0.24.2, the same grammar, their `parser.c` differing only in its header comment and its patch version | P3PRS-01, TS5PRS-01, CPRS-01, XPRS-01 |
| Checking Python trees against CPython | P3PRS-14, P3PRT-01 to P3PRT-05 and P3CONF-03 parse what is printed with CPython's `ast` | none | TypeScript cannot run CPython; P3CONF makes TypeScript's tree Python's | P3PRS-14, P3PRT-01..05, P3CONF-03 |
| A regular expression's group name | `TypeScript5.RegExp` reads it by `str.isidentifier()` | by mbse-expressions' `isIdentifier`, a regular expression of Unicode's `XID_Start` and `XID_Continue` | each runtime's own Unicode tables, which agree but for characters one runtime's Unicode version has and the other's lacks | TS5PRS-14 |
| Positions | the text is passed to tree-sitter as UTF-16LE, and its byte offsets converted to code points | converted from UTF-16 units to code points | each runtime's own string offsets; tree-sitter reads UTF-16 in both, since its error recovery depends on the encoding | TS5PRS-12, CPRS-09, XPRS-09 |
| A Python 3 literal's value | `Python3.Parse` reads a literal's spelling with `ast.literal_eval` | `Python3.Parse` reads the spelling by Python's lexical rules: bases and digit separators, imaginary numbers, string and bytes prefixes, quotes and escapes, refusing what CPython refuses; the transpiler reads the literals it writes the same way, through `Python3.Parse.evaluated`, which the TypeScript implementation exports for it | TypeScript cannot run CPython | P3PRS-03, TRN-05 |
| Building terms in the tests | P3PRT reads each expression with mbse-expressions' `Python3.Text.FromText` | P3PRT writes each with the `Python3` dialect's constructors (`P.name`, `P.call`, ...) | `FromText` reads through CPython's `ast`, and exists in Python only (mbse-expressions' equivalence) | P3PRT-01..06 |
| A Python version to check against | `Check.check(store, path, (3, 12))` or `"Python 3.12"`; a version not covered shown as `repr` shows the tuple | `Check.check(store, path, [3, 12])` or `"Python 3.12"`, shown as Python shows it (`(3, 16)`) | TypeScript has no tuples | P3CHK-02..04, P3CHK-10 |
| A TypeScript 5 version to check against | `TypeScript5.Check.check(store, path, (5, 9))` or `"TypeScript 5.9"`; a version not covered shown as `repr` shows the tuple | `TypeScript5.Check.check(store, path, [5, 9])` or `"TypeScript 5.9"`, shown as Python shows it (`(6, 0)`) | TypeScript has no tuples | TS5CHK-01..04, TS5CHK-07..11 |
| A C or C++ edition to check against | `C.Check.check(store, path, (23,))`, `"C23"` or `"ISO/IEC 9899:2024"`, and C++'s alike; an edition not covered shown as `repr` shows the tuple | `C.Check.check(store, path, [23])`, `"C23"` or `"ISO/IEC 9899:2024"`, and C++'s alike, shown as Python shows it | TypeScript has no tuples | CCHK-03, XCHK-03 |
| Python 3's anchors | `Python3.Definitions.Anchor` compares with `==` and hashes as its text, and shows by `repr` | `anchor.equals(other)` compares an anchor or a text; a program keys an anchor by its text (`Program.key`), as Python's does; `toString()` gives the text, as `str`, and `Repr.repr` the `repr` | TypeScript has no `__eq__` or `__hash__`; a `Map` keys by identity | P3DEF-01, P3DEF-03, P3DEF-04, P3DEF-07, P3DEF-08 |
| TypeScript 5's anchors | `TypeScript5.Definitions.Anchor` compares with `==` and hashes as its text, and shows by `repr` | as Python 3's anchors: `anchor.equals(other)`, `Program.key`, `toString()` and `Repr.repr` | TypeScript has no `__eq__` or `__hash__`; a `Map` keys by identity | TS5DEF-01, TS5DEF-03, TS5DEF-04, TS5DEF-07..09 |
| C's and C++'s anchors | `C.Definitions.Anchor`, which C++'s definitions use too, compares with `==` and hashes as its text, and shows by `repr` | as Python 3's anchors: `anchor.equals(other)`, `Program.key`, `toString()` and `Repr.repr` | TypeScript has no `__eq__` or `__hash__`; a `Map` keys by identity | CDEF-08, XDEF-08 |
| What a definer sets on the framework's scopes and programs | C's and C++'s definers set a scope's `owner` and `node` and a program's `root` and `macros`, and C++'s reads a program's `_declares`, as Python's attributes are all open | those four are settable, and a program's `declared` is `protected`, each saying why | TypeScript's fields are `readonly` or `private` unless declared otherwise | CDEF-01..09, XDEF-01..09 |
| A hexadecimal floating literal's value | `C.Parse` and `Cpp.Parse` read it with `float.fromhex` | read by its digits, correctly rounded, as `float.fromhex` reads it | JavaScript has no `float.fromhex` | CPRS-03, XPRS-03 |
| Import paths | `mbse.Programs.Framework` (`.Model`, `.Definitions`, `.Errors`), `mbse.Programs.Python3` (`.Statements`, `.Standards`, `.Parse`, `.Print`, `.Definitions`, `.Check`), `mbse.Programs.TypeScript5` (the same, and `.RegExp`), `mbse.Programs.C` and `mbse.Programs.Cpp` (each as `Python3`), `mbse.Programs.SystemVerilog` (as `Python3`, and `.read`, the reader the other implementation runs) and `mbse.Programs.Transpilers` (`.TypeScriptToPython`), in the shared `mbse` namespace package | `@mbse/programs/Framework`, `@mbse/programs/Python3`, `@mbse/programs/TypeScript5`, `@mbse/programs/C`, `@mbse/programs/Cpp`, `@mbse/programs/SystemVerilog` (without `read`) and `@mbse/programs/Transpilers`, with the same modules as paths; `@mbse/schemas` and `@mbse/expressions` are `file:` dependencies on the sibling checkouts | a module specifier is a path, not a dotted name | all |
| TypeScript's meanings | `MEANINGS` maps an entity's kind to a `frozenset` of meanings | `MEANINGS` maps it to a `ReadonlySet` | each language's idiom | TS5DEF-04 |
| Running transpiled programs | TRN-01 runs each translation with `exec` and compares what it prints with `.out` | TRN-01 runs each TypeScript program in Node (compiled by `typescript`'s `transpileModule`, run by `vm`) and compares what it logs with `.out` | each implementation runs the language it is written in; together they check that the source and its translation print the same | TRN-01 |
| Reading SystemVerilog | slang (`pyslang`) reads the text: `SystemVerilog.Parse.parse(text, path)` gives the callback of the transaction that writes the source text; `python -m mbse.Programs.SystemVerilog.read` reads for the other implementation, a request of text, path and options on standard input, the transaction as `Plain.ToPlain(store).Transaction` writes it, or the error's message, line and column, on standard output | `SystemVerilog.Parse.parse(text, path, store)` runs that reader in Python, synchronously, and reads the transaction with `Plain.FromPlain(store).Transaction` into the store given, which executes it, or throws the `ParseError` it reports; the store is required, a `TypeError` without one; the interpreter is `MBSE_PROGRAMS_PYTHON`, or the virtual environment of the repository's `python3`, and an `Error` says so when it cannot run | slang runs only in Python, as the user decided (stage 5, 1(a)); the transaction, not its frame, crosses, since a frame witnesses a program and does not rebuild it; a transaction read from plain data is read into the store that executes it. Printing, checking and definitions need no Python | SVPRS-01 to SVPRS-16 |
| SystemVerilog's reading options | `parse(text, path, include_paths=..., defines=...)` | `parse(text, path, store, includePaths, defines)` | no keyword arguments | SVPRS-01, SVPRS-12 |
| A SystemVerilog edition to check against | `SystemVerilog.Check.check(store, path, (1800, 2023))`, `"SystemVerilog-2023"` or `"IEEE Std 1800-2023"` | `SystemVerilog.Check.check(store, path, [1800, 2023])`, `"SystemVerilog-2023"` or `"IEEE Std 1800-2023"` | TypeScript has no tuples | SVCHK-03 |

## Blocked on a sibling

A difference that a sibling's gap causes, not a language's mechanics, listed until the sibling closes it:

| Area | Python | TypeScript | Blocked on | Cases |
|---|---|---|---|---|
| A `\N{...}` escape in a Python 3 string | read by Unicode's names and aliases, as CPython reads it | kept as invalid syntax, an `error` term of the literal's text | mbse-expressions holds the names Python's `\N{...}` reads, in its `Python3` simplifier, but reads them only while it simplifies a term held in a store; `Python3.Parse` holds no store, and awaits a reading of a name that mbse-expressions exports (reported to it) | P3PRS-03 |

## Cases in one language only

Every case, a tutorial step's or a test's, has a twin in the other language with the same ID and anchor, except those
listed here, which test what only one language has. The skill may link them in that language alone; SKL-03 accepts each
listed here as having no twin, and no other. There are none: where the languages differ (CPython's `ast`, Python's
`Text.FromText`, slang), the twins show each language's own way, as the deliberate differences above list.

## Tutorials

`python3/tutorials/` and `typescript5/tutorials/` are the same nine case studies, with the same steps, each anchored by
its case ID (`T01.1`), and the same answers; case study 6 prints the same digest of a frame in both. Each language
writes its own idioms: TypeScript reads within `store.transaction(() => ...)`, writes integers as `bigint`s and a
container's elements by index as a `Map`, and its `SystemVerilog.Parse.parse` takes the store, which it runs the
Python implementation's reader's transaction in. Lists, booleans and `bigint`s print in each language's own spelling.
Both are run as tests and committed with outputs (Python's from its kernel, TypeScript's from Deno's Jupyter kernel).

---

<!-- nav -->
[← 9 · Constraints in hardware (TypeScript)](../typescript5/tutorials/09_Constraints_In_Hardware.ipynb) · [Home](../README.md) · [Conformance corpus →](../conformance/README.md)
