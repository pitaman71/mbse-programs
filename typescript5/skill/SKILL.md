---
name: mbse-programs
description: Read, change, check and generate source code as complete syntax trees instead of strings, for Python 3, TypeScript 5 and JavaScript, C, C++ and SystemVerilog/Verilog, in Python or TypeScript - parse with an established parser (tree-sitter, or slang for SystemVerilog) into an mbse-schemas store, find places by what names refer to, rewrite a file's tree in transactions, check it against a language version (Python 3.12, C23, C++17, TypeScript 5.9, IEEE 1800-2023, ...), print it as source, send it as JSON, transpile TypeScript to Python, and place mbse-expressions constraints in generated code and read them back. Use when writing a code generator, refactoring tool, linter, transpiler or codemod; when generated code must respect precedence, scoping or a target language version; when constraints or specifications kept as data must become production source code; or when writing code that imports mbse.Programs or @mbse/programs.
---

# mbse-programs

A program here is a tree, not text: each language's complete abstract syntax, held as
[mbse-schemas](https://github.com/pitaman71/mbse-schemas) data in a store. A file is a reference object that the
workspace owns by its path, and it holds its tree as one value: its statements are value objects of its language's
kinds, and its expressions are terms of mbse-expressions' dialects. Text appears only at the edges, where a language's
`Parse` reads source into the store, delegating to an established parser, and its `Print` writes a file back, with the
parentheses and layout its grammar needs. Python (`mbse.Programs`) and TypeScript (`@mbse/programs`) implement the same
API, and write byte-identical JSON.

The languages are `Python3` (statements following `ast`, Python 3.0 to 3.15), `TypeScript5` (TypeScript 5 and
JavaScript, following typescript-estree), `C` (C11 to C23), `Cpp` (C++17 to C++23, reusing C's kinds) and
`SystemVerilog` (IEEE 1800-2005 to 2023, Verilog, IEEE 1364, its subset, read by slang). A transpiler maps TypeScript 5
to Python 3. What it can do is mbse-basis' [FEA-008: expressive program models](mbse:mbse-basis/docs/features/FEA-008.md)
and its capabilities.

This skill says why and when to do each thing, and how in general terms, in the names both implementations share. Each
how links its case in the tutorials of each language, where it runs, with its output: read the one for your language.
Where the languages spell a thing differently, [In each language](#in-each-language) says so.

## When to use it
<!-- no case: says when to use the package, not how -->

- Code must be generated, and pasting strings would get precedence, quoting, scoping or layout wrong.
- Code must be changed structurally: a refactoring, a codemod, a lint fix, a rename that follows scopes.
- Generated or changed code must run on a given language version, and that must be checked, not hoped.
- Constraints kept as data (mbse-expressions) must become source code, or existing code must be read into constraints.
- Programs in different languages, or tools in different languages, must share parsed trees.

It is a poor fit for formatting-preserving edits: printers write one fixed layout. For the constraints themselves use
the [mbse-expressions skill](mbse:mbse-expressions/skills/mbse-expressions/SKILL.md). Why the mbse repositories exist,
and this one's part: [Why the mbse repositories exist](mbse:mbse-programs/MBSE.md).

## Practices that prevent most mistakes

1. **A tree lives in a store; text only at the edges.** *Why*: precedence, quoting and layout are the printer's job,
   done once, and a tree in a store is data like any other. *When*: always. *How*: make a store with the language's
   `store()` (its `INSTALLS`, each a transaction of its own), or install several languages' into one store, each once.
   Run the transaction `Parse.parse(text, path)` gives (`store.transaction(...)`); the workspace, the singleton
   `Model.WORKSPACE`, then holds the file at `path`. Read within a transaction, `store.singleton(Model.WORKSPACE)
   .files({"path": path})`, through mbse-expressions' readers (`Objects.properties`, `Terms.kind_of`). Print with
   `Print.print_module(store, path)`. [CAP-084: program trees as data](mbse:mbse-basis/docs/capabilities/CAP-084.md),
   [CAP-086: programs printed](mbse:mbse-basis/docs/capabilities/CAP-086.md).
   - Python: [T01.1: Parsing source into the store](mbse:mbse-programs/python3/tutorials/01_Programs_As_Data.ipynb#T01.1) · TypeScript: [T01.1: Parsing source into the store](mbse:mbse-programs/typescript5/tutorials/01_Programs_As_Data.ipynb#T01.1)
   - Python: [T01.2: A tree of values](mbse:mbse-programs/python3/tutorials/01_Programs_As_Data.ipynb#T01.2) · TypeScript: [T01.2: A tree of values](mbse:mbse-programs/typescript5/tutorials/01_Programs_As_Data.ipynb#T01.2)
   - Python: [T01.3: Printing](mbse:mbse-programs/python3/tutorials/01_Programs_As_Data.ipynb#T01.3) · TypeScript: [T01.3: Printing](mbse:mbse-programs/typescript5/tutorials/01_Programs_As_Data.ipynb#T01.3)
2. **Build with the builders.** *Why*: helpers that wrap builder syntax are another DSL
   ([PRI-019: fluent builder syntax](mbse:mbse-basis/docs/PRINCIPLES.md#PRI-019)). *When*: generating code. *How*: an
   upsert of the file, in a transaction, whose spec files it in the workspace by its path and writes its tree in the
   builders' fluent syntax, each statement a branch of the language's statement union, tagged by its kind in lower case;
   its expressions are written by the dialect's writers, or a translator's writer (practice 7).
   - Python: [T01.4: Building a tree](mbse:mbse-programs/python3/tutorials/01_Programs_As_Data.ipynb#T01.4) · TypeScript: [T01.4: Building a tree](mbse:mbse-programs/typescript5/tutorials/01_Programs_As_Data.ipynb#T01.4)
   - Python: [T08.1: A module of checks](mbse:mbse-programs/python3/tutorials/08_From_Constraints_To_Code.ipynb#T08.1) · TypeScript: [T08.1: A module of checks](mbse:mbse-programs/typescript5/tutorials/08_From_Constraints_To_Code.ipynb#T08.1)
3. **Invalid syntax is kept, never raised.** *Why*: a file is never lost for one bad line. *When*: reading source you
   don't control. *How*: what the parser can't read stands as an `Error` where a statement stands, and as an `error` or
   a `missing` term within an expression; `Check.validate(store, path)` reports each by its place, and `Print` writes it
   as written. `ParseError` is raised only for text that is no text.
   [CAP-026: Python, TypeScript and C and C++ read as written](mbse:mbse-basis/docs/capabilities/CAP-026.md).
   - Python: [T01.5: Invalid syntax is kept](mbse:mbse-programs/python3/tutorials/01_Programs_As_Data.ipynb#T01.5) · TypeScript: [T01.5: Invalid syntax is kept](mbse:mbse-programs/typescript5/tutorials/01_Programs_As_Data.ipynb#T01.5)
4. **Find places by meaning; change them in transactions.** *Why*: a syntax node is a value with no identity of its
   own, found again by its place in its file, and matching spellings renames what isn't one thing. *When*: any
   rewrite. *How*: `Definitions.define(store, path)` gives the file's program, computed on demand and holding no
   reader: `named(name)` gives every place a name is written, as an anchor (its statement's path, then `:`, the
   property and the place's path within it), `referents(program, at)` what the name there refers to, and
   `lookup(name, at)` resolves a name from a place. A rewrite is an upsert of the file that writes down to the place,
   which merges into what the file holds; the tutorials' toolkit (`rewrite`, `at`) shows one way.
   [CAP-087: definitions resolve names](mbse:mbse-basis/docs/capabilities/CAP-087.md).
   - Python: [T02.1: Finding](mbse:mbse-programs/python3/tutorials/02_Changing_Code_Safely.ipynb#T02.1) · TypeScript: [T02.1: Finding](mbse:mbse-programs/typescript5/tutorials/02_Changing_Code_Safely.ipynb#T02.1)
   - Python: [T02.2: Changing in place](mbse:mbse-programs/python3/tutorials/02_Changing_Code_Safely.ipynb#T02.2) · TypeScript: [T02.2: Changing in place](mbse:mbse-programs/typescript5/tutorials/02_Changing_Code_Safely.ipynb#T02.2)
   - Python: [T02.3: Replacing a statement](mbse:mbse-programs/python3/tutorials/02_Changing_Code_Safely.ipynb#T02.3) · TypeScript: [T02.3: Replacing a statement](mbse:mbse-programs/typescript5/tutorials/02_Changing_Code_Safely.ipynb#T02.3)
   - Python: [T04.3: Lookup and referents](mbse:mbse-programs/python3/tutorials/04_What_Names_Refer_To.ipynb#T04.3) · TypeScript: [T04.3: Lookup and referents](mbse:mbse-programs/typescript5/tutorials/04_What_Names_Refer_To.ipynb#T04.3)
   - Python: [T04.4: The safe rename](mbse:mbse-programs/python3/tutorials/04_What_Names_Refer_To.ipynb#T04.4) · TypeScript: [T04.4: The safe rename](mbse:mbse-programs/typescript5/tutorials/04_What_Names_Refer_To.ipynb#T04.4)
5. **Versions decide what's allowed, as data.** *Why*: a tree holds every version's syntax, and a program must run on
   the one it deploys to. *When*: before printing generated code, or to gate a change. *How*: `Standards.prepare(store)`
   writes the versions once per store (it takes seconds); `Check.check(store, path, version)` lists what a version
   lacks, by place, each kind and grammar clause it has not. Parsing and printing never refuse what a version lacks.
   [CAP-268: standards as tagged data](mbse:mbse-basis/docs/capabilities/CAP-268.md).
   - Python: [T03.1: Checking a tree](mbse:mbse-programs/python3/tutorials/03_Which_Standard.ipynb#T03.1) · TypeScript: [T03.1: Checking a tree](mbse:mbse-programs/typescript5/tutorials/03_Which_Standard.ipynb#T03.1)
   - Python: [T03.3: Features, not just kinds](mbse:mbse-programs/python3/tutorials/03_Which_Standard.ipynb#T03.3) · TypeScript: [T03.3: Features, not just kinds](mbse:mbse-programs/typescript5/tutorials/03_Which_Standard.ipynb#T03.3)
   - Python: [T05.4: Standards in every language](mbse:mbse-programs/python3/tutorials/05_One_Framework_Three_Languages.ipynb#T05.4) · TypeScript: [T05.4: Standards in every language](mbse:mbse-programs/typescript5/tutorials/05_One_Framework_Three_Languages.ipynb#T05.4)
6. **Frames witness; transactions rebuild.** *Why*: a tree is sent and compared as mbse-schemas data, with no format of
   this repository's own. *When*: sharing trees between tools or implementations. *How*: the frame a parse's
   transaction gives, written by `Plain.ToPlain(store).Value`, is what the corpora hold, byte-identical in both
   implementations; the transaction itself, written by `Plain.ToPlain(store).Transaction` and read by
   `Plain.FromPlain(store).Transaction` into a store holding the same schemas, rebuilds the tree.
   - Python: [T06.1: A frame](mbse:mbse-programs/python3/tutorials/06_Trees_On_The_Wire.ipynb#T06.1) · TypeScript: [T06.1: A frame](mbse:mbse-programs/typescript5/tutorials/06_Trees_On_The_Wire.ipynb#T06.1)
   - Python: [T06.2: The transaction, sent](mbse:mbse-programs/python3/tutorials/06_Trees_On_The_Wire.ipynb#T06.2) · TypeScript: [T06.2: The transaction, sent](mbse:mbse-programs/typescript5/tutorials/06_Trees_On_The_Wire.ipynb#T06.2)
   - Python: [T06.3: The same bytes in both languages](mbse:mbse-programs/python3/tutorials/06_Trees_On_The_Wire.ipynb#T06.3) · TypeScript: [T06.3: The same bytes in both languages](mbse:mbse-programs/typescript5/tutorials/06_Trees_On_The_Wire.ipynb#T06.3)
7. **Constraints are terms already.** *Why*: a program's expressions are the dialect's terms, so nothing converts
   between a constraint and code. *When*: generating code from constraints kept as data, or reading code into them.
   *How*: translate the constraint to the language's dialect (`Translators.between(source, target).forward`) and write
   it where a statement holds an expression; read a statement's term back, simplify it by its dialect's rules, or
   translate it to another. What a dialect can't hold, its translator refuses, naming it.
   - Python: [T08.2: The code agrees with its constraints](mbse:mbse-programs/python3/tutorials/08_From_Constraints_To_Code.ipynb#T08.2) · TypeScript: [T08.2: The code agrees with its constraints](mbse:mbse-programs/typescript5/tutorials/08_From_Constraints_To_Code.ipynb#T08.2)
   - Python: [T08.3: Code becomes a constraint](mbse:mbse-programs/python3/tutorials/08_From_Constraints_To_Code.ipynb#T08.3) · TypeScript: [T08.3: Code becomes a constraint](mbse:mbse-programs/typescript5/tutorials/08_From_Constraints_To_Code.ipynb#T08.3)
   - Python: [T09.2: Constraints become `constraint` blocks](mbse:mbse-programs/python3/tutorials/09_Constraints_In_Hardware.ipynb#T09.2) · TypeScript: [T09.2: Constraints become `constraint` blocks](mbse:mbse-programs/typescript5/tutorials/09_Constraints_In_Hardware.ipynb#T09.2)
   - Python: [T09.4: An RTL assertion is a constraint already](mbse:mbse-programs/python3/tutorials/09_Constraints_In_Hardware.ipynb#T09.4) · TypeScript: [T09.4: An RTL assertion is a constraint already](mbse:mbse-programs/typescript5/tutorials/09_Constraints_In_Hardware.ipynb#T09.4)
8. **Transpilers refuse at a place.** *Why*: a translation that approximated would be wrong in production. *When*:
   translating TypeScript 5 to Python 3. *How*: in a store holding both (`Transpilers.store()`), run the transaction
   `TypeScriptToPython.transpile(store, path, target)` gives; it raises `TranspileError` at the first syntax node it
   can't translate, by its anchor. What the languages do differently (`%` of negatives, truthiness, number printing) is
   not emulated. [CAP-088: TypeScript transpiled to Python](mbse:mbse-basis/docs/capabilities/CAP-088.md).
   - Python: [T07.1: Translating](mbse:mbse-programs/python3/tutorials/07_From_One_Language_To_Another.ipynb#T07.1) · TypeScript: [T07.1: Translating](mbse:mbse-programs/typescript5/tutorials/07_From_One_Language_To_Another.ipynb#T07.1)
   - Python: [T07.3: Where it stops](mbse:mbse-programs/python3/tutorials/07_From_One_Language_To_Another.ipynb#T07.3) · TypeScript: [T07.3: Where it stops](mbse:mbse-programs/typescript5/tutorials/07_From_One_Language_To_Another.ipynb#T07.3)

## The languages

Each language's module has the same parts: `Statements` (its kinds, installed), `Parse`, `Print`, `Definitions`,
`Check` and `Standards`, with `INSTALLS` and `store()`. Its expressions are mbse-expressions' dialects, complete to its
standards ([CAP-226: complete expression dialects](mbse:mbse-basis/docs/capabilities/CAP-226.md)).

| Language | Versions | Native parser | Statements follow |
|---|---|---|---|
| `Python3` | Python 3.0 to 3.15, `(3, 12)` or `"Python 3.12"` | tree-sitter-python | `ast` |
| `TypeScript5` | TypeScript 5.0 to 5.9, `(5, 9)` or `"TypeScript 5.9"` | tree-sitter-typescript | typescript-estree |
| `C` | C11, C17, C23, `(23,)`, `"C23"` or `"ISO/IEC 9899:2024"` | tree-sitter-c | ISO/IEC 9899's grammar |
| `Cpp` | C++17, C++20, C++23 | tree-sitter-cpp | ISO/IEC 14882's grammar, C's kinds reused |
| `SystemVerilog` | IEEE 1364-1995 to 2005 and IEEE 1800-2005 to 2023, `(1800, 2023)` or `"SystemVerilog-2023"` | slang (`pyslang`) | IEEE 1800's grammar |

Each parser's departures from its standards are enumerated in its `Parse` module's docstring, each handled or kept as
invalid syntax. C's, C++'s and SystemVerilog's preprocessor directives are statements holding the dialect's
directive terms, as built.

- Python: [T05.1: C and C++](mbse:mbse-programs/python3/tutorials/05_One_Framework_Three_Languages.ipynb#T05.1) · TypeScript: [T05.1: C and C++](mbse:mbse-programs/typescript5/tutorials/05_One_Framework_Three_Languages.ipynb#T05.1)
- Python: [T05.2: TypeScript](mbse:mbse-programs/python3/tutorials/05_One_Framework_Three_Languages.ipynb#T05.2) · TypeScript: [T05.2: TypeScript](mbse:mbse-programs/typescript5/tutorials/05_One_Framework_Three_Languages.ipynb#T05.2)
- Python: [T05.3: The same tools](mbse:mbse-programs/python3/tutorials/05_One_Framework_Three_Languages.ipynb#T05.3) · TypeScript: [T05.3: The same tools](mbse:mbse-programs/typescript5/tutorials/05_One_Framework_Three_Languages.ipynb#T05.3)
- Python: [T05.5: Definitions in every language](mbse:mbse-programs/python3/tutorials/05_One_Framework_Three_Languages.ipynb#T05.5) · TypeScript: [T05.5: Definitions in every language](mbse:mbse-programs/typescript5/tutorials/05_One_Framework_Three_Languages.ipynb#T05.5)
- Python: [T09.1: SystemVerilog as a tree](mbse:mbse-programs/python3/tutorials/09_Constraints_In_Hardware.ipynb#T09.1) · TypeScript: [T09.1: SystemVerilog as a tree](mbse:mbse-programs/typescript5/tutorials/09_Constraints_In_Hardware.ipynb#T09.1)

## In each language

The two implementations are equivalent: the same names, results, messages and JSON. Where a language forces a
difference ([Equivalence of the implementations](mbse:mbse-programs/docs/EQUIVALENCE.md#deliberate-differences)), each
case shows its own:

- **Transactions and readers.** Python reads within `with store.transaction():`; TypeScript within
  `store.transaction(() => ...)`, which gives back what its function returns. Both write by
  `store.transaction(callback)`. mbse-expressions' generic readers are camelCase in TypeScript (`Terms.kindOf`), and a
  syntax node's properties a `Map` (`.get("body")`).
  - Python: [T01.2: A tree of values](mbse:mbse-programs/python3/tutorials/01_Programs_As_Data.ipynb#T01.2) · TypeScript: [T01.2: A tree of values](mbse:mbse-programs/typescript5/tutorials/01_Programs_As_Data.ipynb#T01.2)
- **Values and versions.** Python's ints are `int`, TypeScript's `bigint` (`2n`); a version is a tuple in Python,
  `(3, 12)`, an array in TypeScript, `[3, 12]`; a container written by index is a `dict` in Python, a `Map` in
  TypeScript, its keys `bigint`s.
  - Python: [T03.1: Checking a tree](mbse:mbse-programs/python3/tutorials/03_Which_Standard.ipynb#T03.1) · TypeScript: [T03.1: Checking a tree](mbse:mbse-programs/typescript5/tutorials/03_Which_Standard.ipynb#T03.1)
  - Python: [T09.2: Constraints become `constraint` blocks](mbse:mbse-programs/python3/tutorials/09_Constraints_In_Hardware.ipynb#T09.2) · TypeScript: [T09.2: Constraints become `constraint` blocks](mbse:mbse-programs/typescript5/tutorials/09_Constraints_In_Hardware.ipynb#T09.2)
- **Reading SystemVerilog.** slang runs in Python only: TypeScript's `Parse.parse(text, path, store)` runs the Python
  implementation's reader and runs the transaction it answers with in the store it is given, so it needs `python3/`'s
  environment.
  - Python: [T09.1: SystemVerilog as a tree](mbse:mbse-programs/python3/tutorials/09_Constraints_In_Hardware.ipynb#T09.1) · TypeScript: [T09.1: SystemVerilog as a tree](mbse:mbse-programs/typescript5/tutorials/09_Constraints_In_Hardware.ipynb#T09.1)

## Where to read more
<!-- no case: points to the documents -->

`python3/tutorials/` and `typescript5/tutorials/` teach it in nine case studies, with outputs. The design is mbse-basis
[FEA-008: expressive program models](mbse:mbse-basis/docs/features/FEA-008.md) and its capabilities' detail files:
every parser's gaps and the open questions. Each module's docstring says what it decides.
