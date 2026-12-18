/**
 * Statements: SystemVerilog's items, statements and their parts, IEEE 1800-2023 with Verilog (IEEE 1364) its subset, as
 * value objects, as the user decided for the port ([Porting to the stabilized mbse-schemas and
 * mbse-expressions](../../../docs/proposals/port/README.md#stage-5-systemverilog)): "the whole AST is value objects". A
 * source file, `Programs.SystemVerilog.SourceText`, is a `Programs.Framework.File`, a reference object the workspace
 * owns by its path, and holds its items as one value, its `items`; each item and statement kind refines
 * `Programs.Framework.Statement`.
 *
 * Kinds follow mbse-programs 0.3's Verilog (`Verilog/Syntax.py`), the kinds that mbse-expressions' SystemVerilog family
 * does not hold, with 0.3's names and its properties in source order. A list of items, statements or both is a
 * `Programs.SystemVerilog.Items`, each element a branch of the union `Programs.SystemVerilog.Item`, tagged by its
 * kind's name in lower case (`moduledeclaration`, `ifstatement`, `error`); a property that holds one statement
 * (`IfStatement.consequence`, `AlwaysConstruct.body`) holds a `Programs.SystemVerilog.Statement`, and one that holds
 * one item (`GenerateIf.consequence`) an `Item`. As the user decided (stage 5, "5(a)"): one union of items and one of
 * statements, where an item may stand a rule of `Check.validate`. The `Item` union lists the statements too, as 0.3's
 * lists of items and statements are one list wherever a statement may stand (a block's, a function's body).
 *
 * A kind's expressions are the terms of mbse-expressions' SystemVerilog family, value objects its properties hold: an
 * expression an `Expressions.SystemVerilog.Expressions.Term`; a data type, a pattern, a sequence or a property, and a
 * constraint block's items terms of `Types`, `Patterns`, `Assertions` and `Constraints`, each of which lists the
 * expressions' branches beside its own kinds; a directive a `Preprocessor` term. Helpers of the family stand where
 * 0.3's same parts stood: a name (`Expressions.SystemVerilog.Expressions.Identifier`, or its `Name` union), attributes
 * (`AttributeInstance`), a declarator (`Types.VariableDeclarator`), a dimension (`Types.Dimension`), an event control
 * (`Assertions.EventControl`), a property's clock, reset and body (`Assertions.PropertySpec`), a named type
 * (`Types.NamedType`) and a `foreach` loop's variables (`Constraints.LoopVariable`).
 *
 * Parts of the grammar:
 *
 * - **Clauses**, refining `Programs.Framework.Clause`: a `case` statement's items (`CaseItem`, `PatternCaseItem`),
 *   which a generate `case` lists too, a `randcase`'s (`RandCaseItem`) and a `randsequence`'s productions
 *   (`Production`), each allowed only within its statement and holding statements *(agent)*.
 * - **Rows**, with a line, refining nothing: a configuration's rules (`ConfigRule`) and a primitive's table's entries
 *   (`UdpEntry`), listed among directives and comments (`Programs.SystemVerilog.Rule`, `Entry`) *(agent)*.
 * - **Directives** are items and statements (`Directive`, its `directive` the `Preprocessor` term), as the user decided
 *   for C ("3(a)"), where items and statements are listed, and among rules and entries; within a constraint block, the
 *   `Constraints` terms that the dialect lists. Where a term holds items or statements, a property of the term holds
 *   them, as the user decided for C ("the crossover should be modeled as a property of T_A"), of an open union of
 *   mbse-expressions' that `install` extends: a conditional directive's `group`, of
 *   `Expressions.SystemVerilog.Preprocessor.Group`, the lines it governs where it stands among items or statements,
 *   extended with `Programs.SystemVerilog.Group` (`group`), its items and statements, as C's `Group` extends C
 *   Preprocessor's. **Comments** are items and statements (`Comment`, its `text` without
 *   its delimiters, `block` where written `/* *\/`, `trailing` where it ends the line of what is before it) where those
 *   are.
 * - **Parts that hold no statement**, value objects of what holds them: ports (the union `Port`), parameter
 *   assignments, type assignments, strengths, import items, modport items and their members, task and function ports
 *   (`TfPort`), instances and connections, gate instances, a primitive's ports and initial state, specify parameters,
 *   timing check events, a randsequence's rules and their items, assertion ports, clocking signals and skews, a
 *   covergroup's sample function, bins' initializers and selections, timing controls (`Timing`: a delay, a cycle
 *   delay, a repeated event control, a block event control, or the family's event control), and the `Group` above.
 * - **Where a grammar position takes either of several**, a union of them: `Parameter`, `Connection` (an `expression`,
 *   a `Types` term, which lists named connections and empty arguments, or the language's own attributed and wildcard
 *   connections), `ModportMember`, `Prototype`, `Strength`, `Timing`, `CaseClause`, `ForInit`, `ConfigClause`,
 *   `UdpHeaderPort`, `TimingCheckArgument`, `Assertion`, `ProductionItem`, `BinsInitializer` and `BinsSelect` (an
 *   `expression` among them) *(agent)*.
 * - **`#1step`**, a clocking skew's delay of one time step (14.4), which IEEE 1800 lists as a delay value of its own
 *   and no term of the family holds, is a `DelayControl` whose `step` is set *(agent)*.
 * - **Invalid syntax** is `Programs.SystemVerilog.Error`, refining `Programs.Framework.Error`: its `text` as written,
 *   and the items and statements recovered within it, its `body`. It may stand wherever a branch of a union may, a
 *   branch `error` of each union *(agent, as C's and TypeScript 5's unions have it)*.
 *
 * A property 0.3 typed by a choice of words (`Direction`, `NetType`) is a string, its words `CHOICES`, which
 * `Check.validate` checks. Each item, statement, clause and row has the line it begins on (`line`), absent where it was
 * built rather than parsed. Run `install` after `Programs.Framework.Model.install` and mbse-expressions' six
 * SystemVerilog installs, each in a transaction of its own; run again, it writes nothing.
 */

export const LANGUAGE = "Programs.SystemVerilog";

/** The items: what source text, a design unit, a package, a class, a generate region, a clocking block, a covergroup
 * and a block list (IEEE 1800, A.1). */
export const ITEMS: readonly string[] = [
  "AttributedItem", "ModuleDeclaration", "InterfaceDeclaration", "ProgramDeclaration", "CheckerDeclaration",
  "ConfigDeclaration", "PackageDeclaration", "InterfacePortDeclaration", "PortDeclaration", "ParameterDeclaration",
  "TypeParameterDeclaration", "NetDeclaration", "VariableDeclaration", "ForwardTypedefDeclaration",
  "TypedefDeclaration", "EmptyItem", "DpiImport", "DpiExport", "BindDirective", "ElaborationTask", "GenvarDeclaration",
  "ImportDeclaration", "ExportDeclaration", "NetTypeDeclaration", "NetAlias", "DefParam", "TimeUnitsDeclaration",
  "ModportDeclaration", "ContinuousAssign", "AlwaysConstruct", "InitialConstruct", "FinalConstruct",
  "FunctionDeclaration", "TaskDeclaration", "ClassDeclaration", "ConstraintDeclaration", "ConstraintPrototype",
  "GenerateRegion", "GenerateFor", "GenerateIf", "GenerateCase", "GenerateBlock", "GateInstantiation", "UdpDeclaration",
  "SpecifyBlock", "SpecparamDeclaration", "PathDeclaration", "TimingCheck", "PulseStyleDeclaration",
  "ModuleInstantiation", "AssertionItem", "PropertyDeclaration", "SequenceDeclaration", "LetDeclaration",
  "ClockingDeclaration", "DefaultSkew", "ClockingSignals", "DefaultClocking", "DefaultDisable", "CovergroupDeclaration",
  "CoverageOption", "Coverpoint", "CoverageBins", "CoverCross", "BinsSelection"];

/** The procedural statements (IEEE 1800, A.6.4). */
export const STATEMENTS: readonly string[] = [
  "AttributedStatement", "AssignmentStatement", "ExpressionStatement", "NullStatement", "SeqBlock", "ParBlock",
  "IfStatement", "CaseStatement", "ForStatement", "WhileStatement", "DoWhileStatement", "RepeatStatement",
  "ForeverStatement", "ForeachStatement", "BreakStatement", "ContinueStatement", "ReturnStatement", "TimedStatement",
  "WaitStatement", "EventTrigger", "ForceStatement", "ReleaseStatement", "CheckerStatement", "WaitForkStatement",
  "WaitOrderStatement", "DisableStatement", "RandCaseStatement", "RandSequenceStatement", "LabeledStatement",
  "ImmediateAssertion", "ConcurrentAssertion", "ExpectStatement"];

/** What is listed among items and statements, and among rules and entries, but is neither: refining `Statement`. */
export const LISTED: readonly string[] = [
  "Directive", "Comment"];

export const CLAUSES: readonly string[] = [
  "CaseItem", "PatternCaseItem", "RandCaseItem", "Production"];

export const ROWS: readonly string[] = [
  "ConfigRule", "UdpEntry"];

export const KINDS: readonly string[] = [...ITEMS, ...STATEMENTS, ...LISTED, ...CLAUSES, ...ROWS];

export const PORTS: readonly string[] = [
  "AttributedPort", "AnsiPort", "InterfacePort", "PortReference", "PortConcatenation", "ExplicitPort", "WildcardPort",
  "EmptyPort", "ExplicitAnsiPort"];

export const TIMINGS: readonly string[] = [
  "DelayControl", "CycleDelay", "RepeatEventControl", "BlockEventControl"];

export const PRODUCTIONS: readonly string[] = [
  "ProductionCall", "ProductionCode", "ProductionIf", "ProductionRepeat", "ProductionCase"];

export const SELECTS: readonly string[] = [
  "BinsOf", "BinaryBinsSelect", "NotBinsSelect", "ParenthesizedBinsSelect", "MatchesBinsSelect", "FilteredBinsSelect"];

export const INITIALIZERS: readonly string[] = [
  "BinsValues", "BinsTransitions", "BinsDefault", "BinsExpression"];

/** The parts that hold no statement, value objects of what holds them, but a randsequence's code (`ProductionCode`),
 * which holds items and statements as a block does, and a conditional directive's group (`Group`), which holds the
 * items and statements it governs. */
export const PARTS: readonly string[] = [
  "AttributedPort", "AnsiPort", "InterfacePort", "PortReference", "PortConcatenation", "ExplicitPort", "WildcardPort",
  "EmptyPort", "ExplicitAnsiPort", "ConfigCell", "ConfigLiblist", "ConfigUse", "ParamAssignment", "TypeAssignment",
  "DriveStrength", "ChargeStrength", "PullStrength", "ImportItem", "DefParamAssignment", "ModportItem", "ModportPort",
  "ModportSubroutine", "ModportClocking", "TfPort", "GateInstance", "UdpPort", "UdpInitial", "SpecparamAssignment",
  "TimingCheckEvent", "Instance", "AttributedConnection", "WildcardConnection", "ProductionRule", "ProductionCall",
  "ProductionCode", "ProductionIf", "ProductionRepeat", "ProductionCase", "ProductionCaseItem", "AssertionPort",
  "ClockingSignal", "ClockingSkew", "SampleFunction", "BinsValues", "BinsTransitions", "BinsDefault", "BinsExpression",
  "TransitionSequence", "TransitionStep", "BinsOf", "BinaryBinsSelect", "NotBinsSelect", "ParenthesizedBinsSelect",
  "MatchesBinsSelect", "FilteredBinsSelect", "DelayControl", "CycleDelay", "RepeatEventControl", "BlockEventControl",
  "BlockEvent", "Group"];

export const UNIONS: readonly string[] = [
  "Item", "Statement", "Port", "Parameter", "Connection", "ModportMember", "Prototype", "Strength", "Timing",
  "CaseClause", "ForInit", "Rule", "ConfigClause", "UdpHeaderPort", "Entry", "TimingCheckArgument", "Assertion",
  "ProductionItem", "BinsInitializer", "BinsSelect"];

export const CONTAINERS: readonly string[] = [
  "Items", "Ports", "Parameters", "Imports", "Terms", "TypeTerms", "Dimensions", "Declarators", "Identifiers",
  "Attributes", "ParamAssignments", "TypeAssignments", "ImportItems", "DefParamAssignments", "ModportItems",
  "ModportMembers", "TfPorts", "Rules", "ConfigCells", "Entries", "UdpHeaderPorts", "UdpPorts", "SpecparamAssignments",
  "Instances", "Connections", "GateInstances", "CaseClauses", "LoopVariables", "RandCaseItems", "Productions",
  "ProductionRules", "ProductionItems", "ProductionCaseItems", "AssertionPorts", "VariableDeclarations", "Signals",
  "Constraints", "TransitionSequences", "TransitionSteps", "BlockEvents", "NamedTypes", "ForInits",
  "TimingCheckArguments"];

export const NET_TYPES: readonly string[] = [
  "wire", "tri", "tri0", "tri1", "triand", "trior", "trireg", "wand", "wor", "supply0", "supply1", "uwire",
  "interconnect"];

export const STRENGTHS: readonly string[] = [
  "supply0", "strong0", "pull0", "weak0", "highz0", "supply1", "strong1", "pull1", "weak1", "highz1"];

/** The properties that hold one of a few words, by kind, each with its words, as 0.3's choices (`Verilog/Syntax.py`)
 * list them. */
export const CHOICES: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  ModuleDeclaration: { keyword: ["module", "macromodule"], lifetime: ["static", "automatic"] },
  InterfaceDeclaration: { lifetime: ["static", "automatic"] },
  ProgramDeclaration: { lifetime: ["static", "automatic"] },
  PackageDeclaration: { lifetime: ["static", "automatic"] },
  ConfigRule: { keyword: ["default", "instance", "cell"] },
  AnsiPort: { direction: ["input", "output", "inout", "ref"], net_type: NET_TYPES },
  ExplicitAnsiPort: { direction: ["input", "output", "inout", "ref"] },
  PortDeclaration: { direction: ["input", "output", "inout", "ref"], net_type: NET_TYPES },
  PortReference: { operator: [":", "+:", "-:"] },
  ParameterDeclaration: { keyword: ["parameter", "localparam"] },
  TypeParameterDeclaration: {
    keyword: ["parameter", "localparam"],
    restriction: ["enum", "struct", "union", "class", "interface class"],
  },
  NetDeclaration: { net_type: NET_TYPES, expansion: ["vectored", "scalared"] },
  DriveStrength: { first: STRENGTHS, second: STRENGTHS },
  ChargeStrength: { size: ["small", "medium", "large"] },
  PullStrength: { strength: STRENGTHS },
  VariableDeclaration: {
    visibility: ["local", "protected"],
    random: ["rand", "randc"],
    lifetime: ["static", "automatic"],
  },
  ForwardTypedefDeclaration: { keyword: ["enum", "struct", "union", "class", "interface class"] },
  TypedefDeclaration: { visibility: ["local", "protected"] },
  DpiImport: { spec: ["DPI-C", "DPI"], property: ["context", "pure"] },
  DpiExport: { spec: ["DPI-C", "DPI"], keyword: ["function", "task"] },
  ElaborationTask: { name: ["$fatal", "$error", "$warning", "$info"] },
  TimeUnitsDeclaration: { keyword: ["timeunit", "timeprecision"] },
  ModportPort: { direction: ["input", "output", "inout", "ref"] },
  ModportSubroutine: { keyword: ["import", "export"] },
  AlwaysConstruct: { keyword: ["always", "always_comb", "always_ff", "always_latch"] },
  FunctionDeclaration: {
    visibility: ["local", "protected"],
    specifier: ["initial", "extends"],
    lifetime: ["static", "automatic"],
  },
  TaskDeclaration: {
    visibility: ["local", "protected"],
    specifier: ["initial", "extends"],
    lifetime: ["static", "automatic"],
  },
  TfPort: { direction: ["input", "output", "inout", "ref"] },
  ConstraintDeclaration: { specifier: ["initial", "extends"] },
  ConstraintPrototype: { qualifier: ["extern", "pure"], specifier: ["initial", "extends"] },
  GateInstantiation: {
    keyword: [
      "and", "nand", "or", "nor", "xor", "xnor", "buf", "not", "bufif0", "bufif1", "notif0", "notif1", "nmos", "pmos",
      "rnmos", "rpmos", "cmos", "rcmos", "tran", "rtran", "tranif0", "tranif1", "rtranif0", "rtranif1", "pullup",
      "pulldown"],
  },
  UdpPort: { direction: ["output", "input"] },
  PathDeclaration: {
    edge: ["posedge", "negedge", "edge"],
    polarity: ["+", "-"],
    operator: ["=>", "*>"],
    data_polarity: ["+:", "-:", ":"],
  },
  TimingCheck: {
    name: [
      "$setup", "$hold", "$setuphold", "$recovery", "$removal", "$recrem", "$skew", "$timeskew", "$fullskew", "$period",
      "$width", "$nochange"],
  },
  TimingCheckEvent: { edge: ["posedge", "negedge", "edge"] },
  PulseStyleDeclaration: { keyword: ["pulsestyle_onevent", "pulsestyle_ondetect", "showcancelled", "noshowcancelled"] },
  AssignmentStatement: {
    operator: ["=", "<=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>=", "<<<=", ">>>="],
  },
  ParBlock: { join: ["join", "join_any", "join_none"] },
  IfStatement: { qualifier: ["unique", "unique0", "priority"] },
  CaseStatement: { qualifier: ["unique", "unique0", "priority"], keyword: ["case", "casez", "casex"] },
  ForceStatement: { keyword: ["force", "assign"] },
  ReleaseStatement: { keyword: ["release", "deassign"] },
  ImmediateAssertion: { keyword: ["assert", "assume", "cover"], deferral: ["#0", "final"] },
  ConcurrentAssertion: { keyword: ["assert", "assume", "cover", "restrict"] },
  AssertionPort: { direction: ["input", "output", "inout"] },
  ClockingDeclaration: { scope: ["default", "global"] },
  ClockingSignals: { direction: ["input", "output", "inout", "input output"] },
  ClockingSkew: { edge: ["posedge", "negedge", "edge"] },
  CoverageBins: { keyword: ["bins", "illegal_bins", "ignore_bins"] },
  TransitionStep: { operator: ["*", "->", "="] },
  BinsSelection: { keyword: ["bins", "illegal_bins", "ignore_bins"] },
  BinaryBinsSelect: { operator: ["&&", "||"] },
  BlockEvent: { keyword: ["begin", "end"] },
};

/** A record's entries but `key`'s. */
function without(record: Record<string, any>, key: string): Record<string, any> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

/** Each kind's and part's own properties, in source order, given the spec's symbols and the family's schemas
 * (`_Dialect`): the table `install` defines them by. */
export function properties(_: any, dialect: any): Record<string, Record<string, any>> {
  const S = dialect.S, T = dialect.Term, Types = dialect.Types, Id = dialect.Identifier;
  const Str = S.OfStr, Bool = S.OfBool;
  const unit = { extern: Bool, lifetime: Str, name: Id, imports: _.Imports, parameters: _.Parameters,
    ports: _.Ports, items: _.Items, labeled: Bool };  // a design unit's header and body
  const method = { extern: Bool, pure: Bool, virtual: Bool, visibility: Str, static: Bool, specifier: Str,
    final: Bool, lifetime: Str };  // a function's or a task's qualifiers
  const actions = { pass_action: _.Statement, fail_action: _.Statement };
  const assertion = { name: Id, ports: _.AssertionPorts };
  return {
    // attributes, comments and directives
    AttributedItem: { attributes: _.Attributes, item: _.Item },
    AttributedStatement: { attributes: _.Attributes, statement: _.Statement },
    AttributedPort: { attributes: _.Attributes, port: _.Port },
    Comment: { block: Bool, text: Str, trailing: Bool },
    Directive: { directive: dialect.Directive },
    Group: { items: _.Items },
    // source text (A.1): design units, configurations and packages
    ModuleDeclaration: { extern: Bool, keyword: Str, ...without(unit, "extern") },
    InterfaceDeclaration: unit,
    ProgramDeclaration: unit,
    CheckerDeclaration: { name: Id, ports: _.AssertionPorts, items: _.Items, labeled: Bool },
    ConfigDeclaration: { name: Id, localparams: _.Parameters, design: _.ConfigCells, rules: _.Rules,
      labeled: Bool },
    ConfigCell: { library: Id, cell: Id },
    ConfigRule: { keyword: Str, path: _.Identifiers, cell: _.ConfigCell, clause: _.ConfigClause },
    ConfigLiblist: { libraries: _.Identifiers },
    ConfigUse: { cell: _.ConfigCell, parameters: _.Connections, config: Bool },
    PackageDeclaration: { lifetime: Str, name: Id, items: _.Items, labeled: Bool },
    // ports (23.2)
    AnsiPort: { direction: Str, net_type: Str, var: Bool, type: Types, name: Id,
      dimensions: _.Dimensions, value: T },
    InterfacePort: { interface: Id, modport: Id, name: Id, dimensions: _.Dimensions },
    PortReference: { name: Id, left: T, operator: Str, right: T },
    PortConcatenation: { references: _.Ports },
    ExplicitPort: { name: Id, value: _.Port },
    WildcardPort: {}, EmptyPort: {},
    ExplicitAnsiPort: { direction: Str, name: Id, value: T },
    InterfacePortDeclaration: { interface: Id, modport: Id, declarators: _.Declarators },
    PortDeclaration: { direction: Str, net_type: Str, var: Bool, type: Types,
      declarators: _.Declarators },
    // parameters (6.20)
    ParameterDeclaration: { keyword: Str, type: Types, assignments: _.ParamAssignments },
    ParamAssignment: { name: Id, dimensions: _.Dimensions, value: T },
    TypeParameterDeclaration: { keyword: Str, restriction: Str, assignments: _.TypeAssignments },
    TypeAssignment: { name: Id, type: Types },
    // declarations (A.2)
    NetDeclaration: { net_type: Str, strength: _.Strength, expansion: Str, type: Types,
      delay: _.DelayControl, declarators: _.Declarators },
    DriveStrength: { first: Str, second: Str },
    ChargeStrength: { size: Str },
    VariableDeclaration: { visibility: Str, random: Str, const: Bool, var: Bool, lifetime: Str,
      type: Types, declarators: _.Declarators },
    ForwardTypedefDeclaration: { keyword: Str, name: Id },
    TypedefDeclaration: { visibility: Str, type: Types, name: Id, dimensions: _.Dimensions },
    EmptyItem: {},
    DpiImport: { spec: Str, property: Str, c_name: Id, prototype: _.Prototype },
    DpiExport: { spec: Str, c_name: Id, keyword: Str, name: Id },
    BindDirective: { target: T, instances: _.Terms, instantiation: _.ModuleInstantiation },
    ElaborationTask: { name: Str, arguments: _.Terms },
    GenvarDeclaration: { names: _.Identifiers },
    ImportDeclaration: { items: _.ImportItems },
    ExportDeclaration: { all: Bool, items: _.ImportItems },
    ImportItem: { package: Id, name: Id },
    NetTypeDeclaration: { type: Types, name: Id, function: dialect.Name },
    NetAlias: { nets: _.Terms },
    DefParam: { assignments: _.DefParamAssignments },
    DefParamAssignment: { target: T, value: T },
    TimeUnitsDeclaration: { keyword: Str, time: T, precision: T },
    ModportDeclaration: { items: _.ModportItems },
    ModportItem: { name: Id, ports: _.ModportMembers },
    ModportPort: { attributes: _.Attributes, direction: Str, explicit: Bool, name: Id, value: T },
    ModportSubroutine: { attributes: _.Attributes, keyword: Str, name: Id, prototype: _.Prototype },
    ModportClocking: { attributes: _.Attributes, name: Id },
    ContinuousAssign: { strength: _.Strength, delay: _.DelayControl, assignments: _.Terms },
    AlwaysConstruct: { keyword: Str, body: _.Statement },
    InitialConstruct: { body: _.Statement },
    FinalConstruct: { body: _.Statement },
    FunctionDeclaration: { ...method, type: Types, name: dialect.Name, ports: _.TfPorts, body: _.Items,
      labeled: Bool },
    TaskDeclaration: { extern: Bool, forkjoin: Bool, ...without(method, "extern"),
      name: dialect.Name, ports: _.TfPorts, body: _.Items, labeled: Bool },
    TfPort: { attributes: _.Attributes, const: Bool, direction: Str, static: Bool, var: Bool,
      type: Types, name: Id, dimensions: _.Dimensions, value: T },
    // classes (8) and constraints (18)
    ClassDeclaration: { virtual: Bool, interface: Bool, final: Bool, name: Id,
      parameters: _.Parameters, base: dialect.NamedType, arguments: _.Terms,
      defaulted: Bool, interfaces: _.NamedTypes, items: _.Items, labeled: Bool },
    ConstraintDeclaration: { static: Bool, specifier: Str, final: Bool, name: dialect.Name,
      items: _.Constraints },
    ConstraintPrototype: { qualifier: Str, static: Bool, specifier: Str, final: Bool, name: Id },
    // generate constructs (27)
    GenerateRegion: { items: _.Items },
    GenerateFor: { genvar: Bool, name: Id, start: T, condition: T, step: T, body: _.Item },
    GenerateIf: { condition: T, consequence: _.Item, alternative: _.Item },
    GenerateCase: { expression: T, items: _.CaseClauses },
    GenerateBlock: { name: Id, items: _.Items, labeled: Bool },
    // instantiation (23.3), gates (28), primitives (29) and specify blocks (30, 31)
    GateInstantiation: { keyword: Str, primitive: Id, strength: _.Strength, delay: _.DelayControl,
      instances: _.GateInstances },
    GateInstance: { name: Id, dimensions: _.Dimensions, terminals: _.Terms },
    PullStrength: { strength: Str },
    UdpDeclaration: { extern: Bool, name: Id, ports: _.UdpHeaderPorts, declarations: _.UdpPorts,
      initial: _.UdpInitial, entries: _.Entries, labeled: Bool },
    UdpPort: { attributes: _.Attributes, direction: Str, reg: Bool, names: _.Identifiers, value: T },
    UdpInitial: { name: Id, value: T },
    UdpEntry: { inputs: Str, current: Str, output: Str },
    SpecifyBlock: { items: _.Items },
    SpecparamDeclaration: { type: Types, assignments: _.SpecparamAssignments },
    SpecparamAssignment: { name: Id, value: T, limit: T },
    PathDeclaration: { condition: T, ifnone: Bool, edge: Str, inputs: _.Terms, polarity: Str,
      operator: Str, outputs: _.Terms, data_polarity: Str, data: T, delays: _.Terms },
    TimingCheck: { name: Str, arguments: _.TimingCheckArguments },
    TimingCheckEvent: { edge: Str, descriptors: Str, terminal: T, condition: T },
    PulseStyleDeclaration: { keyword: Str, outputs: _.Terms },
    ModuleInstantiation: { module: dialect.Name, parameters: _.Connections, instances: _.Instances },
    Instance: { name: Id, dimensions: _.Dimensions, connections: _.Connections },
    AttributedConnection: { attributes: _.Attributes, connection: _.Connection },
    WildcardConnection: {},
    // statements (12)
    AssignmentStatement: { target: T, operator: Str, timing: _.Timing, value: T },
    ExpressionStatement: { expression: T },
    NullStatement: {},
    SeqBlock: { name: Id, items: _.Items, labeled: Bool },
    ParBlock: { name: Id, items: _.Items, join: Str, labeled: Bool },
    IfStatement: { qualifier: Str, condition: T, consequence: _.Statement, alternative: _.Statement },
    CaseStatement: { qualifier: Str, keyword: Str, expression: T, inside: Bool, matches: Bool,
      items: _.CaseClauses },
    PatternCaseItem: { pattern: dialect.Pattern, guard: T, body: _.Statement },
    CaseItem: { expressions: _.Terms, body: _.Item },
    ForStatement: { initializers: _.ForInits, condition: T, steps: _.Terms, body: _.Statement },
    WhileStatement: { condition: T, body: _.Statement },
    DoWhileStatement: { body: _.Statement, condition: T },
    RepeatStatement: { count: T, body: _.Statement },
    ForeverStatement: { body: _.Statement },
    ForeachStatement: { array: T, variables: _.LoopVariables, body: _.Statement },
    BreakStatement: {}, ContinueStatement: {},
    ReturnStatement: { value: T },
    TimedStatement: { timing: _.Timing, body: _.Statement },
    WaitStatement: { condition: T, body: _.Statement },
    EventTrigger: { nonblocking: Bool, timing: _.Timing, event: T },
    ForceStatement: { keyword: Str, target: T, value: T },
    ReleaseStatement: { keyword: Str, target: T },
    CheckerStatement: { instantiation: _.ModuleInstantiation },
    WaitForkStatement: {},
    WaitOrderStatement: { events: _.Terms, ...actions },
    DisableStatement: { target: T },
    RandCaseStatement: { items: _.RandCaseItems },
    RandCaseItem: { weight: T, body: _.Statement },
    RandSequenceStatement: { first: Id, productions: _.Productions },
    Production: { type: Types, name: Id, ports: _.TfPorts, rules: _.ProductionRules },
    ProductionRule: { rand_join: Bool, bias: T, items: _.ProductionItems, weight: T,
      code: _.ProductionCode },
    ProductionCall: { name: Id, arguments: _.Terms },
    ProductionCode: { items: _.Items },
    ProductionIf: { condition: T, consequence: _.ProductionCall, alternative: _.ProductionCall },
    ProductionRepeat: { count: T, item: _.ProductionCall },
    ProductionCase: { expression: T, items: _.ProductionCaseItems },
    ProductionCaseItem: { values: _.Terms, item: _.ProductionCall },
    LabeledStatement: { label: Id, statement: _.Statement },
    // assertions (16)
    ImmediateAssertion: { keyword: Str, deferral: Str, expression: T, ...actions },
    ConcurrentAssertion: { keyword: Str, sequence: Bool, spec: dialect.PropertySpec, ...actions },
    ExpectStatement: { spec: dialect.PropertySpec, ...actions },
    AssertionItem: { label: Id, assertion: _.Assertion },
    PropertyDeclaration: { ...assertion, variables: _.VariableDeclarations, spec: dialect.PropertySpec,
      labeled: Bool },
    SequenceDeclaration: { ...assertion, variables: _.VariableDeclarations, sequence: dialect.Property,
      labeled: Bool },
    LetDeclaration: { ...assertion, value: T },
    AssertionPort: { local: Bool, direction: Str, type: Types, name: Id, dimensions: _.Dimensions,
      value: dialect.Property },
    // clocking blocks (14)
    ClockingDeclaration: { scope: Str, name: Id, clock: dialect.EventControl, items: _.Items,
      labeled: Bool },
    DefaultSkew: { input: _.ClockingSkew, output: _.ClockingSkew },
    ClockingSignals: { direction: Str, input_skew: _.ClockingSkew, output_skew: _.ClockingSkew,
      signals: _.Signals },
    ClockingSignal: { name: Id, value: T },
    ClockingSkew: { edge: Str, delay: _.DelayControl },
    DefaultClocking: { name: Id },
    DefaultDisable: { condition: T },
    // coverage (19)
    CovergroupDeclaration: { extends: Bool, name: Id, ports: _.TfPorts, clock: _.Timing,
      sample: _.SampleFunction, items: _.Items, labeled: Bool },
    SampleFunction: { ports: _.TfPorts },
    CoverageOption: { target: T, value: T },
    Coverpoint: { label: Id, type: Types, expression: T, condition: T, items: _.Items },
    CoverageBins: { wildcard: Bool, keyword: Str, name: Id, array: Bool, size: T,
      initializer: _.BinsInitializer, condition: T },
    BinsValues: { values: _.Terms, filter: T },
    BinsTransitions: { sequences: _.TransitionSequences },
    TransitionSequence: { steps: _.TransitionSteps },
    TransitionStep: { values: _.Terms, operator: Str, count: dialect.Property },
    BinsDefault: { sequence: Bool },
    BinsExpression: { expression: T, filter: T },
    CoverCross: { label: Id, items: _.Terms, condition: T, body: _.Items },
    BinsSelection: { keyword: Str, name: Id, select: _.BinsSelect, condition: T },
    BinsOf: { target: T, intersect: _.Terms },
    BinaryBinsSelect: { left: _.BinsSelect, operator: Str, right: _.BinsSelect },
    NotBinsSelect: { operand: _.BinsSelect },
    ParenthesizedBinsSelect: { select: _.BinsSelect },
    MatchesBinsSelect: { select: _.BinsSelect, count: T },
    FilteredBinsSelect: { select: _.BinsSelect, filter: T },
    // timing controls (9.4)
    DelayControl: { value: T, fall: T, turnoff: T, step: Bool },  // step: `#1step`, of a clocking skew
    CycleDelay: { value: T },
    RepeatEventControl: { count: T, event: dialect.EventControl },
    BlockEventControl: { events: _.BlockEvents },
    BlockEvent: { keyword: Str, name: T },
  };
}

/** The schemas SystemVerilog's items and statements hold terms and helpers of, as `properties` reads them:
 * mbse-expressions' SystemVerilog family's. */
class _Dialect {
  readonly S: any;
  readonly Term: any;
  readonly Identifier: any;
  readonly Name: any;
  readonly AttributeInstance: any;
  readonly Types: any;
  readonly Dimension: any;
  readonly VariableDeclarator: any;
  readonly NamedType: any;
  readonly Pattern: any;
  readonly Property: any;
  readonly Constraint: any;
  readonly LoopVariable: any;
  readonly Directive: any;
  readonly EventControl: any;
  readonly PropertySpec: any;

  constructor(txn: any) {
    const family = txn.Expressions.SystemVerilog;
    const E = family.Expressions, Ty = family.Types, A = family.Assertions;
    [this.S, this.Term, this.Identifier, this.Name] = [txn.Schemas, E.Term, E.Identifier, E.Name];
    [this.AttributeInstance, this.Types, this.Dimension] = [E.AttributeInstance, Ty.Term, Ty.Dimension];
    [this.VariableDeclarator, this.NamedType] = [Ty.VariableDeclarator, Ty.NamedType];
    [this.Pattern, this.Property, this.Constraint] = [family.Patterns.Term, A.Term, family.Constraints.Term];
    [this.LoopVariable, this.Directive] = [family.Constraints.LoopVariable, family.Preprocessor.Term];
    [this.EventControl, this.PropertySpec] = [A.EventControl, A.PropertySpec];
  }
}

/** SystemVerilog's item, statement, clause and row kinds, their parts, its source text and its language's singleton,
 * upserted, and its group added to mbse-expressions' open union. */
export function install(txn: any): any {
  const S = txn.Schemas, F = txn.Programs.Framework;
  const dialect = new _Dialect(txn);
  const T = dialect.Term;

  /** An item, statement, clause or row kind: a value object refining `Statement` or `Clause` (a row, nothing), with
   * its own properties (`properties`), made within its spec, given the spec's symbols, and its line. */
  const kind = (name: string) => {
    const base = CLAUSES.includes(name) ? [F.Clause] : ROWS.includes(name) ? [] : [F.Statement];
    const line = base.length > 0 ? {} : { line: S.OfInt };
    return (_: any) => _[name].name(`${LANGUAGE}.${name}`).refines(base).properties({ ...line,
      ...properties(_, dialect)[name] });
  };

  const part = (name: string) => (_: any) =>
    _[name].name(`${LANGUAGE}.${name}`).properties(properties(_, dialect)[name]);

  /** A union of `branches`, each a tag and the schema it names, given the spec's symbols, and the language's error. */
  const union = (name: string, branches: (_: any) => readonly (readonly [string, any])[]) => (_: any) =>
    _[name].name(`${LANGUAGE}.${name}`).branches([
      ...branches(_).map(([tag, schema]) => (t: any) => t.name(tag).schema([schema])),
      (t: any) => t.name("error").schema([_.Error])]);

  const tags = (...names: readonly string[]) => (_: any): (readonly [string, any])[] =>
    names.map((name) => [name.toLowerCase(), _[name]] as const);

  /** A named container: a list, by index, of `element`. */
  const named = (name: string, element: (_: any) => any) => (_: any) =>
    _[name].name(`${LANGUAGE}.${name}`).index([S.OfInt]).element([element(_)]);

  return txn.uid("mbse.Programs.SystemVerilog/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
    .symbols({ Language: S.OfObject, SourceText: S.OfObject, Error: S.OfObject,
      Groups: S.OfUnion,  // mbse-expressions' open union
      ...Object.fromEntries(CONTAINERS.map((name) => [name, S.OfContainer])),
      ...Object.fromEntries(UNIONS.map((name) => [name, S.OfUnion])),
      ...Object.fromEntries([...KINDS, ...PARTS].map((name) => [name, S.OfObject])) })
    .spec([
      (_: any) => _.Language.name(`${LANGUAGE}.Language`).ref(true).singleton(LANGUAGE),
      (_: any) => _.SourceText.name(`${LANGUAGE}.SourceText`).ref(true).refines([F.File]).properties({
        items: _.Items }),
      (_: any) => _.Error.name(`${LANGUAGE}.Error`).refines([F.Error]).properties({ body: _.Items }),
      // the unions
      union("Item", tags(...ITEMS, ...STATEMENTS, ...LISTED)),
      union("Statement", tags(...STATEMENTS)),
      union("Port", tags(...PORTS)),
      union("Parameter", tags("ParameterDeclaration", "TypeParameterDeclaration")),
      union("Connection", (_: any) => [["expression", dialect.Types], ...tags("AttributedConnection",
        "WildcardConnection")(_)]),
      union("ModportMember", tags("ModportPort", "ModportSubroutine", "ModportClocking")),
      union("Prototype", tags("FunctionDeclaration", "TaskDeclaration")),
      union("Strength", tags("DriveStrength", "ChargeStrength", "PullStrength")),
      union("Timing", (_: any) => [...tags(...TIMINGS)(_), ["eventcontrol", dialect.EventControl]]),
      union("CaseClause", tags("CaseItem", "PatternCaseItem")),
      union("ForInit", (_: any) => [["variabledeclaration", _.VariableDeclaration], ["expression", T]]),
      union("Rule", tags("ConfigRule", ...LISTED)),
      union("ConfigClause", tags("ConfigLiblist", "ConfigUse")),
      union("UdpHeaderPort", (_: any) => [["udpport", _.UdpPort], ["identifier", dialect.Identifier],
        ["wildcardport", _.WildcardPort]]),
      union("Entry", tags("UdpEntry", ...LISTED)),
      union("TimingCheckArgument", (_: any) => [["expression", T], ["timingcheckevent", _.TimingCheckEvent]]),
      union("Assertion", tags("ConcurrentAssertion", "ImmediateAssertion")),
      union("ProductionItem", tags(...PRODUCTIONS)),
      union("BinsInitializer", tags(...INITIALIZERS)),
      union("BinsSelect", (_: any) => [...tags(...SELECTS)(_), ["expression", T]]),
      // the containers
      named("Items", (_: any) => _.Item), named("Ports", (_: any) => _.Port),
      named("Parameters", (_: any) => _.Parameter), named("Imports", (_: any) => _.ImportDeclaration),
      named("Terms", () => T), named("TypeTerms", () => dialect.Types),
      named("Dimensions", () => dialect.Dimension), named("Declarators", () => dialect.VariableDeclarator),
      named("Identifiers", () => dialect.Identifier), named("Attributes", () => dialect.AttributeInstance),
      named("ParamAssignments", (_: any) => _.ParamAssignment), named("TypeAssignments", (_: any) => _.TypeAssignment),
      named("ImportItems", (_: any) => _.ImportItem), named("DefParamAssignments", (_: any) => _.DefParamAssignment),
      named("ModportItems", (_: any) => _.ModportItem), named("ModportMembers", (_: any) => _.ModportMember),
      named("TfPorts", (_: any) => _.TfPort), named("Rules", (_: any) => _.Rule),
      named("ConfigCells", (_: any) => _.ConfigCell), named("Entries", (_: any) => _.Entry),
      named("UdpHeaderPorts", (_: any) => _.UdpHeaderPort), named("UdpPorts", (_: any) => _.UdpPort),
      named("SpecparamAssignments", (_: any) => _.SpecparamAssignment), named("Instances", (_: any) => _.Instance),
      named("Connections", (_: any) => _.Connection), named("GateInstances", (_: any) => _.GateInstance),
      named("CaseClauses", (_: any) => _.CaseClause), named("LoopVariables", () => dialect.LoopVariable),
      named("RandCaseItems", (_: any) => _.RandCaseItem), named("Productions", (_: any) => _.Production),
      named("ProductionRules", (_: any) => _.ProductionRule), named("ProductionItems", (_: any) => _.ProductionItem),
      named("ProductionCaseItems", (_: any) => _.ProductionCaseItem),
      named("AssertionPorts", (_: any) => _.AssertionPort),
      named("VariableDeclarations", (_: any) => _.VariableDeclaration),
      named("Signals", (_: any) => _.ClockingSignal), named("Constraints", () => dialect.Constraint),
      named("TransitionSequences", (_: any) => _.TransitionSequence),
      named("TransitionSteps", (_: any) => _.TransitionStep), named("BlockEvents", (_: any) => _.BlockEvent),
      named("NamedTypes", () => dialect.NamedType), named("ForInits", (_: any) => _.ForInit),
      named("TimingCheckArguments", (_: any) => _.TimingCheckArgument),
      // mbse-expressions' open union, given this grammar's group
      (_: any) => _.Groups.name("Expressions.SystemVerilog.Preprocessor.Group").branches([
        (t: any) => t.name("group").schema([_.Group])]),
      // the kinds and their parts, each with its properties (`properties`)
      ...KINDS.map((name) => kind(name)), ...PARTS.map((name) => part(name)),
    ])]))]);
}
