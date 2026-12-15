<!-- nav -->
[← 9 · Constraints in hardware (TypeScript)](../typescript5/tutorials/09_Constraints_In_Hardware.ipynb) · [Home](../README.md) · [Conformance corpus →](../conformance/README.md)

# Equivalence of the implementations

`python3/` and `typescript5/` implement the same package, and follow mbse-schemas' rules for equivalence
([mbse-schemas' equivalence](https://github.com/pitaman71/mbse-schemas/blob/main/docs/EQUIVALENCE.md)): the same API and messages, byte-identical JSON,
interchangeable data, the same test cases under the same IDs, and full coverage in both. This document covers what is
specific to this package: the framework, the C, Cpp, SystemVerilog, Ccpp, Python, TypeScript and Verilog languages with their standards, and
the transpilers.
Its deliberate differences are the list mbse-basis [PRI-040: deliberate differences listed](../../mbse-basis/docs/PRINCIPLES.md#PRI-040)
asks every repository to keep.

## How it is checked

| Check | Where |
|---|---|
| Every test case exists in both implementations, same ID, same order | `python3/tests/*.ipynb`, `typescript5/tests/*.ipynb` |
| The kinds are the same: names, categories, properties, choices and availability | each language's grammar (`Ccpp.grammar.json`, `Python.grammar.json`, `TypeScript.grammar.json`, `Verilog.grammar.json`), which CONF-02 compares byte for byte |
| Parsing gives the same tree, and printing the same text | the snapshots and printed text of the corpus (`cpp20.cpp`, `python314.py`, `typescript59.ts`, `typescript59-jsx.tsx`, `systemverilog2023.sv`), compared by CONF-02 and read back by CONF-03 |
| Errors report the same message, line and column | PRS-12, PRT-06, PYPRS-12, PYPRT-06, TSPRS-12, TSPRT-06, TS5PRS-12, CPRS-09, XPRS-09, VLGRD-10, VLGRD-11 and VLGPRT-05, the same in both suites |
| Python trees mean what CPython reads | PYPRS-01, in the Python suite, reads the printed conformance source back with CPython's `ast` |
| TypeScript trees are what typescript-estree reads | TSPRS-01, in the TypeScript suite, compares each conformance source's tree, and what typescript-estree reads of its print, with typescript-estree's own |
| Transpiling gives the same tree, which means what the source means | TRN-01 checks each translation in `conformance/transpilers/` against what both implementations write, and that it prints what the source prints; TRN-02 to TRN-07 are the same tables in both suites |
| Full code coverage in both | the coverage gates below |

Each language's `typescript5/src/<Language>/Syntax.ts` mirrors `python3/mbse/Programs/<Language>/Syntax.py` kind for
kind, property for property and in the same order; a kind added to one and not the other changes the grammar, and
CONF-02 fails.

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
| Declaring a kind's properties | typed annotations, read with `inspect.get_annotations` (so they work with and without `from __future__ import annotations`, and with Python 3.14's lazy annotations) | a `static SPEC` of property constructors (`text()`, `flag()`, `optionalInteger()`, `choice(...)`, `one(() => [...])`, `optional(...)`, `many(...)`), and `interface K extends Fields<typeof KSpec> {}` for the instance's type | TypeScript's types are erased at runtime; a spec is the nearest declaration that is both typed and readable | SYN-01 |
| Choices | `typing.Literal` aliases, such as `PrimitiveKeyword` | constant arrays, such as `PRIMITIVE_KEYWORDS`, and their element types | a `Literal` is a runtime object in Python, a type only in TypeScript | SYN-01, CPP-01 |
| Constructing a syntax node | keyword arguments: `S.Identifier(spelling="x")` | an object literal: `new S.Identifier({ spelling: "x" })` | no keyword arguments | all |
| Integers | `int` | `bigint` | as mbse-schemas | SYN-02, PRT-03 |
| Reading a syntax node's kind and properties | `type(node)`, `getattr(node, name)` | `node.kind()`, `node.get(name)` | a class's static members are reached through the instance's constructor | SYN-02 |
| Showing a syntax node | `repr(node)` | `node.toString()`, the same text | each language's idiom | SYN-02 |
| Feature tables | `FEATURES` is a dict of property to {value or `True`: availability} | an object of property to a list of [value or `true`, availability] pairs | a JavaScript object's keys are strings only | CPP-03, CPP-04 |
| Kinds and categories of a language | dicts | `Map`s | as mbse-schemas | CPP-01 |
| Options | `Language(name, kinds, base=...)` | `new Language(name, kinds, { base })` | no keyword arguments | SYN-03 |
| The parser | tree-sitter's Python binding, with the tree-sitter-c, tree-sitter-cpp, tree-sitter-python and tree-sitter-typescript wheels | web-tree-sitter, with each grammar's wasm, loaded by a top-level `await` when a language's `_Parser` is first imported; `Framework/_TreeSitter` initializes web-tree-sitter once for all | web-tree-sitter needs no native build; the wasm is the same grammar, pinned to the same version, but for tree-sitter-c, whose npm package is at 0.24.1 where PyPI's is at 0.24.2, the same grammar, their `parser.c` differing only in its header comment and its patch version | PRS-01, PYPRS-01, CPRS-01, XPRS-01 |
| Checking Python trees against CPython | PYPRS-01 compares CPython's `ast` of the conformance source with that of its print; P3PRS-14, P3PRT-01 to P3PRT-05 and P3CONF-03 parse what is printed with CPython's `ast` | none | TypeScript cannot run CPython; CONF-02 and P3CONF make TypeScript's tree Python's | PYPRS-01, P3PRS-14, P3PRT-01..05, P3CONF-03 |
| Checking TypeScript trees against typescript-estree | none | TSPRS-01 compares the conformance sources' trees, and typescript-estree's reading of their print, with typescript-estree's | Python cannot run typescript-estree; CONF-02 makes Python's tree TypeScript's | TSPRS-01 |
| Identifiers of TypeScript | `str.isidentifier()` with `$` read as `_` | a regular expression of Unicode's `XID_Start` and `XID_Continue`, with `$` read as `_` | as Python's identifiers | TS-02 |
| Python identifiers | `str.isidentifier()` and `keyword.iskeyword()`; a regular expression's group name (`TypeScript5.RegExp`) by `str.isidentifier()` | a regular expression of Unicode's `XID_Start` and `XID_Continue`, and Python's keywords; a group name by mbse-expressions' `isIdentifier`, the same expression | each runtime's own Unicode tables, which agree but for characters one runtime's Unicode version has and the other's lacks | PY-02, TS5PRS-14 |
| Positions | the text is passed to tree-sitter as UTF-16LE, and its byte offsets converted to code points | converted from UTF-16 units to code points | each runtime's own string offsets; tree-sitter reads UTF-16 in both, since its error recovery depends on the encoding | PRS-12, TSPRS-12, TS5PRS-12, CPRS-09, XPRS-09 |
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
| Import paths | `mbse.Programs.Framework` (`.Model`, `.Definitions`, `.Errors`), `mbse.Programs.Python3` (`.Statements`, `.Standards`, `.Parse`, `.Print`, `.Definitions`, `.Check`), `mbse.Programs.TypeScript5` (the same, and `.RegExp`), `mbse.Programs.C` and `mbse.Programs.Cpp` (each as `Python3`), `mbse.Programs.SystemVerilog` (as `Python3`, and `.read`, the reader the other implementation runs), `mbse.Programs.Ccpp` (`.Syntax`, `.Definitions`, `.Ccpp17`, `.Ccpp20`), `mbse.Programs.Python` (`.Syntax`, `.Definitions`, `.Python312`, `.Python314`) `mbse.Programs.TypeScript` (`.Syntax`, `.Definitions`, `.TypeScript50`, `.TypeScript59`, `.ECMAScript2020`, `.ECMAScript2025`), `mbse.Programs.Verilog` (`.Syntax`, `.Definitions`, `.Verilog2005`, `.SystemVerilog2017`, `.SystemVerilog2023`) and `mbse.Programs.Transpilers` (`.TypeScriptToPython`), `mbse.Programs.Bridges` (`.Python`, `.Verilog`), in the shared `mbse` namespace package | `@mbse/programs/Framework`, `@mbse/programs/Python3`, `@mbse/programs/TypeScript5`, `@mbse/programs/C`, `@mbse/programs/Cpp`, `@mbse/programs/SystemVerilog` (without `read`), `@mbse/programs/Ccpp`, `@mbse/programs/Python`, `@mbse/programs/TypeScript`, `@mbse/programs/Verilog`, `@mbse/programs/Transpilers` and `@mbse/programs/Bridges`, with the same modules as paths; `@mbse/schemas` is a `file:` dependency on the sibling checkout | a module specifier is a path, not a dotted name | all |
| TypeScript's meanings | `MEANINGS` maps an entity's kind to a `frozenset` of meanings | `MEANINGS` maps it to a `ReadonlySet` | each language's idiom | TSDEF-04 |
| Running transpiled programs | TRN-01 runs each translation with `exec` and compares what it prints with `.out` | TRN-01 runs each TypeScript program in Node (compiled by `typescript`'s `transpileModule`, run by `vm`) and compares what it logs with `.out` | each implementation runs the language it is written in; together they check that the source and its translation print the same | TRN-01 |
| Fluent builders' types | setters are generated, and `LANGUAGE.Builders` is untyped | setters are generated, and typed from the language's module: `LANGUAGE` is a `Language<typeof Syntax>`, whose `Builders` give each kind a `Fluent` builder whose setters take only the kinds their properties hold | TypeScript checks a tree's shape when it compiles; Python has no such check | SYN-04 |
| Clearing a property with a fluent setter | `None` | `null` | each language's empty value | SYN-04 |
| Reading Verilog | slang (`pyslang`) reads the text; `python -m mbse.Programs.Verilog.read` reads for the other implementation: a request of text, standard and options on standard input, the tree's snapshot or the error's message, line and column on standard output | `parse` runs that reader in Python, synchronously, and loads the snapshot, or throws the `ParseError` it reports; the interpreter is `MBSE_PROGRAMS_PYTHON`, or the virtual environment of the repository's `python3`, and an `Error` says so when it cannot run | slang runs only in Python; reading through it gives both implementations the same trees and errors. Printing, checking and definitions need no Python | VLGRD-01 to VLGRD-13 |
| Verilog's reading options | `parse(text, include_paths=..., defines=...)` | `parse(text, includePaths, defines)` | no keyword arguments | VLGRD-08, VLGRD-09 |
| Reading SystemVerilog | slang (`pyslang`) reads the text: `SystemVerilog.Parse.parse(text, path)` gives the callback of the transaction that writes the source text; `python -m mbse.Programs.SystemVerilog.read` reads for the other implementation, a request of text, path and options on standard input, the transaction as `Plain.ToPlain(store).Transaction` writes it, or the error's message, line and column, on standard output | `SystemVerilog.Parse.parse(text, path, store)` runs that reader in Python, synchronously, and reads the transaction with `Plain.FromPlain(store).Transaction` into the store given, which executes it, or throws the `ParseError` it reports; the store is required, a `TypeError` without one; the interpreter is `MBSE_PROGRAMS_PYTHON`, or the virtual environment of the repository's `python3`, and an `Error` says so when it cannot run | slang runs only in Python, as the user decided (stage 5, 1(a)); the transaction, not its frame, crosses, since a frame witnesses a program and does not rebuild it; a transaction read from plain data is read into the store that executes it. Printing, checking and definitions need no Python | SVPRS-01 to SVPRS-16 |
| SystemVerilog's reading options | `parse(text, path, include_paths=..., defines=...)` | `parse(text, path, store, includePaths, defines)` | no keyword arguments | SVPRS-01, SVPRS-12 |
| A SystemVerilog edition to check against | `SystemVerilog.Check.check(store, path, (1800, 2023))`, `"SystemVerilog-2023"` or `"IEEE Std 1800-2023"` | `SystemVerilog.Check.check(store, path, [1800, 2023])`, `"SystemVerilog-2023"` or `"IEEE Std 1800-2023"` | TypeScript has no tuples | SVCHK-03 |
| Checking the Python bridge against Python | BRG-03 checks each source's term against the dialect's `parse`, BRG-04 each literal against `ast.literal_eval`, and BRG-05 runs the function the bridge writes | none | the dialect's `parse` and Python's literals and execution exist only in Python | BRG-03, BRG-04, BRG-05 |

## Blocked on a sibling

A difference that a sibling's gap causes, not a language's mechanics, listed until the sibling closes it:

| Area | Python | TypeScript | Blocked on | Cases |
|---|---|---|---|---|
| A `\N{...}` escape in a Python 3 string | read by Unicode's names and aliases, as CPython reads it | kept as invalid syntax, an `error` term of the literal's text | mbse-expressions holds the names Python's `\N{...}` reads, in its `Python3` simplifier, but reads them only while it simplifies a term held in a store; `Python3.Parse` holds no store, and awaits a reading of a name that mbse-expressions exports (reported to it) | P3PRS-03 |

## The port

The port ([Porting to the stabilized mbse-schemas and mbse-expressions](proposals/port/README.md)) brings the
languages over one stage at a time, and each implementation sets aside 0.3's code, suites and tutorials until their
stages: Python by `pyproject.toml`'s `--ignore` and coverage `omit`, TypeScript by `tsconfig.json`'s `exclude`, the
notebook runner's `SET_ASIDE` and `.c8rc.json`'s `exclude`. Both hold stage 2, the framework and Python 3 (FRM,
P3PRS, P3PRT, P3DEF, P3CHK, P3CONF), stage 3, TypeScript 5 and the transpiler (TS5PRS, TS5PRT, TS5DEF, TS5CHK,
TS5CONF, TRN), stage 4, C and C++ (CPRS, CPRT, CCONF, CDEF, CCHK; XPRS, XPRT, XCONF, XDEF, XCHK), and stage 5, SystemVerilog
(SVPRS, SVPRT, SVCONF, SVDEF, SVCHK).

## Tutorials

`python3/tutorials/` and `typescript5/tutorials/` are the same nine case studies, with the same answers; case study 6
prints the same digest of a snapshot in both. TypeScript narrows syntax nodes' types with `as` and `instanceof`, makes
other versions' standards with `new`, and, since it can't run Python, shows the generated Python where Python runs it:
case study 8 evaluates the generated functions' expressions with mbse-expressions' model of Python's rules instead.
Both are run as tests and committed with outputs (Python's from its kernel, TypeScript's from Deno's Jupyter kernel).

---

<!-- nav -->
[← 9 · Constraints in hardware (TypeScript)](../typescript5/tutorials/09_Constraints_In_Hardware.ipynb) · [Home](../README.md) · [Conformance corpus →](../conformance/README.md)
