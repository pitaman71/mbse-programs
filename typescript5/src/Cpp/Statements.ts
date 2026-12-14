/**
 * Statements: C++'s statements, declarations, class members and their parts, C++17 to C++23, with the GNU extensions
 * mbse-programs 0.3 kept, as value objects, as the user decided for the port
 * ([Porting to the stabilized mbse-schemas and mbse-expressions](../../../docs/proposals/port/README.md#stage-3-the-whole-tree-as-values)):
 * "the whole AST is value objects". A source file, `Programs.Cpp.TranslationUnit`, is a `Programs.Framework.File`, a
 * reference object the workspace owns by its path, and holds its declarations and statements as one value, its `body`;
 * each statement and declaration kind refines `Programs.Framework.Statement`.
 *
 * As the user decided (stage 4, "2(a)"): "`Programs.C` defines its kinds; `Programs.Cpp` defines only what C++ adds, its
 * union listing C's kinds and its own, as mbse-expressions' C++ writers derive from C's". A C kind's properties hold C's
 * terms, which a C++ term is not (mbse-expressions' `Cpp` is a dialect of its own, with its own copy of each kind it
 * shares with C), so C's kinds are reused as mbse-expressions' C++ reuses C's: by name and by definition, each a kind
 * `Programs.Cpp.<Kind>` with C's properties (`Programs.C.Statements.properties`, the table C defines its kinds by), its
 * expressions C++'s terms. Shown that C's kinds hold C's terms, so that the schemas cannot be shared, and offered (a)
 * C++ reusing C's kinds by definition, one table of properties generating both languages' schemas, as built, (b) one
 * shared set of schemas over a union of C's and C++'s terms, or (c) mbse-expressions' `Cpp` dialect extending C's, the
 * user decided: "(a) is fine for now." `Programs.Cpp.Statement`, the union of its
 * statements, lists C's kinds and C++'s own, each tagged by its kind's name in lower case. Where C++'s grammar changes a C
 * kind, the kind is restated here with C++'s properties:
 *
 * - `IfStatement`: `constexpr`, `consteval` and `negated` (`if !consteval`, C++23, which has no condition), its
 *   `initializer` (C++17) and a `condition` that may declare (`Condition`);
 * - `SwitchStatement`: its `initializer`, and a `condition` that may declare; `WhileStatement` and `ForStatement`: a
 *   `condition` that may declare; a `for`'s and every other initializer an `InitStatement` (C++'s init-statement: a
 *   simple declaration, an alias declaration (C++23) or a term);
 * - `FunctionDefinition`: no K&R declarations, but its `virt_specifiers` (`override`, `final`), its trailing `requires`,
 *   a constructor's member `initializers`, and a `body` of `FunctionBody`: a block, a function-try-block (`TryStatement`),
 *   `= default` or `= delete`;
 * - `InitDeclarator`: its `initializer` C++'s (`Expressions.Cpp.Expressions.Initializer`: `= x`, `(x)` or `{x}`), and its
 *   trailing `requires`; `MemberDeclarator`: its `requires`, `virt_specifiers`, `pure` (`= 0`), `bitfield` and its
 *   default member `initializer` (C++20 after a bit-field).
 *
 * C++'s own statements and declarations: `RangeForStatement` (C++20's `initializer`), `CoReturnStatement`, `TryStatement`
 * with its `Handler`s, `EmptyDeclaration` (`;` where a declaration stands), `NamespaceDefinition` (its `NamespaceName`s,
 * nested and inline), `NamespaceAliasDefinition`, `UsingDirective`, `UsingDeclaration` (its `UsingDeclarator`s),
 * `UsingEnumDeclaration` (C++20), `AliasDeclaration`, `LinkageSpecification` (`extern "C"`, braced or not),
 * `TemplateDeclaration` (its parameters, mbse-expressions' `TemplateParameter`s, its `requires`, and the declaration it
 * templates, `Templated`; an explicit specialization has no parameters), `ExplicitInstantiation` (`extern` with
 * C++11's), `ConceptDefinition` (C++20), and C++20's modules: `ModuleDeclaration`, `GlobalModuleFragment`,
 * `PrivateModuleFragment`, `ImportDeclaration` and `ExportDeclaration`, named and with the properties 0.3's Ccpp gave
 * them (`Ccpp/Syntax.py`).
 *
 * Where a term holds statements or declarations, a property of the term holds them, as the user decided ("the crossover
 * should be modeled as a property of T_A"), each an open union of mbse-expressions' that `install` extends:
 *
 * - a lambda's and a GNU statement expression's `block`, of `Expressions.Cpp.Expressions.Block`, extended with
 *   `Programs.Cpp.CompoundStatement` (`compoundstatement`);
 * - a class's, a struct's or a union's `members`, of `Expressions.Cpp.Expressions.Members`, extended with
 *   `Programs.Cpp.MemberList` (`memberlist`), its member specification;
 * - a conditional directive's `group`, of `Expressions.C.Preprocessor.Group`, which C's install extends too, extended
 *   with `Programs.Cpp.Group` and `Programs.Cpp.MemberGroup`, tagged `cpp_group` and `cpp_membergroup` *(agent: C's
 *   tags, `group` and `membergroup`, are C's kinds', and a store holding C++ holds C's install too)*.
 *
 * Parts of the grammar:
 *
 * - **Clauses**, refining `Programs.Framework.Clause`: a `try`'s `catch` (`Handler`, its `parameter` and its `body`), which
 *   only a `try` holds and which holds statements.
 * - **Members**, the elements of a `MemberList` (`Programs.Cpp.Members`, of the union `Programs.Cpp.Member`): a
 *   `MemberDeclaration` (C's, its declarators C++'s `MemberDeclarator`s; a nested class, a friend, a constructor's or a
 *   conversion's declaration among them), a member function's `FunctionDefinition`, an `AccessSpecifier` (`public:`), a
 *   `UsingDeclaration`, a `UsingEnumDeclaration`, an `AliasDeclaration`, a `StaticAssertDeclaration`, a
 *   `TemplateDeclaration`, an `EmptyDeclaration`, a `Directive`, a `Comment` and an `Error`, in source order, each with
 *   its line.
 * - **Parts that hold no statement**, value objects of what holds them: C's (`InitDeclarator`, `MemberDeclarator`,
 *   `AsmOperand`, `MemberList`, `Group`, `MemberGroup`), and `MemberInitializer` (`member(args)`, `member{items}`, a
 *   pack's `...`), `NamespaceName`, `UsingDeclarator`, `DefaultedBody` and `DeletedBody`.
 * - **Directives and comments** are statements, as for C ("3(a)"); among an enumeration's enumerators they are C
 *   Preprocessor's own terms, as mbse-expressions' Cpp Types holds them.
 * - **Invalid syntax** is `Programs.Cpp.Error`, refining `Programs.Framework.Error`: its `text` as written and the
 *   statements recovered within it, its `body`, a branch `error` of each union.
 *
 * Each statement, clause and member has the line it begins on (`line`), absent where it was built rather than parsed. Run
 * `install` after `Programs.Framework.Model.install`, mbse-expressions' `Cpp`, `Cpp Types` and `C Preprocessor` installs
 * and `Programs.C.Statements.install`, each in a transaction of its own; run again, it writes nothing.
 */

import * as C from "../C/Statements.js";

export const LANGUAGE = "Programs.Cpp";

/** C's statement and declaration kinds, each a kind of C++'s by its name. */
export const REUSED: readonly string[] = C.STATEMENTS;
export const STATEMENTS: readonly string[] = [...REUSED,
  "RangeForStatement", "CoReturnStatement", "TryStatement", "EmptyDeclaration", "NamespaceDefinition",
  "NamespaceAliasDefinition", "UsingDirective", "UsingDeclaration", "UsingEnumDeclaration", "AliasDeclaration",
  "LinkageSpecification", "TemplateDeclaration", "ExplicitInstantiation", "ConceptDefinition", "ModuleDeclaration",
  "GlobalModuleFragment", "PrivateModuleFragment", "ImportDeclaration", "ExportDeclaration"];
export const CLAUSES: readonly string[] = ["Handler"];
export const MEMBERS: readonly string[] = ["MemberDeclaration", "AccessSpecifier"];
export const PARTS: readonly string[] = ["InitDeclarator", "MemberDeclarator", "MemberList", "Group", "MemberGroup",
  "AsmOperand", "MemberInitializer", "NamespaceName", "UsingDeclarator", "DefaultedBody", "DeletedBody"];
export const KINDS: readonly string[] = [...STATEMENTS, ...CLAUSES, ...MEMBERS];
/** The kinds and parts C++ adds to C's. */
export const OWN: readonly string[] = [...KINDS, ...PARTS].filter((kind) => ![...C.KINDS, ...C.PARTS].includes(kind));
/** C's kinds whose properties C++'s grammar changes, restated here. */
export const RESTATED: readonly string[] = ["IfStatement", "SwitchStatement", "WhileStatement", "ForStatement",
  "FunctionDefinition", "InitDeclarator", "MemberDeclarator"];
export const UNIONS: readonly string[] = ["Statement", "Member", "InitStatement", "Condition", "FunctionBody",
  "Templated"];
export const CONTAINERS: readonly string[] = ["Body", "Members", "Declarators", "MemberDeclarators", "Specifiers",
  "Attributes", "AsmOperands", "Terms", "Identifiers", "Strs", "Handlers", "MemberInitializers", "NamespaceNames",
  "UsingDeclarators", "TemplateParameters"];

/** The schemas C++'s statements hold expressions of, as `Programs.C.Statements.properties` reads them: C++'s, Cpp
 * Types' and C Preprocessor's. */
class _Dialect {
  readonly S: any;
  readonly Term: any;
  readonly Identifier: any;
  readonly Directive: any;
  readonly Specifier: any;
  readonly Declarator: any;
  readonly AttributeSpecifier: any;
  readonly Cpp: any;  // its other helpers: a name, an initializer, a parameter

  constructor(txn: any) {
    const Cpp = txn.Expressions.Cpp.Expressions;
    [this.S, this.Term, this.Identifier, this.Directive] = [txn.Schemas, Cpp.Term, Cpp.Identifier,
      txn.Expressions.C.Preprocessor.Term];
    [this.Specifier, this.Declarator, this.AttributeSpecifier] = [Cpp.Specifier, Cpp.Declarator, Cpp.AttributeSpecifier];
    this.Cpp = Cpp;
  }
}

/** Each kind's and part's own properties, in source order: C's (`Programs.C.Statements.properties`), but those C++
 * restates, and C++'s own, given the spec's symbols and C++'s schemas. */
export function properties(_: any, dialect: any): Record<string, Record<string, any>> {
  const S = dialect.S, T = dialect.Term, Identifier = dialect.Identifier, Declarator = dialect.Declarator;
  const Cpp = dialect.Cpp;
  const declaration = { attributes: _.Attributes, specifiers: _.Specifiers };
  return {
    ...C.properties(_, dialect),
    // C's kinds, as C++ has them
    IfStatement: { constexpr: S.OfBool, consteval: S.OfBool, negated: S.OfBool, initializer: _.InitStatement,
      condition: _.Condition, consequence: _.Statement, alternative: _.Statement },
    SwitchStatement: { initializer: _.InitStatement, condition: _.Condition, body: _.Statement },
    WhileStatement: { condition: _.Condition, body: _.Statement },
    ForStatement: { initializer: _.InitStatement, condition: _.Condition, increment: T, body: _.Statement },
    FunctionDefinition: { ...declaration, declarator: Declarator, virt_specifiers: _.Strs, requires: T,
      initializers: _.MemberInitializers, body: _.FunctionBody },
    InitDeclarator: { declarator: Declarator, initializer: Cpp.Initializer, requires: T },
    MemberDeclarator: { declarator: Declarator, requires: T, virt_specifiers: _.Strs, pure: S.OfBool, bitfield: T,
      initializer: Cpp.Initializer },
    // statements
    RangeForStatement: { initializer: _.InitStatement, declaration: _.SimpleDeclaration, range: T, body: _.Statement },
    CoReturnStatement: { value: T },
    TryStatement: { body: _.CompoundStatement, handlers: _.Handlers },
    Handler: { parameter: Cpp.Parameter, body: _.CompoundStatement },  // `catch (...)`: an ellipsis
    // declarations
    EmptyDeclaration: {},
    NamespaceDefinition: { inline: S.OfBool, attributes: _.Attributes, names: _.NamespaceNames, body: _.Body },
    NamespaceName: { inline: S.OfBool, name: Identifier },
    NamespaceAliasDefinition: { name: Identifier, target: Cpp.Name },
    UsingDirective: { attributes: _.Attributes, name: Cpp.Name },
    UsingDeclaration: { declarators: _.UsingDeclarators },
    UsingDeclarator: { typename_keyword: S.OfBool, name: Cpp.Name, pack: S.OfBool },
    UsingEnumDeclaration: { type: Cpp.Name },
    AliasDeclaration: { name: Identifier, attributes: _.Attributes, type: _.TypesTerm },
    LinkageSpecification: { language: S.OfStr, braced: S.OfBool, body: _.Body },
    TemplateDeclaration: { parameters: _.TemplateParameters, requires: T, declaration: _.Templated },
    ExplicitInstantiation: { extern: S.OfBool, declaration: _.SimpleDeclaration },
    ConceptDefinition: { name: Identifier, attributes: _.Attributes, constraint: T },
    MemberInitializer: { member: Cpp.Name, initializer: Cpp.Initializer, pack: S.OfBool },
    DefaultedBody: {}, DeletedBody: {},
    // modules: names dotted, as written (`std.core`)
    ModuleDeclaration: { export: S.OfBool, name: S.OfStr, partition: S.OfStr, attributes: _.Attributes },
    GlobalModuleFragment: {}, PrivateModuleFragment: {},
    ImportDeclaration: { export: S.OfBool, name: S.OfStr, partition: S.OfStr, header: S.OfStr, system: S.OfBool,
      attributes: _.Attributes },
    ExportDeclaration: { braced: S.OfBool, body: _.Body },
    // a class's members
    AccessSpecifier: { access: S.OfStr },
  };
}

/** C++'s statement, declaration and member kinds, their parts, its translation unit and its language's singleton,
 * upserted, and its compound statement, member list and groups added to mbse-expressions' open unions. */
export function install(txn: any): any {
  const S = txn.Schemas, F = txn.Programs.Framework;
  const dialect = new _Dialect(txn);
  const T = dialect.Term;

  /** A statement, clause or member kind: a value object refining `Statement` or `Clause` (a member, nothing), with its
   * own properties, and its line. */
  const kind = (name: string) => {
    const base = CLAUSES.includes(name) ? [F.Clause] : STATEMENTS.includes(name) ? [F.Statement] : [];
    const line = base.length > 0 ? {} : { line: S.OfInt };
    return (_: any) => _[name].name(`${LANGUAGE}.${name}`).refines(base).properties({ ...line,
      ...properties(_, dialect)[name] });
  };

  const part = (name: string) => (_: any) => _[name].name(`${LANGUAGE}.${name}`).properties(properties(_, dialect)[name]);

  /** A union of `branches`, each a tag and the schema it names, and the language's error. */
  const union = (name: string, branches: (_: any) => readonly (readonly [string, any])[]) => (_: any) =>
    _[name].name(`${LANGUAGE}.${name}`).branches([
      ...branches(_).map(([tag, schema]) => (t: any) => t.name(tag).schema([schema])),
      (t: any) => t.name("error").schema([_.Error])]);

  const tags = (...names: string[]) => (_: any): (readonly [string, any])[] =>
    names.map((name) => [name.toLowerCase(), _[name]] as const);

  /** A named container: a list, by index, of `element`. */
  const named = (name: string, element: (_: any) => any) => (_: any) =>
    _[name].name(`${LANGUAGE}.${name}`).index([S.OfInt]).element([element(_)]);

  return txn.uid("mbse.Programs.Cpp/1").mutations([(mu: any) => mu.upsert((u: any) => u.exists([(p: any) => p
    .symbols({ Language: S.OfObject, TranslationUnit: S.OfObject, Error: S.OfObject,
      Block: S.OfUnion, MemberLists: S.OfUnion, Groups: S.OfUnion,  // mbse-expressions' open unions
      TypesTerm: S.OfUnion,  // Cpp Types' `Term`, by name
      ...Object.fromEntries(CONTAINERS.map((name) => [name, S.OfContainer])),
      ...Object.fromEntries(UNIONS.map((name) => [name, S.OfUnion])),
      ...Object.fromEntries([...KINDS, ...PARTS].map((name) => [name, S.OfObject])) })
    .spec([
      (_: any) => _.Language.name(`${LANGUAGE}.Language`).ref(true).singleton(LANGUAGE),
      (_: any) => _.TranslationUnit.name(`${LANGUAGE}.TranslationUnit`).ref(true).refines([F.File]).properties({
        body: _.Body }),
      (_: any) => _.Error.name(`${LANGUAGE}.Error`).refines([F.Error]).properties({ body: _.Body }),
      (_: any) => _.TypesTerm.name("Expressions.Cpp.Types.Term"),
      // the unions and containers
      union("Statement", tags(...STATEMENTS)),
      union("Member", tags("MemberDeclaration", "FunctionDefinition", "AccessSpecifier", "UsingDeclaration",
        "UsingEnumDeclaration", "AliasDeclaration", "StaticAssertDeclaration", "TemplateDeclaration",
        "EmptyDeclaration", "Directive", "Comment")),
      union("InitStatement", (_: any) => [["simpledeclaration", _.SimpleDeclaration],
        ["aliasdeclaration", _.AliasDeclaration], ["expression", T]]),
      union("Condition", (_: any) => [["simpledeclaration", _.SimpleDeclaration], ["expression", T]]),
      union("FunctionBody", tags("CompoundStatement", "TryStatement", "DefaultedBody", "DeletedBody")),
      union("Templated", tags("SimpleDeclaration", "FunctionDefinition", "AliasDeclaration", "ConceptDefinition",
        "TemplateDeclaration", "MemberDeclaration")),
      named("Body", (_: any) => _.Statement), named("Members", (_: any) => _.Member),
      named("Declarators", (_: any) => _.InitDeclarator), named("MemberDeclarators", (_: any) => _.MemberDeclarator),
      named("Specifiers", () => dialect.Specifier),
      named("Attributes", () => dialect.AttributeSpecifier), named("AsmOperands", (_: any) => _.AsmOperand),
      named("Terms", () => T), named("Identifiers", () => dialect.Identifier),
      named("Strs", () => S.OfStr), named("Handlers", (_: any) => _.Handler),
      named("MemberInitializers", (_: any) => _.MemberInitializer),
      named("NamespaceNames", (_: any) => _.NamespaceName),
      named("UsingDeclarators", (_: any) => _.UsingDeclarator),
      named("TemplateParameters", () => dialect.Cpp.TemplateParameter),
      // mbse-expressions' open unions, given this grammar's compound statement, member list and groups
      (_: any) => _.Block.name("Expressions.Cpp.Expressions.Block").branches([
        (t: any) => t.name("compoundstatement").schema([_.CompoundStatement])]),
      (_: any) => _.MemberLists.name("Expressions.Cpp.Expressions.Members").branches([
        (t: any) => t.name("memberlist").schema([_.MemberList])]),
      (_: any) => _.Groups.name("Expressions.C.Preprocessor.Group").branches([
        (t: any) => t.name("cpp_group").schema([_.Group]),
        (t: any) => t.name("cpp_membergroup").schema([_.MemberGroup])]),
      // the kinds and their parts, each with its properties (`properties`)
      ...KINDS.map((name) => kind(name)), ...PARTS.map((name) => part(name)),
    ])]))]);
}
