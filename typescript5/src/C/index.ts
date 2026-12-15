/**
 * C as a language of mbse-programs, C11 to C23 with the GNU extensions 0.3 kept: its statements, declarations and their
 * parts (`Statements`), as value objects refining `Programs.Framework.Statement`, whose expressions are mbse-expressions'
 * `C` terms, its type names' parts `C Types`' and its directives `C Preprocessor`'s; source read into a store (`Parse`),
 * printed from it (`Print`), the names it declares resolved (`Definitions`), and checked against an edition of C (`Check`,
 * over the standards `Standards` records).
 *
 * `INSTALLS` lists, in the order they run, the installs a store needs to hold C programs, each in a transaction of its
 * own; `store()` gives a new store with each run. Checking an edition needs the standards as data too, which
 * `Standards.prepare(store)` writes, mostly mbse-expressions' own standards and domains, so `store()` leaves it to the
 * caller that checks *(agent)*, as TypeScript5's and Python3's do.
 */

import * as Expressions from "@mbse/expressions/Framework";
import * as CExpressions from "@mbse/expressions/C/Expressions";
import * as CPreprocessor from "@mbse/expressions/C/Preprocessor";
import * as CTypes from "@mbse/expressions/C/Types";
import { Builders } from "@mbse/schemas/Framework";

import * as Model from "../Framework/Model.js";
import * as Statements from "./Statements.js";

export * as Check from "./Check.js";
export * as Definitions from "./Definitions.js";
export * as Parse from "./Parse.js";
export * as Print from "./Print.js";
export * as Standards from "./Standards.js";
export * as Statements from "./Statements.js";
export { install } from "./Statements.js";

export const INSTALLS: readonly ((txn: any) => any)[] = [Expressions.install, CExpressions.install, CTypes.install,
  CPreprocessor.install, Model.install, Statements.install];

/** A new store holding every schema a C program needs: `INSTALLS`, each run in a transaction of its own. */
export function store(): any {
  const made: any = new Builders.Store();
  for (const each of INSTALLS) made.transaction(each);
  return made;
}
