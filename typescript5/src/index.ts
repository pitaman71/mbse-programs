/** mbse-programs: programs as language-neutral data.
 *
 * Complete abstract syntax trees for programming languages, as plain in-memory objects that serialize through
 * mbse-schemas, with the entities they declare, and standards that parse source text into trees and print trees into
 * source text. A transpiler written against these trees never parses or prints strings. See mbse-basis
 * [FEA-008: expressive program models](../../../mbse-basis/docs/features/FEA-008.md).
 *
 * The framework is `@mbse/programs/Framework`, and the languages are modules beside it: `@mbse/programs/C` for C,
 * `@mbse/programs/Cpp` for C++, `@mbse/programs/Python3` for Python 3 and `@mbse/programs/TypeScript5` for TypeScript 5
 * (the port's). `@mbse/programs/Transpilers` translates
 * between them. The port brings the languages over one stage at a time
 * ([Porting to the stabilized mbse-schemas and mbse-expressions](../../docs/proposals/port/README.md)): 0.3's
 * `@mbse/programs/Ccpp`, `@mbse/programs/Python`, `@mbse/programs/TypeScript` and `@mbse/programs/Verilog`, and
 * `@mbse/programs/Bridges` are set aside, each restored with its stage, and are imported by path only.
 *
 * For AI agents: read `skill/SKILL.md` at the root of this package first. It says when to use this package, the
 * practices that prevent most mistakes, and which reference to load for a task. */

export * as C from "./C/index.js";
export * as Cpp from "./Cpp/index.js";
export * as Framework from "./Framework/index.js";
export * as Python3 from "./Python3/index.js";
export * as Transpilers from "./Transpilers/index.js";
export * as TypeScript5 from "./TypeScript5/index.js";
