/**
 * Writes this implementation's conformance files: `npm run conformance [directory]`.
 *
 * For each source in `conformance/sources` of a language ported so far (`LANGUAGES`: Python 3's `.py`), it writes the
 * frame of the transaction its parse gives (`<source>.json`), as the user decided ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md),
 * "The corpora as frames"): a `References.OfFrame`, which is its journal (mbse-schemas' [CAP-318: support for decoupled code](mbse:mbse-basis/docs/capabilities/README.md#CAP-318)),
 * its symbols binding the workspace and the file and its changes setting the file's tree, one nested value, as the whole
 * tree is values ("Stage 3: the whole tree as values"), as `Plain.ToPlain(store).Value` writes it; and the text the
 * stored file prints to (`<source>`, its suffix kept). Every implementation must write the same bytes. The default
 * directory is `conformance/typescript5` at the repository root.
 *
 * The port brings the languages over one stage at a time: TypeScript 5's, C's and C++'s sources, and the Python each
 * program of `conformance/transpilers/typescript-to-python` translates to, come with their stages, which the Python
 * implementation has reached; the other language's source (SystemVerilog) and the grammars are set aside until their
 * stages, their files left as 0.3 wrote them.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { JSON, Plain, References } from "@mbse/schemas/Framework";

import * as Python3 from "../Python3/index.js";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../conformance");
export const DEFAULT = join(ROOT, "typescript5");

/** The language each source is, by its suffix. */
export const LANGUAGES: ReadonlyMap<string, typeof Python3> = new Map([[".py", Python3]]);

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
    files.set(`${stem}.json`, frame(store, language.Parse.parse(readFileSync(join(sources, name), "utf8"), name)));
    files.set(name, language.Print.print_module(store, name));
  }
  return files;
}

export function main(directory: string = DEFAULT): void {
  mkdirSync(directory, { recursive: true });
  for (const [name, text] of render()) {
    writeFileSync(join(directory, name), text, "utf8");
    console.log("wrote", join(directory, name));
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv[2] ?? DEFAULT);
}
