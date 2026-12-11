/**
 * Python 3 as a language of mbse-programs: its statement kinds (`Statements`), refining `Programs.Framework.Statement`,
 * whose expressions are mbse-expressions' `Python3` terms; source read into a store (`Parse`), printed from it
 * (`Print`), the names it defines resolved (`Definitions`), and
 * checked against a version of Python (`Check`, over the standards `Standards` records).
 *
 * `INSTALLS` lists, in the order they run, the installs a store needs to hold Python 3 programs, each in a transaction
 * of its own; `store()` gives a new store with each run. Checking a version needs the standards as data too, which
 * `Standards.prepare(store)` writes: about 4.5 s, mostly mbse-expressions' own standards, so `store()` leaves it to the
 * caller that checks *(agent)*.
 */

import * as Expressions from "@mbse/expressions/Framework";
import * as IEEE754 from "@mbse/expressions/IEEE754/Expressions";
import * as ISOIEC11404 from "@mbse/expressions/ISOIEC11404/Expressions";
import * as PythonPatterns from "@mbse/expressions/Python/Patterns";
import * as PythonExpressions from "@mbse/expressions/Python/Python3";
import * as PythonTypes from "@mbse/expressions/Python/Types";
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

export const INSTALLS: readonly ((txn: any) => any)[] = [Expressions.install, ISOIEC11404.install, IEEE754.install,
  PythonExpressions.install, PythonTypes.install, PythonPatterns.install, Model.install, Statements.install];

/** A new store holding every schema a Python 3 program needs: `INSTALLS`, each run in a transaction of its own. */
export function store(): any {
  const made: any = new Builders.Store();
  for (const each of INSTALLS) made.transaction(each);
  return made;
}
