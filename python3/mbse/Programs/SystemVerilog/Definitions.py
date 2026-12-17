"""Definitions: the names a SystemVerilog source text declares, in the scopes IEEE 1800 gives them (3.13, 23.9, 26.3),
read from the store.

As the user decided for the port ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../../docs/proposals/port/README.md#decided),
6): entities, name resolution and the program stay code over the stored tree, computed on demand and never stored, and
a use of a name is anchored on its statement and the term's path, since a term is a value. Stage 5 asks for
`define`, `define_file`, `referents`, `Anchor` and `Program` as C's, with mbse-programs 0.3's IEEE 1800 scopes and
entities (`Verilog/Definitions.py`), each anchor a place in the file's value
([Stage 5: SystemVerilog](../../../../docs/proposals/port/README.md#stage-5-systemverilog), Definitions).

- `define(store, path)`: the `Program` of the source text the workspace holds at `path`, read within a transaction of
  its own, so called with none open on `store`; LookupError where the workspace holds no file at `path`.
  `define_file(store, unit)` reads a source text's visitor within the caller's transaction. What either gives back is
  plain data, holding no visitor, so that it outlives the transaction (mbse-basis
  [CAP-315: every read within a transaction or through a follow](mbse:mbse-basis/docs/capabilities/CAP-315.md#decided)).
- `referents(program, at)`: the entities the name at `at` (an `Anchor`, or its text) refers to, looked up from where
  it is.
- `Anchor`: a place in the source text, as the whole tree is values (stage 3's design): its `statement` the place of
  its item, statement, clause or row below the source text, rendered, its `property` the statement's property that
  holds the place (none, for the statement itself), and its `term` the place's path within that property's value: the
  names of the properties and the indices of the containers stepped through, terms, helpers (a name, a declarator)
  and parts (a port, an instance) alike. `str(anchor)` is its text, which identifies it within its source text:
  `items[12].items[1]:assignments[0].name` is the name of the first assignment of the second item of the source text's
  thirteenth item; `items[12].items[1]` is the item itself; `<unit>` is the compilation unit.
- `Program`, a `Framework.Definitions.Program` keyed by anchors' text: `entity_of(at)`, `scope_of(at)` and
  `lookup(name, at)` each take an `Anchor` or its text; `anchor(text)` gives the anchor of a place it located;
  `named(spelling)` gives, in source order, every place a name spelled so is written, bound or used; `name_at(at)`
  gives the name written at a place; `path` is the source text's path.

Its scopes, its entities and its lookup are 0.3's:

- **Scopes**: the compilation unit ('compilation unit'), which holds the design units, packages, configurations,
  primitives, checkers and classes and `$unit`'s declarations; each package, module, interface, program, primitive,
  configuration and class; each function and task; each property, sequence, `let` and checker; each clocking block,
  covergroup, coverpoint and cross; each `randsequence` ('block') and its productions; and each block: a `begin` or a
  `fork` block and a generate block, named or not, a `for` statement, the variables of a `foreach` and of a pattern,
  and the iterator of a `with` clause ('with'). A scope's `node` is the anchor of what opens it.
- **Entities**: 'module', 'interface', 'program', 'package', 'parameter', 'localparam', 'type parameter', 'port',
  'net', 'variable', 'type', 'enumerator', 'genvar', 'modport', 'function', 'task', 'argument', 'instance', 'block',
  'class', 'constraint', 'property', 'sequence', 'let', 'clocking', 'clockvar', 'label', 'covergroup', 'coverpoint',
  'cross', 'bins', 'production', 'checker', 'primitive', 'specparam', 'config' and 'import'. An enumeration's members
  are declared where the enumeration is; a member `name[2]` declares `name0` and `name1`, and `name[1:3]` declares
  `name1` to `name3`, where its bounds are decimal numbers, and nothing otherwise. A `nettype` declares a 'type'.
- **Qualified names**: a package's and a class's names are qualified with `::` (`logger_pkg::FIELDS`,
  `transaction::new`), and a design unit's and a block's with `.` (`sampler.counter.count`), as
  `Entity.qualified_name` writes them.
- **Lookup** goes outward from a block to its design unit, then to the compilation unit. A scoped name
  (`logger_pkg::FIELDS`, `p::c::s`) is looked up qualified, each qualifier a package or a class, and `$unit::x` in
  the compilation unit.
- **Imports**: `import p::x` declares an 'import' entity whose `target` is `p::x`, which `referents` follows, and
  `import p::*` makes the package's names visible from the scope it stands in (`Scope.using`). What a package exports
  is not followed.
- **Classes**: a class's members are found in it, then in its base class (`extends`), or, for an interface class, in
  the interface classes it extends (`Scope.bases`). A method or a constraint defined outside its class
  (`function void c::f()`, `constraint c::k`) is a declaration of the entity that its prototype declares, and its
  definition; its body is in the prototype's scope, or in a scope within the class's, so that it sees the class's
  members.
- **Ports**: a non-ANSI port is one entity, which the header's reference and the port declaration both declare. An
  explicit port's own name (`.p(x)`) is outside the module, and what it connects is found inside.
- **Externs**: an `extern` design unit or primitive declares nothing, and its name is a use of the unit or the
  primitive of its name. That unit or primitive, declared with `.*`, takes the extern's parameters, where it has none
  of its own, and its ports, which it declares at the extern's places.
- **`bind`**: its target is found where the directive stands; its instances and its instantiation are evaluated in
  the target's scope, and what it instantiates declares nothing.
- **Arguments, clockvars, labels and bins**: the ports of a function, a task, a property, a sequence, a `let`, a
  checker, a covergroup (and its `sample` function) and a production are 'argument's in the scope that it opens. A
  clocking block's signals are 'clockvar's, and what each stands for is evaluated outside the block. A statement's
  label and an assertion's label are 'label's. A bin's name is in its coverpoint's or its cross's scope, and what the
  bin selects is evaluated outside it; its `with (filter)` opens a scope where `item` is a 'variable'.
- **Binders**: mbse-expressions' binding kinds, which refine its `Let`, each open a scope where their names are
  'variable's: an array method's `with` clause (`arraymethodwithexpression`), its iterator its call's one argument
  where that is a name (`find(x) with (x > 0)`), else `item`; and a `foreach` constraint (`foreachconstraint`), its
  loop variables, but a dimension that it skips. A `foreach` statement's variables are bound as a `foreach`
  constraint's.
- **Patterns**: a pattern's variables (`.v`) are declared in a block of their own, which an `if`'s condition and
  consequence, a `?:`'s condition and consequence, or a `case` item's pattern, guard and body see. A `matches` that
  stands elsewhere binds nothing.

What it does not resolve, as 0.3: a member after `.` (of a structure, an object, an interface port or a hierarchical
path), what an instance's module declares, an interface's type or method (`bus.t`, `bus.probe`, of which `bus` is a
use), a forward `typedef`, which is a use of what it announces, and the names of directives and macros. slang runs the
preprocessor and keeps a branch it skipped as text, as stage 5 decided, so a skipped branch binds nothing.

Decided by the agent where the port left it open, each *(agent)*:

- **An anchor's text** follows C's (`Programs.C.Definitions`): a statement's place is its parents' properties from the
  source text down, each holding a list with its index (`items[12]`, `body[0]`) and each holding one item or statement
  without (`.body`, `.consequence`), as `items[14].items[52].body`; then, for a place within it, `:`, the property, and
  the term's path, each property `.name` and each index `[i]` (`items[14]:ports[0].name`). A term's kind is not a
  step, nor is the branch that any other union holds. The compilation unit is `<unit>`. Anchors are equal, and hash,
  as their text, and an anchor equals its text.
- **What has a statement's place**: items, statements, clauses (a `case` item, a `randcase` item and a production),
  rows (a configuration's rule and a primitive's table entry), directives, comments and `Error`s, a production's
  code, which holds items, and a conditional directive's group (`Group`), which holds the items and statements it
  governs. Where one stands within a part or a term, it is anchored at that place, followed by the statement places
  within: a production's code `items[0].items[1].body.productions[1]:rules[0].items[0]`, its items
  `items[0].items[1].body.productions[1]:rules[0].items[0].items[0]`; a DPI import's prototype
  `items[4].items[0].prototype`; a directive's group `items[0]:directive.group`, its items
  `items[0]:directive.group.items[0]`, and its `` `else ``'s `items[0]:directive.alternative.group.items[0]`, as C's
  `Definitions` anchors a group's statements.
- **A conditional directive's groups bind** in the scope the directive stands in, as C's do; slang keeps a branch it
  skipped as text, so only the branch it selected binds anything.
- **Where a name is bound is where it is written**: the name of a declarator, an assignment, a port, an instance, a
  design unit, a class, a function or a block, a label, an enumerator or a pattern's variable. What declares the name
  is declared too, so that `entity_of` gives what it defines: a declarator, an assignment, a port, an instance, an
  import item, a modport item, an enumerator, a variable pattern, and the item that declares a design unit, a class,
  a function, a block or a label. An iterator that no place writes (`item`) has the place of its binder as its
  declaration.
- **A name is written at its place as text**, as C++'s are: an identifier its spelling, a scoped name as written
  (`logger_pkg::FIELDS`, `$unit::ambient`), a parameterized class's name without its parameters (`transaction`),
  which are visited as uses, and `local::x` as `x`, looked up where it stands, as 0.3 looked it up.
- **One entity per name and kind per scope**, as C's: a second declaration of a name and a kind in a scope is one more
  of that entity's `declarations`, not a new entity, as a generate block named alike in both branches of a generate
  `if`. 0.3 merged only ports and arguments (a non-ANSI port, a method's prototype and its definition), which are the
  declarations that valid SystemVerilog repeats. An entity's `definition` is its first declaration, or a method's or a
  constraint's out-of-block definition.
- **A generate loop's `genvar`** (`for (genvar i = 0; ...)`) declares its 'genvar' in the scope where the loop
  stands; 0.3 read its name as a use.
- **A name that names no entity of the program is not visited**, as C's: a member's name, a named connection's or an
  explicit port's own name, a tagged union's member, an attribute's name, a structure's or a union's members (no
  entities, as 0.3 had them), the modport of an interface port, an interface type's or method's name, a
  configuration's cells, libraries and rule paths, a DPI C name, and what a directive or a macro usage names.
- **Declaring nothing is visiting as uses**: the header of an extern that no unit takes with `.*`, a modport's
  subroutine prototype (`import task t(int n)`), and the instance names of what `bind` instantiates are visited as
  uses, every name in them written there, as 0.3 located them.
- **No name spaces and no macros**: C's `space_of`, `MEANINGS` and `macros` have no SystemVerilog counterpart. Every
  entity is in one name space, as 0.3 had it, and a macro is no entity, as 0.3 had it, since slang expands macros.
- **`Program.lookup`** takes a name qualified with `::`, `.` or both (`logger_pkg::in_range::raw`,
  `sampler.counter`), as `Entity.qualified_name` writes it, and `$unit::` for the compilation unit.
- **Invalid syntax binds what slang recovered within it**, as C's: a `Programs.SystemVerilog.Error` is located in the
  scope it stands in, wherever it stands, and the items and statements recovered within it are defined in that scope;
  its own text binds nothing. An `error` term's recovered terms are visited as read, a name
  in them a use, and a `missing` term binds nothing.
- **Terms are read record by record** (`Objects.properties`, `Terms.kind_of`), as C's: this module reads the family's
  terms and helpers itself.
"""

from __future__ import annotations

import re
from typing import Any

from mbse.Expressions.Framework import Objects, Terms
from mbse.Schemas.Framework import Plain, References
from mbse.Schemas.Framework import Schemas as SchemaKinds

from ..Framework import Definitions
from ..Framework.Definitions import Entity, Scope
from ..Framework.Model import WORKSPACE
from .Statements import KINDS, LANGUAGE

__all__ = ["Anchor", "Program", "define", "define_file", "referents"]

_UNIT = "<unit>"
_HOLDERS = frozenset(f"{LANGUAGE}.{kind}" for kind in (*KINDS, "Error", "ProductionCode", "Group"))
"""The schemas that have a statement's place: items, statements, clauses, rows, directives, comments, invalid syntax,
a production's code, which holds items, and a conditional directive's group, which holds items and statements."""
_UNITS = {"ModuleDeclaration": "module", "InterfaceDeclaration": "interface", "ProgramDeclaration": "program",
          "PackageDeclaration": "package"}
"""The kind of entity a design unit's declaration declares."""
_UNNAMED: dict[str, frozenset[str]] = {tag: frozenset(names) for tag, names in {
    "memberexpression": ("member",), "namedconnection": ("name",), "taggedexpression": ("member",),
    "taggedpattern": ("member",), "patternmember": ("name",), "attributespec": ("name",),
    "interfacetypename": ("name",), "interfacemethodname": ("name",), "virtualinterfacetype": ("modport",),
    "interfaceport": ("modport",), "interfaceportdeclaration": ("modport",), "explicitport": ("name",),
    "explicitansiport": ("name",), "configrule": ("path",), "configcell": ("library", "cell"),
    "dpiimport": ("c_name",), "dpiexport": ("c_name",), "ifdefdirective": ("name", "condition"),
    "elsifdirective": ("name", "condition"), "definedirective": ("name", "parameters"),
    "undefdirective": ("name",), "macrousage": ("name",), "configliblist": ("libraries",),
    "variablepattern": ("name",),
}.items()}
"""The properties, by kind, whose names name no entity of the program: not visited."""
_NAMES = ("identifier", "scopedname", "parameterizedname", "localname")
"""The kinds of name written at their place as text (`_text`)."""
_HEADERS = (*_UNITS, "UdpDeclaration")
"""The kinds that may be `extern`, or take an extern's header with `.*`."""
_RANKS: dict[str, dict[str, int]] = {}
"""Each schema's properties' places in source order, by the schema's name."""


class Anchor:
    """A place in a source text: its item's, statement's, clause's or row's place from the source text, rendered
    (`statement`), the statement's property holding the place (`property`, None for the statement itself) and the
    place's path within that property's value (`term`, property names and container indices). `order` sorts anchors in
    source order. Equal, and hashed, as its text, and equal to its text."""

    __slots__ = ("statement", "property", "term", "order", "_text")

    def __init__(self, statement: str, property: str | None = None, term: tuple[str | int, ...] = (),
                 order: tuple[tuple[int, ...], ...] = ()):
        self.statement, self.property, self.term, self.order = statement, property, term, order
        if property is None:
            self._text = statement or _UNIT
        else:
            self._text = f"{statement}:{property}" + "".join(
                f"[{step}]" if isinstance(step, int) else f".{step}" for step in term)

    def child(self, property: str, index: int | None, rank: int) -> Anchor:
        """The anchor of the statement this one's `property`, the `rank`th of its properties in source order, holds: at
        `index`, where it holds a list, or alone."""
        step = property if index is None else f"{property}[{index}]"
        return Anchor(f"{self.statement}.{step}" if self.statement else step,
                      order=(*self.order, (rank,) if index is None else (rank, index)))

    def at(self, step: str | int, rank: int) -> Anchor:
        """The place `step` within this one, the `rank`th in source order: the statement's property, for a
        statement's anchor; a property or a container's index, for any other."""
        if self.property is None:
            return Anchor(self.statement, step, (), (*self.order, (rank,)))  # type: ignore[arg-type]
        return Anchor(self.statement, self.property, (*self.term, step), (*self.order[:-1], (*self.order[-1], rank)))

    def opened(self) -> Anchor:
        """The anchor of a statement standing at this place within a part or a term: this place's text, as the
        statement's."""
        return Anchor(self._text, order=self.order)

    def __str__(self) -> str:
        return self._text

    def __repr__(self) -> str:
        return f"Anchor({self._text!r})"

    def __eq__(self, other: object) -> bool:
        """Equal to an anchor with its text, or to its text."""
        return str(other) == self._text if isinstance(other, (Anchor, str)) else NotImplemented

    def __hash__(self) -> int:
        return hash(self._text)


class Program(Definitions.Program):
    """What a source text declares: `Framework.Definitions.Program`, keyed by anchors' text, with every place a name is
    written. Its compilation unit's names join with `.`, a package's and a class's with `::`."""

    def __init__(self, path: str, root: Anchor):
        super().__init__(Scope("compilation unit", None, None, root, separator="."))
        self.path = path
        self._names: dict[str, tuple[Anchor, str]] = {}
        self._anchors: dict[str, Anchor] = {}

    def key(self, node: Any) -> Any:
        """An anchor's text, or the text given for one."""
        return str(node)

    def located(self, node: Any, scope: Scope) -> None:
        """Records that the place `node`, an anchor, is in `scope`."""
        self._anchors.setdefault(str(node), node)
        super().located(node, scope)

    def anchor(self, text: Any) -> Anchor | None:
        """The anchor of a place the program located, given its text; None where it located none."""
        return self._anchors.get(str(text))

    def written(self, at: Anchor, name: str) -> None:
        """Records that `name` is written at `at`."""
        self._names[str(at)] = (at, name)

    def name_at(self, at: Any) -> str | None:
        """The name written at `at`; None where none is."""
        found = self._names.get(str(at))
        return None if found is None else found[1]

    def named(self, spelling: str) -> list[Anchor]:
        """Every place a name spelled `spelling` is written, bound or used, in source order."""
        return sorted((at for at, name in self._names.values() if name == spelling), key=lambda at: at.order)

    def lookup(self, name: str, at: Any = None) -> list[Entity]:
        """The entities a name written as text names, qualified with `::`, `.` or both (`logger_pkg::in_range::raw`,
        `sampler.counter`), from where `at` is (by default, the compilation unit); `$unit::` qualifies from the
        compilation unit."""
        scope = (self.scope_of(at) if at is not None else None) or self.root
        parts = re.split(r"::|\.", name)
        if parts[0] == "$unit":
            return scope.qualified(parts[1:], from_global=True)
        return scope.qualified(parts)


# --- Reading ---

def _rank(record: Any, name: str) -> int:
    """Where a property of an item, a statement, a term, a helper or a part comes in source, among its schema's: its
    schema's order, which is SystemVerilog's source order."""
    schema = record.as_schema()
    ranks = _RANKS.get(schema.name)
    if ranks is None:
        ranks = _RANKS[schema.name] = {prop: i for i, prop in enumerate(schema.properties)}
    return ranks[name]


def _branch(value: Any) -> tuple[str, Any]:
    """A term's kind and record, the record any other union holds and its branch's tag, through unions of unions; or a
    record and its kind's name in lower case (`identifier`)."""
    if Terms.is_term(value):
        return Terms.kind_of(value)
    if isinstance(value.as_schema(), SchemaKinds.OfUnion.Data):
        ((_, held),) = Objects.properties(value).items()
        return _branch(held)
    return value.as_schema().name.rsplit(".", 1)[-1].lower(), value


def _statements(value: Any) -> bool:
    """Whether a property's value is an item, a statement, a clause, a row, an error or a production's code, or a list
    of them."""
    if isinstance(value, Objects.Listed):
        value = value.values[0] if value.values else None
    return hasattr(value, "as_schema") and not Terms.is_term(value) and _branch(value)[1].as_schema().name in _HOLDERS


def _many(held: Any) -> tuple[Any, ...]:
    """A container's elements; none where it is absent."""
    return () if held is None else held.values


def _text(value: Any) -> str:
    """The text of a name: an identifier's spelling, a scoped name's parts joined by `::` (`$unit` the compilation
    unit's), a parameterized class's name without its parameters, and `local::x`'s `x`."""
    tag, record = _branch(value)
    props = Objects.properties(record)
    if tag == "scopedname":
        return f"{_text(props['scope'])}::{_text(props['name'])}"
    if tag == "unitname":
        return "$unit"
    if "name" in props:  # a parameterized name, `local::x`
        return _text(props["name"])
    return props.get("spelling", "")  # type: ignore[no-any-return]


def _short(record: Any) -> str:
    """The name of a record's schema, without its path."""
    return record.as_schema().name.rsplit(".", 1)[-1]  # type: ignore[no-any-return]


def _numbers(left: Any, right: Any) -> list[int]:
    """The numbers of an enumeration's member `name[left:right]`, or of `name[left]` 0 to `left - 1`; none where they
    are not decimal numbers."""
    bounds = [b for b in (left, right) if b is not None]
    texts = [Objects.properties(_branch(b)[1]).get("text", "").replace("_", "") for b in bounds]
    if not all(text.isdigit() for text in texts):
        return []
    if right is None:
        return list(range(int(texts[0])))
    first, last = int(texts[0]), int(texts[1])
    step = 1 if last >= first else -1
    return list(range(first, last + step, step))


# --- Defining ---

class _Definer:
    """Declares what a source text binds, visiting each place with its scope."""

    def __init__(self, program: Program):
        self.program = program
        self.imports: list[tuple[Entity, str, str]] = []
        """Each explicit import's entity, its package's name and the name it imports."""
        self.wildcards: list[tuple[Scope, str]] = []
        """Each wildcard import's scope and its package's name."""
        self.classes: list[tuple[Scope, dict[str, Any]]] = []
        """Each class's scope and properties, whose base and interfaces are its bases."""
        self.binds: list[tuple[Scope, str, Any, Anchor]] = []
        """Each `bind`'s scope, its target's name, its record and its place."""
        self.externs: dict[str, tuple[Any, Anchor]] = {}
        """Each `extern` design unit's and primitive's record and place, by its name."""
        self.taken: set[str] = set()
        """The names of the design units and primitives declared with `.*`, which take their externs' headers."""
        self.definitions: dict[int, Anchor] = {}
        """The out-of-block definitions of methods and constraints, by their entity's identity."""

    # Scopes and bindings

    def bind(self, scope: Scope, name: str, at: Anchor, kind: str, node: Anchor | None = None) -> Entity:
        """Binds `name` in `scope` as an entity of `kind`, written at `at` and declared by `node` too, where it is
        given: the one of that name and kind there, or a new one."""
        found = [e for e in scope.names.get(name, []) if e.kind == kind]
        entity = found[0] if found else scope.declare(self.program.add(Entity(kind, name, scope)))
        entity.declarations.append(at)
        self.program.declares(at, entity)
        if node is not None:
            self.program.declares(node, entity)
        self.program.located(at, scope)
        self.program.written(at, name)
        return entity

    def scoped(self, scope: Scope, name: Any, at: Anchor, kind: str, node: Anchor,
               separator: str | None = None) -> Scope:
        """The scope of `kind` that `node` opens within `scope`, owned by the entity of `kind` its `name` binds there,
        written at `at`; unowned where it has no name (None)."""
        if name is None:
            return Scope(kind, None, scope, node, separator=separator)
        entity = self.bind(scope, _text(name), at, kind, node)
        inner = Scope(kind, entity, scope, node, separator=separator)
        if entity.scope is None:
            entity.scope = inner
        return inner

    def use(self, at: Anchor, scope: Scope, name: str) -> None:
        """Records that `name`, written at `at` in `scope`, is used."""
        self.program.located(at, scope)
        self.program.written(at, name)

    def implicit(self, scope: Scope, at: Anchor) -> Scope:
        """A scope within `scope` where `item` is a 'variable' no place writes, declared by the place `at`: an array
        method's iterator, a bin's filter's."""
        inner = Scope("with", None, scope, at)
        item = inner.declare(self.program.add(Entity("variable", "item", inner)))
        item.declarations.append(at)
        return inner

    # Terms, helpers and parts

    def visit(self, value: Any, scope: Scope, at: Anchor) -> None:
        """A value a property holds, evaluated in `scope`: a term, a helper, a part, an item or a statement standing in
        a part's place, a container of them, or a scalar."""
        if isinstance(value, Objects.Listed):
            for i, element in enumerate(value.values):
                self.visit(element, scope, at.at(i, i))
            return
        if not hasattr(value, "as_schema"):
            return  # a scalar: a name a term holds is its own
        tag, record = _branch(value)
        if record.as_schema().name in _HOLDERS:
            self.statement(record, scope, at.opened())
            return
        self.program.located(at, scope)
        handler = self.TERMS.get(tag)
        if handler is None:
            self.fields(tag, record, scope, at)
        else:
            handler(self, record, Objects.properties(record), scope, at)

    def fields(self, tag: str, record: Any, scope: Scope, at: Anchor) -> None:
        """A term's, a helper's or a part's properties, each evaluated in `scope`, but those that name nothing."""
        unnamed = _UNNAMED.get(tag, frozenset())
        for name, value in Objects.properties(record).items():
            if name not in unnamed:
                self.visit(value, scope, at.at(name, _rank(record, name)))

    def prop(self, record: Any, props: dict[str, Any], name: str, scope: Scope, at: Anchor) -> None:
        """A property of a record, evaluated in `scope`, where it is set."""
        if name in props:
            self.visit(props[name], scope, at.at(name, _rank(record, name)))

    def quiet(self, value: Any, scope: Scope, at: Anchor) -> None:
        """A value visited as uses alone, declaring nothing: every place located in `scope`, every name written there a
        use, but those that name nothing. An extern's header no unit takes, and a modport's subroutine prototype."""
        if isinstance(value, Objects.Listed):
            for i, element in enumerate(value.values):
                self.quiet(element, scope, at.at(i, i))
            return
        if not hasattr(value, "as_schema"):
            return
        tag, record = _branch(value)
        if record.as_schema().name in _HOLDERS:
            self.quiet_statement(record, scope, at.opened())
            return
        self.program.located(at, scope)
        if tag in _NAMES:
            self.use(at, scope, _text(record))
            return
        self.quiet_fields(tag, record, scope, at, False)

    def quiet_statement(self, record: Any, scope: Scope, at: Anchor) -> None:
        """An item or a statement visited as uses alone (`quiet`)."""
        self.program.located(at, scope)
        self.quiet_fields(_short(record).lower(), record, scope, at, True)

    def quiet_fields(self, tag: str, record: Any, scope: Scope, at: Anchor, statement: bool) -> None:
        """A record's properties visited as uses alone (`quiet`): a statement's statements at their places."""
        unnamed = _UNNAMED.get(tag, frozenset())
        for name, held in Objects.properties(record).items():
            if name in unnamed:
                continue
            if statement and _statements(held):
                self.held(record, name, held, scope, at, self.quiet_statement)
            else:
                self.quiet(held, scope, at.at(name, _rank(record, name)))

    def name(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A name, written at its place as text: an identifier, a scoped name, a parameterized class's name or
        `local::x`, the parameters of a parameterized class's name within it visited as uses."""
        self.use(at, scope, _text(record))
        self.parameters(record, props, scope, at)

    def parameters(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """The parameters of the parameterized names within a name, each visited as uses."""
        for name in ("scope", "name"):
            if name in props:
                held = _branch(props[name])[1]
                self.parameters(held, Objects.properties(held), scope, at.at(name, _rank(record, name)))
        self.prop(record, props, "parameters", scope, at)

    def port(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """An ANSI port, an interface port or a non-ANSI port's reference: its name a 'port', its parts evaluated."""
        self.declarators(_branch(record)[0], record, props, scope, at, "port")

    def declarators(self, tag: str, record: Any, props: dict[str, Any], scope: Scope, at: Anchor, kind: str) -> None:
        """A declarator, an assignment, a port or an item of a list that declares one name, of `kind`, which it
        declares; its other parts evaluated, but those that name nothing."""
        unnamed = _UNNAMED.get(tag, frozenset())
        for name, value in props.items():
            place = at.at(name, _rank(record, name))
            if name == "name":
                self.bind(scope, _text(value), place, kind, at)
            elif name not in unnamed:
                self.visit(value, scope, place)

    def modport_port(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A modport's port: its name a use of the interface's, but an explicit one's own, whose value is."""
        for name, value in props.items():
            if name != "name" or not props.get("explicit"):
                self.visit(value, scope, at.at(name, _rank(record, name)))

    def modport_subroutine(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A modport's subroutine: its name a use of the interface's; its prototype declares nothing."""
        for name, value in props.items():
            (self.quiet if name == "prototype" else self.visit)(value, scope, at.at(name, _rank(record, name)))

    def struct_member(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A structure's or a union's member: its type and its declarators' parts evaluated; its names declare no
        entity."""
        self.prop(record, props, "attributes", scope, at)
        self.prop(record, props, "type", scope, at)
        declarators = at.at("declarators", _rank(record, "declarators"))
        for i, declarator in enumerate(props["declarators"].values):
            self.program.located(declarators.at(i, i), scope)
            fields = Objects.properties(declarator)
            self.prop(declarator, fields, "dimensions", scope, declarators.at(i, i))
            self.prop(declarator, fields, "value", scope, declarators.at(i, i))

    def enumeration(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """An enumeration: its members declared in `scope`, each numbered name of a range."""
        self.prop(record, props, "base", scope, at)
        members = at.at("members", _rank(record, "members"))
        for i, member in enumerate(_many(props.get("members"))):
            each = members.at(i, i)
            self.program.located(each, scope)
            fields = Objects.properties(member)
            for name in ("left", "right", "value"):
                self.prop(member, fields, name, scope, each)
            spelling, place = _text(fields["name"]), each.at("name", _rank(member, "name"))
            if "left" not in fields:
                self.bind(scope, spelling, place, "enumerator", each)
                continue
            declared = [self.bind(scope, f"{spelling}{number}", place, "enumerator", each)
                        for number in _numbers(fields["left"], fields.get("right"))]
            self.use(place, scope, spelling)  # the name written, which declares the first
            if declared:
                self.program.declares(place, declared[0])
                self.program.declares(each, declared[0])
        self.prop(record, props, "dimensions", scope, at)

    def array_method(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """An array method's `with` clause, a binder: its iterator a 'variable' in a scope of its own, its call's one
        argument where that is a name (bound there, its callee evaluated where the call stands), else `item`."""
        place = at.at("value", _rank(record, "value"))
        tag, call = _branch(props["value"])
        fields = Objects.properties(call)
        arguments = _many(fields.get("arguments")) if tag == "callexpression" else ()
        argument = _branch(arguments[0]) if len(arguments) == 1 else ("", None)
        name = Objects.properties(argument[1]).get("name") if argument[0] == "nameexpression" else None
        if name is None or _branch(name)[0] != "identifier":
            self.visit(props["value"], scope, place)
            inner = self.implicit(scope, at)
        else:
            self.program.located(place, scope)
            self.prop(call, fields, "callee", scope, place)
            listed = place.at("arguments", _rank(call, "arguments"))
            self.program.located(listed, scope)
            self.program.located(listed.at(0, 0), scope)
            inner = Scope("with", None, scope, at)
            self.bind(inner, _text(name), listed.at(0, 0).at("name", _rank(argument[1], "name")), "variable",
                      listed.at(0, 0))
        self.prop(record, props, "body", inner, at)

    def foreach_constraint(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A `foreach` constraint, a binder: its array evaluated where it stands, its variables declared in a block of
        their own, where its body is."""
        self.prop(record, props, "value", scope, at)
        self.prop(record, props, "body", self.loop_variables(record, props, scope, at), at)

    def loop_variables(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> Scope:
        """A block of a loop's variables, each a 'variable', but a dimension it skips."""
        inner = Scope("block", None, scope, at)
        variables = at.at("variables", _rank(record, "variables"))
        self.program.located(variables, inner)
        for i, variable in enumerate(_many(props.get("variables"))):
            self.program.located(variables.at(i, i), inner)
            if _branch(variable)[0] == "identifier":
                self.bind(inner, _text(variable), variables.at(i, i), "variable")
        return inner

    def conditional(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """`c ? a : b`: a pattern's variables in `c` are seen by `c` and `a`."""
        inner = self.patterns(record, props, "condition", scope, at)
        for name, value in props.items():
            self.visit(value, scope if name == "alternative" else inner, at.at(name, _rank(record, name)))

    def bins_filter(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A bin's values or expression, and its `with (filter)`, in a scope of its own where `item` is each value."""
        for name, value in props.items():
            inner = self.implicit(scope, at) if name == "filter" else scope
            self.visit(value, inner, at.at(name, _rank(record, name)))

    def patterns(self, record: Any, props: dict[str, Any], name: str, scope: Scope, at: Anchor) -> Scope:
        """A block where the variables of the patterns within `record`'s property `name` are declared, or `scope`
        where it has none."""
        found = list(_variables(props.get(name), at.at(name, _rank(record, name))))
        if not found:
            return scope
        inner = Scope("block", None, scope, at)
        for place, variable in found:
            self.program.located(place, inner)
            self.bind(inner, _text(Objects.properties(variable)["name"]), place.at("name", _rank(variable, "name")),
                      "variable", place)
        return inner

    def sample(self, record: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A covergroup's `sample` function: its ports 'argument's in the covergroup's scope."""
        self.arguments(record, props, scope, at)

    TERMS: dict[str, Any] = {
        "identifier": name, "scopedname": name, "parameterizedname": name, "localname": name,
        "ansiport": port, "interfaceport": port, "portreference": port, "modportport": modport_port,
        "modportsubroutine": modport_subroutine, "structmember": struct_member, "enumtype": enumeration,
        "arraymethodwithexpression": array_method, "foreachconstraint": foreach_constraint,
        "conditionalexpression": conditional, "binsvalues": bins_filter, "binsexpression": bins_filter,
        "samplefunction": sample,
    }

    # Items, statements, clauses and rows

    def statement(self, node: Any, scope: Scope, at: Anchor) -> None:
        """An item, a statement, a clause, a row, invalid syntax or a production's code, at `at`."""
        self.program.located(at, scope)
        handler = self.STATEMENTS.get(_short(node), _Definer.parts)
        handler(self, node, Objects.properties(node), scope, at)

    def held(self, node: Any, name: str, value: Any, scope: Scope, at: Anchor, each: Any = None) -> None:
        """The statements `node`'s property `name` holds, each at its place, read by `each` (by default,
        `statement`)."""
        each = each or self.statement
        rank = _rank(node, name)
        if isinstance(value, Objects.Listed):
            for i, element in enumerate(value.values):
                each(_branch(element)[1], scope, at.child(name, i, rank))
        else:
            each(_branch(value)[1], scope, at.child(name, None, rank))

    def parts(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor, skip: tuple[str, ...] = ()) -> None:
        """A statement's properties, each in `scope`, but `skip` and those that name nothing: its statements at their
        places, its terms evaluated."""
        unnamed = _UNNAMED.get(_short(node).lower(), frozenset())
        for name, value in props.items():
            if name in skip or name in unnamed:
                continue
            if _statements(value):
                self.held(node, name, value, scope, at)
            else:
                self.visit(value, scope, at.at(name, _rank(node, name)))

    def only(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor, *names: str) -> None:
        """A statement's properties `names` alone, each in `scope`."""
        self.parts(node, props, scope, at, tuple(name for name in props if name not in names))

    def opening(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor, kind: str, inner: tuple[str, ...],
                label: str = "name", separator: str | None = None) -> Scope:
        """A declaration that opens a scope of `kind`, named by its property `label` or not: its `inner` properties in
        that scope, its ports 'argument's there, the rest in `scope`. Gives the scope it opens."""
        opened = self.scoped(scope, props.get(label), at.at(label, _rank(node, label)), kind, at, separator)
        self.parts(node, props, scope, at, (label, "ports", *inner))
        self.arguments(node, props, opened, at)
        self.only(node, props, opened, at, *inner)
        return opened

    def design_unit(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A module, an interface, a program or a package: its name in `scope`, the rest in the scope it opens; with
        `.*`, its extern's parameters, where it has none of its own, and ports."""
        if props.get("extern"):
            self.header(node, props, scope, at)
            return
        kind = _UNITS[_short(node)]
        extern = self.externs.get(_text(props["name"])) if _wildcard(props.get("ports")) else None
        opened = self.scoped(scope, props["name"], at.at("name", _rank(node, "name")), kind, at,
                             "::" if kind == "package" else ".")
        self.only(node, props, opened, at, "imports")
        if extern is None or "parameters" in props:
            self.only(node, props, opened, at, "parameters")
        else:
            self.only(extern[0], Objects.properties(extern[0]), opened, extern[1], "parameters")
        self.only(node, props, opened, at, "ports")
        if extern is not None:
            self.only(extern[0], Objects.properties(extern[0]), opened, extern[1], "ports")
        self.only(node, props, opened, at, "items")

    def header(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """An `extern` design unit or primitive: its name a use of the one it announces; its header visited by that
        one, declared with `.*`, else as uses."""
        if _text(props["name"]) in self.taken:
            self.prop(node, props, "name", scope, at)
        else:
            self.quiet_fields(_short(node).lower(), node, scope, at, True)

    def import_declaration(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """`import p::x`, an 'import' entity whose target is `p::x`; `import p::*`, the package's names visible."""
        items = at.at("items", _rank(node, "items"))
        for i, item in enumerate(props["items"].values):
            each = items.at(i, i)
            self.program.located(each, scope)
            fields = Objects.properties(item)
            package = _text(fields["package"])
            self.prop(item, fields, "package", scope, each)
            if "name" in fields:
                entity = self.bind(scope, _text(fields["name"]), each.at("name", _rank(item, "name")), "import", each)
                self.imports.append((entity, package, _text(fields["name"])))
            else:
                self.wildcards.append((scope, package))

    def export_declaration(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """What a package exports is not followed: its names are not looked up."""

    def declaration(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor, kind: str,
                    listed: str = "assignments") -> None:
        """A declaration's assignments, declarators or items, each declaring its name as an entity of `kind`, its other
        parts evaluated; the declaration's other parts evaluated too."""
        self.parts(node, props, scope, at, (listed,))
        if listed in props:
            places = at.at(listed, _rank(node, listed))
            for i, each in enumerate(props[listed].values):
                self.program.located(places.at(i, i), scope)
                tag, record = _branch(each)
                self.declarators(tag, record, Objects.properties(record), scope, places.at(i, i), kind)

    def parameter(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.declaration(node, props, scope, at, props.get("keyword", "parameter"))

    def type_parameter(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.declaration(node, props, scope, at, "type parameter")

    def net(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.declaration(node, props, scope, at, "net", "declarators")

    def variable(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.declaration(node, props, scope, at, "variable", "declarators")

    def port_declaration(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A port declaration, or an interface's (`bus_if.mp a;`): its declarators 'port's, one entity with a
        non-ANSI header's reference of the name."""
        self.declaration(node, props, scope, at, "port", "declarators")

    def specparam(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.declaration(node, props, scope, at, "specparam")

    def modports(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A modport declaration: each modport's name a 'modport', its ports uses of the interface's names."""
        self.declaration(node, props, scope, at, "modport", "items")

    def arguments(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A function's, a task's, an assertion's, a checker's, a covergroup's or a production's ports, each an
        'argument' in `scope`, its parts evaluated there."""
        self.declaration(node, {"ports": props["ports"]} if "ports" in props else {}, scope, at, "argument", "ports")

    def named(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor, kind: str) -> None:
        """A declaration of one name, of `kind`, which it declares, its other parts evaluated."""
        self.parts(node, props, scope, at, ("name",))
        self.bind(scope, _text(props["name"]), at.at("name", _rank(node, "name")), kind, at)

    def typedef(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.named(node, props, scope, at, "type")

    def constraint_prototype(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.named(node, props, scope, at, "constraint")

    def genvar(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        names = at.at("names", _rank(node, "names"))
        for i, name in enumerate(props["names"].values):
            self.bind(scope, _text(name), names.at(i, i), "genvar")

    def subroutine(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A function or a task: its name in `scope`, its ports and body in the scope it opens; out of its class
        (`c::f`), the prototype's; for an interface's port (`bus.t`), one of its own."""
        kind = "task" if _short(node) == "TaskDeclaration" else "function"
        tag = _branch(props["name"])[0]
        if tag == "identifier":
            inner = self.scoped(scope, props["name"], at.at("name", _rank(node, "name")), kind, at)
        elif tag == "interfacemethodname":
            self.prop(node, props, "name", scope, at)
            inner = Scope(kind, None, scope, at)
        else:
            inner = self.out_of_block(node, props, scope, at, kind)
        self.parts(node, props, scope, at, ("name", "ports", "body"))
        self.arguments(node, props, inner, at)
        self.only(node, props, inner, at, "body")

    def out_of_block(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor, kind: str) -> Scope:
        """The scope of a method or a constraint defined outside its class, `c::f`: the prototype's, which the class
        declares, whose entity it declares and defines; one in the class's scope where the class declares none; one
        in `scope` where its qualifier names no class."""
        name, place = _text(props["name"]), at.at("name", _rank(node, "name"))
        self.use(place, scope, name)
        qualifier, member = name.rsplit("::", 1)
        classes = [e for e in _lookup(scope, qualifier) if e.kind == "class"]
        if not classes:
            return Scope(kind, None, scope, at)
        owner: Scope = classes[0].scope  # type: ignore[assignment]  # a class always has its scope
        members = [e for e in owner.lookup(member) if e.kind == kind]
        if not members:
            return Scope(kind, None, owner, at)
        entity = members[0]
        entity.declarations.append(place)
        self.program.declares(place, entity)
        self.program.declares(at, entity)
        self.definitions[id(entity)] = place
        return entity.scope or Scope(kind, entity, owner, at)

    def class_declaration(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A class: its name in `scope`, its base and interfaces evaluated there, its parameters and items in the
        scope it opens, which finds its base's members."""
        self.classes.append((self.opening(node, props, scope, at, "class", ("parameters", "items"), separator="::"),
                             props))

    def constraint(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A constraint: its name a 'constraint' in `scope`, its items there; out of its class (`c::k`), in the
        class's scope."""
        inner = scope
        if _branch(props["name"])[0] == "identifier":
            self.bind(scope, _text(props["name"]), at.at("name", _rank(node, "name")), "constraint", at)
        else:
            inner = self.out_of_block(node, props, scope, at, "constraint")
        self.parts(node, props, inner, at, ("name",))

    def block(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.opening(node, props, scope, at, "block", ("items",))

    def assertion_declaration(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A property, a sequence or a `let`: its ports, variables and body in the scope it opens."""
        kind = _short(node)[:-len("Declaration")].lower()
        self.opening(node, props, scope, at, kind, ("variables", "spec", "sequence", "value"))

    def checker(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.opening(node, props, scope, at, "checker", ("items",))

    def config(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A configuration: its localparams and its rules' parameters in the scope it opens; its cells and libraries,
        the libraries', not looked up."""
        self.opening(node, props, scope, at, "config", ("localparams", "design", "rules"))

    def clocking(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.opening(node, props, scope, at, "clocking", ("items",))

    def covergroup(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A covergroup: its ports and its `sample` function's 'argument's, and its items, in the scope it opens; its
        clock evaluated outside."""
        self.opening(node, props, scope, at, "covergroup", ("sample", "items"))

    def coverpoint(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.opening(node, props, scope, at, "coverpoint", ("items",), "label")

    def cross(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.opening(node, props, scope, at, "cross", ("body",), "label")

    def bins(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A bin: its name in its coverpoint's or cross's scope; what it selects, outside it."""
        self.bind(scope, _text(props["name"]), at.at("name", _rank(node, "name")), "bins", at)
        self.parts(node, props, scope.parent or scope, at, ("name",))

    def clocking_signals(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A clocking block's signals, each a 'clockvar'; what each stands for, outside the block."""
        self.parts(node, props, scope, at, ("signals",))
        signals = at.at("signals", _rank(node, "signals"))
        for i, signal in enumerate(props["signals"].values):
            each = signals.at(i, i)
            self.program.located(each, scope)
            fields = Objects.properties(signal)
            self.prop(signal, fields, "value", scope.parent or scope, each)
            self.bind(scope, _text(fields["name"]), each.at("name", _rank(signal, "name")), "clockvar", each)

    def labeled(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A labeled statement or assertion: its label a 'label' in `scope`."""
        if "label" in props:
            self.bind(scope, _text(props["label"]), at.at("label", _rank(node, "label")), "label", at)
        self.parts(node, props, scope, at, ("label",))

    def instantiation(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A module's, an interface's, a program's or a checker's instances, or a gate's or a primitive's: each named
        one an 'instance', its parts evaluated."""
        self.declaration(node, props, scope, at, "instance", "instances")

    def bind_directive(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """`bind target ...`: its target found where it stands; its instances and instantiation, once the target is
        known, in the target's scope (`resolve`)."""
        self.prop(node, props, "target", scope, at)
        held = Objects.properties(_branch(props["target"])[1]).get("name")
        self.binds.append((scope, "" if held is None else _text(held), node, at))

    def generate_for(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A generate loop: its parts in `scope`, its name a use of its genvar, or, declared there (`genvar i`), its
        genvar."""
        if props.get("genvar"):
            self.bind(scope, _text(props["name"]), at.at("name", _rank(node, "name")), "genvar")
        self.parts(node, props, scope, at, ("name",) if props.get("genvar") else ())

    def loop(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        self.parts(node, props, Scope("block", None, scope, at), at)

    def foreach(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A `foreach`: its array where it stands, its variables in a block of their own, where its body is."""
        self.prop(node, props, "array", scope, at)
        self.only(node, props, self.loop_variables(node, props, scope, at), at, "body")

    def if_statement(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """`if (x matches .v) body`: a pattern's variables are seen by the condition and the consequence."""
        self.parts(node, props, self.patterns(node, props, "condition", scope, at), at, ("alternative",))
        self.only(node, props, scope, at, "alternative")

    def pattern_case_item(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A `case matches` item: its pattern's variables seen by its guard and its body."""
        self.parts(node, props, self.patterns(node, props, "pattern", scope, at), at)

    def randsequence(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A `randsequence`: a scope of its productions, each a 'production' with a scope of its ports and rules."""
        self.parts(node, props, Scope("block", None, scope, at), at)

    def production(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A production: a 'production' in its `randsequence`'s scope, with a scope of its own, of its ports and
        rules."""
        self.opening(node, props, scope, at, "production", ("rules",))

    def udp(self, node: Any, props: dict[str, Any], scope: Scope, at: Anchor) -> None:
        """A primitive: its ports in the scope it opens, one entity each, which its header and its declarations name;
        with `.*`, its extern's ports, or its declarations' alone."""
        if props.get("extern"):
            self.header(node, props, scope, at)
            return
        opened = self.scoped(scope, props["name"], at.at("name", _rank(node, "name")), "primitive", at, ".")
        header: tuple[Any, Anchor] | None = (node, at)
        if _wildcard(props["ports"]):
            self.prop(node, props, "ports", opened, at)  # `.*`
            header = self.externs.get(_text(props["name"]))
        for record, place, listed in ([(*header, "ports")] if header else []) + [(node, at, "declarations")]:
            for i, port in enumerate(_many(Objects.properties(record).get(listed))):
                self.udp_port(port, opened, place.at(listed, _rank(record, listed)).at(i, i))
        self.parts(node, props, opened, at, ("name", "ports", "declarations"))

    def udp_port(self, port: Any, scope: Scope, at: Anchor) -> None:
        """A primitive's port in its header or its declarations: each name a 'port', but where it has no direction
        (`reg q;`), a use."""
        tag, record = _branch(port)
        self.program.located(at, scope)
        if tag == "identifier":
            self.bind(scope, _text(record), at, "port")
            return
        fields = Objects.properties(record)
        for name, value in fields.items():
            place = at.at(name, _rank(record, name))
            if name != "names":
                self.visit(value, scope, place)
                continue
            for i, each in enumerate(value.values):
                if "direction" in fields:
                    self.bind(scope, _text(each), place.at(i, i), "port", at)
                else:
                    self.use(place.at(i, i), scope, _text(each))

    STATEMENTS: dict[str, Any] = {
        "ModuleDeclaration": design_unit, "InterfaceDeclaration": design_unit, "ProgramDeclaration": design_unit,
        "PackageDeclaration": design_unit, "ImportDeclaration": import_declaration,
        "ExportDeclaration": export_declaration, "ParameterDeclaration": parameter,
        "TypeParameterDeclaration": type_parameter, "NetDeclaration": net, "VariableDeclaration": variable,
        "PortDeclaration": port_declaration, "InterfacePortDeclaration": port_declaration,
        "SpecparamDeclaration": specparam, "TypedefDeclaration": typedef, "NetTypeDeclaration": typedef,
        "ConstraintPrototype": constraint_prototype, "GenvarDeclaration": genvar, "ModportDeclaration": modports,
        "FunctionDeclaration": subroutine, "TaskDeclaration": subroutine, "ClassDeclaration": class_declaration,
        "ConstraintDeclaration": constraint, "SeqBlock": block, "ParBlock": block, "GenerateBlock": block,
        "PropertyDeclaration": assertion_declaration, "SequenceDeclaration": assertion_declaration,
        "LetDeclaration": assertion_declaration, "CheckerDeclaration": checker, "ConfigDeclaration": config,
        "ClockingDeclaration": clocking, "CovergroupDeclaration": covergroup, "Coverpoint": coverpoint,
        "CoverCross": cross, "CoverageBins": bins, "BinsSelection": bins, "ClockingSignals": clocking_signals,
        "LabeledStatement": labeled, "AssertionItem": labeled, "ModuleInstantiation": instantiation,
        "GateInstantiation": instantiation, "BindDirective": bind_directive, "GenerateFor": generate_for,
        "ForStatement": loop, "ForeachStatement": foreach, "IfStatement": if_statement,
        "PatternCaseItem": pattern_case_item, "RandSequenceStatement": randsequence, "Production": production,
        "UdpDeclaration": udp,
    }

    # Resolution, once every name is declared

    def resolve(self) -> None:
        """Imports' targets and wildcards, classes' bases, and what `bind` binds, in its target's scope."""
        packages = {e.name: e.scope for e in self.program.root.entities() if e.kind == "package"}
        for entity, package, name in self.imports:
            found = packages[package].lookup(name) if package in packages else []  # type: ignore[union-attr]
            entity.target = found[0] if found else None
        for scope, package in self.wildcards:
            if package in packages and packages[package] not in scope.using:
                scope.using.append(packages[package])  # type: ignore[arg-type]
        for inner, props in self.classes:
            bases = _many(props.get("interfaces")) if props.get("interface") else (props["base"],) if "base" in props \
                else ()
            for base in bases:
                name = _text(Objects.properties(_branch(base)[1])["name"])
                found = [e for e in _lookup(inner.parent, name) if e.kind == "class"]  # type: ignore[arg-type]
                if found:
                    inner.bases.append(found[0].scope)  # type: ignore[arg-type]
        for scope, name, node, at in self.binds:
            targets = [e for e in _lookup(scope, name) if e.scope is not None]
            target: Scope = targets[0].scope if targets else scope  # type: ignore[assignment]
            props = Objects.properties(node)
            self.prop(node, props, "instances", target, at)
            place = at.child("instantiation", None, _rank(node, "instantiation"))
            self.program.located(place, target)
            record = props["instantiation"]
            self.parts(record, Objects.properties(record), target, place)  # what it instantiates declares nothing

    def define(self, unit: Any) -> Program:
        program = self.program
        program.located(program.root.node, program.root)
        props = Objects.properties(unit)
        items = {"items": props["items"]} if "items" in props else {}
        for i, item in enumerate(_many(props.get("items"))):  # the externs, and the units that take theirs
            record = _branch(item)[1]
            fields = Objects.properties(record)
            if _short(record) in _HEADERS and fields.get("extern"):
                place = program.root.node.child("items", i, _rank(unit, "items"))
                self.externs[_text(fields["name"])] = (record, place)
            elif _short(record) in _HEADERS and _wildcard(fields.get("ports")):
                self.taken.add(_text(fields["name"]))
        self.parts(unit, items, program.root, program.root.node)
        self.resolve()
        for entity in program.entities():
            entity.declarations.sort(key=lambda anchor: anchor.order)
            entity.definition = self.definitions.get(id(entity), entity.declarations[0])
        return program


def _wildcard(ports: Any) -> bool:
    """Whether a design unit's or a primitive's ports are `.*`."""
    return any(_branch(port)[0] == "wildcardport" for port in _many(ports))


def _variables(value: Any, at: Anchor) -> Any:
    """Each variable pattern within a term, with its place: none within a statement it holds."""
    if isinstance(value, Objects.Listed):
        for i, element in enumerate(value.values):
            yield from _variables(element, at.at(i, i))
        return
    if not hasattr(value, "as_schema"):
        return
    tag, record = _branch(value)
    if tag == "variablepattern":
        yield at, record
        return
    for name, held in Objects.properties(record).items():
        yield from _variables(held, at.at(name, _rank(record, name)))


def define(store: Any, path: str) -> Program:
    """The entities the source text at `path` declares, in their scopes (`define_file`), read within a transaction of
    its own, so called with none open on `store`; LookupError where the workspace holds no file at `path`."""
    with store.transaction():
        return define_file(store, store.singleton(WORKSPACE).files({"path": path}))  # LookupError, where it holds none


def define_file(store: Any, unit: Any) -> Program:
    """The entities a source text declares, in their scopes: its visitor, a `Programs.SystemVerilog.SourceText` of
    `store`, read within the caller's transaction. What it gives back holds no visitor, so it outlives the
    transaction."""
    reference = References.of(store, unit)
    plain = Plain.ToPlain(store)(reference.as_schema(), reference)["path"]
    path = plain["next"]["entry"]["properties"]["path"]  # its key in the workspace's files
    return _Definer(Program(path, Anchor(""))).define(unit)


def _lookup(scope: Scope, name: str) -> list[Entity]:
    """The entities a name written as text finds from `scope`: unqualified lookup of an identifier; `p::c::x` as `x`
    in `c` in the package or class `p` resolves to, each qualifier a package or a class; `$unit::x` as `x` in the
    compilation unit."""
    parts = name.split("::")
    if parts[0] == "$unit":
        parts[0:1] = []
        scope = scope.root()
        found = scope.lookup(parts[0])
    else:
        found = scope.resolve(parts[0])
    for part in parts[1:]:
        holders = [e for e in found if e.kind in ("package", "class")]
        if not holders:
            return []
        found = holders[0].scope.lookup(part)  # type: ignore[union-attr]
    return found


def referents(program: Program, at: Any) -> list[Entity]:
    """The entities the name written at `at` (an `Anchor`, or its text) refers to, looked up from where it is: the one
    it binds or declares, or the ones its name resolves to, an import followed to what it imports. A place where no name
    is written finds nothing."""
    name = program.name_at(at)
    if name is None:
        return []
    entity = program.entity_of(at)
    if entity is not None:
        return [entity]
    out: list[Entity] = []
    for found in _lookup(program.scope_of(at), name):  # type: ignore[arg-type]  # where a name is written, located
        found = found.resolved() if found.kind == "import" else found
        if found not in out:
            out.append(found)
    return out
