/**
 * Transpilers: translations between languages' trees, which never parse or print text (`TypeScriptToPython`).
 *
 * A translation reads a program of one language from a store and gives the transaction that writes its translation into
 * the same store, which holds both languages' schemas. `INSTALLS` lists, in the order they run, the installs such a store
 * needs, each in a transaction of its own: TypeScript 5's, then Python 3's that TypeScript 5's do not run already (the
 * framework's and mbse-expressions' own, which both share); `store()` gives a new store with each run *(agent)*.
 */

import { Builders } from "@mbse/schemas/Framework";

import * as Python3 from "../Python3/index.js";
import * as TypeScript5 from "../TypeScript5/index.js";

export * as TypeScriptToPython from "./TypeScriptToPython.js";

export const INSTALLS: readonly ((txn: any) => any)[] = [...TypeScript5.INSTALLS,
  ...Python3.INSTALLS.filter((each) => !TypeScript5.INSTALLS.includes(each))];

/** A new store holding every schema TypeScript 5 and Python 3 programs need: `INSTALLS`, each run in a transaction
 * of its own. */
export function store(): any {
  const made: any = new Builders.Store();
  for (const each of INSTALLS) made.transaction(each);
  return made;
}
