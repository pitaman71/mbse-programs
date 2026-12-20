<!-- nav -->
[Why the mbse repositories exist →](MBSE.md)

# mbse-programs

`mbse-programs` is where executable specifications become production source code: each target language's complete
syntax tree is data, so generators build and rewrite real programs, not text templates, and print them through each
language's established tooling. It is the code layer of the mbse repositories' [executable specifications](MBSE.md).

Programs as language-neutral data: complete abstract syntax trees, held as
[mbse-schemas](https://github.com/pitaman71/mbse-schemas) data in a store. A file is a reference object that the
workspace owns by its path, and it holds its tree as one value: its statements are value objects of its language's
kinds, and its expressions are terms of [mbse-expressions](https://github.com/pitaman71/mbse-expressions)' dialects,
complete to the language's standards. A transpiler builds, reads and rewrites trees without ever parsing or printing a
string. Each language covers every version of its standards, which are data in the store, so a tree is checked against
the version it deploys to. Source text is read through an established parser, and printed back with the parentheses
and layout the grammar needs.

The languages are `Python3`, Python 3.0 to 3.15, whose statements follow Python's own `ast`, parsed by
[tree-sitter-python](https://github.com/tree-sitter/tree-sitter-python); `TypeScript5`, TypeScript 5.0 to 5.9 and
JavaScript, whose statements follow typescript-estree, parsed by
[tree-sitter-typescript](https://github.com/tree-sitter/tree-sitter-typescript); `C`, C11 to C23, parsed by
[tree-sitter-c](https://github.com/tree-sitter/tree-sitter-c); `Cpp`, C++17 to C++23, reusing C's kinds, parsed by
[tree-sitter-cpp](https://github.com/tree-sitter/tree-sitter-cpp); and `SystemVerilog`, IEEE 1800-2005 to 2023 with
Verilog, IEEE 1364, its subset, read by [slang](https://github.com/MikePopoloski/slang), a complete SystemVerilog front
end. A transpiler translates the TypeScript 5 that ordinary code is written in into Python 3, tree to tree.

```python
from mbse.Programs.Python3 import Check, Definitions, Parse, Print, Standards, store
from mbse.Expressions.Python.Python3 import Expressions as P

programs = store()            # the schemas a Python 3 program needs, installed
programs.transaction(Parse.parse("def area(w, h):\n    x = w * h\n    return x\n", "area.py"))
program = Definitions.define(programs, "area.py")
print(program.named("x"))     # [Anchor('body[0].body[0]:targets[0]'), Anchor('body[0].body[1]:value')]
print(Print.print_module(programs, "area.py"))
Standards.prepare(programs)   # the versions of Python 3, as data
print(Check.check(programs, "area.py", (3, 12)))   # []
```

```typescript
import { Check, Definitions, Parse, Print, Standards, store } from "@mbse/programs/Python3";

const programs = store();
programs.transaction(Parse.parse("def area(w, h):\n    x = w * h\n    return x\n", "area.py"));
const program = Definitions.define(programs, "area.py");
console.log(program.named("x").map(String)); // [ 'body[0].body[0]:targets[0]', 'body[0].body[1]:value' ]
console.log(Print.print_module(programs, "area.py"));
Standards.prepare(programs);
console.log(Check.check(programs, "area.py", [3, 12])); // []
```

The [tutorials](python3/tutorials/README.md) go on from there: rewriting a place in a transaction, renaming by what
names refer to, five languages in one store, trees on the wire, transpiling, and constraints placed in generated code.

It has two equivalent implementations, in Python and TypeScript, with the same API, the same messages, the same trees
and byte-identical JSON. Python imports it from `mbse.Programs` (next to `mbse.Schemas`, in the shared `mbse` namespace
package), TypeScript from `@mbse/programs` (next to `@mbse/schemas`). Equivalence is a merge criterion, as mbse-basis
[PRI-028: both implementations change together](../mbse-basis/docs/PRINCIPLES.md#PRI-028) states it: a change merges
only with the same case IDs and assertions in both languages' tests and tutorials, 100% coverage of both,
byte-identical corpora, and no difference but those [Equivalence](docs/EQUIVALENCE.md) lists.

## Getting started

mbse-programs depends on [mbse-schemas](https://github.com/pitaman71/mbse-schemas) and
[mbse-expressions](https://github.com/pitaman71/mbse-expressions), which live beside it as sibling checkouts. Clone
mbse-basis, which keeps the tool, and this repository, then the siblings at the commits it pins (`siblings.json`):

```sh
git clone git@github.com:pitaman71/mbse-basis.git
git clone git@github.com:pitaman71/mbse-programs.git
cd mbse-programs
python3 ../mbse-basis/scripts/polyrepo.py clone # mbse-schemas and mbse-expressions, at their pinned commits
```

`clone` skips a sibling that is already there, so repositories cloned side by side by hand are used as they are. A
sibling it clones is checked out at its pinned commit, in detached HEAD; to change it, switch to a branch first
(`git -C ../mbse-schemas switch main`). `python3 ../mbse-basis/scripts/polyrepo.py check` reports when it has moved past
its pinned commit, which is expected while developing; see `polyrepo.py help` for `check --strict` and `pin`. The tool
is kept in mbse-basis, as `scripts/polyrepo.py`.

For parallel work (several agents, or several tasks at once), give each its own workspace
([PRI-029: parallel work in polyrepo workspaces](../mbse-basis/docs/PRINCIPLES.md#PRI-029)).

```sh
python3 ../mbse-basis/scripts/polyrepo.py workspace ../worktrees/a --branch a                     # this repository on a
python3 ../mbse-basis/scripts/polyrepo.py workspace ../worktrees/b --branch b --edit mbse-schemas # and mbse-schemas too
python3 ../mbse-basis/scripts/polyrepo.py land ../worktrees/b                                     # once done: merged, tagged, removed
python3 ../mbse-basis/scripts/polyrepo.py push                                                    # then published, siblings first
python3 ../mbse-basis/scripts/polyrepo.py remove ../worktrees/a                                   # or abandoned (branches are kept)
```

`land` fast-forwards each repository's checkout to its workspace branch, siblings before their dependents, tags each
new version `v<version>`, and removes the workspace and its merged branches. It refuses, before changing anything, a
branch that does not fast-forward, or a dependent that pins an edited sibling at another commit than its branch, so
that the pinned commits are the ones landed. `push` then pushes this repository and its siblings, siblings first, so
that every pinned commit is on its remote before the pin is; it pushes only what the remote lacks, so it is safe to
rerun. `land --push` does both.

Python (3.11+, managed with [uv](https://docs.astral.sh/uv/)); the siblings are installed from their checkouts:

```sh
cd python3
uv sync --all-extras
uv run pytest
```

TypeScript (Node 22 or later; with [nvm](https://github.com/nvm-sh/nvm), `nvm use` picks the version in `.nvmrc`).
`npm install` checks the siblings, links `@mbse/schemas` to the sibling checkout and installs its own dependencies:

```sh
cd typescript5
nvm use
npm install
npm test                       # type-check and run the test suites and the tutorials
```

## Documentation

| Read | For |
|---|---|
| [Python tutorial](python3/tutorials/README.md), [TypeScript tutorial](typescript5/tutorials/README.md) | Nine case studies, from code as text to code generated from constraints: trees in a store, rewriting, versions, names, five languages, frames and transactions on the wire, transpiling, and constraints placed in Python and in hardware. Start here. |
| mbse-basis [FEA-008: expressive program models](../mbse-basis/docs/features/FEA-008.md) | The design, as its capabilities' detail files: trees, standards, each language, parsing and its gaps, printing, definitions, transpiling, and open questions |
| [Equivalence](docs/EQUIVALENCE.md) | How the two implementations are kept equivalent, and where they deliberately differ |
| [Guide for AI agents](AGENTS.md), [Agent skill](skills/mbse-programs/SKILL.md), [Summary for LLMs](llms.txt) | Guidance for AI agents, layered so each loads only what its task needs. The skill also ships inside both packages |
| [Python test plan](python3/tests/TestPlan.md), [TypeScript test plan](typescript5/tests/TestPlan.md) | The test suites |
| [Conformance corpus](conformance/README.md) | The shared corpus both implementations must parse, write and print identically, and the transpilers' programs |

## Repository layout

```
docs/                     how the implementations are kept equivalent (EQUIVALENCE.md); the design is mbse-basis FEA-008's
python3/                  Python implementation: mbse/Programs (Framework, Python3, TypeScript5, C, Cpp, SystemVerilog, Transpilers, Conformance), tests and tutorials
typescript5/              TypeScript implementation: src (Framework, Python3, TypeScript5, C, Cpp, SystemVerilog, Transpilers, Conformance), tests and tutorials
skills/                   the agent skill (SKILL.md), linking the tutorials' cases; skills/sync.sh copies it into both packages
conformance/              the corpus's sources, the files each implementation writes from them, and the transpilers'
                          programs
```

## Status

Built in both languages, 0.7.0: the framework (the workspace, files and provenance; statements, clauses and invalid
syntax as values; definitions with lookup and anchors; errors), and five languages, each with its statements as
schemas, parsing, printing, definitions, checking against its versions as data, and a conformance corpus:

- `Python3`: Python 3.0 to 3.15, its expressions mbse-expressions' `Python3`, `Python Types` and `Python Patterns`
  terms; parsing through tree-sitter-python 0.25.0, with a pre-pass for what it cannot parse. Checked against CPython.
- `TypeScript5`: TypeScript 5.0 to 5.9 and JavaScript, with JSX, its expressions mbse-expressions' `TypeScript5`,
  `TypeScript Types`, `TypeScript Patterns` and `TypeScript RegExp` terms; parsing through tree-sitter-typescript
  0.23.2.
- `C`: C11, C17 and C23 with the GNU extensions, its expressions mbse-expressions' `C`, `C Types` and
  `C Preprocessor` terms; parsing through tree-sitter-c 0.24.2; the ABI applied at the call that needs one.
- `Cpp`: C++17, C++20 and C++23, reusing C's kinds, its expressions mbse-expressions' `Cpp` and `Cpp Types` terms;
  parsing through tree-sitter-cpp 0.23.4.
- `SystemVerilog`: IEEE 1364-1995 to 2005 and IEEE 1800-2005 to 2023, its expressions the terms of mbse-expressions'
  six SystemVerilog dialects; reading through slang 12.0.0 (`pyslang`), which TypeScript runs through the Python
  implementation.

And one transpiler, TypeScript 5 to Python 3, over the subset of TypeScript that ordinary code is written in:
statements, functions, classes, enums, imports and type annotations, with JavaScript's common globals and methods
mapped to Python's. Its programs print the same in Node and, translated, in CPython.

Each parser's departures from its standards are enumerated in its `Parse` module, each handled or kept as invalid
syntax; invalid syntax is kept, never raised. Not built yet: definitions don't choose among overloads or resolve members
after `.` and `->`; transpilers beyond the first are planned. mbse-codegen-python still builds on 0.3's trees, so it
stays pinned to a release before 0.4 until its own port.

---

<!-- nav -->
[Why the mbse repositories exist →](MBSE.md)
