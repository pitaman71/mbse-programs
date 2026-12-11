/** Shared helpers for the test notebooks. Each notebook runs in its own process, so registries start empty. */

import { isDeepStrictEqual } from "node:util";

import { Objects, Terms } from "@mbse/expressions/Framework";
import { Plain } from "@mbse/schemas/Framework";
import type { PlainData } from "@mbse/schemas/Framework/Plain";

/** Python's `assert`. */
export function assert(condition: unknown, message = "assertion failed"): asserts condition {
  if (!condition) throw new Error(`AssertionError: ${message}`);
}

/** Asserts that `actual` deeply equals `expected`, showing both when it does not. */
export function equal(actual: unknown, expected: unknown): void {
  if (!isDeepStrictEqual(actual, expected)) {
    const show = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x));
    throw new Error(`AssertionError: ${show(actual)} != ${show(expected)}`);
  }
}

/** Asserts that `block` throws one of `errors`, optionally with `match` in the message. */
export function raises(errors: Function | Function[], block: () => unknown, match?: string): void {
  const expected = Array.isArray(errors) ? errors : [errors];
  try {
    block();
  } catch (error) {
    if (!expected.some((e) => error instanceof (e as new () => unknown))) throw error;
    if (match !== undefined && !String((error as Error).message).includes(match)) {
      throw new Error(`AssertionError: expected ${JSON.stringify(match)} in ${JSON.stringify((error as Error).message)}`);
    }
    return;
  }
  throw new Error(`AssertionError: expected one of ${expected.map((e) => e.name).join(", ")}`);
}

/** What a frame assigns, given its journal, a `Changes.Transaction` of `store`'s, which the frame is (mbse-schemas'
 * [CAP-318: support for decoupled code](mbse:mbse-basis/docs/capabilities/README.md#CAP-318)): each property the
 * journal sets, read through the visitors, by the symbol of the object that holds it, each value as the built-in
 * serialization writes the change that sets it, marked with its schema. */
export function assigned(store: any, journal: any): Map<string, Map<string, PlainData>> {
  const found = new Map<string, Map<string, PlainData>>();
  for (const change of (Objects.properties(journal).get("changes") as Objects.Listed).values) {
    const [kind, action] = Terms.kindOf(change);
    const [verb, record] = Terms.kindOf(action);
    if (kind === "property" && verb === "set") {
      const held = Objects.properties(record);
      const holder = held.get("holder") as string;
      if (!found.has(holder)) found.set(holder, new Map());
      found.get(holder)!.set(held.get("name") as string,
        (Plain.ToPlain(store)(record.as_schema(), record) as Map<string, PlainData>).get("value")!);
    }
  }
  return found;
}

/** Plain data as a JavaScript value, each `Map` an object, for comparing with an object literal as Python compares a
 * dict, whatever the order of its keys. */
export function js(value: unknown): unknown {
  if (value instanceof Map) return Object.fromEntries([...value].map(([key, item]) => [key, js(item)]));
  return Array.isArray(value) ? value.map(js) : value;
}
