<!-- nav -->
[← Python test plan](../../python3/tests/TestPlan.md) · [Home](../../README.md)

# Test plan — typescript5

Scope: everything under `typescript5/src` (the framework, and the Python 3, TypeScript 5, C, C++ and SystemVerilog
languages with their standards, parsers, printers and definitions, and the transpiler) and cross-implementation conformance. The design reference is mbse-basis [FEA-008: expressive program models](../../../mbse-basis/docs/features/FEA-008.md), with its capabilities; this plan and the
Python one mirror each other case for case, with the deliberate differences of `../../docs/EQUIVALENCE.md`.
mbse-schemas is tested in mbse-schemas.

## Running

```sh
npm test                      # type-check, then every notebook under tests/ and tutorials/
npm run coverage              # fails below 100% statements, branches, functions or lines
npm run conformance           # regenerate ../conformance/typescript5
```

## Suites

| Notebook | Suite | Cases | Focus |
|---|---|---|---|
| `17_Skill.ipynb` | SKL | 4 | as in Python |
| `21_Python3Print.ipynb` | P3PRT | 7 | as in Python, its terms written with the `Python3` dialect's constructors where Python reads them with `Text.FromText`, and without the check of what is printed against CPython's `ast` |
| `40_Python3Parse.ipynb` | P3PRS | 14 | as in Python, literals' values read from their spellings by Python's rules; a `\N{...}` escape kept as invalid syntax, an `error` term (`docs/EQUIVALENCE.md`, Blocked on a sibling); P3PRS-14 without the check against CPython's `ast` |
| `41_Python3Definitions.ipynb` | P3DEF | 9 | as in Python, anchors compared by `equals` and keyed by their text |
| `42_Python3Check.ipynb` | P3CHK | 10 | as in Python, a version given as `[3, 12]`; a branch a union lacks refused with `TypeError`, mbse-schemas' own difference, where Python's `AttributeError` is |
| `43_Framework.ipynb` | FRM | 4 | as in Python, entities and scopes shown with `toString` |
| `44_Python3Conformance.ipynb` | P3CONF | 3 | as in Python; P3CONF-03 without the check against CPython's `ast` |
| `45_TypeScript5Parse.ipynb` | TS5PRS | 14 | as in Python, through web-tree-sitter; TS5PRS-12's positions are converted from UTF-16 units, and TS5PRS-14 reads a regular expression's group name by mbse-expressions' `isIdentifier` |
| `46_TypeScript5Print.ipynb` | TS5PRT | 9 | as in Python |
| `47_TypeScript5Definitions.ipynb` | TS5DEF | 10 | as in Python, anchors compared by `equals` and keyed by their text |
| `48_TypeScript5Check.ipynb` | TS5CHK | 11 | as in Python, a version given as `[5, 9]`; a branch a union lacks refused with `TypeError`, mbse-schemas' own difference, where Python's `AttributeError` is |
| `49_TypeScript5Conformance.ipynb` | TS5CONF | 2 | as in Python, from this side |
| `50_TypeScriptToPython.ipynb` | TRN | 8 | as in Python, but TRN-01 runs the TypeScript programs themselves in Node, and compares what they print with the `.out` beside them; Python literals the transpiler writes are read by Python's lexical rules (`Python3.Parse.evaluated`) |
| `51_CParse.ipynb` | CPRS | 10 | as in Python, through web-tree-sitter with tree-sitter-c's wasm; CPRS-09's positions are converted from UTF-16 units, and CPRS-03's hexadecimal floating literals are read by their digits, as `float.fromhex` reads them |
| `52_CPrint.ipynb` | CPRT | 6 | as in Python |
| `53_CConformance.ipynb` | CCONF | 2 | as in Python, from this side |
| `54_CDefinitions.ipynb` | CDEF | 9 | as in Python, anchors compared by `equals` and keyed by their text |
| `55_CCheck.ipynb` | CCHK | 11 | as in Python, an edition given as `[23]`; a branch a union lacks refused with `TypeError`, mbse-schemas' own difference, where Python's `AttributeError` is |
| `56_CppParse.ipynb` | XPRS | 10 | as in Python, through web-tree-sitter with tree-sitter-cpp's wasm; XPRS-09's positions are converted from UTF-16 units, and XPRS-03's hexadecimal floating literals are read by their digits, as `float.fromhex` reads them |
| `57_CppPrint.ipynb` | XPRT | 6 | as in Python |
| `58_CppConformance.ipynb` | XCONF | 2 | as in Python, from this side |
| `59_CppDefinitions.ipynb` | XDEF | 9 | as in Python, anchors compared by `equals` and keyed by their text |
| `60_CppCheck.ipynb` | XCHK | 11 | as in Python, an edition given as `[23]`; a branch a union lacks refused with `TypeError`, mbse-schemas' own difference, where Python's `AttributeError` is |
| `61_SystemVerilogParse.ipynb` | SVPRS | 16 | as in Python, reading through the Python implementation, the store given to `parse` and the reading options `includePaths` and `defines`, each text read alone; SVPRS-16 runs the reader itself and reads its transaction through `parse`, the `ParseError` it throws for the reader's error, the `TypeError` of a call without a store, and the `Error` of an interpreter that cannot run, where Python's runs `read.respond` |
| `62_SystemVerilogPrint.ipynb` | SVPRT | 7 | as in Python, reading through the Python implementation, each text read alone |
| `63_SystemVerilogConformance.ipynb` | SVCONF | 2 | as in Python, from this side, reading through the Python implementation, each text read alone |
| `64_SystemVerilogDefinitions.ipynb` | SVDEF | 14 | as in Python, reading through the Python implementation into the store given to `parse`; anchors compared by `equals` and keyed by their text |
| `65_SystemVerilogCheck.ipynb` | SVCHK | 10 | as in Python, reading source text through the Python implementation's reader; an edition given as `[1800, 2023]`; a branch a union lacks refused with `TypeError`, mbse-schemas' own difference, where Python's `AttributeError` is |

Total: 230 cases, with the same IDs in the same order in both implementations, and the nine tutorials' 37 steps, as in
Python. Nothing is set aside: `run-notebooks.ts` runs every notebook under `tests/` and `tutorials/`, and `tsconfig.json`
and `c8` cover every source but the corpus writer.

---

<!-- nav -->
[← Python test plan](../../python3/tests/TestPlan.md) · [Home](../../README.md)
