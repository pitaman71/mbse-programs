/**
 * TypeScript 5 as a language of mbse-programs: its statements, declarations and their parts (`Statements`), as value
 * objects refining `Programs.Framework.Statement`, whose expressions are mbse-expressions' `TypeScript5` terms; source
 * read into a store (`Parse`), printed from it (`Print`), the names it declares resolved (`Definitions`), and checked
 * against a version of TypeScript (`Check`, over the standards `Standards` records).
 *
 * `INSTALLS` lists, in the order they run, the installs a store needs to hold TypeScript 5 programs, each in a
 * transaction of its own; `store()` gives a new store with each run. Checking a version needs the standards as data too,
 * which `Standards.prepare(store)` writes: about 8 s, mostly mbse-expressions' own standards, so `store()` leaves it to
 * the caller that checks *(agent)*, as Python3's does.
 */

import * as Expressions from "@mbse/expressions/Framework";
import * as IEEE754 from "@mbse/expressions/IEEE754/Expressions";
import * as ISOIEC11404 from "@mbse/expressions/ISOIEC11404/Expressions";
import * as TypeScriptPatterns from "@mbse/expressions/TypeScript/Patterns";
import * as TypeScriptRegExp from "@mbse/expressions/TypeScript/RegExp";
import * as TypeScriptExpressions from "@mbse/expressions/TypeScript/TypeScript5";
import * as TypeScriptTypes from "@mbse/expressions/TypeScript/Types";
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
  TypeScriptExpressions.install, TypeScriptTypes.install, TypeScriptPatterns.install, TypeScriptRegExp.install,
  Model.install, Statements.install];

/** A new store holding every schema a TypeScript 5 program needs: `INSTALLS`, each run in a transaction of its own. */
export function store(): any {
  const made: any = new Builders.Store();
  for (const each of INSTALLS) made.transaction(each);
  return made;
}
