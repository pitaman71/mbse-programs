<!-- nav -->
[← Python test plan](../../python3/tests/TestPlan.md) · [Home](../../README.md)

# Test plan — typescript5

Scope: everything under `typescript5/src` (the framework, and the C, Cpp, Ccpp, Python, TypeScript, Verilog and SystemVerilog languages with their
standards, parsers, printers and definitions, the transpilers and the bridges) and cross-implementation conformance. The design reference is mbse-basis [FEA-008: expressive program models](../../../mbse-basis/docs/features/FEA-008.md), with its capabilities; this plan and the
Python one mirror each other case for case, with the deliberate differences of `../../docs/EQUIVALENCE.md`.
mbse-schemas is tested in mbse-schemas.

## Running

```sh
npm test                      # type-check, then every notebook under tests/ but those set aside
npm run coverage              # fails below 100% statements, branches, functions or lines
npm run conformance           # regenerate ../conformance/typescript5
```

## Suites

| Notebook | Suite | Cases | Focus |
|---|---|---|---|
| `01_Syntax.ipynb` | SYN | 11 | as in Python; SYN-01 reads properties from specs (Python's annotation cases have no counterpart), SYN-02 shows syntax nodes with `toString` |
| `02_Ccpp.ipynb` | CPP | 4 | as in Python |
| `03_Parse.ipynb` | PRS | 13 | as in Python, through web-tree-sitter; PRS-12's positions are converted from UTF-16 units |
| `04_Print.ipynb` | PRT | 6 | as in Python |
| `05_Definitions.ipynb` | DEF | 7 | as in Python |
| `06_Python.ipynb` | PY | 4 | as in Python |
| `07_PythonParse.ipynb` | PYPRS | 12 | as in Python, but for PYPRS-01's check against CPython, which TypeScript cannot run |
| `08_PythonPrint.ipynb` | PYPRT | 6 | as in Python |
| `09_PythonDefinitions.ipynb` | PYDEF | 7 | as in Python |
| `10_TypeScript.ipynb` | TS | 4 | as in Python |
| `11_TypeScriptParse.ipynb` | TSPRS | 12 | as in Python, and TSPRS-01 also compares the conformance sources' trees, and what typescript-estree reads of their print, with typescript-estree's own, which Python cannot run |
| `12_TypeScriptPrint.ipynb` | TSPRT | 6 | as in Python |
| `13_TypeScriptDefinitions.ipynb` | TSDEF | 7 | as in Python |
| `14_TypeScriptToPython.ipynb` | TRN | 7 | as in Python, but TRN-01 runs the TypeScript programs themselves in Node, and compares what they print with what the Python side's translations print |
| `15_PythonBridge.ipynb` | BRG | 7 | as in Python, but for the checks against the dialect's `parse`, `ast.literal_eval` and running the function, which need Python |
| `16_Conformance.ipynb` | CONF | 3 | as in Python, from this side |
| `17_Skill.ipynb` | SKL | 3 | as in Python; SKL-02 type-checks the skill's TypeScript program strictly, then runs it |
| `18_Verilog.ipynb` | VLG | 22 | as in Python |
| `19_VerilogRead.ipynb` | VLGRD | 31 | as in Python, reading through the Python implementation; VLGRD-13 reads through it directly, and fails clearly when its interpreter cannot run |
| `20_VerilogPrint.ipynb` | VLGPRT | 25 | as in Python |
| `21_VerilogDefinitions.ipynb` | VLGDEF | 20 | as in Python |
| `22_VerilogBridge.ipynb` | BRV | 7 | as in Python, reading through the Python implementation |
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
| `61_SystemVerilogParse.ipynb` | SVPRS | 16 | as in Python, reading through the Python implementation, the store given to `parse` and the reading options `includePaths` and `defines`; each case reads its texts together where its assertions allow, one source text holding each in turn, read once, its items divided among the texts by the line each begins on; SVPRS-16 runs the reader itself and reads its transaction through `parse`, the `ParseError` it throws for the reader's error, the `TypeError` of a call without a store, and the `Error` of an interpreter that cannot run, where Python's runs `read.respond` |
| `62_SystemVerilogPrint.ipynb` | SVPRT | 7 | as in Python, reading through the Python implementation, which runs Python for each text read: the texts SVPRT-01 to SVPRT-05 print back as written are read as one source text, joined by newlines, and each case checks its own texts in their place within it; SVPRT-06's texts are read joined so too, and so are SVPRT-07's texts of invalid syntax |
| `63_SystemVerilogConformance.ipynb` | SVCONF | 2 | as in Python, from this side, reading through the Python implementation: the source and the printed corpus each read once, and shared by both cases |
| `64_SystemVerilogDefinitions.ipynb` | SVDEF | 14 | as in Python, reading through the Python implementation into the store given to `parse`; anchors compared by `equals` and keyed by their text |
| `65_SystemVerilogCheck.ipynb` | SVCHK | 10 | as in Python, reading source text through the Python implementation's reader; an edition given as `[1800, 2023]`; a branch a union lacks refused with `TypeError`, mbse-schemas' own difference, where Python's `AttributeError` is |

Total: 450 cases, with the same IDs in the same order in both implementations. 0.3's suites, 224 cases, are set aside
while the port brings each language over, as in Python: `run-notebooks.ts` skips them (`SET_ASIDE`), `tsconfig.json`
and `c8` leave out their code.

---

<!-- nav -->
[← Python test plan](../../python3/tests/TestPlan.md) · [Home](../../README.md)
