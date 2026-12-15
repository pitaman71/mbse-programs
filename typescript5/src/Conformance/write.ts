/**
 * Writes this implementation's conformance files: `npm run conformance [directory]`.
 *
 * For each source in `conformance/sources` of a language ported so far (`LANGUAGES`: Python 3's `.py`, TypeScript 5's
 * `.ts` and `.tsx`, C's `.c`, C++'s `.cpp`, SystemVerilog's `.sv`, read with `conformance/sources` on its include path,
 * where the file it includes is), it writes the
 * frame of the transaction its parse gives (`<source>.json`), as the user decided ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md),
 * "The corpora as frames"): a `References.OfFrame`, which is its journal (mbse-schemas' [CAP-318: support for decoupled code](mbse:mbse-basis/docs/capabilities/README.md#CAP-318)),
 * its symbols binding the workspace and the file and its changes setting the file's tree, one nested value, as the whole
 * tree is values ("Stage 3: the whole tree as values"), as `Plain.ToPlain(store).Value` writes it; and the text the
 * stored file prints to (`<source>`, its suffix kept). Every implementation must write the same bytes. The default
 * directory is `conformance/typescript5` at the repository root.
 *
 * It also writes, beside each program of `conformance/transpilers/typescript-to-python`, the Python it translates to
 * (`<program>.py`): the program parsed into a store holding both languages (`Transpilers.store()`), transpiled into the
 * module at `<program>.py`, and that module printed.
 *
 * The port brings the languages over one stage at a time: 0.3's grammars are set aside, their files left as 0.3 wrote
 * them.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { JSON, Plain, References } from "@mbse/schemas/Framework";

import * as C from "../C/index.js";
import * as Cpp from "../Cpp/index.js";
import * as Python3 from "../Python3/index.js";
import * as SystemVerilog from "../SystemVerilog/index.js";
import * as Transpilers from "../Transpilers/index.js";
import * as TypeScript5 from "../TypeScript5/index.js";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../conformance");
export const DEFAULT = join(ROOT, "typescript5");

type Language = typeof Python3 | typeof TypeScript5 | typeof C | typeof Cpp | typeof SystemVerilog;

/** The language each source is, by its suffix. */
export const LANGUAGES: ReadonlyMap<string, Language> = new Map<string, Language>([[".py", Python3],
  [".ts", TypeScript5], [".tsx", TypeScript5], [".c", C], [".cpp", Cpp], [".sv", SystemVerilog]]);

/** The reading options of a source, given after its text and its name: a SystemVerilog source's, the store it is read
 * into and its include path, its own directory. */
export function options(source: string, store: any): any[] {
  return extname(source) === ".sv" ? [store, [dirname(source)]] : [];
}

/** The frame of a parse's transaction, executed in `store`, as JSON, two-space indented. */
export function frame(store: any, parse: (txn: any) => any): string {
  const [given] = store.transaction(parse);
  const schema = store.registered("References.OfFrame");
  const written = Plain.ToPlain(store).Value(schema, References.of(store, given));
  return JSON.dumps(written, { indent: 2 }) + "\n";
}

/** File name -> text, for every file this implementation writes. */
export function render(sources: string = join(ROOT, "sources")): Map<string, string> {
  const files = new Map<string, string>();
  for (const name of readdirSync(sources).filter((name) => LANGUAGES.has(extname(name))).sort()) {
    const language = LANGUAGES.get(extname(name))!;
    const store = language.store();
    const stem = name.slice(0, -extname(name).length);
    const parse = language.Parse.parse as (text: string, name: string, ...options: any[]) => (txn: any) => any;
    files.set(`${stem}.json`, frame(store, parse(readFileSync(join(sources, name), "utf8"), name,
      ...options(join(sources, name), store))));
    files.set(name, language.Print.print_module(store, name));
  }
  return files;
}

/** File name -> text, for the Python each TypeScript program translates to. */
export function transpiled(programs: string = join(ROOT, "transpilers", "typescript-to-python")): Map<string, string> {
  const store = Transpilers.store();
  const files = new Map<string, string>();
  for (const name of readdirSync(programs).filter((name) => extname(name) === ".ts").sort()) {
    const target = `${name.slice(0, -".ts".length)}.py`;
    store.transaction(TypeScript5.Parse.parse(readFileSync(join(programs, name), "utf8"), name));
    store.transaction(Transpilers.TypeScriptToPython.transpile(store, name, target));
    files.set(target, Python3.Print.print_module(store, target));
  }
  return files;
}

export function main(directory: string = DEFAULT): void {
  mkdirSync(directory, { recursive: true });
  for (const [name, text] of render()) {
    writeFileSync(join(directory, name), text, "utf8");
    console.log("wrote", join(directory, name));
  }
  const programs = join(ROOT, "transpilers", "typescript-to-python");
  for (const [name, text] of transpiled(programs)) {
    writeFileSync(join(programs, name), text, "utf8");
    console.log("wrote", join(programs, name));
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv[2] ?? DEFAULT);
}
