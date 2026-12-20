/**
 * What the case studies share: `outline`, which shows a stored tree one syntax node or term per line; `at`, which reads
 * the place an anchor names; and `rewrite`, which writes at it.
 *
 * A file is a reference object that the workspace owns by its path, and it holds its tree as one value: its statements
 * are value objects of its language's kinds, its expressions mbse-expressions' terms, values too. These helpers read the
 * tree through mbse-expressions' readers (`Objects.properties`), the same for every language. Case study 1 explains the
 * tree, and case study 2 rewriting.
 */

import { Objects } from "@mbse/expressions/Framework";
import { Model } from "@mbse/programs/Framework";
import { Schemas } from "@mbse/schemas/Framework";

/** A union value's one branch, as its tag and its value object; a value object as it is, without a tag. */
function branch(value: any): [string | null, any] {
  if (value.as_schema() instanceof Schemas.OfObject.Data) return [null, value];
  const [[tag, record]] = [...Objects.properties(value)] as [[string, any]];
  return [tag, record];
}

const shown = (value: unknown): string => (typeof value === "string" ? `'${value}'` : String(value));

/** The tree under `value`, a syntax node or a term read within the transaction open, one per line, indented by depth:
 * its kind (its schema's name without its module) and the attributes it has set, under the property that holds it,
 * such as `left: Variable(name='width')` under a `BinOp`. */
export function outline(value: any, label = "", depth = 0): string {
  const [, node] = branch(value);
  const attributes: string[] = [];
  const children: [string, any][] = [];
  for (const [name, held] of Objects.properties(node) as Map<string, any>) {
    if (held instanceof Objects.Listed && held.values.every((v: any) => Objects.isObject(v))) {
      held.values.forEach((v: any, i: number) => children.push([`${name}[${i}]`, v]));
    } else if (Objects.isObject(held)) {
      children.push([name, held]);
    } else if (held instanceof Objects.Listed) {
      attributes.push(`${name}=[${held.values.map(shown).join(", ")}]`);
    } else {
      attributes.push(`${name}=${shown(held)}`);
    }
  }
  const kind = node.as_schema().name.split(".").at(-1);
  const lines = ["  ".repeat(depth) + label + kind + (attributes.length > 0 ? `(${attributes.join(", ")})` : "")];
  for (const [name, child] of children) lines.push(outline(child, `${name}: `, depth + 1));
  return lines.join("\n");
}

/** The steps from a file to the place an anchor names: its statement's path (`body[1].body[0]`), then its property
 * and the place's path within that property's value, each a property's name or a container's index. */
function steps(anchor: any): (string | number)[] {
  const found: (string | number)[] = [];
  for (const part of String(anchor.statement).split(".")) {
    if (part === "") continue;
    const [name, index] = part.split("[") as [string, string | undefined];
    found.push(...(index === undefined ? [name] : [name, Number(index.slice(0, -1))]));
  }
  return anchor.property === null ? found : [...found, anchor.property, ...anchor.term];
}

/** What the place an anchor names holds, in `file`, a file read within the transaction open: a statement, a term or a
 * value object. */
export function at(file: any, anchor: any): any {
  let value = file;
  for (const step of steps(anchor)) {
    value = typeof step === "number" ? value.values[step] : (Objects.properties(branch(value)[1]) as Map<string, any>).get(step);
  }
  return value;
}

/** The spec that writes `spec` at the end of `path` below `value`, read within the transaction open, through each
 * union the branch it holds: what it gives holds no visitor. */
function down(value: any, path: (string | number)[], spec: any): any {
  if (path.length === 0) return spec;
  const [tag, node] = branch(value);
  if (tag !== null) {
    const inner = down(node, path, spec);
    return (union: any) => union[tag](inner);
  }
  const [name, ...rest] = path as [string, ...(string | number)[]];
  const held = (Objects.properties(node) as Map<string, any>).get(name);
  if (rest.length > 0 && typeof rest[0] === "number") {
    const index = rest[0];
    const inner = down(held.values[index], rest.slice(1), spec);
    return (builder: any) => builder[name](new Map([[BigInt(index), inner]]));
  }
  const inner = down(held, rest, spec);
  return (builder: any) => builder[name](inner);
}

/** Writes `spec` at `anchor`, a place in the file the workspace holds at `path` that the language's `Definitions` gave,
 * in a transaction of its own: one upsert of the file, which writes down to the place through the builders and merges
 * into what the file holds, leaving the rest of its tree as it was. */
export function rewrite(store: any, path: string, anchor: any, spec: any): void {
  const [kind, write] = store.transaction((txn: any = null) => {
    const file = store.singleton(Model.WORKSPACE).files({ path });
    return [file.as_schema().name, down(file, steps(anchor), spec)];
  });
  const symbols = { ws: store.registered("Programs.Framework.Workspace"), file: store.registered(kind) };
  store.transaction((txn: any) => txn.uid(path).mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
    .symbols(symbols)
    .spec([(_: any) => _.ws.files({ [path]: (e: any) => e.file(_.file) }), (_: any) => write(_.file)])]))]));
}
