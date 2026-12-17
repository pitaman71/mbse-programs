"""Statements: SystemVerilog's items, statements and their parts, IEEE 1800-2023 with Verilog (IEEE 1364) its subset, as
value objects, as the user decided for the port
([Porting to the stabilized mbse-schemas and mbse-expressions](../../../../docs/proposals/port/README.md#stage-5-systemverilog)):
"the whole AST is value objects". A source file, `Programs.SystemVerilog.SourceText`, is a `Programs.Framework.File`, a
reference object the workspace owns by its path, and holds its items as one value, its `items`; each item and statement
kind refines `Programs.Framework.Statement`.

Kinds follow mbse-programs 0.3's Verilog (`Verilog/Syntax.py`), the kinds that mbse-expressions' SystemVerilog family
does not hold, with 0.3's names and its properties in source order. A list of items, statements or both is a
`Programs.SystemVerilog.Items`, each element a branch of the union `Programs.SystemVerilog.Item`, tagged by its kind's
name in lower case (`moduledeclaration`, `ifstatement`, `error`); a property that holds one statement
(`IfStatement.consequence`, `AlwaysConstruct.body`) holds a `Programs.SystemVerilog.Statement`, and one that holds one
item (`GenerateIf.consequence`) an `Item`. As the user decided (stage 5, "5(a)"): one union of items and one of
statements, where an item may stand a rule of `Check.validate`. The `Item` union lists the statements too, as 0.3's
lists of items and statements are one list wherever a statement may stand (a block's, a function's body).

A kind's expressions are the terms of mbse-expressions' SystemVerilog family, value objects its properties hold: an
expression an `Expressions.SystemVerilog.Expressions.Term`; a data type, a pattern, a sequence or a property, and a
constraint block's items terms of `Types`, `Patterns`, `Assertions` and `Constraints`, each of which lists the
expressions' branches beside its own kinds; a directive a `Preprocessor` term. Helpers of the family stand where 0.3's
same parts stood: a name (`Expressions.SystemVerilog.Expressions.Identifier`, or its `Name` union), attributes
(`AttributeInstance`), a declarator (`Types.VariableDeclarator`), a dimension (`Types.Dimension`), an event control
(`Assertions.EventControl`), a property's clock, reset and body (`Assertions.PropertySpec`), a named type
(`Types.NamedType`) and a `foreach` loop's variables (`Constraints.LoopVariable`).

Parts of the grammar:

- **Clauses**, refining `Programs.Framework.Clause`: a `case` statement's items (`CaseItem`, `PatternCaseItem`), which a
  generate `case` lists too, a `randcase`'s (`RandCaseItem`) and a `randsequence`'s productions (`Production`), each
  allowed only within its statement and holding statements *(agent)*.
- **Rows**, with a line, refining nothing: a configuration's rules (`ConfigRule`) and a primitive's table's entries
  (`UdpEntry`), listed among directives and comments (`Programs.SystemVerilog.Rule`, `Entry`) *(agent)*.
- **Directives** are items and statements (`Directive`, its `directive` the `Preprocessor` term), as the user decided
  for C ("3(a)"), where items and statements are listed, and among rules and entries; within a constraint block, the
  `Constraints` terms that the dialect lists. Where a term holds items or statements, a property of the term holds
  them, as the user decided for C ("the crossover should be modeled as a property of T_A"), of an open union of
  mbse-expressions' that `install` extends: a conditional directive's `group`, of
  `Expressions.SystemVerilog.Preprocessor.Group`, the lines it governs where it stands among items or statements,
  extended with `Programs.SystemVerilog.Group` (`group`), its items and statements, as C's `Group` extends C
  Preprocessor's. **Comments** are items and statements (`Comment`, its `text` without its
  delimiters, `block` where written `/* */`, `trailing` where it ends the line of what is before it) where those are.
- **Parts that hold no statement**, value objects of what holds them: ports (the union `Port`), parameter assignments,
  type assignments, strengths, import items, modport items and their members, task and function ports (`TfPort`),
  instances and connections, gate instances, a primitive's ports and initial state, specify parameters, timing check
  events, a randsequence's rules and their items, assertion ports, clocking signals and skews, a covergroup's sample
  function, bins' initializers and selections, timing controls (`Timing`: a delay, a cycle delay, a repeated event
  control, a block event control, or the family's event control), and the `Group` above.
- **Where a grammar position takes either of several**, a union of them: `Parameter`, `Connection` (an `expression`,
  a `Types` term, which lists named connections and empty arguments, or the language's own attributed and wildcard
  connections), `ModportMember`, `Prototype`, `Strength`, `Timing`, `CaseClause`, `ForInit`, `ConfigClause`,
  `UdpHeaderPort`, `TimingCheckArgument`, `Assertion`, `ProductionItem`, `BinsInitializer` and `BinsSelect` (an
  `expression` among them) *(agent)*.
- **`#1step`**, a clocking skew's delay of one time step (14.4), which IEEE 1800 lists as a delay value of its own and
  no term of the family holds, is a `DelayControl` whose `step` is set *(agent)*.
- **Invalid syntax** is `Programs.SystemVerilog.Error`, refining `Programs.Framework.Error`: its `text` as written, and
  the items and statements recovered within it, its `body`. It may stand wherever a branch of a union may, a branch
  `error` of each union *(agent, as C's and TypeScript 5's unions have it)*.

A property 0.3 typed by a choice of words (`Direction`, `NetType`) is a string, its words `CHOICES`, which
`Check.validate` checks. Each item, statement, clause and row has the line it begins on (`line`), absent where it was
built rather than parsed. Run `install` after `Programs.Framework.Model.install` and mbse-expressions' six SystemVerilog
installs, each in a transaction of its own; run again, it writes nothing.
"""

from typing import Any

LANGUAGE = "Programs.SystemVerilog"

ITEMS = (
    "AttributedItem", "ModuleDeclaration", "InterfaceDeclaration", "ProgramDeclaration", "CheckerDeclaration",
    "ConfigDeclaration", "PackageDeclaration", "InterfacePortDeclaration", "PortDeclaration", "ParameterDeclaration",
    "TypeParameterDeclaration", "NetDeclaration", "VariableDeclaration", "ForwardTypedefDeclaration",
    "TypedefDeclaration", "EmptyItem", "DpiImport", "DpiExport", "BindDirective", "ElaborationTask",
    "GenvarDeclaration", "ImportDeclaration", "ExportDeclaration", "NetTypeDeclaration", "NetAlias", "DefParam",
    "TimeUnitsDeclaration", "ModportDeclaration", "ContinuousAssign", "AlwaysConstruct", "InitialConstruct",
    "FinalConstruct", "FunctionDeclaration", "TaskDeclaration", "ClassDeclaration", "ConstraintDeclaration",
    "ConstraintPrototype", "GenerateRegion", "GenerateFor", "GenerateIf", "GenerateCase", "GenerateBlock",
    "GateInstantiation", "UdpDeclaration", "SpecifyBlock", "SpecparamDeclaration", "PathDeclaration", "TimingCheck",
    "PulseStyleDeclaration", "ModuleInstantiation", "AssertionItem", "PropertyDeclaration", "SequenceDeclaration",
    "LetDeclaration", "ClockingDeclaration", "DefaultSkew", "ClockingSignals", "DefaultClocking", "DefaultDisable",
    "CovergroupDeclaration", "CoverageOption", "Coverpoint", "CoverageBins", "CoverCross", "BinsSelection")
"""The items: what source text, a design unit, a package, a class, a generate region, a clocking block, a covergroup
and a block list (IEEE 1800, A.1)."""

STATEMENTS = (
    "AttributedStatement", "AssignmentStatement", "ExpressionStatement", "NullStatement", "SeqBlock", "ParBlock",
    "IfStatement", "CaseStatement", "ForStatement", "WhileStatement", "DoWhileStatement", "RepeatStatement",
    "ForeverStatement", "ForeachStatement", "BreakStatement", "ContinueStatement", "ReturnStatement", "TimedStatement",
    "WaitStatement", "EventTrigger", "ForceStatement", "ReleaseStatement", "CheckerStatement", "WaitForkStatement",
    "WaitOrderStatement", "DisableStatement", "RandCaseStatement", "RandSequenceStatement", "LabeledStatement",
    "ImmediateAssertion", "ConcurrentAssertion", "ExpectStatement")
"""The procedural statements (IEEE 1800, A.6.4)."""

LISTED = ("Directive", "Comment")
"""What is listed among items and statements, and among rules and entries, but is neither: refining `Statement`."""

CLAUSES = ("CaseItem", "PatternCaseItem", "RandCaseItem", "Production")
ROWS = ("ConfigRule", "UdpEntry")
KINDS = ITEMS + STATEMENTS + LISTED + CLAUSES + ROWS

PORTS = ("AttributedPort", "AnsiPort", "InterfacePort", "PortReference", "PortConcatenation", "ExplicitPort",
         "WildcardPort", "EmptyPort", "ExplicitAnsiPort")
TIMINGS = ("DelayControl", "CycleDelay", "RepeatEventControl", "BlockEventControl")
PRODUCTIONS = ("ProductionCall", "ProductionCode", "ProductionIf", "ProductionRepeat", "ProductionCase")
SELECTS = ("BinsOf", "BinaryBinsSelect", "NotBinsSelect", "ParenthesizedBinsSelect", "MatchesBinsSelect",
           "FilteredBinsSelect")
INITIALIZERS = ("BinsValues", "BinsTransitions", "BinsDefault", "BinsExpression")
PARTS = (
    *PORTS, "ConfigCell", "ConfigLiblist", "ConfigUse", "ParamAssignment", "TypeAssignment", "DriveStrength",
    "ChargeStrength", "PullStrength", "ImportItem", "DefParamAssignment", "ModportItem", "ModportPort",
    "ModportSubroutine", "ModportClocking", "TfPort", "GateInstance", "UdpPort", "UdpInitial", "SpecparamAssignment",
    "TimingCheckEvent", "Instance", "AttributedConnection", "WildcardConnection", "ProductionRule", *PRODUCTIONS,
    "ProductionCaseItem", "AssertionPort", "ClockingSignal", "ClockingSkew", "SampleFunction", *INITIALIZERS,
    "TransitionSequence", "TransitionStep", *SELECTS, *TIMINGS, "BlockEvent", "Group")
"""The parts that hold no statement, value objects of what holds them, but a randsequence's code (`ProductionCode`),
which holds items and statements as a block does, and a conditional directive's group (`Group`), which holds the items
and statements it governs."""

UNIONS = ("Item", "Statement", "Port", "Parameter", "Connection", "ModportMember", "Prototype", "Strength", "Timing",
          "CaseClause", "ForInit", "Rule", "ConfigClause", "UdpHeaderPort", "Entry", "TimingCheckArgument",
          "Assertion", "ProductionItem", "BinsInitializer", "BinsSelect")
CONTAINERS = (
    "Items", "Ports", "Parameters", "Imports", "Terms", "TypeTerms", "Dimensions", "Declarators", "Identifiers",
    "Attributes", "ParamAssignments", "TypeAssignments", "ImportItems", "DefParamAssignments", "ModportItems",
    "ModportMembers", "TfPorts", "Rules", "ConfigCells", "Entries", "UdpHeaderPorts", "UdpPorts",
    "SpecparamAssignments", "Instances", "Connections", "GateInstances", "CaseClauses", "LoopVariables",
    "RandCaseItems", "Productions", "ProductionRules", "ProductionItems", "ProductionCaseItems", "AssertionPorts",
    "VariableDeclarations", "Signals", "Constraints", "TransitionSequences", "TransitionSteps", "BlockEvents",
    "NamedTypes", "ForInits", "TimingCheckArguments")

NET_TYPES = ("wire", "tri", "tri0", "tri1", "triand", "trior", "trireg", "wand", "wor", "supply0", "supply1", "uwire",
             "interconnect")
STRENGTHS = ("supply0", "strong0", "pull0", "weak0", "highz0", "supply1", "strong1", "pull1", "weak1", "highz1")

CHOICES: dict[str, dict[str, tuple[str, ...]]] = {
    "ModuleDeclaration": {"keyword": ("module", "macromodule"), "lifetime": ("static", "automatic")},
    "InterfaceDeclaration": {"lifetime": ("static", "automatic")},
    "ProgramDeclaration": {"lifetime": ("static", "automatic")},
    "PackageDeclaration": {"lifetime": ("static", "automatic")},
    "ConfigRule": {"keyword": ("default", "instance", "cell")},
    "AnsiPort": {"direction": ("input", "output", "inout", "ref"), "net_type": NET_TYPES},
    "ExplicitAnsiPort": {"direction": ("input", "output", "inout", "ref")},
    "PortDeclaration": {"direction": ("input", "output", "inout", "ref"), "net_type": NET_TYPES},
    "PortReference": {"operator": (":", "+:", "-:")},
    "ParameterDeclaration": {"keyword": ("parameter", "localparam")},
    "TypeParameterDeclaration": {"keyword": ("parameter", "localparam"),
                                 "restriction": ("enum", "struct", "union", "class", "interface class")},
    "NetDeclaration": {"net_type": NET_TYPES, "expansion": ("vectored", "scalared")},
    "DriveStrength": {"first": STRENGTHS, "second": STRENGTHS},
    "ChargeStrength": {"size": ("small", "medium", "large")},
    "PullStrength": {"strength": STRENGTHS},
    "VariableDeclaration": {"visibility": ("local", "protected"), "random": ("rand", "randc"),
                            "lifetime": ("static", "automatic")},
    "ForwardTypedefDeclaration": {"keyword": ("enum", "struct", "union", "class", "interface class")},
    "TypedefDeclaration": {"visibility": ("local", "protected")},
    "DpiImport": {"spec": ("DPI-C", "DPI"), "property": ("context", "pure")},
    "DpiExport": {"spec": ("DPI-C", "DPI"), "keyword": ("function", "task")},
    "ElaborationTask": {"name": ("$fatal", "$error", "$warning", "$info")},
    "TimeUnitsDeclaration": {"keyword": ("timeunit", "timeprecision")},
    "ModportPort": {"direction": ("input", "output", "inout", "ref")},
    "ModportSubroutine": {"keyword": ("import", "export")},
    "AlwaysConstruct": {"keyword": ("always", "always_comb", "always_ff", "always_latch")},
    "FunctionDeclaration": {"visibility": ("local", "protected"), "specifier": ("initial", "extends"),
                            "lifetime": ("static", "automatic")},
    "TaskDeclaration": {"visibility": ("local", "protected"), "specifier": ("initial", "extends"),
                        "lifetime": ("static", "automatic")},
    "TfPort": {"direction": ("input", "output", "inout", "ref")},
    "ConstraintDeclaration": {"specifier": ("initial", "extends")},
    "ConstraintPrototype": {"qualifier": ("extern", "pure"), "specifier": ("initial", "extends")},
    "GateInstantiation": {"keyword": (
        "and", "nand", "or", "nor", "xor", "xnor", "buf", "not", "bufif0", "bufif1", "notif0", "notif1", "nmos", "pmos",
        "rnmos", "rpmos", "cmos", "rcmos", "tran", "rtran", "tranif0", "tranif1", "rtranif0", "rtranif1", "pullup",
        "pulldown")},
    "UdpPort": {"direction": ("output", "input")},
    "PathDeclaration": {"edge": ("posedge", "negedge", "edge"), "polarity": ("+", "-"), "operator": ("=>", "*>"),
                        "data_polarity": ("+:", "-:", ":")},
    "TimingCheck": {"name": ("$setup", "$hold", "$setuphold", "$recovery", "$removal", "$recrem", "$skew",
                             "$timeskew", "$fullskew", "$period", "$width", "$nochange")},
    "TimingCheckEvent": {"edge": ("posedge", "negedge", "edge")},
    "PulseStyleDeclaration": {"keyword": ("pulsestyle_onevent", "pulsestyle_ondetect", "showcancelled",
                                          "noshowcancelled")},
    "AssignmentStatement": {"operator": ("=", "<=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>=",
                                         "<<<=", ">>>=")},
    "ParBlock": {"join": ("join", "join_any", "join_none")},
    "IfStatement": {"qualifier": ("unique", "unique0", "priority")},
    "CaseStatement": {"qualifier": ("unique", "unique0", "priority"), "keyword": ("case", "casez", "casex")},
    "ForceStatement": {"keyword": ("force", "assign")},
    "ReleaseStatement": {"keyword": ("release", "deassign")},
    "ImmediateAssertion": {"keyword": ("assert", "assume", "cover"), "deferral": ("#0", "final")},
    "ConcurrentAssertion": {"keyword": ("assert", "assume", "cover", "restrict")},
    "AssertionPort": {"direction": ("input", "output", "inout")},
    "ClockingDeclaration": {"scope": ("default", "global")},
    "ClockingSignals": {"direction": ("input", "output", "inout", "input output")},
    "ClockingSkew": {"edge": ("posedge", "negedge", "edge")},
    "CoverageBins": {"keyword": ("bins", "illegal_bins", "ignore_bins")},
    "TransitionStep": {"operator": ("*", "->", "=")},
    "BinsSelection": {"keyword": ("bins", "illegal_bins", "ignore_bins")},
    "BinaryBinsSelect": {"operator": ("&&", "||")},
    "BlockEvent": {"keyword": ("begin", "end")},
}
"""The properties that hold one of a few words, by kind, each with its words, as 0.3's choices (`Verilog/Syntax.py`)
list them."""


def properties(_: Any, dialect: Any) -> dict[str, dict[str, Any]]:
    """Each kind's and part's own properties, in source order, given the spec's symbols and the family's schemas
    (`_Dialect`): the table `install` defines them by."""
    S, T, Types, Id = dialect.S, dialect.Term, dialect.Types, dialect.Identifier
    Str, Bool = S.OfStr, S.OfBool
    unit = {"extern": Bool, "lifetime": Str, "name": Id, "imports": _.Imports, "parameters": _.Parameters,
            "ports": _.Ports, "items": _.Items, "labeled": Bool}  # a design unit's header and body
    method = {"extern": Bool, "pure": Bool, "virtual": Bool, "visibility": Str, "static": Bool, "specifier": Str,
              "final": Bool, "lifetime": Str}  # a function's or a task's qualifiers
    actions = {"pass_action": _.Statement, "fail_action": _.Statement}
    assertion = {"name": Id, "ports": _.AssertionPorts}
    return {
        # attributes, comments and directives
        "AttributedItem": {"attributes": _.Attributes, "item": _.Item},
        "AttributedStatement": {"attributes": _.Attributes, "statement": _.Statement},
        "AttributedPort": {"attributes": _.Attributes, "port": _.Port},
        "Comment": {"block": Bool, "text": Str, "trailing": Bool},
        "Directive": {"directive": dialect.Directive},
        "Group": {"items": _.Items},
        # source text (A.1): design units, configurations and packages
        "ModuleDeclaration": {"extern": Bool, "keyword": Str, **{k: v for k, v in unit.items() if k != "extern"}},
        "InterfaceDeclaration": unit,
        "ProgramDeclaration": unit,
        "CheckerDeclaration": {"name": Id, "ports": _.AssertionPorts, "items": _.Items, "labeled": Bool},
        "ConfigDeclaration": {"name": Id, "localparams": _.Parameters, "design": _.ConfigCells, "rules": _.Rules,
                              "labeled": Bool},
        "ConfigCell": {"library": Id, "cell": Id},
        "ConfigRule": {"keyword": Str, "path": _.Identifiers, "cell": _.ConfigCell, "clause": _.ConfigClause},
        "ConfigLiblist": {"libraries": _.Identifiers},
        "ConfigUse": {"cell": _.ConfigCell, "parameters": _.Connections, "config": Bool},
        "PackageDeclaration": {"lifetime": Str, "name": Id, "items": _.Items, "labeled": Bool},
        # ports (23.2)
        "AnsiPort": {"direction": Str, "net_type": Str, "var": Bool, "type": Types, "name": Id,
                     "dimensions": _.Dimensions, "value": T},
        "InterfacePort": {"interface": Id, "modport": Id, "name": Id, "dimensions": _.Dimensions},
        "PortReference": {"name": Id, "left": T, "operator": Str, "right": T},
        "PortConcatenation": {"references": _.Ports},
        "ExplicitPort": {"name": Id, "value": _.Port},
        "WildcardPort": {}, "EmptyPort": {},
        "ExplicitAnsiPort": {"direction": Str, "name": Id, "value": T},
        "InterfacePortDeclaration": {"interface": Id, "modport": Id, "declarators": _.Declarators},
        "PortDeclaration": {"direction": Str, "net_type": Str, "var": Bool, "type": Types,
                            "declarators": _.Declarators},
        # parameters (6.20)
        "ParameterDeclaration": {"keyword": Str, "type": Types, "assignments": _.ParamAssignments},
        "ParamAssignment": {"name": Id, "dimensions": _.Dimensions, "value": T},
        "TypeParameterDeclaration": {"keyword": Str, "restriction": Str, "assignments": _.TypeAssignments},
        "TypeAssignment": {"name": Id, "type": Types},
        # declarations (A.2)
        "NetDeclaration": {"net_type": Str, "strength": _.Strength, "expansion": Str, "type": Types,
                           "delay": _.DelayControl, "declarators": _.Declarators},
        "DriveStrength": {"first": Str, "second": Str},
        "ChargeStrength": {"size": Str},
        "VariableDeclaration": {"visibility": Str, "random": Str, "const": Bool, "var": Bool, "lifetime": Str,
                                "type": Types, "declarators": _.Declarators},
        "ForwardTypedefDeclaration": {"keyword": Str, "name": Id},
        "TypedefDeclaration": {"visibility": Str, "type": Types, "name": Id, "dimensions": _.Dimensions},
        "EmptyItem": {},
        "DpiImport": {"spec": Str, "property": Str, "c_name": Id, "prototype": _.Prototype},
        "DpiExport": {"spec": Str, "c_name": Id, "keyword": Str, "name": Id},
        "BindDirective": {"target": T, "instances": _.Terms, "instantiation": _.ModuleInstantiation},
        "ElaborationTask": {"name": Str, "arguments": _.Terms},
        "GenvarDeclaration": {"names": _.Identifiers},
        "ImportDeclaration": {"items": _.ImportItems},
        "ExportDeclaration": {"all": Bool, "items": _.ImportItems},
        "ImportItem": {"package": Id, "name": Id},
        "NetTypeDeclaration": {"type": Types, "name": Id, "function": dialect.Name},
        "NetAlias": {"nets": _.Terms},
        "DefParam": {"assignments": _.DefParamAssignments},
        "DefParamAssignment": {"target": T, "value": T},
        "TimeUnitsDeclaration": {"keyword": Str, "time": T, "precision": T},
        "ModportDeclaration": {"items": _.ModportItems},
        "ModportItem": {"name": Id, "ports": _.ModportMembers},
        "ModportPort": {"attributes": _.Attributes, "direction": Str, "explicit": Bool, "name": Id, "value": T},
        "ModportSubroutine": {"attributes": _.Attributes, "keyword": Str, "name": Id, "prototype": _.Prototype},
        "ModportClocking": {"attributes": _.Attributes, "name": Id},
        "ContinuousAssign": {"strength": _.Strength, "delay": _.DelayControl, "assignments": _.Terms},
        "AlwaysConstruct": {"keyword": Str, "body": _.Statement},
        "InitialConstruct": {"body": _.Statement},
        "FinalConstruct": {"body": _.Statement},
        "FunctionDeclaration": {**method, "type": Types, "name": dialect.Name, "ports": _.TfPorts, "body": _.Items,
                                "labeled": Bool},
        "TaskDeclaration": {"extern": Bool, "forkjoin": Bool, **{k: v for k, v in method.items() if k != "extern"},
                            "name": dialect.Name, "ports": _.TfPorts, "body": _.Items, "labeled": Bool},
        "TfPort": {"attributes": _.Attributes, "const": Bool, "direction": Str, "static": Bool, "var": Bool,
                   "type": Types, "name": Id, "dimensions": _.Dimensions, "value": T},
        # classes (8) and constraints (18)
        "ClassDeclaration": {"virtual": Bool, "interface": Bool, "final": Bool, "name": Id,
                             "parameters": _.Parameters, "base": dialect.NamedType, "arguments": _.Terms,
                             "defaulted": Bool, "interfaces": _.NamedTypes, "items": _.Items, "labeled": Bool},
        "ConstraintDeclaration": {"static": Bool, "specifier": Str, "final": Bool, "name": dialect.Name,
                                  "items": _.Constraints},
        "ConstraintPrototype": {"qualifier": Str, "static": Bool, "specifier": Str, "final": Bool, "name": Id},
        # generate constructs (27)
        "GenerateRegion": {"items": _.Items},
        "GenerateFor": {"genvar": Bool, "name": Id, "start": T, "condition": T, "step": T, "body": _.Item},
        "GenerateIf": {"condition": T, "consequence": _.Item, "alternative": _.Item},
        "GenerateCase": {"expression": T, "items": _.CaseClauses},
        "GenerateBlock": {"name": Id, "items": _.Items, "labeled": Bool},
        # instantiation (23.3), gates (28), primitives (29) and specify blocks (30, 31)
        "GateInstantiation": {"keyword": Str, "primitive": Id, "strength": _.Strength, "delay": _.DelayControl,
                              "instances": _.GateInstances},
        "GateInstance": {"name": Id, "dimensions": _.Dimensions, "terminals": _.Terms},
        "PullStrength": {"strength": Str},
        "UdpDeclaration": {"extern": Bool, "name": Id, "ports": _.UdpHeaderPorts, "declarations": _.UdpPorts,
                           "initial": _.UdpInitial, "entries": _.Entries, "labeled": Bool},
        "UdpPort": {"attributes": _.Attributes, "direction": Str, "reg": Bool, "names": _.Identifiers, "value": T},
        "UdpInitial": {"name": Id, "value": T},
        "UdpEntry": {"inputs": Str, "current": Str, "output": Str},
        "SpecifyBlock": {"items": _.Items},
        "SpecparamDeclaration": {"type": Types, "assignments": _.SpecparamAssignments},
        "SpecparamAssignment": {"name": Id, "value": T, "limit": T},
        "PathDeclaration": {"condition": T, "ifnone": Bool, "edge": Str, "inputs": _.Terms, "polarity": Str,
                            "operator": Str, "outputs": _.Terms, "data_polarity": Str, "data": T, "delays": _.Terms},
        "TimingCheck": {"name": Str, "arguments": _.TimingCheckArguments},
        "TimingCheckEvent": {"edge": Str, "descriptors": Str, "terminal": T, "condition": T},
        "PulseStyleDeclaration": {"keyword": Str, "outputs": _.Terms},
        "ModuleInstantiation": {"module": dialect.Name, "parameters": _.Connections, "instances": _.Instances},
        "Instance": {"name": Id, "dimensions": _.Dimensions, "connections": _.Connections},
        "AttributedConnection": {"attributes": _.Attributes, "connection": _.Connection},
        "WildcardConnection": {},
        # statements (12)
        "AssignmentStatement": {"target": T, "operator": Str, "timing": _.Timing, "value": T},
        "ExpressionStatement": {"expression": T},
        "NullStatement": {},
        "SeqBlock": {"name": Id, "items": _.Items, "labeled": Bool},
        "ParBlock": {"name": Id, "items": _.Items, "join": Str, "labeled": Bool},
        "IfStatement": {"qualifier": Str, "condition": T, "consequence": _.Statement, "alternative": _.Statement},
        "CaseStatement": {"qualifier": Str, "keyword": Str, "expression": T, "inside": Bool, "matches": Bool,
                          "items": _.CaseClauses},
        "PatternCaseItem": {"pattern": dialect.Pattern, "guard": T, "body": _.Statement},
        "CaseItem": {"expressions": _.Terms, "body": _.Item},
        "ForStatement": {"initializers": _.ForInits, "condition": T, "steps": _.Terms, "body": _.Statement},
        "WhileStatement": {"condition": T, "body": _.Statement},
        "DoWhileStatement": {"body": _.Statement, "condition": T},
        "RepeatStatement": {"count": T, "body": _.Statement},
        "ForeverStatement": {"body": _.Statement},
        "ForeachStatement": {"array": T, "variables": _.LoopVariables, "body": _.Statement},
        "BreakStatement": {}, "ContinueStatement": {},
        "ReturnStatement": {"value": T},
        "TimedStatement": {"timing": _.Timing, "body": _.Statement},
        "WaitStatement": {"condition": T, "body": _.Statement},
        "EventTrigger": {"nonblocking": Bool, "timing": _.Timing, "event": T},
        "ForceStatement": {"keyword": Str, "target": T, "value": T},
        "ReleaseStatement": {"keyword": Str, "target": T},
        "CheckerStatement": {"instantiation": _.ModuleInstantiation},
        "WaitForkStatement": {},
        "WaitOrderStatement": {"events": _.Terms, **actions},
        "DisableStatement": {"target": T},
        "RandCaseStatement": {"items": _.RandCaseItems},
        "RandCaseItem": {"weight": T, "body": _.Statement},
        "RandSequenceStatement": {"first": Id, "productions": _.Productions},
        "Production": {"type": Types, "name": Id, "ports": _.TfPorts, "rules": _.ProductionRules},
        "ProductionRule": {"rand_join": Bool, "bias": T, "items": _.ProductionItems, "weight": T,
                           "code": _.ProductionCode},
        "ProductionCall": {"name": Id, "arguments": _.Terms},
        "ProductionCode": {"items": _.Items},
        "ProductionIf": {"condition": T, "consequence": _.ProductionCall, "alternative": _.ProductionCall},
        "ProductionRepeat": {"count": T, "item": _.ProductionCall},
        "ProductionCase": {"expression": T, "items": _.ProductionCaseItems},
        "ProductionCaseItem": {"values": _.Terms, "item": _.ProductionCall},
        "LabeledStatement": {"label": Id, "statement": _.Statement},
        # assertions (16)
        "ImmediateAssertion": {"keyword": Str, "deferral": Str, "expression": T, **actions},
        "ConcurrentAssertion": {"keyword": Str, "sequence": Bool, "spec": dialect.PropertySpec, **actions},
        "ExpectStatement": {"spec": dialect.PropertySpec, **actions},
        "AssertionItem": {"label": Id, "assertion": _.Assertion},
        "PropertyDeclaration": {**assertion, "variables": _.VariableDeclarations, "spec": dialect.PropertySpec,
                                "labeled": Bool},
        "SequenceDeclaration": {**assertion, "variables": _.VariableDeclarations, "sequence": dialect.Property,
                                "labeled": Bool},
        "LetDeclaration": {**assertion, "value": T},
        "AssertionPort": {"local": Bool, "direction": Str, "type": Types, "name": Id, "dimensions": _.Dimensions,
                          "value": dialect.Property},
        # clocking blocks (14)
        "ClockingDeclaration": {"scope": Str, "name": Id, "clock": dialect.EventControl, "items": _.Items,
                                "labeled": Bool},
        "DefaultSkew": {"input": _.ClockingSkew, "output": _.ClockingSkew},
        "ClockingSignals": {"direction": Str, "input_skew": _.ClockingSkew, "output_skew": _.ClockingSkew,
                            "signals": _.Signals},
        "ClockingSignal": {"name": Id, "value": T},
        "ClockingSkew": {"edge": Str, "delay": _.DelayControl},
        "DefaultClocking": {"name": Id},
        "DefaultDisable": {"condition": T},
        # coverage (19)
        "CovergroupDeclaration": {"extends": Bool, "name": Id, "ports": _.TfPorts, "clock": _.Timing,
                                  "sample": _.SampleFunction, "items": _.Items, "labeled": Bool},
        "SampleFunction": {"ports": _.TfPorts},
        "CoverageOption": {"target": T, "value": T},
        "Coverpoint": {"label": Id, "type": Types, "expression": T, "condition": T, "items": _.Items},
        "CoverageBins": {"wildcard": Bool, "keyword": Str, "name": Id, "array": Bool, "size": T,
                         "initializer": _.BinsInitializer, "condition": T},
        "BinsValues": {"values": _.Terms, "filter": T},
        "BinsTransitions": {"sequences": _.TransitionSequences},
        "TransitionSequence": {"steps": _.TransitionSteps},
        "TransitionStep": {"values": _.Terms, "operator": Str, "count": dialect.Property},
        "BinsDefault": {"sequence": Bool},
        "BinsExpression": {"expression": T, "filter": T},
        "CoverCross": {"label": Id, "items": _.Terms, "condition": T, "body": _.Items},
        "BinsSelection": {"keyword": Str, "name": Id, "select": _.BinsSelect, "condition": T},
        "BinsOf": {"target": T, "intersect": _.Terms},
        "BinaryBinsSelect": {"left": _.BinsSelect, "operator": Str, "right": _.BinsSelect},
        "NotBinsSelect": {"operand": _.BinsSelect},
        "ParenthesizedBinsSelect": {"select": _.BinsSelect},
        "MatchesBinsSelect": {"select": _.BinsSelect, "count": T},
        "FilteredBinsSelect": {"select": _.BinsSelect, "filter": T},
        # timing controls (9.4)
        "DelayControl": {"value": T, "fall": T, "turnoff": T, "step": Bool},  # step: `#1step`, of a clocking skew
        "CycleDelay": {"value": T},
        "RepeatEventControl": {"count": T, "event": dialect.EventControl},
        "BlockEventControl": {"events": _.BlockEvents},
        "BlockEvent": {"keyword": Str, "name": T},
    }


class _Dialect:
    """The schemas SystemVerilog's items and statements hold terms and helpers of, as `properties` reads them:
    mbse-expressions' SystemVerilog family's."""

    def __init__(self, txn: Any):
        family = txn.Expressions.SystemVerilog
        E, Ty, A = family.Expressions, family.Types, family.Assertions
        self.S, self.Term, self.Identifier, self.Name = txn.Schemas, E.Term, E.Identifier, E.Name
        self.AttributeInstance, self.Types, self.Dimension = E.AttributeInstance, Ty.Term, Ty.Dimension
        self.VariableDeclarator, self.NamedType = Ty.VariableDeclarator, Ty.NamedType
        self.Pattern, self.Property, self.Constraint = family.Patterns.Term, A.Term, family.Constraints.Term
        self.LoopVariable, self.Directive = family.Constraints.LoopVariable, family.Preprocessor.Term
        self.EventControl, self.PropertySpec = A.EventControl, A.PropertySpec


def install(txn: Any) -> Any:
    """SystemVerilog's item, statement, clause and row kinds, their parts, its source text and its language's
    singleton, upserted, and its group added to mbse-expressions' open union."""
    S, F = txn.Schemas, txn.Programs.Framework
    dialect = _Dialect(txn)
    T = dialect.Term

    def kind(name: str) -> Any:
        """An item, statement, clause or row kind: a value object refining `Statement` or `Clause` (a row, nothing),
        with its own properties (`properties`), made within its spec, given the spec's symbols, and its line."""
        base = [F.Clause] if name in CLAUSES else [] if name in ROWS else [F.Statement]
        line = {} if base else {"line": S.OfInt}
        return lambda _: getattr(_, name).name(f"{LANGUAGE}.{name}").refines(base).properties(
            {**line, **properties(_, dialect)[name]})

    def part(name: str) -> Any:
        return lambda _: getattr(_, name).name(f"{LANGUAGE}.{name}").properties(properties(_, dialect)[name])

    def union(name: str, branches: Any) -> Any:
        """A union of `branches`, each a tag and the schema it names, given the spec's symbols, and the language's
        error."""
        return lambda _: getattr(_, name).name(f"{LANGUAGE}.{name}").branches([
            *(lambda t, tag=tag, schema=schema: t.name(tag).schema([schema]) for tag, schema in branches(_)),
            lambda t: t.name("error").schema([_.Error])])

    def tags(*names: str) -> Any:
        return lambda _: [(name.lower(), getattr(_, name)) for name in names]

    def named(name: str, element: Any) -> Any:
        """A named container: a list, by index, of `element`."""
        return lambda _: getattr(_, name).name(f"{LANGUAGE}.{name}").index([S.OfInt]).element([element(_)])

    return txn.uid("mbse.Programs.SystemVerilog/1").mutations([lambda mu: mu.upsert(lambda u: u.exists([lambda p: p
        .symbols({"Language": S.OfObject, "SourceText": S.OfObject, "Error": S.OfObject,
                  "Groups": S.OfUnion,  # mbse-expressions' open union
                  **{name: S.OfContainer for name in CONTAINERS}, **{name: S.OfUnion for name in UNIONS},
                  **{name: S.OfObject for name in KINDS + PARTS}})
        .spec([
            lambda _: _.Language.name(f"{LANGUAGE}.Language").ref(True).singleton(LANGUAGE),
            lambda _: _.SourceText.name(f"{LANGUAGE}.SourceText").ref(True).refines([F.File]).properties({
                "items": _.Items}),
            lambda _: _.Error.name(f"{LANGUAGE}.Error").refines([F.Error]).properties({"body": _.Items}),
            # the unions
            union("Item", tags(*ITEMS, *STATEMENTS, *LISTED)),
            union("Statement", tags(*STATEMENTS)),
            union("Port", tags(*PORTS)),
            union("Parameter", tags("ParameterDeclaration", "TypeParameterDeclaration")),
            union("Connection", lambda _: [("expression", dialect.Types), *tags("AttributedConnection",
                                                                                  "WildcardConnection")(_)]),
            union("ModportMember", tags("ModportPort", "ModportSubroutine", "ModportClocking")),
            union("Prototype", tags("FunctionDeclaration", "TaskDeclaration")),
            union("Strength", tags("DriveStrength", "ChargeStrength", "PullStrength")),
            union("Timing", lambda _: [*tags(*TIMINGS)(_), ("eventcontrol", dialect.EventControl)]),
            union("CaseClause", tags("CaseItem", "PatternCaseItem")),
            union("ForInit", lambda _: [("variabledeclaration", _.VariableDeclaration), ("expression", T)]),
            union("Rule", tags("ConfigRule", *LISTED)),
            union("ConfigClause", tags("ConfigLiblist", "ConfigUse")),
            union("UdpHeaderPort", lambda _: [("udpport", _.UdpPort), ("identifier", dialect.Identifier),
                                              ("wildcardport", _.WildcardPort)]),
            union("Entry", tags("UdpEntry", *LISTED)),
            union("TimingCheckArgument", lambda _: [("expression", T), ("timingcheckevent", _.TimingCheckEvent)]),
            union("Assertion", tags("ConcurrentAssertion", "ImmediateAssertion")),
            union("ProductionItem", tags(*PRODUCTIONS)),
            union("BinsInitializer", tags(*INITIALIZERS)),
            union("BinsSelect", lambda _: [*tags(*SELECTS)(_), ("expression", T)]),
            # the containers
            named("Items", lambda _: _.Item), named("Ports", lambda _: _.Port),
            named("Parameters", lambda _: _.Parameter), named("Imports", lambda _: _.ImportDeclaration),
            named("Terms", lambda _: T), named("TypeTerms", lambda _: dialect.Types),
            named("Dimensions", lambda _: dialect.Dimension), named("Declarators", lambda _: dialect.VariableDeclarator),
            named("Identifiers", lambda _: dialect.Identifier), named("Attributes", lambda _: dialect.AttributeInstance),
            named("ParamAssignments", lambda _: _.ParamAssignment), named("TypeAssignments", lambda _: _.TypeAssignment),
            named("ImportItems", lambda _: _.ImportItem), named("DefParamAssignments", lambda _: _.DefParamAssignment),
            named("ModportItems", lambda _: _.ModportItem), named("ModportMembers", lambda _: _.ModportMember),
            named("TfPorts", lambda _: _.TfPort), named("Rules", lambda _: _.Rule),
            named("ConfigCells", lambda _: _.ConfigCell), named("Entries", lambda _: _.Entry),
            named("UdpHeaderPorts", lambda _: _.UdpHeaderPort), named("UdpPorts", lambda _: _.UdpPort),
            named("SpecparamAssignments", lambda _: _.SpecparamAssignment), named("Instances", lambda _: _.Instance),
            named("Connections", lambda _: _.Connection), named("GateInstances", lambda _: _.GateInstance),
            named("CaseClauses", lambda _: _.CaseClause), named("LoopVariables", lambda _: dialect.LoopVariable),
            named("RandCaseItems", lambda _: _.RandCaseItem), named("Productions", lambda _: _.Production),
            named("ProductionRules", lambda _: _.ProductionRule), named("ProductionItems", lambda _: _.ProductionItem),
            named("ProductionCaseItems", lambda _: _.ProductionCaseItem),
            named("AssertionPorts", lambda _: _.AssertionPort),
            named("VariableDeclarations", lambda _: _.VariableDeclaration),
            named("Signals", lambda _: _.ClockingSignal), named("Constraints", lambda _: dialect.Constraint),
            named("TransitionSequences", lambda _: _.TransitionSequence),
            named("TransitionSteps", lambda _: _.TransitionStep), named("BlockEvents", lambda _: _.BlockEvent),
            named("NamedTypes", lambda _: dialect.NamedType), named("ForInits", lambda _: _.ForInit),
            named("TimingCheckArguments", lambda _: _.TimingCheckArgument),
            # mbse-expressions' open union, given this grammar's group
            lambda _: _.Groups.name("Expressions.SystemVerilog.Preprocessor.Group").branches([
                lambda t: t.name("group").schema([_.Group])]),
            # the kinds and their parts, each with its properties (`properties`)
            *(kind(name) for name in KINDS), *(part(name) for name in PARTS),
        ])]))])
