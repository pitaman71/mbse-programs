<!-- nav -->
[← Why the mbse repositories exist](../../MBSE.md) · [Home](../../README.md) · [1 · Programs as data →](01_Programs_As_Data.ipynb)

# Tutorial: programs as data, in nine case studies

This tutorial teaches mbse-programs by solving real problems, one per notebook, each building on the ones before it. It
starts where a programmer starts, with code as text, and ends with code generated from the constraints of an executable
specification: parsed, changed, checked, resolved, shared and translated as trees along the way.

It's written for Python programmers who write code that reads, changes or writes code: refactoring tools, linters,
code generators, transpilers. A TypeScript port with the same case studies, the same steps and the same answers is the
[TypeScript tutorial](../../typescript5/tutorials/README.md). The constraints of case studies 8 and 9 are
mbse-expressions'; its [tutorial](https://github.com/pitaman71/mbse-expressions/blob/main/python3/tutorials/README.md)
explains them. mbse-basis [FEA-008: expressive program models](../../../mbse-basis/docs/features/FEA-008.md), with its capabilities, is the reference for everything here.

## Running the notebooks

```sh
cd python3
uv sync --all-extras
uv run --with jupyterlab jupyter lab tutorials/   # or open them in VS Code with the project's .venv as the kernel
```

Each notebook runs top to bottom in a fresh kernel. They're committed with their outputs, so you can just read them;
`uv run pytest tutorials` runs them all as tests. `toolkit.py` holds what the case studies share: `outline`, which
shows a stored tree one syntax node or term per line, `at`, which reads the place an anchor names, and `rewrite`, which
writes at it.

## The case studies

| # | Notebook | The problem | What you learn |
|---|---|---|---|
| 1 | [Programs as data](01_Programs_As_Data.ipynb) | A generator that pastes strings gets precedence wrong | A store and its files; parsing into it; statements as values, expressions as terms; printing; building a tree with the builders; invalid syntax kept |
| 2 | [Changing code safely](02_Changing_Code_Safely.ipynb) | Replacing `print` with a logger, without a regular expression | Places as anchors; finding them with `Definitions`; rewriting a place in a transaction; replacing a statement |
| 3 | [Which standard?](03_Which_Standard.ipynb) | Code for laptops on 3.14 and servers on 3.12 | Versions as data; `check`; parsing and printing keep, checking says; grammar clauses |
| 4 | [What names refer to](04_What_Names_Refer_To.ipynb) | Renaming one `x` without renaming the others | Entities and scopes; `lookup` and `referents`; a rename that follows scopes; `global` and class bodies |
| 5 | [One framework, three languages](05_One_Framework_Three_Languages.ipynb) | Firmware in C++, a dashboard in TypeScript, a pipeline in Python | One store for every language; C, C++ and TypeScript trees; the same tools; each language's versions and definitions |
| 6 | [Trees on the wire](06_Trees_On_The_Wire.ipynb) | A Python analyzer and a TypeScript editor plugin sharing trees | A parse's frame as JSON; a transaction sent and run in another store; byte-identical across implementations |
| 7 | [From one language to another](07_From_One_Language_To_Another.ipynb) | Validation logic in TypeScript, needed in a Python batch job | Transpiling TypeScript to Python in one store; idioms, not copies; classes, getters and enums; refusing at a place |
| 8 | [From constraints to code](08_From_Constraints_To_Code.ipynb) | A constraint kept as data, needed as reviewed Python code | Constraints translated to Python 3's terms, placed in generated functions; the code agreeing with its constraints; code read back into constraints; what a constraint can't hold |
| 9 | [Constraints in hardware](09_Constraints_In_Hardware.ipynb) | Constraints kept as data, needed in an FPGA team's SystemVerilog testbench and simulation | SystemVerilog trees; constraints into `constraint` blocks and checks; an RTL assertion's condition evaluated with four states; what has no counterpart |

---

<!-- nav -->
[← Why the mbse repositories exist](../../MBSE.md) · [Home](../../README.md) · [1 · Programs as data →](01_Programs_As_Data.ipynb)
