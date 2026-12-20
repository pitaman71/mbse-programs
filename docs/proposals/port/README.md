<!-- nav -->
[← FEA-008: expressive program models](../../../../mbse-basis/docs/features/FEA-008.md) · [Home](../../../README.md)

# Porting to the stabilized mbse-schemas and mbse-expressions (a proposal, for review)

mbse-programs no longer imports against its siblings as they stand. mbse-schemas' store overhaul is done, and its step 5
ports the dependents: "If we do not have a step 5 defined yet, it should be focused on porting all of the `mbse-*`
dependencies over to the stabilized `mbse-schemas`" (mbse-schemas, [Store overhaul](../../../../mbse-schemas/docs/proposals/store-overhaul/README.md),
Decided, 26). Step 5 names this repository: "mbse-programs' corpora become Reachable transactions", and orders the
work: "mbse-expressions first, which the others depend on; then mbse-patterns and mbse-programs; mbse-codegen-python
last". mbse-expressions is ported and released (0.7.0). This proposes how mbse-programs follows, onto mbse-schemas
0.26.5 and mbse-expressions 0.7.0, and asks what only the user can decide. No code is written until it is decided.

## Where it stands

mbse-programs 0.3.28 pins mbse-schemas 0.10.0 and mbse-expressions 0.5.4. Against today's siblings (mbse-schemas
0.26.5 at `bf7c675`, mbse-expressions 0.7.0 at `ce3a3cc`), checked in a throwaway environment:

- **Python fails at import, in every module**: `Framework/Syntax.py` imports `Visitors.Native`, which is gone. Past
  that, it fails at module scope building `Programs.Children` outside a store
  (`Schemas.OfRelation.Builder()...links("parent", "child")`: a `TypeError` from `_AdjacencyMember.__call__`).
- **TypeScript fails to type-check**: 38 errors, 35 in `Framework/Syntax.ts`, 2 in `Conformance/write.ts`, 1 in
  `Verilog/_Reader.ts`. The bridges type-check only because they read terms as `any`; they fail when run.

What it uses that is gone or changed, by module (Python / TypeScript):

| Module | Lines | What fails |
|---|---|---|
| `Framework.Syntax` | 1,074 / 1,276 | Schemas built outside a store, at import: one meta-schema per kind (701 kinds), `Programs.Children`, one union per language (3 sites / 3). `OfStore` subclasses `Stores.Catalog` and calls `register`, which is gone (2 / 2). The reverse protocol: `accept`, `identify`, `Visitable` (6 / 8), superseded by [PRI-004: one visitor protocol per kind](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-004). Its builders, entries and links implement the 0.10 visitor types, `Visitors.OfNative`, `OfLink`, `OfIndexed`, `Visitable`, `Callback` (27 / 34 references), and attributes are declared `as_native` (9 / 13), now `Schemas.OfScalar` and its five basic scalars |
| `Conformance.write`, `Verilog.read` / `Verilog._Reader` | 111 / 79 + reader | `JSON.ToJSON(LANGUAGE.Builders).Reachable(Kind.Schema, tree)`: the old Reachable format, over a catalog and a plain object, where 0.26.5 takes a store and a `Readers.OfObject` and writes one transaction (3 / 2). The Verilog reader sends trees from Python to TypeScript this way |
| `Bridges.Python`, `Bridges.Verilog` | 667 / 736 | Read terms as 0.5.4's objects: `term.KIND`, `term.left`, ..., under 0.5.4's kind names (`constant`, `name`, `identifier`). In 0.7.0 a term is a nested value read through `Terms.kind_of` and `Terms.form`, and a dialect reuses the framework's `literal`, `variable` and `let`. Writers stay (38 calls / 38), but give specs written in a transaction, not terms. The vocabularies they check (`Domains.COMPARE`, `BINOP`, `UNARY`, `BINARY`) and `Text.ToText` stay. The Python dialect gained `list` and `mapping`, which have no counterpart in the bridge |
| Parsers, printers, `Definitions`, `Transpilers.TypeScriptToPython` | about 21,000 / 21,000 | Nothing from the siblings directly: they fail through `Framework.Syntax`. But they are written against today's plain, mutable syntax nodes: about 880 direct constructions in the parsers (Ccpp 206, Python 124, TypeScript 208, Verilog 343), about 430 `isinstance` dispatches in the printers, about 100 in definitions, and 122 with 188 builder calls in the transpiler; definitions, `Parents`, validation and `fold` key by a node's identity (`id(node)`) |

Not used, so not affected: `Bindings`, `Schemas.Form`, `properties_of`, `ListRecord`, `entries_of`,
`Comparison.OfNative`, `FromFunction`, terms' `domain`s and `Domains.register`. `Repr` and `Errors` (TypeScript) still
exist.

**How syntax nodes are modeled today.** Every language alike: a kind is a hand-written class (Python: typed
annotations; TypeScript: a `SPEC` of property constructors), plain and mutable, compared by identity, in categories
by subclassing. Each kind gets a meta-schema, a reference object schema `Programs.<Language>.<Kind>` tagged `kind`, one
property per attribute; children are entries of the relation `Programs.Children` (`parent`, `child`, `property`,
`index`). Builders (`LANGUAGE.Builders.<Kind>()`, `create`/`clone`/`update`) are mbse-programs' own, implementing the
0.10 visitor protocol. Ccpp has 171 kinds in 17 categories, Python 86 in 4, TypeScript 163 in 6, Verilog 281 in 18:
1,741 properties in all. `Definitions` (`Entity`, `Scope`, `Program`) are plain classes too, keyed by node identity.
[PRI-018: no model needs code to read or write](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-018) forbids both, and the open item on
[PRI-004: one visitor protocol per kind](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-004) beyond mbse-schemas (Principles, Open items) names
`LANGUAGE.Builders.<Kind>()` as still to move.

**What depends on mbse-expressions.** Only `Bridges` ([CAP-089: Python expressions bridged to Python source](../../../../mbse-basis/docs/capabilities/CAP-089.md),
[CAP-090: SystemVerilog expressions bridged to Verilog source](../../../../mbse-basis/docs/capabilities/CAP-090.md)), their
suites BRG and BRV, tutorials 8 and 9 and the skill. Tutorials 8 and 9 also build a `Shipment` schema outside a store
(`Proxies.OfStore().register`), read `.data` off writers, take a translator's result as a term, and make `this` the
constraint's subject (`E.variable("this")`), as do BRG-01, BRG-03, BRG-07, the BRV cases and the skill.

**Tests, tutorials, corpora, skill.**

- Tests: 22 suites, 224 cases a language. On removed API directly: SYN (11; SYN-03, SYN-05 and SYN-06 are about
  meta-schemas, the visitor protocol and snapshots), CONF (3), VLGRD (31, through the reader's exchange), BRG (7) and
  BRV (7), with 156 writer calls a language, SKL (3). The rest (PRS, PRT, DEF, PY*, TS*, TRN, VLG, VLGPRT, VLGDEF) use
  mbse-programs' own API, and change only as the node API does.
- Tutorials: 9 a language. 6 writes trees on the wire (Reachable); 8 and 9 are the bridges'; 1 to 5 and 7 use
  mbse-programs' API only.
- Corpora: in each of `conformance/python3` and `conformance/typescript5`, 4 grammars (plain data from `grammar()`,
  not the wire), 5 printed sources, and 5 snapshots in the old Reachable format, every one to regenerate: `cpp20`
  1,824 nodes, `python314` 1,181, `typescript59` 1,223, `typescript59-jsx` 118, `systemverilog2023` 3,321. The 8
  transpiled programs (24 files) do not touch the wire.
- Skill: `SKILL.md` and 4 references, copied into both packages (SKL-01); its 2 complete programs (SKL-02) write
  Reachable and use `this`.
- Dependents: mbse-codegen-python pins mbse-programs 0.3.28, and builds through `Framework.Syntax` and Python's syntax
  nodes ([CAP-027: Python3 source generated from schemas](../../../../mbse-basis/docs/capabilities/CAP-027.md)).

**Cost, measured.** In 0.26.5 (Python), a tree of nested value objects, built through the builders in one transaction:
2,044 nodes in 0.11 s, written as a Reachable transaction in 0.15 s and read back in 0.16 s; 6,138 nodes in 0.50,
0.40 and 0.46 s. A store takes about 25 ms to make. The largest corpus tree is 3,321 nodes.

**Unmerged branches.** None holds unmerged work: `batch4/conventions`, `priorities-drain` and `no-prepass` are merged
into `origin/main`, and `overhauls/meta-schemas` has no commit beyond it, so this repository's half of mbse-schemas'
meta-schemas overhaul was never made. No earlier port or overhaul work exists.

## Decided elsewhere, that applies

- **Schemas are defined in installs, in transactions.** "Every schema is defined in a module-scope `install(txn)`, a
  transaction that upserts it" ([CAP-115: schemas defined by idempotent installs](../../../../mbse-basis/docs/capabilities/CAP-115.md#decided));
  the dependents move to installs in their port ("install D7", there). An install and what uses it are separate
  transactions ([CAP-124: writes all-or-nothing in transactions](../../../../mbse-basis/docs/capabilities/CAP-124.md#decided)).
- **The corpora become Reachable transactions** (Store overhaul, step 5, above), one-transaction documents
  ([CAP-128: graphs sent as one-transaction documents](../../../../mbse-basis/docs/capabilities/CAP-128.md)), which
  names this repository's corpora and its Verilog reader among their uses.
- **Model first**, for mbse-expressions: "yes" to "the framework and each dialect defined by installs, terms stored in
  the store, the cases rewritten to it" ([its port](../../../../mbse-expressions/docs/proposals/port/README.md#decided),
  Decided, 1). Backed by [CAP-282: no model needs bespoke schema-aware code to read or write](../../../../mbse-basis/docs/capabilities/README.md#CAP-282):
  "No model should need bespoke schema-aware code to read or write. Use mbse-schemas built-in serialization support."
- **Terms are nested value objects of a union**: "there was some back and forth but I have landed on terms as value
  objects" (there, Decided, 2026-10-29), held by a reference object, their root (Decided, 2). Dialects extend the union
  by schema extension: "refinement has been superseded by schema extension", and "ah, schema *extension* is the
  preferred form" ([its API](../../../../mbse-expressions/docs/proposals/port/API.md), Settled in stage 3).
- **No domain on terms; domain inference deferred**: "Terms do not designate their schema. Whatever reference object owns
  the root term must specify its schema", and evaluation does without, "as that involves building a type inference
  system which should be a follow-up capability" (its port, Stage 3, Decided, 1 and 2).
- **Each dialect a singleton by name, owning its vocabulary**: "yes, each dialect has a singleton by name" (its API,
  Settled in stage 3, 16), owning its domains through `Expressions.Framework.Defines` (Decided, 4). Other dialects'
  vocabularies as data are a follow-up (its API, 28).
- **`FromFunction` and free references removed; no `this`**: "Honestly FromExpression is not that important. Let's
  just remove that capability entirely"; "I had not envisioned that Expressions.FromFunction would support free
  references at all"; "There is no 'this' convention", and "I don't even want the tutorials introducing 'this' as a
  convention" (its port, Decided, 2026-10-30).
- **Writers stay until mbse-codegen-python moves off them**, then go (its port, Decided, 10 and 2026-10-29).
- **"Never guess the schema"**: what a value is, is never inferred from the shape of its data ([PRI-025: never guess the schema](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-025)).
- **"Never use wire format in examples"** (Store overhaul, 4f, "A transaction on the wire is its expression, nested").
- **"Do not invent another DSL by wrapping builder syntax"**: models are written in the builders' fluent syntax
  itself ([PRI-019: fluent builder syntax](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-019)).

## Decided

The user's consolidated statement (2026-11-02), the decision of record; the entries after it record how it was
reached:

> `mbse-programs` creates language dialects each of which supports
> a major version of a target language and all of the minor versions
> in it, such as Python3 or Typescript5. This means each language
> dialect must correctly handle the closure of syntaxes across minor 
> versions such as 3.11 - 3.14. 
>
> The `mbse-schema` definitions must cover every kind of node 
> of any possible AST in the standards.
>
> A syntax node is a model. 
>
> Files, scopes, and statements should be owned reference objects. 
>
> Expression terms are value objects. 
>
> `mbse-programs` will have a framework of base models that are
> language/dialect independent:
>
> ```python3
> OBJECT Programs.Framework.Provenance # captures file name, path, repository link and hash, etc.
> OBJECT Programs.Framework.File # represents a file or translation unit
> RELATION Programs.Framework.HasProvenance(file, provenance)
> OBJECT Programs.Framework.Statement # represents a statement within a file
> RELATION Programs.Framework.HasLocation(statement, file, line)
> RELATION Programs.Framework.HasParent(stmt1, stmt2)
> ```
>
>
> `mbse-programs` should make
> use of `mbse-expressions.Dialects.<lang_ver>.Expression`. Yes, this
> means the expression dialect must completely cover the AST. Rather
> than using schema-extension, if there are any gaps in the dialect
> as modeled in `mbse-expressions.Dialects.<lang_ver>`, they should
> be added into `mbse-expressions`. There is no reason for an
> expression dialect to exist that is ia subset of the corresponding
> node of AST in the real langauge.
>
> Syntax tagging (for example between a file and a statement) should 
> be clear based on the relation name which may hint at or take on the
> syntax element name.
>
> Growth by extension is natural when relations are used and because
> schema extension is explicitly supported in `mbse-schemas`.
>
> `mbse-programs` typically uses a "native parser" or "tree walker"
> that conforms to and tracks evolution of publish standards. To
> the degree that the chosen "native parser" supports parsing and
> preserving invalid syntax, `mbse-programs` should also.
>
> To what end are you inquiring about kind grouping?

Revised by the user the same day (the framework's models, superseding the block above; then ownership):

> ```python3
> OBJECT Programs.Framework.Provenance # captures file name, path, repository link and hash, etc.
> OBJECT Programs.Framework.File # represents a file or translation unit
> RELATION Programs.Framework.HasProvenance(file, provenance)
> OBJECT Programs.Framework.Scope # represents a scope
> OBJECT Programs.Framework.Statement # represents a statement within a file
> RELATION Programs.Framework.HasScope(statement, scope)
> RELATION Programs.Framework.HasLocation(statement|scope, file, line)
> RELATION Programs.Framework.HasParent(child, parent)
> ```
>
> Dialects must establish complete ownership through relations that 
> represent parent-child links in the AST. A dialect may choose to reuse
> the generic `Programs.Framework.HasParent`, or it may define
> more specific relations for particular edges of the grammar.

On ownership, the user: "yes, I replaced the language to clarify we are using ownership as mbse-schemas defines it":
a node is owned through the parent-child relation that holds it, its identity its owner's and its key, up to its
file.

On question 4, shown the mechanisms mbse-schemas builds (refinement, a kind union grown by schema extension, a link
filled by any schema declaring an adjacency on its relation; intersections as subtyping, CAP-034, not built) and
refinement in an install (`Programs.Python3.If` `.refines([Statement])`), the user decided: "good. I didn't know that
was built. let's use refinement from `Statement` to dialect-specific kinds like `If`." A dialect's statement kinds
refine `Programs.Framework.Statement`: each inherits its members, `Schemas.is_a` accepts it wherever a `Statement` is
linked, a store's `Statement`s include it, and the wire tags it by its schema's name where several fill a link.

On dialect names, asked how C and C++ divide into major versions: "Maybe C11, C17, C23 Cpp17, cpp20, cpp23" (tentative;
noted to the user: C17 adds no syntax over C11, being technical corrigenda, so `C11` and `C17` would be identical). On
Verilog: "yes keep verilog as a subset of systemverilog, presuming that is how the standards are partitioned" (it is:
IEEE 1800-2009 merged IEEE 1364 Verilog into SystemVerilog, and 1364 was withdrawn).

It settles question 4 (files, scopes and statements are owned reference objects) and answers the grouping question
(tagging by relation names; growth by relations and schema extension).


As the user decided (2026-11-02), on questions 1 to 3 (each answer quoted as written):

1. **A syntax node is a model.** "A syntax node is a model. This means there the mbse-schema definitions cover every
   kind of node of any possible AST in the standards."
2. **Files, scopes and statements are reference objects; expression terms are value objects.** "Files, scopes, and
   statements should be reference objects. When parsed from "native" AST (such as Python `ast`), the parser should
   generate an identity so path references are not necessary." "Expression terms are value objects. An instance of
   OfSchemas.Expression holds the expression root."
3. **Expressions are mbse-expressions' dialects, complete.** "Expression terms are value objects. `mbse-programs` should
   make use of `mbse-expressions.Dialects.<lang_ver>.Expression`. (As first written, "`mbse-schemas` should make use
   of"; the user corrected it to mbse-programs.) Yes, this means the expression dialect must
   completely cover the AST. Rather than using schema-extension, if there are any gaps in the dialect as modeled in
   `mbse-expressions.Dialects.<lang_ver>`, they should be added into `mbse-expressions`. There is no reason for an
   expression dialect to exist that is ia subset of the corresponding node of AST in the real langauge." On the
   question of kind grouping, the user asked "To what end are you inquiring about kind grouping?"; answered (each slot
   names the schema of what it accepts: a union of kinds), not yet decided.

   Asked whether each dialect has its own expression holder or the framework's one restricted to the dialect, the
   user answered "3." with the same text, naming `mbse-expressions.Dialects.<lang_ver>.Expression`: each dialect
   defines its own `Expression`, whose root holds that dialect's terms.
4. **Dialects by major version, over a native parser** (asked whether dialects go by language version, "yes that's
   my answer to 2"): "`mbse-programs` creates language dialects each of which supports a major version of the target
   language and all of the minor versions in it, such as Python3 or Typescript5. This means each language dialect must
   correctly handle the closure of syntaxes across minor versions such as 3.11 - 3.14. `mbse-programs` typically uses
   a "native parser" or "tree walker" that conforms to and tracks evolution of publish standards. To the degree that
   the chosen "native parser" supports parsing and preserving invalid syntax, `mbse-programs` should also." And (b)
   below: "`mbse-schemas` should make use of" means mbse-programs ("yes").

Asked in turn, "do counted objects roundtrip through `Visitors` in general and serialization in particular?": their
contents do (a document or snapshot writes the counted objects reachable from its root, numbered, and reading it
recreates them with their properties and links), their identity does not ("A counted object read from a document is
always a new one", CAP-127; a document cannot refer to one it does not hold, CAP-128; no durable references to them,
CAP-133; nothing is owned by one, CAP-118).

Open on these, asked of the user: (a) what a parser-generated identity is in mbse-schemas' identity modes (a singleton,
an owned object by path, a counted object with none): an owned object keyed by the generated id, or a new mode; (c) a
TypeScript dialect, which mbse-expressions does not have, and mbse-expressions' dialects renamed by major version. Questions 1 and 2 below are superseded; 3 is
answered in part.

As the user decided (2026-11-02), on the questions below, once the consolidated statement above had answered or
changed most of them:

- **1, 2, 3 and 10**: answered by the decisions above (a syntax node is a model; files, scopes and statements owned
  reference objects, expressions values; the framework's models, statement kinds refining `Statement`, edges named
  relations, expressions grouped by mbse-expressions' unions; stages language by language, after mbse-expressions'
  complete dialects). Their options below are superseded.
- **4. What a language is**: "yes, you an make a singleton by name for the language": each language a singleton by
  name (`Programs.Python3`), owning its statement kinds; its standards recorded as data, as for C and C++.
- **5. The API that builds and rewrites trees**: "yes, P-019 applies": mbse-schemas' builders only, `parse` and
  `transpile` each giving a spec that the caller writes in a transaction; `LANGUAGE.Builders` goes.
- **6. Definitions**: "yes to (a)": `Entity`, name resolution and `Program` stay code over the stored tree for the
  port, computed on demand and not stored (`Scope` is a model, as the framework has it); a model of their own is a
  follow-up, which must anchor a use of a name on its statement and the term's path, since a term is a value.
- **7, 8 and 9**: "7,8,9: confirmed": the bridges go, mbse-programs using mbse-expressions' dialects directly, nothing
  left to translate; no `this` convention, SystemVerilog's own `this` a kind of its complete dialect; the scope now all
  four languages (`Python3`, `TypeScript5`, `C` and `Cpp`, `SystemVerilog`) and the transpiler, not reference front
  ends or mbse-patterns' transforms.

## Questions for the user (as posed; answered above)

1. **What a syntax node is.** (a) Model first: kinds defined by installs, trees store data built through mbse-schemas'
   builders and read through `Readers`, and every module rewritten to them; the kind classes, `Builder` and `OfStore`
   go. (b) Boundary first: the kind classes kept as the in-memory form, their schemas installed, trees written into
   and read from a store only to serialize;
   [PRI-018: no model needs code to read or write](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-018) forbids the
   classes it keeps, and (a) would follow it, building twice. (c) Kind classes generated from the installed schemas,
   as that principle allows ("proxies in mbse-schemas or generated dataclasses"); not available now:
   mbse-codegen-python depends on this repository and generates no TypeScript.
   *Recommended: (a), as decided for mbse-expressions. It rewrites about 21,000 lines a language; (b) mainly
   `Framework.Syntax` (about 1,100), the corpus writer, the Verilog reader and the bridges (Risks).*
2. **How a tree is stored.** (a) One nested value: each syntax node a value object, its children its properties,
   lists containers by int index, the root held by a reference object (as `Expressions.Framework.Expression` holds a
   term). (b) Owned reference objects linked by `Programs.Children`, a node's owner its parent, keyed by property and
   index, keeping identity and giving each node a path. (c) Today's: counted reference objects linked by
   `Programs.Children`. *Recommended: (a), as decided for terms, and the open question [CAP-084: program trees as data](../../../../mbse-basis/docs/capabilities/CAP-084.md#open-questions)
   already raises ("Value objects in lists"). Identity goes: definitions key a node by its path, and validation's
   sharing and cycle checks go, as mbse-expressions' did (its API, Settled while building, 6).*
3. **How a language's kinds are grouped.** Proposed: each category a union of its kinds, in the language's module
   (`Programs.Python.Expression`), a child property's schema the union of the categories it accepts, tagged by kind
   name, so that the wire names each node's kind and a reader never guesses it
   ([PRI-025: never guess the schema](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-025)); a framework union that each
   language extends by schema extension where a tree of any language is held (the root object). The alternative, one
   union of every language's kinds, needs tags qualified by language (`python_<kind>`, as mbse-expressions' dialects
   have them). *Confirm or correct.*
4. **What a language is.** Proposed, as for dialects: each language a singleton by name (`Programs.Python`), its kinds
   the schemas its module defines; its standards, availability (`SINCE`, `FEATURES`) and grammar stay code, as other
   dialects' vocabularies do, as data a follow-up. *Confirm or correct.*
5. **The API that builds and rewrites trees.** (a) mbse-schemas' builders only, in the caller's transaction:
   `parse`, `transpile` and a bridge's `expression` each give a spec that the caller writes, as a translation in
   mbse-expressions is "a writer of the target dialect's term, which its caller writes in a transaction" (its API,
   Settled in stage 2b, 12); a rewrite is a new spec, or an update in a transaction, not an assignment; `Parents`,
   `Visitor` and `Transformer` read through `Readers`. (b) Keep `LANGUAGE.Builders.<Kind>()` over mbse-schemas'
   builders: a DSL wrapping builder syntax, which
   [PRI-019: fluent builder syntax](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-019) forbids. *Recommended: (a).
   mbse-codegen-python, which builds through these builders, ports after this, as the order has it.*
6. **Definitions.** `Entity`, `Scope` and `Program` are derived from a tree, not stored. (a) They stay code for the
   port, keyed by a node's path. (b) They become a model of their own, schemas and installs. *Recommended: (a), (b) a
   follow-up capability of [CAP-087: definitions resolve names](../../../../mbse-basis/docs/capabilities/CAP-087.md);
   the principle, above, may be read to require (b) now.*
7. **The bridges.** Ported to 0.7.0: terms read through `Terms.kind_of` and `Terms.form` under its kind names, written
   through the writers while they stay. The Python dialect's new `list` and `mapping` either (a) bridge to Python's
   list and dict displays (`List`, `Dict`), keeping "every term has a counterpart" (BRG-01), or (b) are refused by
   name. *Recommended: (a).*
8. **`this`.** The tutorials, BRG, BRV and the skill make `this` a constraint's subject. Proposed: name each variable
   for what it holds (`shipment`, or the fields themselves, as a `constraint` block refers to a class's members), as
   decided. The Verilog bridge maps the variable `this` to SystemVerilog's keyword `this` (`ThisExpression`) and back: (a) keep
   it, as the language's spelling of a name the dialect can hold, asserted by one case; (b) refuse
   `ThisExpression` by name. *Recommended: (a).*
9. **Scope now.** All four languages, the transpiler, both bridges and the Verilog reader's exchange, ported with the
   model. Not now: the Ccpp bridge
   ([CAP-091: Ccpp expressions bridged to C and C++ source](../../../../mbse-basis/docs/capabilities/CAP-091.md)), reference front
   ends, transpilers and bridges rebuilt on mbse-patterns' transforms ([CAP-074: transforms applied step by step](../../../../mbse-basis/docs/capabilities/CAP-074.md)),
   and the skill split by language
   ([PRI-016: guidance written once](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-016), its open item).
   *Recommended as stated.*
10. **How to stage it.** Every module fails at import, so the first stage whose gates pass must bring a language over
    whole. (a) One stage for everything. (b) Language by language: the framework and Python first, the other languages'
    packages, cases, tutorials and corpus files set aside and restored one stage each, as mbse-expressions' stage 2a set
    aside the dialects 2b restored (its API, What stage 2b needed). *Recommended: (b).*

## Stages (proposed, once decided)

Redrawn after the user's decisions (2026-11-02): expressions are mbse-expressions' dialects, complete, so they come
first. Each stage passes both gates at 100% with the corpora regenerated, in the repository it changes.

1. **mbse-expressions: complete dialects by major version** (its 0.8.0). Each dialect covers its language's whole
   expression syntax across its minor versions and has its own `Expression` holder (`Expressions.<Dialect>.Expression`):
   `Python3` (mbse-programs' Python expression kinds merged with mbse-expressions' Python dialect), `TypeScript5` (new),
   `C` and `Cpp`, each covering its standards (C11 to C23, C++17 to C++23; decided on mbse-expressions' proposal,
   question 3), `SystemVerilog` (Verilog its
   subset). Evaluation may stay shallow; the model and printing are complete, checked against each grammar's node list.
   Parsing stays here, in mbse-programs (stage 2 on), as the user decided on mbse-expressions' proposal ("yes fix that
   phrase"). Proposed and decided in mbse-expressions' `docs/proposals/dialects/README.md`.
2. **mbse-programs: the framework and `Python3`.** `Programs.Framework` (`Provenance`, `File`, `Scope`, `Statement`,
   `HasProvenance`, `HasScope`, `HasLocation`, `HasParent`); `Python3`'s statement kinds refining `Statement`, owned
   through the parent-child relations; the parser from the native parser's tree to owned statements and the dialect's
   expressions; printer; definitions; pins mbse-schemas 0.26.5 and mbse-expressions 0.8.0.
3. **The whole tree as values, then `TypeScript5`** and the transpiler ([Stage 3: the whole tree as
   values](#stage-3-the-whole-tree-as-values)): `Python3` reworked to values; mbse-expressions' open unions for the
   terms that hold statements; then `TypeScript5` and the transpiler.
4. **`C` and `Cpp`**, each covering its standards ([Stage 4: C and Cpp](#stage-4-c-and-cpp)).
5. **`SystemVerilog`** (Verilog its subset), and the exchange from Python to TypeScript ([Stage 5:
   SystemVerilog](#stage-5-systemverilog)).
6. **Tutorials, skill, README, EQUIVALENCE; release** ([Stage 6](#stage-6-tutorials-skill-readme-equivalence-release)).
   Then mbse-codegen-python. The version is 0.4.0 from stage 2,
   which brings the new API, as the user decided ("bump the verion and no need to add 'dev' as a suffix").

## Stage 2, Python3: the design (for review, 2026-11-16)

Redrawn for the siblings as they stand: mbse-schemas 0.27.0 (`c64cb18`, CAP-315 stage 2) and mbse-expressions 0.10.0,
which still pins mbse-schemas `<0.27`. As the user decided (2026-11-16): CAP-312 and CAP-314 land in mbse-schemas first,
as necessary to stabilize it with CAP-316; once they do and mbse-expressions is re-pinned to them, that pair of commits is
this port's freeze point, and the siblings take only additive changes until the port lands. Work that parallelizes runs
meanwhile. Python only; TypeScript and the equivalence gate followed in stage 3, and stage 6 removed what the stages had
set aside, so that equivalence is a merge criterion again ([Stage 6](#stage-6-tutorials-skill-readme-equivalence-release), Decided, 1).

**Written to 0.27's rules from the start** ([CAP-315](../../../../mbse-basis/docs/capabilities/CAP-315.md), mbse-schemas'
`tests/37_Lifetimes.ipynb`), so that the freeze point's bump changes no code:

- every read and write of the tree within a transaction; a visitor never kept past the transaction that made it, nor
  keyed by `id()` across transactions;
- `singleton` and `extent` only in a transaction; transactions never nested;
- between transactions, an object held as its `References.OfObject`, found again by navigation or by a symbol given
  the reference; a frame read as references and `assigns`;
- no counted objects: every object found again is a singleton or owned by key, as the stacked stores direct ("A model
  should give every object it must find again a singleton or an owner+key"); counted identity is being deprecated.

**The model** (superseded: [Stage 3: the whole tree as values](#stage-3-the-whole-tree-as-values)). As decided above: `Programs.Framework`'s models, `Programs.Python3` a singleton by name, its statement
kinds (`Expr`, `Assign`, `AugAssign`, `AnnAssign`, `Assert`, `Pass`, `Delete`, `Return`, `Raise`, `Break`, `Continue`,
`Import`, `ImportFrom`, `Global`, `Nonlocal`, `TypeAlias`, `If`, `While`, `For`, `AsyncFor`, `Try`, `TryStar`, `With`,
`AsyncWith`, `Match`, `FunctionDef`, `AsyncFunctionDef`, `ClassDef`, `Comment`) refining `Statement`, each owned by its
parent through `HasParent` (or a relation named for the edge) keyed by the property and index; `Module` a `File`. An `except`
clause and a `case` (`ExceptHandler`, `MatchCase`), which hold statements, refine a framework model of their own,
`Programs.Framework.Clause`, owned as a statement is (decided below, 4); an import's aliases and a `with` statement's
items (`Alias`, `WithItem`), which hold none, are value objects of the statement that holds them. Expressions are mbse-expressions' `Python3` terms; annotations, returns, type aliases' values and type
parameters `Python Types` terms; a case's pattern a `Python Patterns` term; a function's parameters `Python3.Arguments`,
a class's keywords `Python3.Keyword`, the dialect's own helpers. Gaps are fixed in mbse-expressions, never by extension
here (CAP-226).

**Reused from 0.3.28**, measured: about 40% of the Python language's 3,000 lines is independent of how a node is held
and moves nearly verbatim (tree-sitter's source handling and pre-pass, error positions, the precedence ladder, the
regrouping of binary operators, `SINCE` and `FEATURES`, the printer's layout, `Framework.Definitions` and Python's
scoping rules); the converter and the printer keep their dispatch tables, one function per kind, rewriting only how a
node is built and read. The expressions' printer is mbse-expressions' `Text.ToText`; its `Text.FromText` moves here
(CAP-226).

**Cost**, measured on 0.27: about 0.13 ms a node built in a transaction, about 0.1 ms written as a Reachable document;
the Python corpus' 1,181 nodes, about 0.15 s.

**The corpora as frames**, as the user decided (2026-11-16): "transaction is one representation but may be difficult
to compare. Frame I think already has equality and comparison"; then, shown the frame measured, "yes". A tree of owned
objects is not carried by a `Reachable` transaction, which writes its root and the counted objects it reaches and
refers to every other object by its object reference; a snapshot carries it with every schema of the store (274 KB for a
two-statement program). The transaction a parse gives carries it too (180 KB for the Python corpus, `Plain.ToPlain
(store).Transaction`), but compares only as text. So each corpus file is the frame that transaction gives back, as a
`References.OfFrame` (`References.of(store, frame)`) written by `Plain.ToPlain(store).Value`: each statement's
object reference, which names its place in the tree, in `binds`, and its properties, its terms among them, in `assigns`.
Measured on 0.27 for the Python corpus: 146 KB; byte-identical when parsed in two stores; equal under `Comparison`
once both are read into one store (a store's own schema objects make two stores' values incomparable); equal and
byte-identical where only the source's layout differs; incomparable, and differing, where a value does. A frame
witnesses a program and does not rebuild it: a program is rebuilt by parsing its source. `assigns` holds each value as
a value of any schema, which names its schema, so the statement kinds' lists are named containers
(`Programs.Python3.Terms`, ...).

**What the port needs of its siblings** is [a proposal of its own, parked](../sibling-gaps/README.md) until the
siblings are stable enough for the port to proceed, as the user decided: each gap the port found in mbse-expressions
and mbse-schemas, its cost to the port, and an additive fix.

**Decided** by the user (2026-11-16), on the three questions as posed:

1. **A statement's property holds the term**, a nested value (`If.test: Expressions.Python.Python3.Term`), owned with its
   statement and reached through its statement's object reference: "yes that is the obvs way". The holders (`Expressions.Python.Python3.Expression`),
   counted objects with no object reference under 0.27, stay for a constraint's root. Asked as (a) a nested value, or
   (b) a holder per expression related to its statement.
2. **A singleton `Programs.Framework.Workspace` owns the files**, keyed by path: "sure that works".
3. **mbse-expressions moves to 0.27** by the session that built CAP-315 stage 2, after the CAP-316 re-pin of
   mbse-expressions merges: "sure that works".
4. **A clause is not a statement.** Shown a module whose `except` clause and `case` refined `Statement`, the user: "I
   don't much like treating a clause as a statement when it can only appear in that place". Of the names offered for
   the framework's model of a part of a statement that only it may hold, and that holds statements (`Clause`, `Arm`,
   `Part`), the user chose `Programs.Framework.Clause`, with VOC-032 narrowed to it ("1.").
5. **Invalid syntax is kept, never raised** (2026-11-17), as far as tree-sitter-python's recovery allows ("To the degree
   that the chosen native parser supports parsing and preserving invalid syntax, mbse-programs should also"). Where a
   broken statement lands, (a): a framework kind, `Programs.Framework.Error`, the statement-level counterpart of
   mbse-expressions' `error` term, holding the skipped source (`text`) and the statements recovered within it as owned
   children through `HasParent`, every language's parser to use it. Whether to raise, (a): `parse` keeps invalid syntax
   and never raises `ParseError` for it; `Check.validate` reports each `Error` and each `error` and `missing` term, each
   located, so a caller who needs a clean tree validates it. Within an expression, the dialect's `error` (`text`,
   `terms`) and `missing` (`kind`) terms, as mbse-basis CAP-226 decided. The pre-pass stays: only what remains after
   it is invalid. Decided by the agent, in the modules' docstrings, each *(agent)*:
   - an `Error`'s recovered statements are its children by `body` and index; a compound statement whose header or
     clause is invalid is an `Error` as a whole, its blocks' statements recovered; an `Error` with no text stands for a
     newline tree-sitter found missing (two statements on a line without `;`), which its API does not show;
   - an `ERROR` is never taken as an operand: the innermost expression that holds it is an `error` term, its text as
     written and its recovered terms each expression read within it; so are constructs `Python3` cannot hold (`a <> b`,
     `10L`); a `MISSING` expression is a `missing` term of the node type expected; a `MISSING` token makes what holds it
     invalid;
   - Python 2's `print x` and `exec x`, a tuple parameter and a type parameter that is no name are `Error`s; `ParseError`
     remains only for text that is no text (a lone surrogate);
   - printing writes an `Error`'s text, its first line at its level and the others as written, and not its children,
     so a parsed invalid file prints back as written where invalid and in the printer's layout elsewhere;
   - `validate` words an `Error` as mbse-expressions words an `error` term, `body[1]: invalid syntax 'x = = 1'`; an
     `Error` may stand where a statement or a clause may; `check` skips invalid syntax, which no standard lists, and
     checks what was recovered within it;
   - definitions descend into an `Error`'s recovered statements, in the scope it stands in; its text binds nothing,
     and an `error` term's recovered terms are uses.

## Stage 3: the whole tree as values

Stage 3 met what Python3 never did: statements within an expression. mbse-expressions' TypeScript5 leaves a function
expression's, a block-bodied arrow's and a class expression's body out of the term (mbse-basis [CAP-226: complete
expression dialects](../../../../mbse-basis/docs/capabilities/CAP-226.md#decided), "Bodies within expressions are not
part of the term"), and stage 2's statements, owned reference objects, cannot be held by a term, a value: mbse-schemas
0.28 refuses a reference object in a value's property ("property 'body' takes a value object or a Spec"). Python3's
lambda has an expression for its body, and its class members are statements, so neither question arose there.

**Decided** by the user, in this order:

1. **A crossover is a property of the term**: "For any dialect A if term T_A has a clause(s) that crosses over to another
   dialect's expression language, the crossover should be modeled as a property of T_A."
2. **Which dialect defines what**: "mbse-expressions defines a dialect for expression grammar and mbse-programs defines
   a dialect for statement, definition, and file grammar".
3. **The whole tree is values.** Asked first "dialects define expressions and statements as value objects, no?", then
   "Perhaps blocks and statements should be value objects", and "Or statement may have both a reference and value
   representation. Especially if the dialect's grammar maps well onto such a dichotomy". Shown that a separation of
   files and definitions as references from statements and expressions as values ("can we cleanly separate: File
   (reference), Definitions (references), nested decls such as namespace, Statement Kinds (values), Expression Kinds
   (values)") leaves seams (a definition within a statement, a body mixing definitions and statements, `export`
   wrapping a declaration): "Because modern languages do not have a clean lexical separation between definitions and
   statements we may have to resort to "the whole AST is value objects". It's lexically proportionate, so maybe that's
   just tolerable." Asked whether to record that as decided: "yes".

This supersedes, for every language, that statements and scopes are owned reference objects (the consolidated
statement's "Files, scopes, and statements should be owned reference objects", its revised framework's relations, and
stage 2's model). What it means:

- **References**: the singleton `Programs.Framework.Workspace`, each `Programs.Framework.File` it owns by path, and the
  file's `Provenance`. A file holds its tree as one value, as a holder holds its root term.
- **Values**: everything a file holds: its statements, definitions, clauses, class members and invalid syntax
  (`Programs.Framework.Error`), and the expressions within them, which were values already. A node is found again by
  its place in its file, as stage 2's `Definitions` anchors a use within a term.
- **The crossover**: where a term holds statements, mbse-expressions' dialect gives the term a property typed by an
  open union of its own, which mbse-programs' dialect extends by schema extension with its block (shown in a scratch
  store on mbse-schemas 0.28, below). The
  dependency stays one way: mbse-expressions names nothing of mbse-programs'. For TypeScript5: its function, arrow and
  class expressions; later C's and C++'s statement expressions and lambdas.
- **What goes**: `Programs.Framework.HasParent`, `HasLocation`, `Opens`, `HasScope` and `Scope` as a stored model, which
  a value cannot fill: nesting is ownership, a line is a property, and scopes are derived on demand, as `Definitions`
  already are (Decided, 6). `Statement`, `Clause` and `Error` stay, as value kinds the languages' kinds refine.

Checked on mbse-schemas 0.28, in a scratch store with stand-ins for both dialects (a reference object holding a function
expression whose `body` is a block of statements holding terms):

- **Read back as written**: read in a later transaction, the value is the one written, every node tagged by its branch.
- **Rewritten in place**: a later upsert that writes part of a value merges into it. Setting only the function's name
  kept its body. Writing one element of a list by its index (`body({1: ...})`) added it beside the element already
  there. So a rewrite writes down to what it changes, without replacing the file's tree.
- **The corpora as frames still hold** (Decided, "The corpora as frames"): a parse's frame binds the file, and its
  `assigns` carry the file's whole tree as one nested value, each node tagged by its branch.

What it changes beyond this repository's model, for the user's attention:

- **Transforms** (mbse-transforms; mbse-codegen-python's transforms over Python trees): a pattern's symbols bind
  reference objects, so a transform's prototype can no longer bind a statement or a class member. Its candidates come
  per file, and its procedures navigate within the file's value: mbse-codegen-python's "from Python" direction, which
  matches `ClassDef` and `TypeAlias` statements, will be written that way, when its port comes.
- **Definitions' anchors** become a place within the file's value, its property and index steps then the term's path,
  in place of a statement's object reference. The parked [sibling gaps](../sibling-gaps/README.md) item 10 (anchors
  built from `HasParent`'s keys) and item 12's resolution of references may then no longer apply here; that proposal
  is updated with the rework.

The stages change with it (below): stage 3 reworks `Python3` to values, asks mbse-expressions for the open unions, then
builds `TypeScript5` and the transpiler.

## Stage 4: C and Cpp

Two languages, `Programs.C` and `Programs.Cpp`, each a singleton by name, the whole tree values, as stage 3 decided.
Their standards are mbse-expressions' C and C++ dialects': C11, C17 (C11's corrigenda, with no new syntax) and C23; and
C++17, C++20 and C++23. Where a C or C++ term holds statements or declarations, a property of the term holds them, typed
by an open union in mbse-expressions, which it declares a boundary (`Terms.boundaries`) and mbse-programs extends, as
for TypeScript5: a GNU statement expression's body and a C++ lambda's body (`block`), and a struct's, a union's or a
class's member declarations (`members`, which their `body: bool` only marked).

**Decided** by the user, on three questions as posed, and on the ABI:

1. **Each language its own native parser**: tree-sitter-c for C, tree-sitter-cpp for C++, each language's departures
   from its standards enumerated and pre-passed against its own standard
   ([CAP-026](../../../../mbse-basis/docs/capabilities/CAP-026.md#decided)). Asked as (a) that, or (b) tree-sitter-cpp
   for both, as 0.3 parsed them: "1(a)".
2. **C's statement kinds, and C++ reusing them**: `Programs.C` defines its kinds; `Programs.Cpp` defines only what C++
   adds, its union listing C's kinds and its own, as mbse-expressions' C++ writers derive from C's. Asked as (a) that,
   or (b) two independent sets of kinds: "2(a)". Shown then that C's kinds hold C's terms and C++'s terms are of a
   dialect of their own (mbse-expressions' `Cpp`, with its own copy of each kind it shares with C), so that C's
   schemas cannot hold C++'s terms and cannot be shared, and offered (a) C++ reusing C's kinds by definition, one
   table of properties (`Programs.C.Statements.properties`) generating both languages' schemas, as built; (b) one
   shared set of schemas over a union of C's and C++'s terms; or (c) mbse-expressions' `Cpp` dialect extending C's:
   "(a) is fine for now."
3. **A preprocessor directive between statements is a statement holding the directive term**, mbse-expressions'
   `C Preprocessor` term, and a conditional's statements a property of that term, typed by an open union mbse-programs
   extends: the crossover rule applied again. Asked as (a) that, or (b) directives as mbse-programs' own statement
   kinds: "3(a)". tree-sitter reads only conditionals that enclose whole statements; one that splits a construct
   (`#if` within a function's body, closed after it) is an entry in each parser's enumerated departures.
4. **The ABI is applied last**: "Of course C and C++ need a ABI, but if we can model programs in an abi-agnostic form
   and apply the ABI at the last minute, that would be advantageous". A program names no ABI: a translation unit holds
   C or C++ as written, and nothing in its tree depends on a target. `Check.validate`, C's and C++'s, checks what does
   not depend on one, within mbse-expressions' `Domains.Reading(None)`, which defers the checks that do: a literal's
   type and its range, `sizeof` and `_Alignof`, and constant evaluation (an array's size, a `static_assert`'s
   condition, a bit-field's width, a `case` label's value). The ABI is applied at the call that needs one:
   `validate_for(store, path, abi)` validates within `Domains.Reading` of the ABI the caller names, one of `ABIS`
   (x86-64's System V ABI and AArch64's AAPCS64, which serve C and C++ alike).

The stage builds, in order: mbse-expressions' open unions for the C family (both implementations, a release); then
`Programs.C` (statements, parse, print, definitions, standards, check, a C corpus source); then `Programs.Cpp` over it;
each with its suites at 100%.

## Stage 5: SystemVerilog

One language, `Programs.SystemVerilog`, a singleton by name, the whole tree values, as stage 3 decided. It covers
Verilog as its subset, as the user decided: "yes keep verilog as a subset of systemverilog, presuming that is how the
standards are partitioned" (IEEE 1800-2009 merged IEEE 1364 into IEEE 1800). Its expressions are the terms of
mbse-expressions' SystemVerilog family, six dialects (`Expressions`, `Types`, `Patterns`, `Assertions`, `Constraints`
and `Preprocessor`), complete to IEEE 1800-2023 ([CAP-231: the SystemVerilog expression dialect,
complete](https://github.com/pitaman71/mbse-basis/blob/main/docs/capabilities/CAP-231.md)). Its native parser is slang,
through `pyslang` 12.0.0, the language's reference front end
([CAP-044: Verilog and SystemVerilog read by slang](https://github.com/pitaman71/mbse-basis/blob/main/docs/capabilities/CAP-044.md)),
which runs in Python only. The user decided the choices it left open (Decided, below).

**What the settled patterns make of it.** Each point below applies a decision of stages 2 to 4 as C's and C++'s
modules apply it; where a point needs a choice those decisions do not make, it names the decision below that makes it.

- **Modules**: `mbse.Programs.SystemVerilog` and `@mbse/programs/SystemVerilog`, each with `Statements`, `Standards`,
  `Parse`, `Print`, `Definitions` and `Check`, and with `INSTALLS` and `store()` in the package, as `C` has them.
- **Statements**: a source file, `Programs.SystemVerilog.SourceText`, is a `Programs.Framework.File` that the workspace
  owns by its path, and it holds its tree as one value, its `items`. The language defines the kinds of 0.3's
  `Verilog/Syntax.py` that mbse-expressions' six dialects do not hold, with 0.3's names and its properties in source
  order. The dialects' completeness data (`grammars/systemverilog-slang.json` in mbse-expressions) divides slang's
  syntax kinds between the two repositories, each kind left to mbse-programs with its reason. Of 0.3's 283 kinds,
  about 118 are now kinds or helpers of the dialects, its six literal kinds among them, and about 165 stay here: 65
  items, 32 statements, 9 ports, 5 production items of a `randsequence`, 6 coverage bin selections, 4 timing controls,
  2 connections and about 40 parts that hold no statement. Each item and statement kind refines
  `Programs.Framework.Statement`, as C's declarations do, and is tagged by its name in lower case. One union holds
  the items and one the statements (Decided, 5).
- **Clauses**: a part of a statement that only that statement holds, and that holds statements, refines
  `Programs.Framework.Clause` ([VOC-032: clause](https://github.com/pitaman71/mbse-basis/blob/main/docs/VOCABULARY.md#VOC-032)):
  the items of a `case` statement (`case inside` and `case matches` among them) and of a generate `case`, the items
  of a `randcase`, and the productions of a `randsequence` *(agent)*.
- **Parts that hold no statement** are value objects of what holds them: ports, parameter assignments, declarators,
  connections, clocking items, modport items and the parts of a specify block, among others.
- **Terms**: an expression is an `Expressions.SystemVerilog.Expressions.Term`; a data type, a pattern, a sequence or a
  property, and a constraint block's items are terms of `Types`, `Patterns`, `Assertions` and `Constraints`; a name is
  `Expressions.SystemVerilog.Expressions.Identifier`; and an event control is the `Assertions` helper `EventControl`.
  A gap in a dialect is fixed in mbse-expressions, never by schema extension here
  ([CAP-226: complete expression dialects](https://github.com/pitaman71/mbse-basis/blob/main/docs/capabilities/CAP-226.md#decided)).
- **Directives and comments**: a directive where items or statements are listed is an item or a statement,
  `Directive`, which holds the `Preprocessor` term, as stage 4 decided for C ("3(a)"); a comment there is a `Comment`.
  Within a constraint block, directives and comments are the `Constraints` terms that the dialect already lists.
- **The crossover**: SystemVerilog's expression grammar holds statements in one place only, a conditional directive's
  branches where the directive stands among items or statements. The rule "the crossover should be modeled as a
  property of T_A" applies there: each branch's `group`, of mbse-expressions' open union
  `Expressions.SystemVerilog.Preprocessor.Group`, which `Programs.SystemVerilog.Group` extends, as C's `Group` extends
  C Preprocessor's (Decided, 16).
  An assertion's action block, a `constraint` declaration's items and a property's or a sequence's declaration hold
  terms; they are no crossover.
- **Invalid syntax is kept, never raised** (Decided, 5): `Programs.SystemVerilog.Error`, refining
  `Programs.Framework.Error`, stands where an item or a statement stands wherever slang skipped tokens or a missing
  token makes the construct invalid, with the items and statements recovered within it; within an expression, the
  dialect's `error` and `missing` terms stand. What the model cannot hold is kept as written in the same way, where 0.3
  refused it: a macro usage that does not expand to a whole expression, protected text, and a form that slang accepts
  and IEEE 1800 rejects. `ParseError` is raised only for text that is no text.
- **Parse**: `parse(text, path)` gives the transaction's callback, one upsert of the file by its path, as C's does,
  with 0.3's reading options, `include_paths` and `defines` ([Equivalence of the
  implementations](../../EQUIVALENCE.md#deliberate-differences), "Verilog's reading options"). `Parse` reads
  SystemVerilog's expressions too, since mbse-expressions leaves its `FromText` to mbse-programs (CAP-226, "The model
  and printers here, the parsers mbse-programs'"). Its docstring enumerates each place where slang 12 departs from
  IEEE 1800, with how `Parse` handles it, by the rule of
  [CAP-026: Python, TypeScript and C and C++ read as written](https://github.com/pitaman71/mbse-basis/blob/main/docs/capabilities/CAP-026.md#decided).
  Lines are counted in code points, as 0.3's reader counts them. slang runs the preprocessor: it expands each macro and
  parses only the branch of a conditional that `defines` selects, and it keeps each skipped branch as text, which
  `Parse` writes as the `Preprocessor`'s `disabledtext`. So a skipped branch has no tree, and `Definitions` binds no
  name in it, unlike C's definitions, which bind every branch.
- **Print**: `print_module`, `print_file` and `print_statement`, in 0.3's layout
  ([CAP-086: programs printed](https://github.com/pitaman71/mbse-basis/blob/main/docs/capabilities/CAP-086.md), Printing
  Verilog). mbse-expressions' family printer (`SystemVerilog.Expressions.Text.Printer`) writes the terms, and `Print`
  extends it with items and statements. Every kind prints, and invalid syntax prints as written.
- **Definitions**: `define`, `define_file`, `referents`, `Anchor` and `Program`, as C's, with 0.3's IEEE 1800 scopes
  and entities ([CAP-087: definitions resolve names](https://github.com/pitaman71/mbse-basis/blob/main/docs/capabilities/CAP-087.md),
  Verilog definitions), each anchor a place in the file's value. A package's and a class's names are qualified with
  `::`, and a design unit's and a block's with `.`, as 0.3 qualifies them.
- **Standards and Check**: `Programs.SystemVerilog` covers its editions as data, each by its designation and holding
  its kinds by membership (`ONLY`), with its grammar clauses
  ([CAP-268: standards as tagged data](https://github.com/pitaman71/mbse-basis/blob/main/docs/capabilities/CAP-268.md#decided)),
  from 0.3's `SINCE` and `FEATURES`; `Standards.prepare(store)` writes them and the dialects' own. `check(store, path,
  edition)` and `validate(store, path)` are C's; `validate`'s rules are the rules of 0.3's kinds' `check()` methods,
  and each term is validated by its dialect. No ABI is named: no ABI dialect covers SystemVerilog, and its dialect
  defines its domains as IEEE 1800's built-in data types. Its editions are mbse-expressions' eight (Decided, 2).
- **Corpus**: `conformance/sources/systemverilog2023.sv`, which includes `defs.svh`, written by each implementation as
  the frame of its parse (`systemverilog2023.json`) and as its print (`systemverilog2023.sv`), byte-identical in both
  (Decided, "The corpora as frames").
- **Suites**, the same case IDs in the same order in both languages, numbered after stage 4's as C's are ordered:
  `61_SystemVerilogParse` (SVPRS), `62_SystemVerilogPrint` (SVPRT), `63_SystemVerilogConformance` (SVCONF),
  `64_SystemVerilogDefinitions` (SVDEF) and `65_SystemVerilogCheck` (SVCHK) *(agent: the prefix `SV`)*.
- **Equivalence**: `docs/EQUIVALENCE.md` takes the stage's rows, as each stage's commit wrote its own: the import paths,
  reading SystemVerilog for TypeScript (Decided, 1), the reading options, the forms of an edition, and the anchors.

**0.3's code and tests, and what each becomes.**

| 0.3 | Lines (Python / TypeScript) | Becomes |
|---|---|---|
| `Verilog/Syntax` | 3,177 / 4,289 | `Statements`, the kinds that stay, as schemas in an install; `Standards`, from `SINCE` and `FEATURES`, as data. Categories, `Language` and `LANGUAGE.Builders` go (Decided, 5); the kinds' `check()` methods become `Check.validate`'s rules |
| `Verilog/_Reader` | 2,250 / none | `Parse`: slang's tree read into items, statements and the dialects' terms, written through the builders; each refusal becomes invalid syntax kept |
| `Verilog/read`, `Verilog/_Reader.ts` | 37 / 41 | the exchange to TypeScript (Decided, 1) |
| `Verilog/_Printer` | 1,568 / 1,614 | `Print`, for items and statements alone: mbse-expressions' `Text` modules write the terms |
| `Verilog/Definitions` | 705 / 766 | `Definitions`, each anchor a place in the file's value |
| `_Standard`, `Verilog2005`, `SystemVerilog2017`, `SystemVerilog2023` | 101 / 94 | `Standards` and `Check.check`; a standard's own `parse` and `print` go, as `C`'s did |
| `Bridges/Verilog` | 357 / 389 | dropped: "the bridges go" (Decided, 7, 8 and 9) |
| VLG, 22 cases | | SVCHK: editions, each kind's own rules, identifiers. VLG-01, on categories and the grammar, is dropped, as the schemas hold it |
| VLGRD, 31 cases | | SVPRS. VLGRD-10 and VLGRD-11, on errors and refusals, become invalid syntax kept; VLGRD-13 becomes the exchange's case |
| VLGPRT, 25 cases | | SVPRT. VLGPRT-05, on printing that validates and checks, becomes SVCHK's case that printing writes whatever the store holds |
| VLGDEF, 20 cases | | SVDEF |
| BRV, 7 cases | | dropped with the bridge |
| CONF's Verilog files | | SVCONF |
| tutorial 9, "Constraints in hardware" | | stage 6 |

mbse-programs' own gaps that mbse-expressions' stage 6 recorded
([CAP-094: every construct of Verilog's and SystemVerilog's standards](https://github.com/pitaman71/mbse-basis/blob/main/docs/capabilities/CAP-094.md#open-questions))
are fixed in this stage's `Parse`: an `AnonymousProgram` is read; `randomize(null)`, and `randomize` arguments that are
no identifiers, are read; a parenthesized property that holds a match list is read, or kept as invalid syntax where
IEEE 1800 rejects it; and a pattern's parentheses are read as the `Patterns` kind `parenthesizedpattern`. The
remaining open question of [CAP-086: programs printed](https://github.com/pitaman71/mbse-basis/blob/main/docs/capabilities/CAP-086.md#open-questions),
nested event parentheses, is settled by the dialect's shape: the `Assertions` helper `EventControl` holds its events as
one list, so `@((a) or b)` is read and printed as `@(a or b)`, a normalization of the kind 0.3 makes of `,` between
events.

**What mbse-expressions must provide.** At 0.19.2, as pinned, it provides the six dialects in both languages: their
schemas and installs; `define`s recording IEEE Std 1364-1995, 2001 and 2005 and IEEE Std 1800-2005, 2009, 2012, 2017
and 2023 as editions, with the kinds each has and the grammar clauses each allows; each dialect's validation
(`DIALECT.validate`); the family's printer, byte-identical in both languages; the binders' scopes, which `Definitions`
reads; and the completeness data that divides slang's 533 syntax kinds, 230 mapped to the dialects and 303 left to
mbse-programs, each with its reason, which is the inventory of `Statements`. It leaves reading SystemVerilog text to
this repository, by design. One gap was reported, not designed around here, and is met by mbse-expressions 0.19.0
(Decided, 15)
([PRI-032: a sibling's gap is reported, not worked around](https://github.com/pitaman71/mbse-basis/blob/main/docs/PRINCIPLES.md#PRI-032)):

- **No open union for a conditional directive's lines** (met). The `Preprocessor`'s `IfdefDirective` held its
  branches' items in `items` and `alternative`, and its `ElsifDirective` in `items`, each a container of `Constraints`
  terms. No property of either was typed by an open union that mbse-programs extends and that the dialect declares a
  boundary (`Terms.boundaries`), as `Expressions.C.Preprocessor.Group` is for C and C++. So a conditional directive
  that stands among items or statements could not hold them, as the crossover rule and stage 4's "3(a)" require.
  mbse-expressions 0.19.0 gave the conditionals C Preprocessor's shape (its API, items 455 to 459): `ifdefdirective`,
  `elsifdirective` and `elsedirective`, each chaining to the next through `alternative` and holding its `items`
  (`Constraints`' terms, among a constraint block's items) and its `group`, of the open union
  `Expressions.SystemVerilog.Preprocessor.Group`, a boundary, with the printer's hook `group`.

Also reported, as wording to correct there: the dialects' docstrings and the completeness data's reasons say that
mbse-programs holds a statement or an item "as an owned reference object", which stage 3 superseded.

**Reading for TypeScript.** Python's `Parse` gives a transaction, and a frame only witnesses a program, so what crosses
from Python to TypeScript (Decided, 1) is the transaction: the reader writes it with mbse-schemas'
`Plain.ToPlain(store).Transaction`, and TypeScript's `Parse` reads it with `Plain.FromPlain(store).Transaction`, which
mbse-schemas has in both languages, and executes it in the caller's store, which holds the same installs. The reader
answers with that transaction, or with the message of a `ParseError` for text that is no text, located by line and
column; the interpreter is found as 0.3 finds it (`MBSE_PROGRAMS_PYTHON`, or the virtual environment of `python3`).

**Decided** by the user, who accepted each recommendation as posed, with the options set out here as they were
offered:

1. **TypeScript reads SystemVerilog through the exchange**, "1(a)": TypeScript's `Parse` runs Python's reader, which
   reads through slang, in a subprocess, and executes in the caller's store the transaction that the reader answers
   with, written by mbse-schemas' `Plain.ToPlain(store).Transaction` and read by `Plain.FromPlain(store).Transaction`.
   `EQUIVALENCE` lists it as a deliberate difference, and TypeScript's suites need Python's environment. The options
   not taken were slang built for JavaScript, a tree-sitter grammar in both implementations, and no reading in
   TypeScript.
2. **The editions are mbse-expressions' eight**, "2(a)(ii)": IEEE Std 1364-1995, 2001 and 2005 and IEEE Std 1800-2005,
   2009, 2012, 2017 and 2023. `check` names an edition by its common name (`"SystemVerilog-2023"`), by its designation
   (`"IEEE Std 1800-2023"`), or by the pair of its standard's number and its year (`(1800, 2023)`). The option not
   taken was 0.3's three editions, and names alone.
3. **`parse` reads every text as IEEE 1800-2023**, "3(a)", and takes no edition: a Verilog text that uses a keyword of
   SystemVerilog as a name is invalid syntax, kept, unless it selects Verilog's keywords with `` `begin_keywords ``.
   The option not taken was an edition given to `parse`.
4. **A directive where no items or statements are listed is invalid syntax, kept**, "4(a)": within a port list, a
   parameter list, a struct's members or an enumeration's members, an `Error` or an `error` term holds its text.
   Modeling such directives is a later capability.
5. **One union of items and one of statements**, "5(a)": `Programs.SystemVerilog.Item` and
   `Programs.SystemVerilog.Statement`, and a body holding either where 0.3's lists hold both; where an item may stand is
   a rule of `validate` wherever 0.3's kinds check it. The option not taken was a union per context of IEEE 1800's
   grammar.
6. **An included file is not stored**, "6(a)": the `` `include `` directive stays in the including file's tree, and what
   the included file contributes is not part of that tree. The option not taken was each included file read into the
   workspace as a `File` of its own.
7. **0.3's Verilog code stays set aside**, "7(a)", with the rest of 0.3's code, as stages 2 to 4 left theirs, until one
   stage removes all of it: stage 6 removes it ([Stage 6](#stage-6-tutorials-skill-readme-equivalence-release), Decided, 1).

And later, as the user decided:

8. **The dangling `else` is a rule of `Check.validate`**, as C's: an `if` without `else` ending the consequence of an
   `if` with one, which `Print` writes without `begin` and `end`, so that the `else` read again would be the inner
   `if`'s, is reported in C's words (`an if without else ends the consequence, and would take the else`). 0.3 had no
   such rule; `Print` is unchanged, as C's is.
9. **TypeScript's suites read each text alone**, as Python's do: SVPRS, SVPRT and SVCONF no longer join several texts
   into one read to save time. The slower suites are accepted.
10. **An edition the data does not represent is placed as C's `Check` places one**: by its standard's number, then its
    revision, so IEEE 1364's before IEEE 1800's, which share the year 2005, and its grammar clauses guessed from its
    neighbours' entries flagged `before` and `after` (mbse-expressions' `Framework.Standards.edition_allows`), rather
    than by its index in `Standards.EDITIONS`, which an edition the store's language covers by hand (IEEE Std
    1800-2029) is not in. Its kinds are read from the entries of its designation, as C's `Check` reads them.
11. **An `Error` with no text prints nothing**, as C's, Python 3's and TypeScript 5's printers print one, and what holds
    it on a line of its own (an attribute's, a label's) prints that line alone.
12. **Kinds follow the neighbour rule**, in C's, C++'s, SystemVerilog's, Python 3's and TypeScript 5's `Check`:
    whether an edition a dialect does not represent has a kind is guessed from the dialect's neighbours' entries
    flagged `before` and `after` (mbse-expressions' `Framework.Standards.edition_has`), as a grammar clause's verdict
    is, so that a hand-written C2y, Python 3.16 or TypeScript 5.10 no longer reports each term's kind. The rule is
    [grammar clauses by version](../../../../mbse-basis/proposals/GRAMMAR-CLAUSES.md), "Decided in stage 3", 1: a
    kind's membership answers for an edition, stored or not, from its neighbours' flagged entries. Python Patterns'
    kinds, which its oldest edition, 3.10, added, are flagged no `before` since mbse-expressions 0.19.2 (15), so a
    `match` statement before 3.10 reports its patterns' kinds too, as before the rule. This replaces 10's last
    sentence; a problem is still `<what> needs <edition>`.
13. **C's attributed statement holding an `Error` with no text prints its attributes' line alone**, as 11 has
    SystemVerilog's, rather than failing on a first line it lacks; C++'s printer shares the code.
14. **An assertion's `else` capturing an outer `else` gets no rule**, as in C: the dangling `else` (8) reads `if`
    statements alone.
15. **mbse-expressions 0.19.2 pinned** (bd4f53a, main's merge of #93), which holds 0.19.0, the SystemVerilog
    Preprocessor's conditionals in C Preprocessor's shape, each branch's `group` of the open union
    `Expressions.SystemVerilog.Preprocessor.Group`; 0.19.1, `Framework.Standards.edition_has` guessing a stored
    edition's kinds from its neighbours' flagged entries, kind by kind: so a hand-written C2y listing no kinds has
    C23's, and `check` gives it no problem (CCHK-11); and 0.19.2, the kinds a dialect's oldest edition added flagged no
    `before`, so an unrepresented Python 3.9, C99, C++14 or C++03 lacks them (12). The completeness data maps 230 of
    slang's 533 syntax kinds, 303 left to mbse-programs.
16. **The directive group done**, as C's: `Programs.SystemVerilog.Group` (`group`, its `items`) extends
    `Expressions.SystemVerilog.Preprocessor.Group`, so a conditional directive among items or statements is a
    `Directive` holding the conditional, each branch's items and statements its group, and a branch slang skipped a
    `Directive` holding its `disabledtext`. `Parse` reads it, `Print` writes the group through the family printer's
    `group` hook, at the directive's level, with a blank line around the conditional, as around one among constraints;
    `Definitions` anchors and binds the group's items where the directive stands
    (`items[3]:directive.alternative.group.items[0]`), and `Check` checks and validates them, located through the
    directive's place, as C's. A conditional among a configuration's rules or a primitive's entries, which are no items,
    stays invalid syntax, its text as written and no `body`, as the user decided (17).
17. **The preprocessor's tree stays merged into the language's, frozen**, as the user decided: the standards keep the
    two apart (C and C++'s translation phases 1 to 4, IEEE 1364 clause 19 and IEEE 1800 clause 22), and their separation
    is mbse-basis [CAP-337: the preprocessor's syntax tree separate from the language's](../../../../mbse-basis/docs/capabilities/CAP-337.md), future. Until
    it is met, the directive groups of C, C++ and SystemVerilog are kept as built and not extended: no group of a
    configuration's rules or a primitive's entries.

Deferred by the user: a long-running or caching reader for TypeScript, which would spare the store each read builds
(about 13 s) by running Python once.

**The stage builds, in order**: mbse-expressions' open union for a conditional directive's lines (both
implementations, a release, 0.19.0), and its re-pin (Decided, 15 and 16); then `Programs.SystemVerilog` in Python
(`Statements`, `Standards`, `Parse`, `Print`, `Definitions`, `Check`, the corpus), each suite at 100%; then TypeScript (the exchange, and the same modules but `Parse`'s reading), with the corpus byte-identical, `EQUIVALENCE` and both test
plans. Its size, roughly: about 165 kinds; in Python about 6,000 to 7,000 lines, against 0.3's 7,846 for Verilog, less
what mbse-expressions now holds, and stage 4's 7,779 for C and C++; in TypeScript about 3,500 to 4,500 lines, since
it has no parser of its own; and about 45 to 55 cases a language in five suites, ported from 0.3's 98.

## Stage 6: tutorials, skill, README, EQUIVALENCE; release

Stage 6 brings the rest over and releases. The nine case studies are rewritten in both languages to the stored trees,
committed with their outputs: case study 6 writes frames rather than Reachable snapshots, and 8 and 9 use
mbse-expressions' dialects directly, since the bridges go, with no `this`. The skill, `SKILL.md` and its references,
is rewritten to the new API and copied into both packages. The README, `AGENTS.md` and `EQUIVALENCE.md` describe the
languages as the port leaves them. The release is 0.4.0, tagged `v0.4.0` in both packages, and mbse-codegen-python
ports after it (superseded: 0.7.0, Decided, 2).

**Decided** by the user (2026-12-19), once asked which stage removes 0.3's set-aside code, since stage 5's decision 7
named none:

1. **Stage 6 removes all of 0.3's set-aside code**: "Stage 6 removes all of 0.3's set-aside code": the 0.3 modules in
   both languages (`Bridges`, `Ccpp`, `Python`, `TypeScript`, `Verilog` and `Framework/Syntax`), 0.3's suites 01 to 22
   but `17_Skill` (SKL), which stage 6 brings back with the skill, as [PRI-016: guidance written once](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-016)
   and [PRI-036: every program in a skill is complete and run; fragments are tagged as fragments](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-036) decided it, and the four 0.3 grammars in
   `conformance/*/`. With nothing set aside, what let TypeScript lag Python goes from this repository: `pyproject.toml`'s
   `--ignore` and coverage `omit`, `tsconfig.json`'s and `.c8rc.json`'s `exclude`, the notebook runner's `SET_ASIDE`,
   and `EQUIVALENCE.md`'s section on the port. Equivalence is a merge criterion again, as
   [PRI-028: both implementations change together](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-028) states it: the
   same case IDs and assertions in both languages' tests and tutorials, 100% coverage of both, byte-identical corpora,
   and no difference but those `EQUIVALENCE.md` lists.
2. **The release is 0.7.0**: "The release is 0.7.0", tagged `v0.7.0`, superseding 0.4.0 above, which the earlier stages'
   bumps (0.4.0 to 0.6.0) had passed: removing 0.3's modules is a change dependents must adapt to, so the minor version
   goes up ([PRI-031: the version is the contract](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-031)).

mbse-codegen-python still builds on the modules removed (`Framework.Syntax` and Python's 0.3 syntax nodes), so it stays
pinned to a release before them (0.3.28, `<0.4`, as its `siblings.json` and `pyproject.toml` have it) until its own
port, reported to the user as its gap.

Decided by the agent in building it, for review, each *(agent)*:

- **The nine case studies keep their problems and their order**, each step anchored by its case ID (`T01.1`) and the
  same in both languages, as [PRI-035: tests are notebooks: one suite each, the same case IDs in the same order in both languages](../../../../mbse-basis/docs/PRINCIPLES.md#PRI-035) has
  tutorials. What 0.3 showed that the stored trees no longer have is told as they have it: a place is an anchor that
  `Definitions` gives, and a change an upsert that writes down to it (case studies 2 and 4); parsing and printing keep
  what a version lacks, and `check` says where (3); one store holds several languages (5); a frame witnesses and a
  transaction rebuilds (6); a constraint translated to a dialect is a statement's expression as it stands, and an RTL
  assertion's condition is evaluated as it stands (8 and 9). Case study 7 drops 0.3's step that ran the translation,
  which TypeScript cannot run: TRN runs it. Each toolkit holds `outline`, `at` and `rewrite`, which read and write
  through the builders and mbse-expressions' readers.
- **The skill holds no programs and no per-language references**, as mbse-basis PRI-016 decided (2026-11-03): one
  `SKILL.md`, each practice linking its tutorial steps in both languages. SKL-02, which ran the skill's programs, is
  retired, and SKL-04 and SKL-05 check the links and the tutorials' steps, as mbse-expressions' SKL suite does.
- **`deno.json` maps the ported modules**, so that the TypeScript tutorials run under Deno's Jupyter kernel.

## Risks

- **Size**: question 1's (a) rewrites about 21,000 lines a language, every test case's and tutorial's construction of
  a tree, and every example; the largest of the dependents' ports.
- **Cost**: building through the builders, in transactions, is about 0.05 to 0.08 ms a node (measured above), and
  grows faster than the tree; parsing a large source, and suites that parse hundreds, will slow.
- **Ergonomics and typing**: mbse-schemas' builders are more verbose than `LANGUAGE.Builders.<Kind>()`, which are
  typed in TypeScript so that a wrong kind of child does not compile (SYN-04, a listed deliberate difference). Whether
  mbse-schemas' TypeScript builders type a union's branches as precisely is to check.
- **Identity**: definitions, `Parents`, validation's sharing checks and `fold`'s memo rely on a node's identity
  (`id(node)`), which a nested value lacks (question 2).
- **The commit-time rule**: an install and the trees built with it are separate transactions.
- **No reference between stores**: a constraint and the data it is evaluated over share a store (tutorials 8 and 9).
- **Extension limits**: an extension's adjacency is to a relation of two links and no properties; data owned by a
  schema object fails to write (mbse-expressions' API, Settled in stage 3, 26).
- **Equivalence**: byte-identical JSON in both languages, the Verilog reader's exchange included.
- **mbse-codegen-python breaks** when this releases, until its own port.

---

<!-- nav -->
[← FEA-008: expressive program models](../../../../mbse-basis/docs/features/FEA-008.md) · [Home](../../../README.md)
