/**
 * C++ as a language of mbse-programs, C++17 to C++23 with the GNU extensions 0.3 kept: its statements, declarations,
 * class members and their parts (`Statements`), as value objects refining `Programs.Framework.Statement`, C's kinds
 * among them, whose expressions are mbse-expressions' `Cpp` terms, its type-ids `Cpp Types`' and its directives `C
 * Preprocessor`'s; source read into a store (`Parse`), printed from it (`Print`), the names it declares resolved
 * (`Definitions`), and checked against an edition of C++ (`Check`, over the standards `Standards` records).
 *
 * `INSTALLS` lists, in the order they run, the installs a store needs to hold C++ programs, each in a transaction of its
 * own, C's among them, as C++ reuses C's kinds and a C++ program's store may hold its C files too *(agent)*; `store()`
 * gives a new store with each run. Checking an edition needs the standards as data too, which `Standards.prepare(store)`
 * writes, so `store()` leaves it to the caller that checks *(agent)*, as C's does.
 */

import * as CppExpressions from "@mbse/expressions/Cpp/Expressions";
import * as CppTypes from "@mbse/expressions/Cpp/Types";
import { Builders } from "@mbse/schemas/Framework";

import * as C from "../C/index.js";
import * as Statements from "./Statements.js";

export * as Check from "./Check.js";
export * as Definitions from "./Definitions.js";
export * as Parse from "./Parse.js";
export * as Print from "./Print.js";
export * as Standards from "./Standards.js";
export * as Statements from "./Statements.js";
export { install } from "./Statements.js";

export const INSTALLS: readonly ((txn: any) => any)[] = [...C.INSTALLS, CppExpressions.install, CppTypes.install,
  Statements.install];

/** A new store holding every schema a C++ program needs: `INSTALLS`, each run in a transaction of its own. */
export function store(): any {
  const made: any = new Builders.Store();
  for (const each of INSTALLS) made.transaction(each);
  return made;
}
