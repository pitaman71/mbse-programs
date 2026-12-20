"""mbse-programs: programs as language-neutral data.

Complete abstract syntax trees for programming languages, as mbse-schemas data held in a store: each file a reference
object that holds its tree as one value, its statements values of the language's kinds and its expressions
mbse-expressions' terms; source text read into a store and printed from it, the names a tree defines resolved, and a
tree checked against an edition of its language. A transpiler written against these trees never parses or prints
strings. See mbse-basis [FEA-008: expressive program models](../../../../mbse-basis/docs/features/FEA-008.md).

The framework is `mbse.Programs.Framework`, and the languages are packages beside it: `mbse.Programs.Python3` for
Python 3, `mbse.Programs.TypeScript5` for TypeScript 5, `mbse.Programs.C` for C, `mbse.Programs.Cpp` for C++ and
`mbse.Programs.SystemVerilog` for SystemVerilog and Verilog. `mbse.Programs.Transpilers` translates between them.

For AI agents: read `skill/SKILL.md` next to this file first. It says when to use this package, the practices that
prevent most mistakes, and which reference to load for a task."""
