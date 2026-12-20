/**
 * SystemVerilog as a language of mbse-programs, IEEE 1800-2005 to IEEE 1800-2023 with Verilog (IEEE 1364-1995 to
 * IEEE 1364-2005) its subset: its items, statements and their parts (`Statements`), as value objects refining
 * `Programs.Framework.Statement`, whose expressions, data types, patterns, sequences and properties, constraints and
 * directives are the terms of mbse-expressions' SystemVerilog family; source read into a store through slang, which runs
 * in the Python implementation (`Parse`), printed from it (`Print`), the names it declares resolved (`Definitions`), and
 * checked against an edition of IEEE 1364 or IEEE 1800 (`Check`, over the standards `Standards` records).
 *
 * `INSTALLS` lists, in the order they run, the installs a store needs to hold SystemVerilog programs, each in a
 * transaction of its own; `store()` gives a new store with each run. Checking an edition needs the standards as data too,
 * which `Standards.prepare(store)` writes, so `store()` leaves it to the caller that checks, as C's does.
 */

import * as Expressions from "@mbse/expressions/Framework";
import * as SVAssertions from "@mbse/expressions/SystemVerilog/Assertions";
import * as SVConstraints from "@mbse/expressions/SystemVerilog/Constraints";
import * as SVExpressions from "@mbse/expressions/SystemVerilog/Expressions";
import * as SVPatterns from "@mbse/expressions/SystemVerilog/Patterns";
import * as SVPreprocessor from "@mbse/expressions/SystemVerilog/Preprocessor";
import * as SVTypes from "@mbse/expressions/SystemVerilog/Types";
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

export const INSTALLS: readonly ((txn: any) => any)[] = [Expressions.install, SVExpressions.install, SVTypes.install,
  SVPatterns.install, SVAssertions.install, SVConstraints.install, SVPreprocessor.install, Model.install,
  Statements.install];

/** A new store holding every schema a SystemVerilog program needs: `INSTALLS`, each run in a transaction of its own. */
export function store(): any {
  const made: any = new Builders.Store();
  for (const each of INSTALLS) made.transaction(each);
  return made;
}
