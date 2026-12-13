/**
 * Statements: TypeScript 5's statements, declarations and their parts, 5.0 to 5.9, and the JavaScript they hold, as
 * value objects, as the user decided for the port
 * ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#stage-3-the-whole-tree-as-values)):
 * "the whole AST is value objects". A source file, `Programs.TypeScript5.Program`, is a `Programs.Framework.File`, a
 * reference object the workspace owns by its path, and holds its statements as one value, its `body`; each statement kind
 * refines `Programs.Framework.Statement`.
 *
 * Kinds follow typescript-estree, as mbse-programs 0.3 had them (`TypeScript/Syntax.py`) and mbse-expressions' TypeScript5
 * names its terms: the same kinds, with the same names and properties in source order, but for those whose names are
 * Python's keywords or clash with a kind's tag (`isAsync`, `isAwait`, `declarationKind`, `methodKind`, `moduleKind`), and
 * without what follows from the rest (`ExpressionStatement.directive`, `Program.sourceType`, `TSModuleDeclaration.global`)
 * or what typescript-estree keeps only for compatibility. A list of statements is a `Programs.TypeScript5.Body`, each
 * element a branch of the union `Programs.TypeScript5.Statement`, tagged by its kind's name in lower case
 * (`ifstatement`, `functiondeclaration`, `error`), as mbse-expressions' dialects tag theirs; a property that holds one
 * statement (`IfStatement.consequent`, `LabeledStatement.body`) holds a `Statement` itself.
 *
 * A statement's expressions are mbse-expressions' TypeScript family's terms, value objects its properties hold: a
 * `TypeScript5` term (`Expressions.TypeScript.TypeScript5.Term`) where an expression stands, a `TypeScript Types` term
 * (`Expressions.TypeScript.Types.Term`) where a type does, a `TypeScript Patterns` term
 * (`Expressions.TypeScript.Patterns.Term`) where a binding pattern does (a declarator's `id`, a catch clause's `param`, a
 * `for ... of`'s target), and the dialect's own helpers (`TSTypeAnnotation`, `TSTypeParameterDeclaration`,
 * `TSTypeParameterInstantiation`, `Decorator`, `TSClassImplements`). Where a term holds statements, a property of the term
 * holds them, as the user decided ("the crossover should be modeled as a property of T_A"): a function's and an arrow's
 * `block`, of mbse-expressions' open union `Expressions.TypeScript.TypeScript5.Block`, which `install` extends with
 * `Programs.TypeScript5.BlockStatement` (`blockstatement`); a class expression's `classBody`, of
 * `Expressions.TypeScript.TypeScript5.ClassBody`, which it extends with `Programs.TypeScript5.ClassBody` (`classbody`).
 *
 * Parts of the grammar:
 *
 * - **Clauses**, refining `Programs.Framework.Clause`: a `switch`'s case (`SwitchCase`, its `consequent` statements) and a
 *   `try`'s `catch` (`CatchClause`), each allowed only within its statement and holding statements; a class's static
 *   block (`StaticBlock`) too *(agent: it holds statements and stands only in a class body)*.
 * - **Class members**, the elements of a `ClassBody` (`Programs.TypeScript5.ClassElement`): methods and accessors
 *   (`MethodDefinition`, `TSAbstractMethodDefinition`, each its `value` a function expression whose `block` holds its
 *   statements), fields (`PropertyDefinition`, `TSAbstractPropertyDefinition`, `AccessorProperty`,
 *   `TSAbstractAccessorProperty`), `StaticBlock`, `TSIndexSignature` (`TypeScript Types`'), comments and errors, in source
 *   order. Each member but a static block and an index signature is a value with its `line`, refining nothing of the
 *   framework's *(agent: a member that holds no statement of its own is no clause, VOC-032)*.
 * - **Parts that hold no statement**, value objects of what holds them: a declaration's `VariableDeclarator`s, an
 *   import's specifiers (`ImportSpecifier`, `ImportDefaultSpecifier`, `ImportNamespaceSpecifier`) and attributes
 *   (`ImportAttribute`), an export's specifiers (`ExportSpecifier`), an interface's heritage (`TSInterfaceHeritage`) and
 *   body (`TSInterfaceBody`, its members `TypeScript Types`' `TypeElement`s), an enum's body and members (`TSEnumBody`,
 *   `TSEnumMember`), a namespace's block (`TSModuleBlock`), and an import-equals' external reference
 *   (`TSExternalModuleReference`).
 * - **Where a grammar position takes either of two**, a union of them: a `for`'s `init`
 *   (`Programs.TypeScript5.ForInit`: a `variabledeclaration`, or a term, `expression`), a `for ... in`'s or `for ... of`'s
 *   `left` (`ForLeft`: a `variabledeclaration`, or a pattern, `pattern`), an export default's `declaration`
 *   (`DefaultDeclaration`: a `statement`, or a term, `expression`), an import's specifiers (`ImportClause`), a module's
 *   name (`ModuleName`: an `identifier` or a `literal`, or a `tsqualifiedname`), and an import-equals' reference
 *   (`ModuleReference`) *(agent, each)*.
 * - **Comments** are statements (`Comment`, its `text` without its delimiters, `block` where written `/* *\/`, `trailing`
 *   where it ends the line of what is before it), where statements, class members and enum members are listed;
 *   elsewhere they are dropped, as 0.3 dropped them. An interface's are `TypeScript Types`' own `Comment`.
 * - **Invalid syntax** is `Programs.TypeScript5.Error`, refining `Programs.Framework.Error`: its `text` as written, and
 *   the statements recovered within it, its `body`. It may stand wherever a statement, a clause or a class member may, a
 *   branch `error` of each union *(agent)*.
 *
 * Each statement, clause and member has the line it begins on (`line`), absent where it was built rather than parsed. Run
 * `install` after `Programs.Framework.Model.install` and mbse-expressions' `TypeScript5`, `TypeScript Types`, `TypeScript
 * Patterns` and `TypeScript RegExp` installs, each in a transaction of its own; run again, it writes nothing.
 */

export const LANGUAGE = "Programs.TypeScript5";

export const STATEMENTS: readonly string[] = [
  "Comment", "ExpressionStatement", "BlockStatement", "EmptyStatement", "DebuggerStatement", "WithStatement",
  "ReturnStatement", "LabeledStatement", "BreakStatement", "ContinueStatement", "IfStatement", "SwitchStatement",
  "ThrowStatement", "TryStatement", "WhileStatement", "DoWhileStatement", "ForStatement", "ForInStatement",
  "ForOfStatement", "VariableDeclaration", "FunctionDeclaration", "TSDeclareFunction", "ClassDeclaration",
  "ImportDeclaration", "ExportNamedDeclaration", "ExportDefaultDeclaration", "ExportAllDeclaration",
  "TSImportEqualsDeclaration", "TSExportAssignment", "TSNamespaceExportDeclaration", "TSTypeAliasDeclaration",
  "TSInterfaceDeclaration", "TSEnumDeclaration", "TSModuleDeclaration"];
export const CLAUSES: readonly string[] = ["SwitchCase", "CatchClause", "StaticBlock"];
export const MEMBERS: readonly string[] = ["MethodDefinition", "TSAbstractMethodDefinition", "PropertyDefinition",
  "TSAbstractPropertyDefinition", "AccessorProperty", "TSAbstractAccessorProperty"];
export const PARTS: readonly string[] = ["ClassBody", "VariableDeclarator", "ImportSpecifier", "ImportDefaultSpecifier",
  "ImportNamespaceSpecifier", "ImportAttribute", "ExportSpecifier", "TSInterfaceHeritage", "TSInterfaceBody",
  "TSEnumBody", "TSEnumMember", "TSModuleBlock", "TSExternalModuleReference"];
export const KINDS: readonly string[] = [...STATEMENTS, ...CLAUSES, ...MEMBERS];
export const UNIONS: readonly string[] = ["Statement", "Case", "Handler", "ClassElement", "EnumElement", "ForInit",
  "ForLeft", "DefaultDeclaration", "ImportClause", "ModuleName", "ModuleReference"];
export const CONTAINERS: readonly string[] = ["Body", "Cases", "ClassElements", "EnumElements", "Declarators",
  "ImportClauses", "ImportAttributes", "ExportSpecifiers", "Heritages", "Decorators", "Implements", "TypeElements",
  "Parameters"];

/** TypeScript 5's statement kinds, their parts, its program and its language's singleton, upserted, and its block and
 * class body added to mbse-expressions' open unions. */
export function install(txn: any): any {
  const S = txn.Schemas, F = txn.Programs.Framework;
  const TS = txn.Expressions.TypeScript;
  const E = TS.TypeScript5, Ty = TS.Types, Pt = TS.Patterns;
  const T = E.Term, TypeTerm = Ty.Term, PatternTerm = Pt.Term;
  const Identifier = E.Identifier, Literal = E.Literal;
  const Annotation = E.TSTypeAnnotation, Parameters = E.TSTypeParameterDeclaration;
  const Arguments = E.TSTypeParameterInstantiation;

  /** A statement, clause or member kind: a value object refining `Statement` or `Clause` (a member, nothing), with its
   * own properties, made within its spec, given the spec's symbols, and its line. */
  const kind = (name: string, properties: (_: any) => Record<string, any> = () => ({})) => {
    const base = CLAUSES.includes(name) ? [F.Clause] : STATEMENTS.includes(name) ? [F.Statement] : [];
    const line = base.length > 0 ? {} : { line: S.OfInt };
    return (_: any) => _[name].name(`${LANGUAGE}.${name}`).refines(base).properties({ ...line, ...properties(_) });
  };

  const part = (name: string, properties: (_: any) => Record<string, any>) => (_: any) =>
    _[name].name(`${LANGUAGE}.${name}`).properties(properties(_));

  /** A union of `branches`, each a tag and the schema it names, given the spec's symbols, and the language's error. */
  const union = (name: string, branches: (_: any) => readonly (readonly [string, any])[]) => (_: any) =>
    _[name].name(`${LANGUAGE}.${name}`).branches([
      ...branches(_).map(([tag, schema]) => (t: any) => t.name(tag).schema([schema])),
      (t: any) => t.name("error").schema([_.Error])]);

  const tags = (...names: string[]) => (_: any): (readonly [string, any])[] =>
    names.map((name) => [name.toLowerCase(), _[name]] as const);

  /** A named container: a list, by index, of `element`. */
  const named = (name: string, element: (_: any) => any) => (_: any) =>
    _[name].name(`${LANGUAGE}.${name}`).index([S.OfInt]).element([element(_)]);

  /** A function declaration's properties; a `declare`d one has no body. */
  const fn = (_: any): Record<string, any> => ({ isAsync: S.OfBool, generator: S.OfBool, id: Identifier,
    typeParameters: Parameters, params: _.Parameters, returnType: Annotation });

  /** What a class member's modifiers and key are. */
  const member = (_: any): Record<string, any> => ({ decorators: _.Decorators, accessibility: S.OfStr, static: S.OfBool,
    override: S.OfBool });

  const field = (_: any): Record<string, any> => ({ ...member(_), declare: S.OfBool, readonly: S.OfBool,
    computed: S.OfBool, key: T, optional: S.OfBool, definite: S.OfBool, typeAnnotation: Annotation, value: T });

  const method = (_: any): Record<string, any> => ({ ...member(_), methodKind: S.OfStr, computed: S.OfBool, key: T,
    optional: S.OfBool, value: T });

  const loop = (_: any): Record<string, any> => ({ left: _.ForLeft, right: T, body: _.Statement });

  return txn.uid("mbse.Programs.TypeScript5/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
    .symbols({ Language: S.OfObject, Program: S.OfObject, Error: S.OfObject, Block: S.OfUnion,
      ClassBodies: S.OfUnion,  // mbse-expressions' open unions, extended
      ...Object.fromEntries(CONTAINERS.map((name) => [name, S.OfContainer])),
      ...Object.fromEntries(UNIONS.map((name) => [name, S.OfUnion])),
      ...Object.fromEntries([...KINDS, ...PARTS].map((name) => [name, S.OfObject])) })
    .spec([
      (_: any) => _.Language.name(`${LANGUAGE}.Language`).ref(true).singleton(LANGUAGE),
      (_: any) => _.Program.name(`${LANGUAGE}.Program`).ref(true).refines([F.File]).properties({
        hashbang: S.OfStr, body: _.Body }),
      (_: any) => _.Error.name(`${LANGUAGE}.Error`).refines([F.Error]).properties({ body: _.Body }),
      // the unions and containers
      union("Statement", tags(...STATEMENTS)),
      union("Case", tags("SwitchCase")),
      union("Handler", tags("CatchClause")),
      union("ClassElement", (_) => [...tags(...MEMBERS, "StaticBlock", "Comment")(_),
        ["tsindexsignature", Ty.TSIndexSignature] as const]),
      union("EnumElement", tags("TSEnumMember", "Comment")),
      union("ForInit", (_) => [["variabledeclaration", _.VariableDeclaration], ["expression", T]]),
      union("ForLeft", (_) => [["variabledeclaration", _.VariableDeclaration], ["pattern", PatternTerm]]),
      union("DefaultDeclaration", (_) => [["statement", _.Statement], ["expression", T]]),
      union("ImportClause", tags("ImportSpecifier", "ImportDefaultSpecifier", "ImportNamespaceSpecifier")),
      union("ModuleName", () => [["identifier", Identifier], ["literal", Literal],
        ["tsqualifiedname", Ty.TSQualifiedName]]),
      union("ModuleReference", (_) => [["identifier", Identifier], ["tsqualifiedname", Ty.TSQualifiedName],
        ["tsexternalmodulereference", _.TSExternalModuleReference]]),
      named("Body", (_) => _.Statement), named("Cases", (_) => _.Case),
      named("ClassElements", (_) => _.ClassElement), named("EnumElements", (_) => _.EnumElement),
      named("Declarators", (_) => _.VariableDeclarator), named("ImportClauses", (_) => _.ImportClause),
      named("ImportAttributes", (_) => _.ImportAttribute),
      named("ExportSpecifiers", (_) => _.ExportSpecifier), named("Heritages", (_) => _.TSInterfaceHeritage),
      named("Decorators", () => E.Decorator), named("Implements", () => E.TSClassImplements),
      named("TypeElements", () => Ty.TypeElement), named("Parameters", () => PatternTerm),
      // mbse-expressions' open unions, given this grammar's block and class body
      (_: any) => _.Block.name("Expressions.TypeScript.TypeScript5.Block").branches([
        (t: any) => t.name("blockstatement").schema([_.BlockStatement])]),
      (_: any) => _.ClassBodies.name("Expressions.TypeScript.TypeScript5.ClassBody").branches([
        (t: any) => t.name("classbody").schema([_.ClassBody])]),
      // statements
      kind("Comment", () => ({ text: S.OfStr, block: S.OfBool, trailing: S.OfBool })),
      kind("ExpressionStatement", () => ({ expression: T })),
      kind("BlockStatement", (_) => ({ body: _.Body })),
      kind("EmptyStatement"), kind("DebuggerStatement"),
      kind("WithStatement", (_) => ({ object: T, body: _.Statement })),
      kind("ReturnStatement", () => ({ argument: T })),
      kind("LabeledStatement", (_) => ({ label: Identifier, body: _.Statement })),
      kind("BreakStatement", () => ({ label: Identifier })),
      kind("ContinueStatement", () => ({ label: Identifier })),
      kind("IfStatement", (_) => ({ test: T, consequent: _.Statement, alternate: _.Statement })),
      kind("SwitchStatement", (_) => ({ discriminant: T, cases: _.Cases })),
      kind("SwitchCase", (_) => ({ test: T, consequent: _.Body })),
      kind("ThrowStatement", () => ({ argument: T })),
      kind("TryStatement", (_) => ({ block: _.BlockStatement, handler: _.Handler, finalizer: _.BlockStatement })),
      kind("CatchClause", (_) => ({ param: PatternTerm, body: _.BlockStatement })),
      kind("WhileStatement", (_) => ({ test: T, body: _.Statement })),
      kind("DoWhileStatement", (_) => ({ body: _.Statement, test: T })),
      kind("ForStatement", (_) => ({ init: _.ForInit, test: T, update: T, body: _.Statement })),
      kind("ForInStatement", loop),
      kind("ForOfStatement", (_) => ({ isAwait: S.OfBool, ...loop(_) })),
      // declarations
      kind("VariableDeclaration", (_) => ({ declare: S.OfBool, declarationKind: S.OfStr,
        declarations: _.Declarators })),
      part("VariableDeclarator", () => ({ id: PatternTerm, definite: S.OfBool, init: T })),
      kind("FunctionDeclaration", (_) => ({ ...fn(_), body: _.BlockStatement })),
      kind("TSDeclareFunction", (_) => ({ declare: S.OfBool, ...fn(_) })),
      kind("ClassDeclaration", (_) => ({
        decorators: _.Decorators, declare: S.OfBool, abstract: S.OfBool, id: Identifier,
        typeParameters: Parameters, superClass: T, superTypeArguments: Arguments,
        implements: _.Implements, body: _.ClassBody })),
      part("ClassBody", (_) => ({ body: _.ClassElements })),
      kind("StaticBlock", (_) => ({ body: _.Body })),
      kind("MethodDefinition", method), kind("TSAbstractMethodDefinition", method),
      kind("PropertyDefinition", field), kind("TSAbstractPropertyDefinition", field),
      kind("AccessorProperty", field), kind("TSAbstractAccessorProperty", field),
      // modules
      kind("ImportDeclaration", (_) => ({ importKind: S.OfStr, phase: S.OfStr, specifiers: _.ImportClauses,
        source: Literal, attributes: _.ImportAttributes })),
      part("ImportSpecifier", () => ({ importKind: S.OfStr, imported: T, local: Identifier })),
      part("ImportDefaultSpecifier", () => ({ local: Identifier })),
      part("ImportNamespaceSpecifier", () => ({ local: Identifier })),
      part("ImportAttribute", () => ({ key: T, value: Literal })),
      kind("ExportNamedDeclaration", (_) => ({ exportKind: S.OfStr, declaration: _.Statement,
        specifiers: _.ExportSpecifiers, source: Literal, attributes: _.ImportAttributes })),
      part("ExportSpecifier", () => ({ exportKind: S.OfStr, local: T, exported: T })),
      kind("ExportDefaultDeclaration", (_) => ({ declaration: _.DefaultDeclaration })),
      kind("ExportAllDeclaration", (_) => ({ exportKind: S.OfStr, exported: T, source: Literal,
        attributes: _.ImportAttributes })),
      kind("TSImportEqualsDeclaration", (_) => ({ importKind: S.OfStr, id: Identifier,
        moduleReference: _.ModuleReference })),
      part("TSExternalModuleReference", () => ({ expression: Literal })),
      kind("TSExportAssignment", () => ({ expression: T })),
      kind("TSNamespaceExportDeclaration", () => ({ id: Identifier })),
      // TypeScript's declarations
      kind("TSTypeAliasDeclaration", () => ({ declare: S.OfBool, id: Identifier, typeParameters: Parameters,
        typeAnnotation: TypeTerm })),
      kind("TSInterfaceDeclaration", (_) => ({ declare: S.OfBool, id: Identifier, typeParameters: Parameters,
        extends: _.Heritages, body: _.TSInterfaceBody })),
      part("TSInterfaceHeritage", () => ({ expression: T, typeArguments: Arguments })),
      part("TSInterfaceBody", (_) => ({ body: _.TypeElements })),
      kind("TSEnumDeclaration", (_) => ({ declare: S.OfBool, const: S.OfBool, id: Identifier, body: _.TSEnumBody })),
      part("TSEnumBody", (_) => ({ members: _.EnumElements })),
      part("TSEnumMember", () => ({ line: S.OfInt, computed: S.OfBool, id: T, initializer: T })),
      kind("TSModuleDeclaration", (_) => ({ declare: S.OfBool, moduleKind: S.OfStr, id: _.ModuleName,
        body: _.TSModuleBlock })),
      part("TSModuleBlock", (_) => ({ body: _.Body })),
    ])]))]);
}
