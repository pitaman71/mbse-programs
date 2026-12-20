/** mbse-programs: programs as language-neutral data.
 *
 * Complete abstract syntax trees for programming languages, as mbse-schemas data held in a store: each file a reference
 * object that holds its tree as one value, its statements values of the language's kinds and its expressions
 * mbse-expressions' terms; source text read into a store and printed from it, the names a tree defines resolved, and a
 * tree checked against an edition of its language. A transpiler written against these trees never parses or prints
 * strings. See mbse-basis [FEA-008: expressive program models](../../../mbse-basis/docs/features/FEA-008.md).
 *
 * The framework is `@mbse/programs/Framework`, and the languages are modules beside it: `@mbse/programs/Python3` for
 * Python 3, `@mbse/programs/TypeScript5` for TypeScript 5, `@mbse/programs/C` for C, `@mbse/programs/Cpp` for C++ and
 * `@mbse/programs/SystemVerilog` for SystemVerilog and Verilog. `@mbse/programs/Transpilers` translates between them.
 *
 * For AI agents: read `skill/SKILL.md` at the root of this package first. It says when to use this package, the
 * practices that prevent most mistakes, and which reference to load for a task. */

export * as C from "./C/index.js";
export * as Cpp from "./Cpp/index.js";
export * as Framework from "./Framework/index.js";
export * as Python3 from "./Python3/index.js";
export * as SystemVerilog from "./SystemVerilog/index.js";
export * as Transpilers from "./Transpilers/index.js";
export * as TypeScript5 from "./TypeScript5/index.js";
