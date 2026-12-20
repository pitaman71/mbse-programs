# Guide for AI agents

mbse-programs represents programs as complete abstract syntax trees, held as
[mbse-schemas](https://github.com/pitaman71/mbse-schemas) data in a store: each file a reference object that the
workspace owns by its path, holding its tree as one value, its statements value objects of its language's kinds and its
expressions [mbse-expressions](https://github.com/pitaman71/mbse-expressions)' terms. A transpiler builds, reads and
rewrites them without parsing or printing strings; each language covers every version of its standards, as data; and
source text is read through an established parser and printed back. The languages are `Python3` (Python 3.0 to 3.15,
statements following `ast`, parsed by tree-sitter-python), `TypeScript5` (TypeScript 5.0 to 5.9 and JavaScript,
following typescript-estree, parsed by tree-sitter-typescript), `C` (C11 to C23, parsed by tree-sitter-c), `Cpp`
(C++17 to C++23, reusing C's kinds, parsed by tree-sitter-cpp) and `SystemVerilog` (IEEE 1800-2005 to 2023, Verilog its
subset, read by slang). A transpiler translates a subset of TypeScript 5 into Python 3. Two equivalent implementations
exist: `python3/` and `typescript5/`.

## Start here

| You want to | Read |
|---|---|
| Learn it by example, from code as text to code generated from constraints | [python3/tutorials/README.md](python3/tutorials/README.md), nine case studies; the same in [typescript5/tutorials/](typescript5/tutorials/README.md) |
| Know why the mbse repositories exist, and this one's part in them | [MBSE.md](MBSE.md) |
| Use the library: parse, build, rewrite, check, print or transpile trees, or place constraints in them | [skills/mbse-programs/SKILL.md](skills/mbse-programs/SKILL.md), a skill, linking each how to its case in each language |
| Understand a design decision, a known gap or an open question | mbse-basis [FEA-008: expressive program models](../mbse-basis/docs/features/FEA-008.md) and its capabilities' detail files |
| Change the framework, a kind, the parser or the printer | this file, then [docs/EQUIVALENCE.md, Deliberate differences](docs/EQUIVALENCE.md#deliberate-differences) |
| Change or add a transpiler | mbse-basis [CAP-088: TypeScript transpiled to Python](../mbse-basis/docs/capabilities/CAP-088.md#transpiling), then the transpiler's module docstring |
| Find or add a test case | [python3/tests/TestPlan.md](python3/tests/TestPlan.md) (TypeScript's plan lists only its differences) |
| Model the data trees are stored with | [mbse-schemas' AGENTS.md](https://github.com/pitaman71/mbse-schemas/blob/main/AGENTS.md), in the sibling checkout |

## Read before any work

Agents must read these mbse-basis documents before doing any work:

- [The mbse basis](../mbse-basis/docs/README.md)
- [Principles](../mbse-basis/docs/PRINCIPLES.md)
- [Features](../mbse-basis/docs/features/README.md)
- [Capabilities](../mbse-basis/docs/capabilities/README.md)

These may be read selectively, on demand: [Vocabulary](../mbse-basis/docs/VOCABULARY.md) and
[Qualities](../mbse-basis/docs/QUALITIES.md).

Never write to `~/.claude/projects/*/memory/` or any hidden memory: what is worth keeping goes in the repository.

## This repository

- Equivalence is a merge criterion, as mbse-basis
  [PRI-028: both implementations change together](../mbse-basis/docs/PRINCIPLES.md#PRI-028) states it: a change is made
  to both implementations in the same commit, with the same case IDs and assertions in both languages' tests and
  tutorials, 100% coverage of both, the corpora regenerated and byte-identical, and no difference but those
  [docs/EQUIVALENCE.md](docs/EQUIVALENCE.md) lists. Nothing is set aside from either suite, either type-check or
  either coverage gate.
- The printer prints every kind, a new one included.
- A transpiler finds everything it needs on the tree, read through mbse-expressions' readers, or in `Definitions`.
- Upgrading a pinned parser changes the departures each language's `Parse` enumerates, and the gaps listed, as
  blocked, in the capabilities for each language's standards.

## Commands

```sh
python3 ../mbse-basis/scripts/polyrepo.py clone # the siblings, beside this repository, at their pinned commits
python3 ../mbse-basis/scripts/polyrepo.py check # the siblings are present and compatible with siblings.json
cd python3 && uv sync --all-extras              # Python: use uv, never pip
uv run coverage run -m pytest && uv run coverage combine && uv run coverage report
uv run python -m mbse.Programs.Conformance.write

cd typescript5 && nvm use && npm install        # TypeScript: Node 22 or later; SystemVerilog's need python3's uv sync
npm run coverage                                # type-checks, runs every notebook, gates at 100%
npm run conformance

skills/sync.sh                                  # after editing skills/mbse-programs/: the packaged copies (SKL-01)
```

## Related repositories

- [mbse-schemas](https://github.com/pitaman71/mbse-schemas): the schemas trees are serialized with. It is a sibling
  checkout, `../mbse-schemas`, pinned by version and commit in `siblings.json` (see mbse-basis' `scripts/polyrepo.py`).
- [mbse-expressions](https://github.com/pitaman71/mbse-expressions): expressions as data, whose dialects are the
  languages' expressions. It is a sibling checkout, `../mbse-expressions`, pinned in `siblings.json`.
