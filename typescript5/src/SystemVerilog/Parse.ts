/**
 * Parse: SystemVerilog source text as the transaction that writes its source text, read by slang through the Python
 * implementation, as the user decided (stage 5, "1(a)"): slang runs only in Python.
 *
 * `parse(text, path, store)` runs the Python implementation's reader, `python -m mbse.Programs.SystemVerilog.read`,
 * synchronously, with the text, the path and the reading options (`includePaths`, searched for `` `include `` files;
 * `defines`, `NAME` or `NAME=value`, predefined macros) as JSON on its standard input. The reader answers with the
 * transaction its `Parse.parse` gives, as mbse-schemas' `Plain.ToPlain(store).Transaction` writes it, which this reads
 * with `Plain.FromPlain(store).Transaction` into `store`, the store the caller executes it in,
 * `store.transaction(parse(text, path, store))`: one upsert, `uid(path)`, whose symbols bind the workspace (`ws`) and
 * the source text (`unit`), and whose spec puts the source text in the workspace's `files` by `path` and writes its
 * `items` as one value, as the Python implementation's `Parse` describes. A frame witnesses a program and does not
 * rebuild it, so the transaction, not its frame, is what crosses; both implementations read the same trees.
 *
 * The interpreter is `MBSE_PROGRAMS_PYTHON` if it is set, and otherwise the virtual environment of this repository's
 * `python3` (`uv sync` there creates it). Reading SystemVerilog needs Python; printing, checking and definitions do
 * not.
 *
 * Decided by the agent, each *(agent)*:
 *
 * - **The store is given**: the transaction the reader answers with is read into the store it is executed in, so
 *   `parse` takes the store, which the Python implementation's takes for a bare builder alone; a call without one is
 *   refused, TypeError. A deliberate difference, which `docs/EQUIVALENCE.md` lists.
 * - **`ParseError`** is thrown where the reader reports one, text that is no text, with its message, line and column;
 *   an `Error` where the interpreter cannot be run.
 */

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { JSON as SchemaJSON, Plain } from "@mbse/schemas/Framework";

import { ParseError } from "../Framework/Errors.js";

/** The Python interpreter that reads SystemVerilog. */
export function python(): string {
  return process.env["MBSE_PROGRAMS_PYTHON"]
    ?? fileURLToPath(new URL("../../../python3/.venv/bin/python", import.meta.url));
}

/** The transaction that writes `text`, SystemVerilog source, as the source text at `path` in the workspace, read into
 * `store`, which executes it: `store.transaction(parse(text, path, store))`. `includePaths` are searched for
 * `` `include `` files, and `defines` (`NAME` or `NAME=value`) are predefined macros. Throws `ParseError` only for text
 * that is no text, as the Python implementation raises it, and `Error` where Python cannot be run. */
export function parse(text: string, path: string, store: any = null, includePaths: readonly string[] = [],
  defines: readonly string[] = []): any {
  if (store === null) throw new TypeError("SystemVerilog is read into the store given, which executes it");
  const request = JSON.stringify({ text, path, include_paths: includePaths, defines });
  const interpreter = python();
  let output: string;
  try {
    output = execFileSync(interpreter, ["-m", "mbse.Programs.SystemVerilog.read"],
      { input: request, encoding: "utf-8", maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "pipe"] });
  } catch (error) {
    throw new Error(`reading SystemVerilog runs ${interpreter} with mbse-programs and pyslang installed, which failed: `
      + `${(error as Error).message}`);
  }
  const response = SchemaJSON.loads(output) as Map<string, any>;
  if (!response.has("transaction")) {
    throw new ParseError(response.get("error") as string, Number(response.get("line")), Number(response.get("column")));
  }
  return Plain.FromPlain(store).Transaction(response.get("transaction"));
}
