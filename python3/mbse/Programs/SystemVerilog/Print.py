"""Print: a SystemVerilog source text, as the store holds it, printed as SystemVerilog source in one fixed layout.

A source text is a `Programs.SystemVerilog.SourceText` that `Programs.Framework.TheWorkspace` owns by its path; it holds
its tree as one value, its `items`, each item and statement holding the items and statements of its blocks and its parts
as its properties, printed in their order (`Statements`). The printer reads the tree and writes nothing:

- `print_module(store, path)`: the text of the source text at `path`, read within a transaction of its own, so called
  with none open on `store`; LookupError where the workspace holds no file at `path`.
- `print_file(unit)`: the text of a source text, given its visitor, within the transaction that made it.
- `print_statement(statement)`: the lines of one item, statement, clause or row, its blocks' among them, joined by
  newlines without a final one, given its record (`Terms.kind_of`'s, of the union that holds it), within the
  transaction that read it.

The layout is the 0.3 printer's (`Verilog/_Printer.py`, mbse-basis [CAP-086: programs printed](mbse:mbse-basis/docs/capabilities/CAP-086.md)):
four spaces a level, `begin` on the line that opens it and `end else`, one item or statement a line, a design unit's
parameters and ports one a line (a non-ANSI header's names on one), directives at the start of their line, and a blank
line around items that span several lines; a constraint declaration's constraints laid out as statements are, one a
line. A statement's terms are written by mbse-expressions' SystemVerilog family's printer
(`SystemVerilog.Expressions.Text.printer()`), with IEEE 1800's precedence; its helpers (a dimension, an event control,
a property's spec) by the `Text` module of the dialect that defines them.

Decided by the agent where the port left it open, each *(agent)*:

- **A transaction the caller's or its own**, as C's: `print_file` and `print_statement` read the visitors they are
  given, within the caller's transaction; `print_module`, given the store and a path, reads within one of its own.
- **Every kind prints** (`KINDS`), and the language's `Error`. A kind not listed is refused, TypeError.
- **Invalid syntax prints as written**: an `Error`'s text, its first line at its level and the others as the source
  wrote them, and nothing for the items recovered within it, which its text holds already; an `Error` with no text,
  nothing, as C's `Print` prints one, and what holds it on a line of its own (an attribute's, a label's) that line
  alone.
- **`#1step`**, a `DelayControl` whose `step` is set, prints `#1step`.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from mbse.Expressions.Framework import Objects, Terms
from mbse.Expressions.SystemVerilog.Assertions import Text as AssertionsText
from mbse.Expressions.SystemVerilog.Constraints import Text as ConstraintsText
from mbse.Expressions.SystemVerilog.Expressions import Text
from mbse.Expressions.SystemVerilog.Expressions.Text import IMPLY
from mbse.Expressions.SystemVerilog.Patterns import Text as PatternsText
from mbse.Expressions.SystemVerilog.Preprocessor import Text as PreprocessorText
from mbse.Expressions.SystemVerilog.Types import Text as TypesText
from mbse.Schemas.Framework import Schemas

from ..Framework.Model import WORKSPACE
from .Statements import LANGUAGE

__all__ = ["print_module", "print_file", "print_statement", "Printer", "KINDS"]

_INDENT = "    "
_PREFIX = LANGUAGE + "."
_SIMPLE_DELAYS = ("literal", "constant", "nameexpression", "parenthesizedexpression", "macrousage")
_SIMPLE_CYCLES = ("literal", "constant", "nameexpression", "parenthesizedexpression", "macrousage")
_NON_ANSI = ("PortReference", "PortConcatenation", "ExplicitPort", "EmptyPort", "WildcardPort")
_BLOCKS = ("SeqBlock", "ParBlock")
_CONDITIONALS = ("ifdefdirective", "elsifdirective", "elsedirective")
"""The terms whose group this printer writes: a conditional directive's branches."""
_TEXTS = (Text, TypesText, PatternsText, AssertionsText, ConstraintsText, PreprocessorText)
"""The family's `Text` modules, in the order its printer merges their tables (`Text.printer`)."""
_MULTILINE = ("ModuleDeclaration", "InterfaceDeclaration", "ProgramDeclaration", "PackageDeclaration",
              "CheckerDeclaration", "UdpDeclaration", "SpecifyBlock", "ConfigDeclaration", "ClassDeclaration",
              "ConstraintDeclaration", "PropertyDeclaration", "SequenceDeclaration", "ClockingDeclaration",
              "CovergroupDeclaration", "AlwaysConstruct", "InitialConstruct", "FinalConstruct", "GenerateRegion",
              "GenerateFor", "GenerateIf", "GenerateCase", "GenerateBlock")


# --- Reading ---


def _is_union(value: Any) -> bool:
    return isinstance(value.as_schema(), Schemas.OfUnion.Data)


def _mine(record: Any) -> bool:
    """Whether a record is of this language's kinds or parts, not a term or a helper of the family."""
    return record.as_schema().name.startswith(_PREFIX)


def _get(record: Any, name: str) -> Any:
    """What a record's property holds, as `Objects.held` reads it; None where it holds nothing."""
    found: list[Any] = []
    getattr(record, name).as_value(lambda a: found.append(Objects.held(a)) or a)
    return found[0] if found else None


class _R:
    """A record of this language's, read: each property as what it holds, this language's records again `_R`s, a term
    or a helper of the family its visitor (a union's value, or a value object's record), a container a list, a scalar
    itself, and None where it holds nothing."""

    __slots__ = ("record", "kind")

    def __init__(self, record: Any):
        self.record = record
        self.kind = record.as_schema().name.rsplit(".", 1)[-1]

    def __getattr__(self, name: str) -> Any:
        held = _get(self.record, name)
        return None if held is None else _wrap(held)


def _wrap(held: Any) -> Any:
    """What a property holds, read: a container a list, a scalar itself, a record of this language's an `_R`; a branch of
    one of this language's unions that holds a term or a helper of the family (a connection's `expression`, a timing's
    `eventcontrol`) that term's or helper's visitor; any other term or helper its visitor."""
    if isinstance(held, Objects.Listed):
        return [_wrap(v) for v in held.values]
    if not hasattr(held, "as_schema"):
        return held  # a scalar
    if _is_union(held) and _mine(held):
        _tag, held = Terms.kind_of(held)
    return _R(held) if not _is_union(held) and _mine(held) else held


def _prototype(node: _R) -> bool:
    """Whether a function or task is a prototype, without a body: `extern` or `pure`."""
    return bool(node.extern or node.pure)


def _multiline(node: _R) -> bool:
    kind = node.kind
    if kind == "AttributedItem":
        return _multiline(node.item)
    if kind == "Directive":  # a conditional, as among a constraint block's items
        return Terms.kind_of(node.directive)[0] == "ifdefdirective"
    if kind in ("FunctionDeclaration", "TaskDeclaration"):
        return not _prototype(node)
    if kind == "Coverpoint":
        return bool(node.items)
    if kind == "CoverCross":
        return bool(node.body)
    return kind in _MULTILINE


class _Terms(Text.Printer):
    """The family's printer (`Text.printer`), but for a conditional directive's group, which it writes as the lines of
    its items and statements, by `printer`, at the level of the directive being printed, as C's `Print` writes C's
    groups. It keeps the record of each conditional it reads, since `Text.Printer` reads a term as its `Terms.Node`,
    which keeps none."""

    def __init__(self, printer: Printer):
        super().__init__(*({tag: each for module in _TEXTS for tag, each in getattr(module, table).items()}
                           for table in ("TEXTS", "PRECEDENCE", "INLINE")))
        self.printer = printer
        self.records: dict[int, tuple[Any, Any]] = {}  # each conditional read, and its record

    def node(self, value: Any) -> Any:
        """A term's `Node` (`Text.Printer.node`), a conditional's record kept."""
        node = super().node(value)
        if node.kind in _CONDITIONALS:
            self.records[id(node)] = (node, Terms.kind_of(value)[1])
        return node

    def group(self, node: Any) -> str:
        """A conditional directive's group, the items and statements it governs, at the directive's level."""
        held = _get(self.records[id(node)][1], "group")
        if held is None:
            return ""
        return "\n".join(self.printer.items(_R(Terms.kind_of(held)[1]).items or [], self.printer.level))


class Printer:
    """Writes items, statements, clauses and rows as their lines, and their terms and helpers as mbse-expressions'
    family printer writes them, a conditional directive's group as its items' and statements' lines."""

    def __init__(self) -> None:
        self.p = _Terms(self)
        self.level = 0  # the level of the directive being printed, where its group's lines stand

    # Terms and helpers of the family

    def t(self, value: Any) -> str:
        """A term."""
        return self.p.text(value)

    def operand(self, value: Any, level: int) -> str:
        return self.p.operand(value, level)

    def term_kind(self, value: Any) -> str:
        return self.p.node(value).kind

    @staticmethod
    def sp(identifier: Any) -> str:
        """An identifier's spelling."""
        return identifier.spelling.get()

    def name(self, value: Any) -> str:
        """A name, of the union `Expressions.SystemVerilog.Expressions.Name`."""
        tag, record = Terms.kind_of(value)
        return self.p.name(Terms.node(tag, record))

    def attributes(self, instances: list[Any]) -> str:
        return self.p.attribute_text([Terms.node("attributeinstance", i) for i in instances])

    def dimension(self, value: Any) -> str:
        tag, record = Terms.kind_of(value)
        return TypesText.dimension(self.p, Terms.node(tag, record))

    def dimensions(self, values: list[Any] | None) -> str:
        return "".join(self.dimension(d) for d in values or [])

    def declarators(self, declarators: list[Any]) -> str:
        """`name dimensions = value, ...`: the family's `VariableDeclarator`s."""
        out = []
        for d in declarators:
            value, dimensions = _get(d, "value"), _get(d, "dimensions")
            out.append(self.sp(d.name) + self.dimensions(list(dimensions.values) if dimensions is not None else [])
                       + (f" = {self.t(value)}" if value is not None else ""))
        return ", ".join(out)

    def clock(self, record: Any) -> str:
        return AssertionsText.clock(self.p, Terms.node("eventcontrol", record))

    def spec(self, record: Any) -> str:
        return self.p.texts["propertyspec"](self.p, Terms.node("propertyspec", record))

    def named_type(self, record: Any) -> str:
        return self.p.texts["namedtype"](self.p, Terms.node("namedtype", record))

    def type_or_text(self, value: Any) -> str:
        if self.term_kind(value) == "emptyargument":
            return ""
        return self.t(value)

    # Lists of items and statements

    def items(self, items: list[Any], level: int, after: list[str] | None = None) -> list[str]:
        """The lines of a list of items. A trailing comment ends the line before it: for the first item, the last line
        of `after`, the header the items follow."""
        lines: list[str] = []
        previous_multiline = False
        for i, item in enumerate(items):
            host = lines if lines else after
            if item.kind == "Comment" and item.trailing and host:
                host[-1] += "  " + self.comment(item)
                continue
            starts = _multiline(item) and not self.led(items, i) or item.kind == "Comment" and self.leads(items, i)
            if lines and (previous_multiline or starts):
                lines.append("")
            lines.extend(self.item(item, level))
            previous_multiline = _multiline(item)
        return lines

    @staticmethod
    def leads(items: list[Any], i: int) -> bool:
        """Whether the comment `items[i]` starts the comments directly before a multi-line item."""
        j = i
        while j < len(items) and items[j].kind == "Comment":
            j += 1
        return j < len(items) and _multiline(items[j]) and (
            i == 0 or items[i - 1].kind != "Comment" or bool(items[i - 1].trailing))

    @staticmethod
    def led(items: list[Any], i: int) -> bool:
        return i > 0 and items[i - 1].kind == "Comment" and not items[i - 1].trailing

    @staticmethod
    def comment(node: Any) -> str:
        return f"/*{node.text}*/" if node.block else f"//{node.text}"

    def item(self, node: _R, level: int) -> list[str]:
        """An item's, a statement's, a clause's or a row's lines."""
        kind = node.kind
        if kind == "Comment":
            return [_INDENT * level + line if i == 0 else line for i, line in enumerate(self.comment(node).split("\n"))]
        method = self.ITEMS.get(kind) or self.STATEMENTS.get(kind)
        if method is None:
            raise TypeError(f"no printer for the kind {node.record.as_schema().name!r}")
        return method(self, node, level)

    def error(self, node: _R, level: int) -> list[str]:
        """Invalid syntax, `Programs.SystemVerilog.Error`: its text as written, its first line at `level` and the others
        as the source wrote them; nothing where it has none, as C's `Print` prints one."""
        return self.error_text(node.text, level) if node.text else []

    @staticmethod
    def prefixed(head: str, lines: list[str]) -> list[str]:
        """`head` starting the first of `lines`, and the others after it; `head` alone where `lines` are none (an
        `Error` with no text)."""
        return [f"{head} {lines[0].strip()}" if lines else head, *lines[1:]]

    def attributed(self, node: _R, level: int) -> list[str]:
        """An item or a statement with its attributes, which start its first line."""
        inner = node.item if node.kind == "AttributedItem" else node.statement
        return self.prefixed(f"{_INDENT * level}{self.attributes(node.attributes)}", self.item(inner, level))

    def directive(self, node: _R, level: int) -> list[str]:
        """A directive, at the start of its line; a conditional's group between its lines, at `level`."""
        outer, self.level = self.level, level
        lines = self.t(node.directive).split("\n")
        self.level = outer
        return lines

    # Design units

    def design_unit(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        keyword = {"ModuleDeclaration": node.keyword or "module" if node.kind == "ModuleDeclaration" else None,
                   "InterfaceDeclaration": "interface", "ProgramDeclaration": "program",
                   "PackageDeclaration": "package"}[node.kind]
        end = {"module": "endmodule", "macromodule": "endmodule", "interface": "endinterface", "program": "endprogram",
               "package": "endpackage"}[keyword]
        extern = node.kind != "PackageDeclaration" and bool(node.extern)
        lifetime = f" {node.lifetime}" if node.lifetime else ""
        named = f" {self.sp(node.name)}" if node.name is not None else ""
        head = f"{pad}{'extern ' if extern else ''}{keyword}{lifetime}{named}"
        lines: list[str] = []
        imports = (node.imports or []) if node.kind != "PackageDeclaration" else []
        if imports:
            lines.append(head)
            lines.extend(f"{pad}{_INDENT}{self.import_text(i)};" for i in imports)
            head = pad
        parameters = (node.parameters or []) if node.kind != "PackageDeclaration" else []
        ports = (node.ports or []) if node.kind != "PackageDeclaration" else []
        if parameters:
            lines.append(head + ("#(" if head == pad else " #("))
            lines.extend(f"{pad}{_INDENT}{self.parameter_text(p)}{',' if i < len(parameters) - 1 else ''}"
                         for i, p in enumerate(parameters))
            head = pad + ")"
        label = f" : {self.sp(node.name)}" if node.labeled and node.name is not None else ""
        if ports and all(p.kind in _NON_ANSI for p in ports):  # a non-ANSI header's ports, on one line
            names = ", ".join(self.port(p) for p in ports)
            lines.append((head + " (" if head.strip() else head + "(") + names + ");")
            if extern:  # a header alone
                return lines
            lines.extend(self.items(node.items or [], level + 1, after=lines))
            lines.append(f"{pad}{end}{label}")
            return lines
        if ports:
            lines.append(head + " (" if head.strip() else head + "(")
            lines.extend(f"{pad}{_INDENT}{self.port(p)}{',' if i < len(ports) - 1 else ''}" for i, p in enumerate(ports))
            head = pad + ")"
        lines.append(head + ";")
        if extern:
            return lines
        lines.extend(self.items(node.items or [], level + 1, after=lines))
        lines.append(f"{pad}{end}{label}")
        return lines

    def port(self, node: _R) -> str:
        kind = node.kind
        if kind == "PortReference":
            if node.left is None:
                return self.sp(node.name)
            operator = "" if node.operator is None else node.operator if node.operator == ":" else f" {node.operator} "
            right = self.t(node.right) if node.right is not None else ""
            return f"{self.sp(node.name)}[{self.t(node.left)}{operator}{right}]"
        if kind == "PortConcatenation":
            return "{" + ", ".join(self.port(r) for r in node.references or []) + "}"
        if kind == "EmptyPort":
            return ""
        if kind == "WildcardPort":
            return ".*"
        if kind == "ExplicitPort":
            value = "" if node.value is None else self.port(node.value)
            return f".{self.sp(node.name)}({value})"
        if kind == "ExplicitAnsiPort":
            value = "" if node.value is None else self.t(node.value)
            direction = f"{node.direction} " if node.direction else ""
            return f"{direction}.{self.sp(node.name)}({value})"
        if kind == "AttributedPort":
            return f"{self.attributes(node.attributes)} {self.port(node.port)}"
        if kind == "Error":
            return node.text or ""
        dimensions = self.dimensions(node.dimensions)
        if kind == "InterfacePort":
            interface = self.sp(node.interface) if node.interface is not None else "interface"
            modport = f".{self.sp(node.modport)}" if node.modport is not None else ""
            return f"{interface}{modport} {self.sp(node.name)}{dimensions}"
        parts = [node.direction, node.net_type, "var" if node.var else None,
                 self.t(node.type) if node.type is not None else None]
        head = " ".join(p for p in parts if p)
        value = f" = {self.t(node.value)}" if node.value is not None else ""
        return (head + " " if head else "") + self.sp(node.name) + dimensions + value

    def interface_port_declaration(self, node: _R, level: int) -> list[str]:
        port = f"{self.sp(node.interface)}.{self.sp(node.modport)}"
        return [f"{_INDENT * level}{port} {self.declarators(node.declarators or [])};"]

    def port_declaration(self, node: _R, level: int) -> list[str]:
        parts = [node.direction, node.net_type, "var" if node.var else None,
                 self.t(node.type) if node.type is not None else None]
        return [_INDENT * level + " ".join(p for p in parts if p) + " " + self.declarators(node.declarators or [])
                + ";"]

    # Parameters

    def parameter_text(self, node: _R) -> str:
        if node.kind == "Error":
            return node.text or ""
        if node.kind == "TypeParameterDeclaration":
            assignments = ", ".join(self.sp(a.name) + (f" = {self.t(a.type)}" if a.type is not None else "")
                                    for a in node.assignments or [])
            return " ".join(p for p in (node.keyword, "type", node.restriction, assignments) if p)
        assignments = ", ".join(self.sp(a.name) + self.dimensions(a.dimensions)
                                + (f" = {self.t(a.value)}" if a.value is not None else "")
                                for a in node.assignments or [])
        return " ".join(p for p in (node.keyword, self.t(node.type) if node.type is not None else None, assignments)
                        if p)

    def parameter(self, node: _R, level: int) -> list[str]:
        return [_INDENT * level + self.parameter_text(node) + ";"]

    # Declarations

    def strength(self, node: _R) -> str:
        if node.kind == "ChargeStrength":
            return f"({node.size})"
        if node.kind == "PullStrength":
            return f"({node.strength})"
        return f"({node.first}, {node.second})"

    def declaration_head(self, node: _R) -> str:
        if node.kind == "NetDeclaration":
            parts = [node.net_type, self.strength(node.strength) if node.strength is not None else None,
                     node.expansion, self.t(node.type) if node.type is not None else None,
                     self.timing_text(node.delay) if node.delay is not None else None]
        else:
            parts = [self.variable_prefix(node), self.t(node.type) if node.type is not None else None]
        return " ".join(p for p in parts if p)

    @staticmethod
    def variable_prefix(node: _R) -> str:
        """What a variable declaration says before its type: `local rand const var static`."""
        return " ".join(p for p in (node.visibility, node.random, "const" if node.const else None,
                                    "var" if node.var else None, node.lifetime) if p)

    def struct_lines(self, value: Any, level: int) -> list[str] | None:
        """A structure or union of several members over several lines, one member a line; None for any other type."""
        node = self.p.node(value)
        if node.kind != "structtype" or len(node.helpers.get("members") or ()) < 2:
            return None
        text = self.p.text(value)  # `struct packed { a; b; } [1:0]`, as the family writes it on one line
        head, rest = text.split(" { ", 1)
        body, tail = rest.rsplit(" }", 1)
        members = [m + ";" for m in body.split("; ") if m]
        members[-1] = members[-1].rstrip(";")
        pad = _INDENT * level
        return [f"{head} {{", *(f"{pad}{_INDENT}{m}" if m.endswith(";") else f"{pad}{_INDENT}{m};" for m in members),
                f"{pad}}}{tail}"]

    def declaration(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        if node.type is not None:
            lines = self.struct_lines(node.type, level)
            if lines is not None:
                if node.kind == "VariableDeclaration":
                    prefix = self.variable_prefix(node)
                else:
                    prefix = " ".join(p for p in (node.net_type, self.strength(node.strength)
                                                  if node.strength is not None else None, node.expansion) if p)
                lines[0] = pad + (prefix + " " if prefix else "") + lines[0]
                lines[-1] += " " + self.declarators(node.declarators or []) + ";"
                return lines
        return [pad + self.declaration_head(node) + " " + self.declarators(node.declarators or []) + ";"]

    def typedef(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        visibility = f"{node.visibility} " if node.visibility else ""
        dimensions = self.dimensions(node.dimensions)
        lines = self.struct_lines(node.type, level)
        if lines is not None:
            lines[0] = f"{pad}{visibility}typedef {lines[0]}"
            lines[-1] += f" {self.sp(node.name)}{dimensions};"
            return lines
        return [f"{pad}{visibility}typedef {self.t(node.type)} {self.sp(node.name)}{dimensions};"]

    def genvar(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}genvar {', '.join(self.sp(n) for n in node.names or [])};"]

    def import_items(self, items: list[_R]) -> str:
        """`package::name, package::*`."""
        return ", ".join(f"{self.sp(i.package)}::{self.sp(i.name) if i.name is not None else '*'}" for i in items)

    def import_text(self, node: _R) -> str:
        return "import " + self.import_items(node.items or [])

    def export_declaration(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}export {'*::*' if node.all else self.import_items(node.items or [])};"]

    def import_declaration(self, node: _R, level: int) -> list[str]:
        return [_INDENT * level + self.import_text(node) + ";"]

    def modport(self, node: _R, level: int) -> list[str]:
        items = ", ".join(f"{self.sp(i.name)} ({', '.join(self.modport_port(p) for p in i.ports or [])})"
                          for i in node.items or [])
        return [f"{_INDENT * level}modport {items};"]

    def modport_port(self, node: _R) -> str:
        if node.attributes:  # each port's own group: `(* a *) input d, (* a *) input e`
            return f"{self.attributes(node.attributes)} {self.modport_port_text(node)}"
        return self.modport_port_text(node)

    def modport_port_text(self, node: _R) -> str:
        if node.kind == "ModportClocking":
            return f"clocking {self.sp(node.name)}"
        if node.kind == "ModportSubroutine":
            return f"{node.keyword} " + (self.sp(node.name) if node.name is not None
                                         else self.subroutine_head(node.prototype))
        if node.explicit:
            return f"{node.direction} .{self.sp(node.name)}({self.t(node.value) if node.value is not None else ''})"
        return f"{node.direction} {self.sp(node.name)}"

    def continuous_assign(self, node: _R, level: int) -> list[str]:
        strength = f" {self.strength(node.strength)}" if node.strength is not None else ""
        delay = f" {self.timing_text(node.delay)}" if node.delay is not None else ""
        return [f"{_INDENT * level}assign{strength}{delay} {', '.join(self.t(a) for a in node.assignments or [])};"]

    def net_type_declaration(self, node: _R, level: int) -> list[str]:
        function = f" with {self.name(node.function)}" if node.function is not None else ""
        return [f"{_INDENT * level}nettype {self.t(node.type)} {self.sp(node.name)}{function};"]

    def dpi_import(self, node: _R, level: int) -> list[str]:
        c_name = f"{self.sp(node.c_name)} = " if node.c_name is not None else ""
        words = ["import", f'"{node.spec}"', node.property, c_name + self.subroutine_head(node.prototype)]
        return [_INDENT * level + " ".join(w for w in words if w) + ";"]

    def dpi_export(self, node: _R, level: int) -> list[str]:
        c_name = f"{self.sp(node.c_name)} = " if node.c_name is not None else ""
        return [f'{_INDENT * level}export "{node.spec}" {c_name}{node.keyword} {self.sp(node.name)};']

    def bind(self, node: _R, level: int) -> list[str]:
        instances = f": {', '.join(self.t(i) for i in node.instances)}" if node.instances else ""
        return [f"{_INDENT * level}bind {self.t(node.target)}{instances} "
                + self.instantiation(node.instantiation, 0)[0]]

    def elaboration_task(self, node: _R, level: int) -> list[str]:
        arguments = f"({', '.join(self.type_or_text(a) for a in node.arguments)})" if node.arguments else ""
        return [f"{_INDENT * level}{node.name}{arguments};"]

    def empty_item(self, node: _R, level: int) -> list[str]:
        return [_INDENT * level + ";"]

    def net_alias(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}alias {' = '.join(self.t(n) for n in node.nets or [])};"]

    def defparam(self, node: _R, level: int) -> list[str]:
        assignments = ", ".join(f"{self.t(a.target)} = {self.t(a.value)}" for a in node.assignments or [])
        return [f"{_INDENT * level}defparam {assignments};"]

    def time_units(self, node: _R, level: int) -> list[str]:
        precision = f" / {self.t(node.precision)}" if node.precision is not None else ""
        return [f"{_INDENT * level}{node.keyword} {self.t(node.time)}{precision};"]

    def procedural(self, node: _R, level: int) -> list[str]:
        keyword = node.keyword if node.kind == "AlwaysConstruct" else (
            "initial" if node.kind == "InitialConstruct" else "final")
        return self.headed(_INDENT * level + keyword, node.body, level)

    def subroutine_head(self, node: _R) -> str:
        """A function's or a task's header, without its `;`."""
        task = node.kind == "TaskDeclaration"
        parts = ["extern" if node.extern else None, "forkjoin" if task and node.forkjoin else None,
                 "pure" if node.pure else None, "virtual" if node.virtual else None,
                 node.visibility, "static" if node.static else None, "task" if task else "function",
                 self.specifier_text(node), node.lifetime]
        if not task and node.type is not None:
            parts.append(self.t(node.type))
        head = " ".join(p for p in parts if p) + " " + self.name(node.name)
        if node.ports:
            head += "(" + ", ".join(self.tf_port(p) for p in node.ports) + ")"
        return head

    def subroutine(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        lines = [pad + self.subroutine_head(node) + ";"]
        if _prototype(node):
            return lines
        lines.extend(self.items(node.body or [], level + 1, after=lines))
        end = "endtask" if node.kind == "TaskDeclaration" else "endfunction"
        lines.append(pad + end + (f" : {self.name(node.name)}" if node.labeled else ""))
        return lines

    def class_declaration(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        keyword = "virtual class" if node.virtual else "interface class" if node.interface else "class"
        head = f"{pad}{keyword} {':final ' if node.final else ''}{self.sp(node.name)}"
        lines: list[str] = []
        parameters = node.parameters or []
        if parameters:
            lines.append(head + " #(")
            lines.extend(f"{pad}{_INDENT}{self.parameter_text(p)}{',' if i < len(parameters) - 1 else ''}"
                         for i, p in enumerate(parameters))
            head = pad + ")"
        if node.base is not None:
            arguments = f"({', '.join(self.type_or_text(a) for a in node.arguments)})" if node.arguments else \
                "(default)" if node.defaulted else ""
            head += f" extends {self.named_type(node.base)}{arguments}"
        if node.interfaces:
            head += f" {'extends' if node.interface else 'implements'} " + ", ".join(self.named_type(i)
                                                                                     for i in node.interfaces)
        lines.append(head + ";")
        lines.extend(self.items(node.items or [], level + 1, after=lines))
        lines.append(f"{pad}endclass" + (f" : {self.sp(node.name)}" if node.labeled else ""))
        return lines

    # Constraints

    def constraint_declaration(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        words = ["static" if node.static else None, "constraint", self.specifier_text(node), self.name(node.name)]
        lines = [pad + " ".join(w for w in words if w) + " {"]
        body = self.constraint_items(node.items or [], level + 1, after=lines)
        return [*lines, *body, f"{pad}}}"]

    def constraint_prototype(self, node: _R, level: int) -> list[str]:
        words = [node.qualifier, "static" if node.static else None, "constraint", self.specifier_text(node),
                 self.sp(node.name)]
        return [_INDENT * level + " ".join(w for w in words if w) + ";"]

    @staticmethod
    def specifier_text(node: _R) -> str:
        """A method's or a constraint's `:initial` or `:extends`, and `:final`."""
        return " ".join(f":{w}" for w in (node.specifier, "final" if node.final else None) if w)

    def constraint_items(self, items: list[Any], level: int, after: list[str]) -> list[str]:
        """The lines of a constraint block's items, `Constraints` terms: a trailing comment ends the line before it."""
        lines: list[str] = []
        previous_multiline = False
        for item in items:
            node = self.p.node(item)
            host = lines if lines else after
            if node.kind == "comment" and node.attributes.get("trailing") and host:
                host[-1] += "  " + self.t(item)
                continue
            multiline = node.kind == "ifdefdirective"  # a blank line around a conditional, as around an item that spans lines
            if lines and (previous_multiline or multiline):
                lines.append("")
            lines.extend(self.constraint(item, level))
            previous_multiline = multiline
        return lines

    def constraint(self, value: Any, level: int) -> list[str]:
        """A constraint's lines: a block opens on its header's line, any other body goes on the next."""
        pad = _INDENT * level
        node = self.p.node(value)
        kind = node.kind
        if kind == "constraintblock":
            lines = [f"{pad}{{"]
            body = self.constraint_items(list(node.many), level + 1, after=lines)
            return [*lines, *body, f"{pad}}}"]
        if kind == "implicationconstraint":
            return self.constraint_headed(f"{pad}{self.operand(node.subterms['condition'], IMPLY + 1)} ->",
                                          node.subterms["body"], level)
        if kind == "conditionalconstraint":
            lines = self.constraint_headed(f"{pad}if ({self.t(node.subterms['condition'])})",
                                           node.subterms["consequence"], level)
            alternative = node.subterms["alternative"]
            if alternative is None:
                return lines
            if self.p.node(alternative).kind == "conditionalconstraint":  # else if
                tail = self.constraint(alternative, level)
                tail[0] = "else " + tail[0].strip()
            else:
                tail = self.constraint_headed("else", alternative, level)
            if self.p.node(node.subterms["consequence"]).kind == "constraintblock":
                lines[-1] += " " + tail[0]
                return lines + tail[1:]
            return lines + [pad + tail[0], *tail[1:]]
        if kind == "foreachconstraint":
            head = self.t(value).split(")", 1)[0] + ")"  # `foreach (array[variables])`, as the family writes it
            return self.constraint_headed(pad + head, node.subterms["body"], level)
        if kind in _CONDITIONALS:  # each branch's constraints laid out as the declaration's, at its level
            lines: list[str] = []
            branch = node
            while branch is not None:
                if branch.kind == "ifdefdirective":
                    lines.append(f"`{'ifndef' if branch.attributes.get('negated') else 'ifdef'} "
                                 f"{self.macro_condition(branch)}")
                elif branch.kind == "elsifdirective":
                    lines.append(f"`elsif {self.macro_condition(branch)}")
                else:
                    lines.append("`else")
                lines += self.constraint_items(list(branch.many), level, after=lines)
                alternative = branch.subterms.get("alternative")
                branch = None if alternative is None else self.p.node(alternative)
            return [*lines, "`endif"]
        if kind in ("comment", "includedirective", "definedirective", "undefdirective",
                    "timescaledirective", "defaultnettypedirective", "otherdirective", "disabledtext"):
            text = self.t(value).split("\n")
            return [pad + text[0] if kind == "comment" else text[0], *text[1:]]
        if kind == "error":
            return self.error_text(self.t(value), level)
        return [pad + self.t(value) + ("" if self.t(value).endswith((";", "}")) else ";")]

    def macro_condition(self, node: Any) -> str:
        """A conditional directive's or its `` `elsif ``'s macro's name, or its condition."""
        return self.p.spelling(node.helpers["name"]) if "name" in node.helpers else self.t(node.subterms["condition"])

    def constraint_headed(self, head: str, body: Any, level: int) -> list[str]:
        if self.p.node(body).kind == "constraintblock":
            block = self.constraint(body, level)
            return [head + " " + block[0].strip(), *block[1:]]
        return [head, *self.constraint(body, level + 1)]

    @staticmethod
    def error_text(text: str, level: int) -> list[str]:
        """Invalid syntax's text, as written, its first line at `level`."""
        return [_INDENT * level + line if i == 0 else line for i, line in enumerate(text.split("\n"))]

    def forward_typedef(self, node: _R, level: int) -> list[str]:
        keyword = f"{node.keyword} " if node.keyword else ""
        return [f"{_INDENT * level}typedef {keyword}{self.sp(node.name)};"]

    def tf_port(self, node: _R) -> str:
        parts = ["const" if node.const else None, node.direction, "static" if node.static else None,
                 "var" if node.var else None, self.t(node.type) if node.type is not None else None,
                 self.sp(node.name) + self.dimensions(node.dimensions)]
        text = " ".join(p for p in (self.attributes(node.attributes) if node.attributes else None, *parts) if p)
        return text + (f" = {self.t(node.value)}" if node.value is not None else "")

    # Generate constructs

    def generate_region(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        lines = [f"{pad}generate"]
        body = self.items(node.items or [], level + 1, after=lines)
        return [*lines, *body, f"{pad}endgenerate"]

    def generate_for(self, node: _R, level: int) -> list[str]:
        genvar = "genvar " if node.genvar else ""
        head = (f"{_INDENT * level}for ({genvar}{self.sp(node.name)} = {self.t(node.start)}; "
                f"{self.t(node.condition)}; {self.t(node.step)})")
        return self.generate_headed(head, node.body, level)

    def generate_if(self, node: _R, level: int) -> list[str]:
        lines = self.generate_headed(f"{_INDENT * level}if ({self.t(node.condition)})", node.consequence, level)
        alternative = node.alternative
        if alternative is None:
            return lines
        if alternative.kind == "GenerateIf":  # else if
            tail = self.generate_if(alternative, level)
            tail[0] = "else " + tail[0].strip()
        else:
            tail = self.generate_headed("else", alternative, level)
        if node.consequence.kind == "GenerateBlock":
            lines[-1] += " " + tail[0]
            return lines + tail[1:]
        return lines + [_INDENT * level + tail[0], *tail[1:]]

    def generate_case(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        lines = [f"{pad}case ({self.t(node.expression)})"]
        for item in node.items or []:
            if item.kind == "Error":
                lines.extend(self.error(item, level + 1))
                continue
            label = ", ".join(self.t(e) for e in item.expressions) if item.expressions else "default"
            lines.extend(self.generate_headed(f"{pad}{_INDENT}{label}:", item.body, level + 1))
        lines.append(f"{pad}endcase")
        return lines

    def generate_headed(self, head: str, body: _R, level: int) -> list[str]:
        """`head body`: a block opens on the header's line, any other item goes on the next."""
        if body.kind == "GenerateBlock":
            block = self.generate_block(body, level)
            return [head + " " + block[0].strip(), *block[1:]]
        return [head, *self.item(body, level + 1)]

    def generate_block(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        name = f" : {self.sp(node.name)}" if node.name is not None else ""
        end = f" : {self.sp(node.name)}" if node.labeled and node.name is not None else ""
        lines = [f"{pad}begin{name}"]
        body = self.items(node.items or [], level + 1, after=lines)
        return [*lines, *body, f"{pad}end{end}"]

    # Instantiation, gates, primitives, configurations and specify blocks

    def gate_instantiation(self, node: _R, level: int) -> list[str]:
        head = " ".join(p for p in (node.keyword or self.sp(node.primitive),
                                    self.strength(node.strength) if node.strength is not None else None,
                                    self.timing_text(node.delay) if node.delay is not None else None) if p)
        instances = ", ".join(" ".join(p for p in (
            (self.sp(i.name) + self.dimensions(i.dimensions)) if i.name is not None else None,
            "(" + ", ".join(self.t(x) for x in i.terminals or []) + ")") if p) for i in node.instances or [])
        return [f"{_INDENT * level}{head} {instances};"]

    def udp_declaration(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        ports = ", ".join(self.udp_header_port(p) for p in node.ports or [])
        if node.extern:
            return [f"{pad}extern primitive {self.sp(node.name)} ({ports});"]
        lines = [f"{pad}primitive {self.sp(node.name)} ({ports});"]
        lines.extend(f"{pad}{_INDENT}{self.udp_port(d)};" for d in node.declarations or [])
        if node.initial is not None:
            lines.append(f"{pad}{_INDENT}initial {self.sp(node.initial.name)} = {self.t(node.initial.value)};")
        lines.append(f"{pad}{_INDENT}table")
        lines.extend(self.items(node.entries or [], level + 2, after=lines))
        lines.append(f"{pad}{_INDENT}endtable")
        lines.append(f"{pad}endprimitive" + (f" : {self.sp(node.name)}" if node.labeled else ""))
        return lines

    def udp_header_port(self, node: Any) -> str:
        if isinstance(node, _R):
            return ".*" if node.kind == "WildcardPort" else node.text or "" if node.kind == "Error" else \
                self.udp_port(node)
        return self.sp(node)  # an identifier

    def udp_port(self, node: _R) -> str:
        head = " ".join(p for p in (self.attributes(node.attributes) if node.attributes else None, node.direction,
                                    "reg" if node.reg else None) if p)
        value = f" = {self.t(node.value)}" if node.value is not None else ""
        return f"{head} {', '.join(self.sp(n) for n in node.names or [])}{value}"

    def udp_entry(self, node: _R, level: int) -> list[str]:
        current = f" : {node.current}" if node.current is not None else ""
        return [f"{_INDENT * level}{node.inputs}{current} : {node.output};"]

    def config_declaration(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        lines = [f"{pad}config {self.sp(node.name)};"]
        lines.extend(f"{pad}{_INDENT}{self.parameter_text(p)};" for p in node.localparams or [])
        lines.append(f"{pad}{_INDENT}design {' '.join(self.config_cell(c) for c in node.design or [])};")
        lines.extend(self.items(node.rules or [], level + 1, after=lines))
        lines.append(f"{pad}endconfig" + (f" : {self.sp(node.name)}" if node.labeled else ""))
        return lines

    def config_cell(self, node: _R) -> str:
        return (f"{self.sp(node.library)}." if node.library is not None else "") + self.sp(node.cell)

    def config_rule(self, node: _R, level: int) -> list[str]:
        if node.keyword == "instance":
            head = f"instance {'.'.join(self.sp(p) for p in node.path or [])}"
        elif node.keyword == "cell":
            head = f"cell {self.config_cell(node.cell)}"
        else:
            head = "default"
        clause = node.clause
        if clause.kind == "ConfigLiblist":
            text = " ".join(["liblist", *(self.sp(lib) for lib in clause.libraries or [])])
        else:
            cell = f" {self.config_cell(clause.cell)}" if clause.cell is not None else ""
            parameters = f" {self.parameter_values(clause.parameters).strip()}" if clause.parameters else ""
            text = f"use{cell}{parameters}{':config' if clause.config else ''}"
        return [f"{_INDENT * level}{head} {text};"]

    def specify_block(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        lines = [f"{pad}specify"]
        body = self.items(node.items or [], level + 1, after=lines)
        return [*lines, *body, f"{pad}endspecify"]

    def specparam(self, node: _R, level: int) -> list[str]:
        kind = f" {self.t(node.type)}" if node.type is not None else ""
        assignments = ", ".join(f"{self.sp(a.name)} = " + (f"({self.t(a.value)}, {self.t(a.limit)})"
                                                            if a.limit is not None else self.t(a.value))
                                for a in node.assignments or [])
        return [f"{_INDENT * level}specparam{kind} {assignments};"]

    def path(self, node: _R, level: int) -> list[str]:
        head = f"if ({self.t(node.condition)}) " if node.condition is not None else "ifnone " if node.ifnone else ""
        inputs = (f"{node.edge} " if node.edge else "") + ", ".join(self.t(i) for i in node.inputs or [])
        outputs = ", ".join(self.t(o) for o in node.outputs or [])
        if node.data is not None:
            outputs = f"({outputs} {node.data_polarity} {self.t(node.data)})"
        delays = node.delays or []
        written = ", ".join(self.t(d) for d in delays)
        written = f"({written})" if len(delays) > 1 else written
        return [f"{_INDENT * level}{head}({inputs} {node.polarity or ''}{node.operator} {outputs}) = {written};"]

    def timing_check(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}{node.name}({', '.join(self.timing_argument(a) for a in node.arguments or [])});"]

    def timing_argument(self, node: Any) -> str:
        if not isinstance(node, _R):
            return self.type_or_text(node)  # an expression, or an empty argument
        descriptors = f" [{node.descriptors}]" if node.descriptors is not None else ""
        edge = f"{node.edge}{descriptors} " if node.edge else ""
        condition = f" &&& {self.t(node.condition)}" if node.condition is not None else ""
        return f"{edge}{self.t(node.terminal)}{condition}"

    def pulse_style(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}{node.keyword} {', '.join(self.t(o) for o in node.outputs or [])};"]

    def instantiation(self, node: _R, level: int) -> list[str]:
        parameters = self.parameter_values(node.parameters or [])
        instances = ", ".join(
            self.sp(i.name) + self.dimensions(i.dimensions)
            + " (" + ", ".join(self.connection(c) for c in i.connections or []) + ")" for i in node.instances or [])
        return [f"{_INDENT * level}{self.name(node.module)}{parameters} {instances};"]

    def parameter_values(self, parameters: list[Any]) -> str:
        """` #(values)`, or nothing without values."""
        return " #(" + ", ".join(self.connection(p) for p in parameters) + ")" if parameters else ""

    def connection(self, node: Any) -> str:
        if isinstance(node, _R):
            if node.kind == "AttributedConnection":
                return f"{self.attributes(node.attributes)} {self.connection(node.connection)}"
            if node.kind == "WildcardConnection":
                return ".*"
            return node.text or ""  # an Error
        return self.type_or_text(node)

    # Statements

    def headed(self, head: str, body: _R, level: int) -> list[str]:
        """`head body`: a block opens on the header's line, a null statement ends it, and any other statement goes on
        the next line, one level in."""
        if body.kind in (*_BLOCKS, "TimedStatement"):
            lines = self.item(body, level)
            return [head + " " + lines[0].strip(), *lines[1:]]
        if body.kind == "NullStatement":
            return [head + ";"]
        return [head, *self.item(body, level + 1)]

    def simple(self, node: _R, level: int) -> list[str]:
        return [_INDENT * level + self.simple_text(node)]

    def simple_text(self, node: _R) -> str:
        kind = node.kind
        if kind == "AssignmentStatement":
            timing = f"{self.timing_text(node.timing)} " if node.timing is not None else ""
            return f"{self.t(node.target)} {node.operator} {timing}{self.t(node.value)};"
        if kind == "ExpressionStatement":
            return self.t(node.expression) + ";"
        if kind == "NullStatement":
            return ";"
        if kind == "BreakStatement":
            return "break;"
        if kind == "ContinueStatement":
            return "continue;"
        if kind == "ReturnStatement":
            return "return" + (f" {self.t(node.value)}" if node.value is not None else "") + ";"
        if kind == "EventTrigger":
            timing = f"{self.timing_text(node.timing)} " if node.timing is not None else ""
            return f"{'->>' if node.nonblocking else '->'} {timing}{self.t(node.event)};"
        if kind == "ForceStatement":
            return f"{node.keyword} {self.t(node.target)} = {self.t(node.value)};"
        if kind == "ReleaseStatement":
            return f"{node.keyword} {self.t(node.target)};"
        if kind == "WaitForkStatement":
            return "wait fork;"
        if kind == "CheckerStatement":
            return self.instantiation(node.instantiation, 0)[0]
        return f"disable {self.t(node.target) if node.target is not None else 'fork'};"  # a DisableStatement

    def block(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        seq = node.kind == "SeqBlock"
        name = f" : {self.sp(node.name)}" if node.name is not None else ""
        end = f" : {self.sp(node.name)}" if node.labeled and node.name is not None else ""
        lines = [f"{pad}{'begin' if seq else 'fork'}{name}"]
        body = self.items(node.items or [], level + 1, after=lines)
        return [*lines, *body, f"{pad}{'end' if seq else node.join}{end}"]

    def if_statement(self, node: _R, level: int, head: str | None = None) -> list[str]:
        pad = _INDENT * level
        qualifier = f"{node.qualifier} " if node.qualifier else ""
        start = (head if head is not None else pad) + f"{qualifier}if ({self.t(node.condition)})"
        lines = self.headed(start, node.consequence, level)
        alternative = node.alternative
        if alternative is None:
            return lines
        block = node.consequence.kind in _BLOCKS
        if alternative.kind == "IfStatement" and alternative.qualifier is None:
            if block:
                tail = self.if_statement(alternative, level, head="else ")
                lines[-1] += " " + tail[0]
                return lines + tail[1:]
            return lines + self.if_statement(alternative, level, head=pad + "else ")
        if block:
            tail = self.headed("else", alternative, level)
            lines[-1] += " " + tail[0]
            return lines + tail[1:]
        return lines + self.headed(pad + "else", alternative, level)

    def case(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        qualifier = f"{node.qualifier} " if node.qualifier else ""
        kind = " inside" if node.inside else " matches" if node.matches else ""
        lines = [f"{pad}{qualifier}{node.keyword} ({self.t(node.expression)}){kind}"]
        for item in node.items or []:
            if item.kind == "Error":
                lines.extend(self.error(item, level + 1))
                continue
            if item.kind == "PatternCaseItem":
                guard = f" &&& {self.t(item.guard)}" if item.guard is not None else ""
                lines.extend(self.case_item(f"{pad}{_INDENT}{self.t(item.pattern)}{guard}:", item.body, level))
                continue
            label = ", ".join(self.t(e) for e in item.expressions) if item.expressions else "default"
            lines.extend(self.case_item(f"{pad}{_INDENT}{label}:", item.body, level))
        lines.append(f"{pad}endcase")
        return lines

    def case_item(self, head: str, body: _R, level: int) -> list[str]:
        """`label: body`: a null statement, a block or a one-line statement on the label's line, else on the next."""
        if body.kind == "NullStatement":
            return [f"{head} ;"]
        if body.kind in _BLOCKS:
            return self.headed(head, body, level + 1)
        inner = self.item(body, 0)
        if body.kind in self.STATEMENTS and len(inner) == 1:
            return [f"{head} {inner[0]}"]
        return self.headed(head, body, level + 1)

    def randcase(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        lines = [f"{pad}randcase"]
        for item in node.items or []:
            lines.extend(self.case_item(f"{pad}{_INDENT}{self.t(item.weight)}:", item.body, level))
        lines.append(f"{pad}endcase")
        return lines

    def randsequence(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        lines = [f"{pad}randsequence ({self.sp(node.first) if node.first is not None else ''})"]
        for production in node.productions or []:
            lines.extend(self.production(production, level + 1))
        lines.append(f"{pad}endsequence")
        return lines

    def production(self, node: _R, level: int) -> list[str]:
        """`type name(ports) : rules;` on a line, but for code that spans lines."""
        head = " ".join(p for p in (self.t(node.type) if node.type is not None else None, self.sp(node.name)) if p)
        if node.ports:
            head += "(" + ", ".join(self.tf_port(p) for p in node.ports) + ")"
        rules = " | ".join(self.production_rule(r, level) for r in node.rules or [])
        return (_INDENT * level + f"{head} : {rules};").split("\n")

    def production_rule(self, node: _R, level: int) -> str:
        parts = []
        if node.rand_join:
            parts.append("rand join" + (f" ({self.t(node.bias)})" if node.bias is not None else ""))
        parts.extend(self.production_item(i, level) for i in node.items or [])
        if node.weight is not None:
            parts.append(f":= {self.t(node.weight)}")
        if node.code is not None:
            parts.append(self.production_item(node.code, level))
        return " ".join(parts)

    def production_item(self, node: _R, level: int) -> str:
        """A production item's text; code that spans lines continues on lines of its own, at `level`."""
        kind = node.kind
        if kind == "ProductionCall":
            arguments = f"({', '.join(self.type_or_text(a) for a in node.arguments)})" if node.arguments else ""
            return self.sp(node.name) + arguments
        if kind == "ProductionCode":
            items = node.items or []
            body = self.items(items, level + 1)
            commented = any(i.kind in ("Comment", "Directive") for i in items)
            if not commented and len(body) == len(items):  # a statement on a line each, and no comment to end one
                return "{ " + " ".join(line.strip() for line in body) + " }" if body else "{ }"
            return "\n".join(["{", *body, _INDENT * level + "}"])
        if kind == "ProductionIf":
            alternative = "" if node.alternative is None else f" else {self.production_item(node.alternative, level)}"
            return f"if ({self.t(node.condition)}) {self.production_item(node.consequence, level)}{alternative}"
        if kind == "ProductionRepeat":
            return f"repeat ({self.t(node.count)}) {self.production_item(node.item, level)}"
        if kind == "Error":
            return node.text or ""
        items = " ".join(f"{', '.join(self.t(v) for v in i.values) if i.values else 'default'}: "
                         f"{self.production_item(i.item, level)};" for i in node.items or [])  # a ProductionCase
        return f"case ({self.t(node.expression)}) {items} endcase"

    def loop(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        kind = node.kind
        if kind == "ForStatement":
            initializers = ", ".join(self.for_initializer(i) for i in node.initializers or [])
            condition = self.t(node.condition) if node.condition is not None else ""
            steps = ", ".join(self.t(s) for s in node.steps or [])
            return self.headed(f"{pad}for ({initializers}; {condition}; {steps})", node.body, level)
        if kind == "WhileStatement":
            return self.headed(f"{pad}while ({self.t(node.condition)})", node.body, level)
        if kind == "RepeatStatement":
            return self.headed(f"{pad}repeat ({self.t(node.count)})", node.body, level)
        if kind == "ForeverStatement":
            return self.headed(f"{pad}forever", node.body, level)
        if kind == "ForeachStatement":
            return self.headed(f"{pad}foreach ({self.t(node.array)}[{self.loop_variables(node.variables)}])",
                               node.body, level)
        lines = self.headed(f"{pad}do", node.body, level)  # a DoWhileStatement
        tail = f"while ({self.t(node.condition)});"
        if node.body.kind in _BLOCKS:
            lines[-1] += " " + tail
        else:
            lines.append(pad + tail)
        return lines

    def loop_variables(self, variables: list[Any] | None) -> str:
        """`foreach`'s variables, of which a skipped one is empty."""
        out = []
        for value in variables or []:
            tag, record = Terms.kind_of(value)
            out.append("" if tag != "identifier" else self.sp(record))
        return ", ".join(out)

    def for_initializer(self, node: Any) -> str:
        if isinstance(node, _R):
            if node.kind == "Error":
                return node.text or ""
            head = self.declaration_head(node)
            return (head + " " if head else "") + self.declarators(node.declarators or [])
        return self.t(node)

    def timed(self, node: _R, level: int) -> list[str]:
        head = _INDENT * level + self.timing_text(node.timing)
        if node.body is None:
            return [head + ";"]
        if node.body.kind in _BLOCKS:
            return self.headed(head, node.body, level)
        inner = self.item(node.body, 0)
        if len(inner) == 1:
            return [f"{head} {inner[0]}"]
        return self.headed(head, node.body, level)

    def wait(self, node: _R, level: int) -> list[str]:
        head = f"{_INDENT * level}wait ({self.t(node.condition)})"
        if node.body is None:
            return [head + ";"]
        inner = self.item(node.body, 0)
        if len(inner) == 1 and node.body.kind not in _BLOCKS:
            return [f"{head} {inner[0]}"]
        return self.headed(head, node.body, level)

    def assertion(self, node: _R, level: int) -> list[str]:
        deferral = f" {node.deferral}" if node.deferral else ""
        return self.actions(f"{_INDENT * level}{node.keyword}{deferral} ({self.t(node.expression)})", node, level)

    def concurrent(self, node: _R, level: int) -> list[str]:
        kind = "sequence" if node.sequence else "property"
        return self.actions(f"{_INDENT * level}{node.keyword} {kind} ({self.spec(node.spec)})", node, level)

    def wait_order(self, node: _R, level: int) -> list[str]:
        events = ", ".join(self.t(e) for e in node.events or [])
        return self.actions(f"{_INDENT * level}wait_order ({events})", node, level)

    def expect(self, node: _R, level: int) -> list[str]:
        return self.actions(f"{_INDENT * level}expect ({self.spec(node.spec)})", node, level)

    def labeled(self, node: _R, level: int) -> list[str]:
        return self.prefixed(f"{_INDENT * level}{self.sp(node.label)}:", self.item(node.statement, level))

    def actions(self, head: str, node: _R, level: int) -> list[str]:
        """An assertion's head, then what passes and after `else` what fails."""
        passing, failing = node.pass_action, node.fail_action
        if passing is None and failing is None:
            return [head + ";"]
        if passing is not None:
            inner = self.item(passing, 0)
            lines = [f"{head} {inner[0]}"] if len(inner) == 1 else self.headed(head, passing, level)
        else:
            lines = [head]
        if failing is not None:
            inner = self.item(failing, 0)
            if len(inner) == 1:
                lines[-1] += f" else {inner[0]}"
            else:
                tail = self.headed("else", failing, level)
                lines[-1] += " " + tail[0]
                lines.extend(tail[1:])
        return lines

    # Assertions

    def assertion_item(self, node: _R, level: int) -> list[str]:
        lines = self.item(node.assertion, level)
        if node.label is not None:
            return self.prefixed(f"{_INDENT * level}{self.sp(node.label)}:", lines)
        return lines

    def assertion_ports(self, ports: list[_R] | None) -> str:
        """`(ports)`, or nothing without ports."""
        if not ports:
            return ""
        texts = [" ".join(p for p in ("local" if q.local else None, q.direction,
                                      self.t(q.type) if q.type is not None else None,
                                      self.sp(q.name) + self.dimensions(q.dimensions)) if p)
                 + (f" = {self.t(q.value)}" if q.value is not None else "") for q in ports]
        return "(" + ", ".join(texts) + ")"

    def assertion_declaration(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        keyword = "property" if node.kind == "PropertyDeclaration" else "sequence"
        lines = [f"{pad}{keyword} {self.sp(node.name)}{self.assertion_ports(node.ports)};"]
        lines.extend(self.declaration(v, level + 1)[0] for v in node.variables or [])
        body = self.spec(node.spec) if node.kind == "PropertyDeclaration" else self.t(node.sequence)
        lines.append(f"{pad}{_INDENT}{body};")
        lines.append(f"{pad}end{keyword}" + (f" : {self.sp(node.name)}" if node.labeled else ""))
        return lines

    def checker_declaration(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        lines = [f"{pad}checker {self.sp(node.name)}{self.assertion_ports(node.ports)};"]
        body = self.items(node.items or [], level + 1, after=lines)
        return [*lines, *body, f"{pad}endchecker" + (f" : {self.sp(node.name)}" if node.labeled else "")]

    def let_declaration(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}let {self.sp(node.name)}{self.assertion_ports(node.ports)} = {self.t(node.value)};"]

    # Coverage

    def covergroup(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        ports = f"({', '.join(self.tf_port(p) for p in node.ports)})" if node.ports else ""
        event = ""
        if node.clock is not None:
            event = f" {self.timing_text(node.clock)}"
        elif node.sample is not None:
            event = f" with function sample({', '.join(self.tf_port(p) for p in node.sample.ports or [])})"
        extends = "extends " if node.extends else ""
        lines = [f"{pad}covergroup {extends}{self.sp(node.name)}{ports}{event};"]
        body = self.items(node.items or [], level + 1, after=lines)
        return [*lines, *body, f"{pad}endgroup" + (f" : {self.sp(node.name)}" if node.labeled else "")]

    def coverage_option(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}{self.t(node.target)} = {self.t(node.value)};"]

    def condition(self, value: Any) -> str:
        return f" iff ({self.t(value)})" if value is not None else ""

    def braced(self, head: str, items: list[Any] | None, level: int) -> list[str]:
        """`head { items }`, or `head;` without items."""
        if not items:
            return [head + ";"]
        lines = [head + " {"]
        body = self.items(items, level + 1, after=lines)
        return [*lines, *body, _INDENT * level + "}"]

    def coverpoint(self, node: _R, level: int) -> list[str]:
        label = ""
        if node.label is not None:
            kind = f"{self.t(node.type)} " if node.type is not None else ""
            label = f"{kind}{self.sp(node.label)}: "
        head = f"{_INDENT * level}{label}coverpoint {self.t(node.expression)}{self.condition(node.condition)}"
        return self.braced(head, node.items, level)

    def coverage_bins(self, node: _R, level: int) -> list[str]:
        size = f"[{self.t(node.size) if node.size is not None else ''}]" if node.array else ""
        wildcard = "wildcard " if node.wildcard else ""
        return [f"{_INDENT * level}{wildcard}{node.keyword} {self.sp(node.name)}{size} = "
                f"{self.bins_initializer(node.initializer)}{self.condition(node.condition)};"]

    def filtered(self, value: Any) -> str:
        return f" with ({self.t(value)})" if value is not None else ""

    def bins_initializer(self, node: _R) -> str:
        if node.kind == "BinsValues":
            return f"{{{', '.join(self.t(v) for v in node.values or [])}}}{self.filtered(node.filter)}"
        if node.kind == "BinsDefault":
            return "default sequence" if node.sequence else "default"
        if node.kind == "BinsExpression":
            return self.t(node.expression) + self.filtered(node.filter)
        if node.kind == "Error":
            return node.text or ""
        return ", ".join("(" + " => ".join(self.transition_step(s) for s in t.steps or []) + ")"  # BinsTransitions
                         for t in node.sequences or [])

    def transition_step(self, node: _R) -> str:
        values = ", ".join(self.t(v) for v in node.values or [])
        if node.operator is None:
            return values
        count = node.count
        written = AssertionsText.cycles(self.p, count)
        return values + f"[{node.operator}{written}]"

    def cover_cross(self, node: _R, level: int) -> list[str]:
        label = f"{self.sp(node.label)}: " if node.label is not None else ""
        items = ", ".join(self.t(i) for i in node.items or [])
        return self.braced(f"{_INDENT * level}{label}cross {items}{self.condition(node.condition)}", node.body, level)

    def bins_selection(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}{node.keyword} {self.sp(node.name)} = {self.select(node.select, 0)}"
                f"{self.condition(node.condition)};"]

    def select(self, node: Any, level: int) -> str:
        """A select expression, in parentheses where its place binds tighter: `&&` and `||` (1, to the left), `with`
        and `matches` (2), `!` (3)."""
        kind = node.kind if isinstance(node, _R) else ""
        if kind == "BinaryBinsSelect":
            own, text = 1, f"{self.select(node.left, 1)} {node.operator} {self.select(node.right, 2)}"
        elif kind == "FilteredBinsSelect":
            own, text = 2, f"{self.select(node.select, 2)} with ({self.t(node.filter)})"
        elif kind == "MatchesBinsSelect":
            own, text = 2, f"{self.select(node.select, 2)} matches {self.t(node.count)}"
        elif kind == "NotBinsSelect":
            own, text = 3, f"!{self.select(node.operand, 3)}"
        elif kind == "BinsOf":
            ranges = ", ".join(self.t(r) for r in node.intersect or [])
            intersect = f" intersect {{{ranges}}}" if node.intersect else ""
            own, text = 4, f"binsof({self.t(node.target)}){intersect}"
        elif kind == "ParenthesizedBinsSelect":
            own, text = 4, f"({self.select(node.select, 0)})"
        elif kind == "Error":
            own, text = 4, node.text or ""
        else:  # an expression
            own, text = 4, self.t(node)
        return f"({text})" if own < level else text

    # Clocking blocks

    def clocking_declaration(self, node: _R, level: int) -> list[str]:
        pad = _INDENT * level
        name = f" {self.sp(node.name)}" if node.name is not None else ""
        scope = f"{node.scope} " if node.scope else ""
        lines = [f"{pad}{scope}clocking{name} {self.clock(node.clock)};"]
        body = self.items(node.items or [], level + 1, after=lines)
        end = f" : {self.sp(node.name)}" if node.labeled and node.name is not None else ""
        return [*lines, *body, f"{pad}endclocking{end}"]

    def skew(self, node: _R | None) -> str | None:
        if node is None:
            return None
        return " ".join(p for p in (node.edge, self.timing_text(node.delay) if node.delay is not None else None) if p)

    def default_skew(self, node: _R, level: int) -> list[str]:
        words = ["default", *(["input", self.skew(node.input)] if node.input is not None else []),
                 *(["output", self.skew(node.output)] if node.output is not None else [])]
        return [_INDENT * level + " ".join(w for w in words if w) + ";"]

    def clocking_signals(self, node: _R, level: int) -> list[str]:
        words: list[str | None] = []
        if node.direction in ("input", "input output"):
            words += ["input", self.skew(node.input_skew)]
        if node.direction in ("output", "input output"):
            words += ["output", self.skew(node.output_skew)]
        if node.direction == "inout":
            words.append("inout")
        signals = ", ".join(self.sp(s.name) + (f" = {self.t(s.value)}" if s.value is not None else "")
                            for s in node.signals or [])
        return [_INDENT * level + " ".join(w for w in words if w) + f" {signals};"]

    def default_clocking(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}default clocking {self.sp(node.name)};"]

    def default_disable(self, node: _R, level: int) -> list[str]:
        return [f"{_INDENT * level}default disable iff {self.t(node.condition)};"]

    # Timing controls

    def timing_text(self, node: Any) -> str:
        """A delay, a cycle delay, a repeated event control, a block event control, or the family's event control."""
        if not isinstance(node, _R):
            return self.clock(node)  # an event control
        kind = node.kind
        if kind == "BlockEventControl":
            return "@@(" + " or ".join(f"{e.keyword} {self.t(e.name)}" for e in node.events or []) + ")"
        if kind == "RepeatEventControl":
            return f"repeat ({self.t(node.count)}) {self.clock(node.event)}"
        if kind == "DelayControl":
            if node.step:
                return "#1step"
            if node.fall is not None:
                values = [node.value, node.fall, *([node.turnoff] if node.turnoff is not None else [])]
                return "#(" + ", ".join(self.t(v) for v in values) + ")"
            text = self.t(node.value)
            return f"#{text}" if self.term_kind(node.value) in _SIMPLE_DELAYS else f"#({text})"
        if kind == "CycleDelay":
            text = self.t(node.value)
            return f"##{text}" if self.term_kind(node.value) in _SIMPLE_CYCLES else f"##({text})"
        return node.text or ""  # an Error

    # Dispatch

    ITEMS: dict[str, Callable[[Printer, Any, int], list[str]]] = {
        "ModuleDeclaration": design_unit, "InterfaceDeclaration": design_unit, "ProgramDeclaration": design_unit,
        "PackageDeclaration": design_unit, "PortDeclaration": port_declaration,
        "InterfacePortDeclaration": interface_port_declaration, "ParameterDeclaration": parameter,
        "TypeParameterDeclaration": parameter, "NetDeclaration": declaration, "VariableDeclaration": declaration,
        "TypedefDeclaration": typedef, "GenvarDeclaration": genvar, "ImportDeclaration": import_declaration,
        "ModportDeclaration": modport, "ContinuousAssign": continuous_assign, "AlwaysConstruct": procedural,
        "InitialConstruct": procedural, "FinalConstruct": procedural, "FunctionDeclaration": subroutine,
        "TaskDeclaration": subroutine, "GenerateRegion": generate_region, "GenerateFor": generate_for,
        "GenerateIf": generate_if, "GenerateCase": generate_case, "GenerateBlock": generate_block,
        "ModuleInstantiation": instantiation, "ClassDeclaration": class_declaration,
        "ForwardTypedefDeclaration": forward_typedef, "ConstraintDeclaration": constraint_declaration,
        "ConstraintPrototype": constraint_prototype, "AssertionItem": assertion_item,
        "PropertyDeclaration": assertion_declaration, "SequenceDeclaration": assertion_declaration,
        "LetDeclaration": let_declaration, "ClockingDeclaration": clocking_declaration, "DefaultSkew": default_skew,
        "ClockingSignals": clocking_signals, "DefaultClocking": default_clocking, "DefaultDisable": default_disable,
        "CovergroupDeclaration": covergroup, "CoverageOption": coverage_option, "Coverpoint": coverpoint,
        "CoverageBins": coverage_bins, "CoverCross": cover_cross, "BinsSelection": bins_selection,
        "AttributedItem": attributed, "NetTypeDeclaration": net_type_declaration, "NetAlias": net_alias,
        "DefParam": defparam, "TimeUnitsDeclaration": time_units, "EmptyItem": empty_item,
        "ElaborationTask": elaboration_task, "CheckerDeclaration": checker_declaration,
        "ExportDeclaration": export_declaration, "DpiImport": dpi_import, "DpiExport": dpi_export,
        "BindDirective": bind, "GateInstantiation": gate_instantiation, "UdpDeclaration": udp_declaration,
        "UdpEntry": udp_entry, "ConfigDeclaration": config_declaration, "ConfigRule": config_rule,
        "SpecifyBlock": specify_block, "SpecparamDeclaration": specparam,
        "PathDeclaration": path, "TimingCheck": timing_check, "PulseStyleDeclaration": pulse_style,
        "Directive": directive, "Error": error,
    }
    STATEMENTS: dict[str, Callable[[Printer, Any, int], list[str]]] = {
        "SeqBlock": block, "ParBlock": block, "IfStatement": if_statement, "CaseStatement": case,
        "ForStatement": loop, "WhileStatement": loop, "RepeatStatement": loop, "ForeverStatement": loop,
        "ForeachStatement": loop, "DoWhileStatement": loop, "TimedStatement": timed, "WaitStatement": wait,
        "ImmediateAssertion": assertion, "RandCaseStatement": randcase, "ConcurrentAssertion": concurrent,
        "ExpectStatement": expect, "LabeledStatement": labeled, "AttributedStatement": attributed,
        "WaitOrderStatement": wait_order, "RandSequenceStatement": randsequence,
        **dict.fromkeys(("AssignmentStatement", "ExpressionStatement", "NullStatement", "BreakStatement",
                         "ContinueStatement", "ReturnStatement", "EventTrigger", "ForceStatement", "ReleaseStatement",
                         "WaitForkStatement", "CheckerStatement", "DisableStatement"), simple),
    }


def print_file(unit: Any) -> str:
    """A source text's text, each line ending with a newline (none for an empty one): its visitor, a
    `Programs.SystemVerilog.SourceText`, read within the transaction that made it."""
    if unit.as_schema().name != f"{LANGUAGE}.SourceText":
        raise TypeError(f"not a {LANGUAGE}.SourceText: {unit.as_schema().name!r}")
    return "".join(line + "\n" for line in Printer().items(_R(unit).items or [], 0))


def print_module(store: Any, path: str) -> str:
    """The text of the source text the workspace holds at `path` (`print_file`), read within a transaction of its own,
    so called with none open on `store`; LookupError where it holds no file there."""
    with store.transaction():
        return print_file(store.singleton(WORKSPACE).files({"path": path}))  # LookupError, where it holds none


def print_statement(statement: Any) -> str:
    """An item's, a statement's, a clause's or a row's lines, its blocks' among them, joined by newlines, without a
    final one: its record, read within the transaction that read it."""
    return "\n".join(Printer().item(_R(statement), 0))


KINDS: tuple[str, ...] = (*Printer.ITEMS, *Printer.STATEMENTS, "Comment")
"""The kinds the printer prints alone, each item, statement, row and directive, and invalid syntax."""
