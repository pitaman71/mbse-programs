/**
 * RegExp: a regular expression literal's pattern and flags read into the `TypeScript RegExp` term they encode, the
 * `regexpliteral` a `TypeScript5` `constant` holds as its `regexp`.
 *
 * `read(pattern, flags)` gives the writer of that term, which `Parse` gives the constant's `regexp`, or null where they do
 * not parse: the dialect holds a constant's `regexp` "absent where they do not parse", and has no reader of its own
 * (mbse-basis [CAP-226: complete expression dialects](mbse:mbse-basis/docs/capabilities/CAP-226.md#decided), "The model
 * and printers here, the parsers mbse-programs'"). It reads ECMA-262's pattern grammar (22.2.1, "Patterns") of ECMAScript
 * 2025, the 16th Edition, as the dialect's kinds hold it: in the `u` mode and the `v` mode (its class set expressions,
 * string disjunctions and properties of strings), and without them, the web-compatibility grammar of Annex B (B.1.2):
 * `]`, `{` and `}` as characters, a quantifiable lookahead, a legacy octal escape, `\c` where no letter follows, an
 * identity escape of any character but `c` (and `k`, where the pattern names a group), a decimal escape beyond the
 * groups a legacy octal escape or characters, and a class range with a character set as an end its characters. Its trees
 * are regexpp's, the reference parser the dialect's kinds are named for (`@eslint-community/regexpp`, with its
 * `ecmaVersion` 2025 and `strict` off), and so is what it rejects: duplicate flags or a flag ECMAScript has not, `u` and
 * `v` together, a name two groups share where both may match (ES2025 allows it in separate alternatives), a reference to
 * a name no group has, a quantifier's bounds out of order, a class range's ends out of order, a property
 * escape of a name or a value Unicode's tables (ECMA-262's tables 67 to 69, and Unicode 16's scripts) do not have, a
 * negated class that may hold strings, and in the `u` and `v` modes, what Annex B alone allows *(agent)*. A pattern
 * holding a line terminator does not parse: the literal ends there (12.9.5) *(agent)*.
 *
 * What it writes, through the builders (mbse-basis [PRI-019: fluent builder
 * syntax](mbse:mbse-basis/docs/PRINCIPLES.md#PRI-019)): each node regexpp builds, as the dialect names its kind and its
 * properties; a node's spelling, `raw`, where the dialect keeps it (a character's, a character set's, a backreference's,
 * a quantifier's, and the flags'), so the term prints back as written; a flag that is false (`negate`, `unicodeSets`,
 * `strings`, a flags helper's) and a group's absent `modifiers` or `name` not written, as `Parse` writes what is absent; a
 * quantifier's `greedy` always, its absence not meaning false, and its `max` absent where it is unbounded, as the dialect
 * has it; a literal's `flags` only where it has some. Without the `u` and `v` modes a pattern is read, as ECMAScript reads
 * it, in UTF-16 code units: a character beyond the Basic Multilingual Plane, written as itself, is two characters, its
 * surrogates, written without their spelling, which no text holds alone, so they print as escapes, `😀`
 * *(agent)*. A group's name is written decoded, its escapes (`(?<a>)`) printing as the characters they write: a
 * `capturinggroup` keeps no spelling of its name. ID_Start and ID_Continue, which a group's name is spelled of, are read
 * as Python's `str.isidentifier` reads them, Unicode's XID_Start and XID_Continue *(agent)*.
 */

import { Expressions as PythonExpressions } from "@mbse/expressions/Python/Python3";
import { Expressions as R } from "@mbse/expressions/TypeScript/RegExp";

type Writer = (e: any) => any;

/** The code points of `text`. */
const codes = (text: string): number[] => Array.from(text, (c) => c.codePointAt(0)!);

const SYNTAX = new Set(codes("^$\\.*+?()[]{}|"));
const EXTENDED = new Set(codes("^$\\.*+?()[|")); // what Annex B's ExtendedPatternCharacter is not
const DOUBLE = new Set(codes("&!#$%*+,.:;<=>?@^`~")); // ClassSetReservedDoublePunctuator's characters
const CLASS_SYNTAX = new Set(codes("()[]{}/-\\|")); // ClassSetSyntaxCharacter
const RESERVED = new Set(codes("&-!#%,:;<=>@`~")); // ClassSetReservedPunctuator
const TERMINATORS = new Set([0x0A, 0x0D, 0x2028, 0x2029]);
const CONTROLS = new Map([[0x66, 0x0C], [0x6E, 0x0A], [0x72, 0x0D], [0x74, 0x09], [0x76, 0x0B]]);
const SETS = new Map([[0x64, "digit"], [0x73, "space"], [0x77, "word"]]);
const MODIFIERS = new Map(R.MODIFIERS.map(([name, letter]) => [letter, name]));
const FLAGS = new Map(R.FLAGS.map(([name, letter]) => [letter, name]));
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const NAME = LETTERS + "_"; // what a property's name is spelled of, and its value too, with digits
const VALUE = NAME + "0123456789";
const DIGITS = "0123456789abcdefABCDEF";

// Unicode's properties, as ECMA-262 lists them (tables 67, 68 and 69) with their values' aliases, as regexpp's tables
// hold them for ES2025: the General_Category's values, the scripts (Unicode 16), the binary properties, and those of
// strings, which the `v` mode alone allows.
const words = (text: string): Set<string> => new Set(text.split(/\s+/).filter((w) => w !== ""));
const CATEGORY = new Set(["General_Category", "gc"]);
const SCRIPT = new Set(["Script", "Script_Extensions", "sc", "scx"]);
const CATEGORIES = words(`
C Cased_Letter Cc Cf Close_Punctuation Cn Co Combining_Mark Connector_Punctuation Control Cs Currency_Symbol
Dash_Punctuation Decimal_Number Enclosing_Mark Final_Punctuation Format Initial_Punctuation L LC Letter Letter_Number
Line_Separator Ll Lm Lo Lowercase_Letter Lt Lu M Mark Math_Symbol Mc Me Mn Modifier_Letter Modifier_Symbol N Nd Nl No
Nonspacing_Mark Number Open_Punctuation Other Other_Letter Other_Number Other_Punctuation Other_Symbol P
Paragraph_Separator Pc Pd Pe Pf Pi Po Private_Use Ps Punctuation S Sc Separator Sk Sm So Space_Separator Spacing_Mark
Surrogate Symbol Titlecase_Letter Unassigned Uppercase_Letter Z Zl Zp Zs cntrl digit punct`);
const SCRIPTS = words(`
Adlam Adlm Aghb Ahom Anatolian_Hieroglyphs Arab Arabic Armenian Armi Armn Avestan Avst Bali Balinese Bamu Bamum Bass
Bassa_Vah Batak Batk Beng Bengali Bhaiksuki Bhks Bopo Bopomofo Brah Brahmi Brai Braille Bugi Buginese Buhd Buhid Cakm
Canadian_Aboriginal Cans Cari Carian Caucasian_Albanian Chakma Cham Cher Cherokee Chorasmian Chrs Common Copt Coptic
Cpmn Cprt Cuneiform Cypriot Cypro_Minoan Cyrillic Cyrl Deseret Deva Devanagari Diak Dives_Akuru Dogr Dogra Dsrt Dupl
Duployan Egyp Egyptian_Hieroglyphs Elba Elbasan Elym Elymaic Ethi Ethiopic Gara Garay Geor Georgian Glag Glagolitic
Gong Gonm Goth Gothic Gran Grantha Greek Grek Gujarati Gujr Gukh Gunjala_Gondi Gurmukhi Gurung_Khema Guru Han Hang
Hangul Hani Hanifi_Rohingya Hano Hanunoo Hatr Hatran Hebr Hebrew Hira Hiragana Hluw Hmng Hmnp Hrkt Hung
Imperial_Aramaic Inherited Inscriptional_Pahlavi Inscriptional_Parthian Ital Java Javanese Kaithi Kali Kana Kannada
Katakana Katakana_Or_Hiragana Kawi Kayah_Li Khar Kharoshthi Khitan_Small_Script Khmer Khmr Khoj Khojki Khudawadi
Kirat_Rai Kits Knda Krai Kthi Lana Lao Laoo Latin Latn Lepc Lepcha Limb Limbu Lina Linb Linear_A Linear_B Lisu Lyci
Lycian Lydi Lydian Mahajani Mahj Maka Makasar Malayalam Mand Mandaic Mani Manichaean Marc Marchen Masaram_Gondi
Medefaidrin Medf Meetei_Mayek Mend Mende_Kikakui Merc Mero Meroitic_Cursive Meroitic_Hieroglyphs Miao Mlym Modi Mong
Mongolian Mro Mroo Mtei Mult Multani Myanmar Mymr Nabataean Nag_Mundari Nagm Nand Nandinagari Narb Nbat New_Tai_Lue
Newa Nko Nkoo Nshu Nushu Nyiakeng_Puachue_Hmong Ogam Ogham Ol_Chiki Ol_Onal Olck Old_Hungarian Old_Italic
Old_North_Arabian Old_Permic Old_Persian Old_Sogdian Old_South_Arabian Old_Turkic Old_Uyghur Onao Oriya Orkh Orya
Osage Osge Osma Osmanya Ougr Pahawh_Hmong Palm Palmyrene Pau_Cin_Hau Pauc Perm Phag Phags_Pa Phli Phlp Phnx
Phoenician Plrd Prti Psalter_Pahlavi Qaac Qaai Rejang Rjng Rohg Runic Runr Samaritan Samr Sarb Saur Saurashtra Sgnw
Sharada Shavian Shaw Shrd Sidd Siddham SignWriting Sind Sinh Sinhala Sogd Sogdian Sogo Sora Sora_Sompeng Soyo Soyombo
Sund Sundanese Sunu Sunuwar Sylo Syloti_Nagri Syrc Syriac Tagalog Tagb Tagbanwa Tai_Le Tai_Tham Tai_Viet Takr Takri
Tale Talu Tamil Taml Tang Tangsa Tangut Tavt Telu Telugu Tfng Tglg Thaa Thaana Thai Tibetan Tibt Tifinagh Tirh Tirhuta
Tnsa Todhri Todr Toto Tulu_Tigalari Tutg Ugar Ugaritic Unknown Vai Vaii Vith Vithkuqi Wancho Wara Warang_Citi Wcho
Xpeo Xsux Yezi Yezidi Yi Yiii Zanabazar_Square Zanb Zinh Zyyy Zzzz`);
const BINARY = words(`
AHex ASCII ASCII_Hex_Digit Alpha Alphabetic Any Assigned Bidi_C Bidi_Control Bidi_M Bidi_Mirrored CI CWCF CWCM CWKCF
CWL CWT CWU Case_Ignorable Cased Changes_When_Casefolded Changes_When_Casemapped Changes_When_Lowercased
Changes_When_NFKC_Casefolded Changes_When_Titlecased Changes_When_Uppercased DI Dash Default_Ignorable_Code_Point Dep
Deprecated Dia Diacritic EBase EComp EMod EPres Emoji Emoji_Component Emoji_Modifier Emoji_Modifier_Base
Emoji_Presentation Ext ExtPict Extended_Pictographic Extender Gr_Base Gr_Ext Grapheme_Base Grapheme_Extend Hex
Hex_Digit IDC IDS IDSB IDST IDS_Binary_Operator IDS_Trinary_Operator ID_Continue ID_Start Ideo Ideographic Join_C
Join_Control LOE Logical_Order_Exception Lower Lowercase Math NChar Noncharacter_Code_Point Pat_Syn Pat_WS
Pattern_Syntax Pattern_White_Space QMark Quotation_Mark RI Radical Regional_Indicator SD STerm Sentence_Terminal
Soft_Dotted Term Terminal_Punctuation UIdeo Unified_Ideograph Upper Uppercase VS Variation_Selector White_Space XIDC
XIDS XID_Continue XID_Start space`);
const STRINGS = new Set(["Basic_Emoji", "Emoji_Keycap_Sequence", "RGI_Emoji", "RGI_Emoji_Flag_Sequence",
  "RGI_Emoji_Modifier_Sequence", "RGI_Emoji_Tag_Sequence", "RGI_Emoji_ZWJ_Sequence"]);

/** A pattern that does not parse under its flags. */
class Invalid extends Error {}

/** A node read: its kind's tag, the writer of its term, where it starts, and a character's code point, or for a
 * character set -1, which a class range cannot end with, or -2 where it may hold strings (the `v` mode's). */
class Read {
  constructor(readonly kind: string, readonly write: Writer, readonly start: number, readonly value: number) {}
}

const STRINGS_SET = -2;

const UTF16 = new TextDecoder("utf-16le", { fatal: true, ignoreBOM: true }); // a BOM kept, as Python decodes it

/** Whether the code point `cp` (-1 for none) is one of ASCII `letters`. */
const among = (cp: number, letters: string): boolean => cp !== -1 && letters.includes(String.fromCodePoint(cp));

// --- Its kinds, written through the builders ---

function character(raw: string | null, value: number): Writer {
  if (raw === null) return (e) => e.character((c: any) => c.value(BigInt(value))); // a surrogate of a character read in code units, which no text spells alone
  return (e) => e.character((c: any) => c.raw(raw).value(BigInt(value)));
}

/** `.`, `\d`, `\s` or `\w`, or one of the last three negated. */
function escape_set(raw: string, kind: string, negate: boolean): Writer {
  if (negate) return (e) => e.characterset((s: any) => s.raw(raw).setKind(kind).negate(true));
  return (e) => e.characterset((s: any) => s.raw(raw).setKind(kind));
}

/** A property escape, `\p{...}` or `\P{...}`. */
function property_set(raw: string, negate: boolean, strings: boolean, key: string, value: string | null): Writer {
  const write = (s: any): any => {
    s = s.raw(raw).setKind("property");
    s = negate ? s.negate(true) : s;
    s = strings ? s.strings(true) : s;
    return value === null ? s.key(key) : s.key(key).value(value);
  };
  return (e) => e.characterset(write);
}

/** `^`, `$`, `\b` or `\B`. */
function assertion(kind: string, negate: boolean): Writer {
  if (negate) return (e) => e.assertion((a: any) => a.assertionKind(kind).negate(true));
  return (e) => e.assertion((a: any) => a.assertionKind(kind));
}

function lookaround(kind: string, negate: boolean, alternatives: Writer[]): Writer {
  if (negate) return (e) => e.assertion((a: any) => a.assertionKind(kind).negate(true).alternatives(alternatives));
  return (e) => e.assertion((a: any) => a.assertionKind(kind).alternatives(alternatives));
}

function backreference(raw: string, ref: bigint | string): Writer {
  return (e) => e.backreference((b: any) => b.raw(raw).ref(ref));
}

function quantifier(raw: string | null, low: bigint, high: bigint | null, greedy: boolean, element: Writer): Writer {
  const write = (q: any): any => {
    q = raw === null ? q.min(low) : q.raw(raw).min(low);
    q = high === null ? q : q.max(high);
    return q.greedy(greedy).element(element);
  };
  return (e) => e.quantifier(write);
}

/** A flags helper, a literal's or a modifiers': its spelling and the flags it sets. */
function _flags(raw: string, names: Map<string, string>): Writer {
  return (f: any): any => {
    f = f.raw(raw);
    for (const letter of raw) f = f[names.get(letter)!](true);
    return f;
  };
}

function modifiers(add: string, remove: string | null): Writer {
  if (remove === null) return (e) => e.modifiers((m: any) => m.add(_flags(add, MODIFIERS)));
  return (e) => e.modifiers((m: any) => m.add(_flags(add, MODIFIERS)).remove(_flags(remove, MODIFIERS)));
}

function group(mods: Writer | null, alternatives: Writer[]): Writer {
  if (mods === null) return (e) => e.group((g: any) => g.alternatives(alternatives));
  return (e) => e.group((g: any) => g.modifiers(mods).alternatives(alternatives));
}

function capturing(name: string | null, alternatives: Writer[]): Writer {
  if (name === null) return (e) => e.capturinggroup((g: any) => g.alternatives(alternatives));
  return (e) => e.capturinggroup((g: any) => g.name(name).alternatives(alternatives));
}

function _class(sets: boolean, negate: boolean, elements: Writer[]): Writer {
  const write = (c: any): any => {
    c = sets ? c.unicodeSets(true) : c;
    return (negate ? c.negate(true) : c).elements(elements);
  };
  return (e) => e.characterclass(write);
}

function expression_class(negate: boolean, expression: Writer): Writer {
  if (negate) return (e) => e.expressioncharacterclass((x: any) => x.negate(true).expression(expression));
  return (e) => e.expressioncharacterclass((x: any) => x.expression(expression));
}

function range(low: Writer, high: Writer): Writer {
  return (e) => e.characterclassrange((r: any) => r.min(low).max(high));
}

/** A class intersection, `&&`, or subtraction, `--`, by its tag. */
function operation(tag: string, left: Writer, right: Writer): Writer {
  return (e) => e[tag]((o: any) => o.left(left).right(right));
}

/** A class string disjunction, `\q{...}`. */
function disjunction(alternatives: Writer[]): Writer {
  return (e) => e.classstringdisjunction((d: any) => d.alternatives(alternatives));
}

function string(elements: Writer[]): Writer {
  return (e) => e.stringalternative((s: any) => s.elements(elements));
}

function alternative(elements: Writer[]): Writer {
  return (e) => e.alternative((a: any) => a.elements(elements));
}

// --- The reader ---

/** Whether a code point is a character Python spells: not a surrogate, nor the end of the pattern (-1). */
function scalar(cp: number): boolean {
  return (0 <= cp && cp < 0xD800) || cp > 0xDFFF;
}

function id_start(cp: number): boolean {
  return cp === 0x24 || cp === 0x5F || (scalar(cp) && PythonExpressions.isIdentifier(String.fromCodePoint(cp)));
}

function id_part(cp: number): boolean {
  return cp === 0x24 || cp === 0x200C || cp === 0x200D || (
    scalar(cp) && PythonExpressions.isIdentifier("a" + String.fromCodePoint(cp)));
}

type Branch = readonly (readonly [number, number])[];

/** Whether two groups stand in separate alternatives of one disjunction, by the disjunctions and the alternatives
 * that hold each, outermost first: so one pattern may name both alike (ES2025). */
function separated(one: Branch, other: Branch): boolean {
  for (let k = 0; k < Math.min(one.length, other.length); k++) {
    const [disjunction, alternative] = one[k]!;
    const [theirs, their_alternative] = other[k]!;
    if (disjunction !== theirs) return false;
    if (alternative !== their_alternative) return true;
  }
  return false;
}

/** Reads a pattern into its nodes, as regexpp's validator and parser do, one production a method: as code points
 * in the `u` and `v` modes (`unicode`, and `sets` for the `v` mode's), as UTF-16 code units without them. `named` is
 * whether `\k` must name a group: in the `u` and `v` modes, and where the pattern names one. */
class Reader {
  unicode: boolean;
  sets: boolean;
  named: boolean;
  units: number[];
  i = 0;
  groups: number;
  names = new Map<string, Branch[]>(); // each group's name, by where each stands
  references = new Set<string>();
  branch: [number, number][] = []; // the disjunctions and their alternatives that hold what is read
  disjunctions = 0;

  constructor(pattern: string, unicode: boolean, sets: boolean, named: boolean) {
    [this.unicode, this.sets, this.named] = [unicode || sets, sets, named];
    this.units = this.unicode ? codes(pattern) : Array.from({ length: pattern.length }, (_, k) => pattern.charCodeAt(k));
    this.groups = this.count_groups();
  }

  // Characters

  /** The code point (or code unit) `k` past here, -1 past the end. */
  at(k: number): number {
    return this.i + k < this.units.length ? this.units[this.i + k]! : -1;
  }

  eat(text: string): boolean {
    if (Array.from(text).every((c, k) => this.at(k) === c.codePointAt(0))) {
      this.i += text.length;
      return true;
    }
    return false;
  }

  /** The text from `start` to here: null where it splits a character into its surrogates. */
  raw(start: number): string | null {
    const units = this.units.slice(start, this.i);
    if (this.unicode) return units.map((cp) => String.fromCodePoint(cp)).join("");
    const data = new Uint8Array(units.length * 2); // its UTF-16LE
    units.forEach((u, k) => data.set([u & 0xFF, u >> 8], k * 2));
    try {
      return UTF16.decode(data);
    } catch { // a surrogate not in a pair
      return null;
    }
  }

  /** The number the digits of `base` here write, at most `most` of them and at least one, or null. */
  number(base: number, most: number): bigint | null {
    const [start, digits] = [this.i, base <= 10 ? DIGITS.slice(0, base) : DIGITS];
    while (this.i - start < most && among(this.at(0), digits)) this.i += 1;
    if (this.i <= start) return null;
    const prefix = base === 16 ? "0x" : base === 8 ? "0o" : "";
    return BigInt(prefix + this.text(start));
  }

  /** The number `count` hexadecimal digits here write, or null where fewer stand here. */
  hexadecimal(count: number): number | null {
    const start = this.i;
    const value = this.number(16, count);
    if (value !== null && this.i - start === count) return Number(value);
    this.i = start;
    return null;
  }

  /** The capturing groups the pattern opens, which a decimal escape refers to below them: each `(` outside a
   * class but a `(?` that names no group. */
  count_groups(): number {
    let [count, escaped, in_class] = [0, false, false];
    for (const [k, cp] of this.units.entries()) {
      if (escaped) {
        escaped = false;
      } else if (cp === 0x5C) {
        escaped = true;
      } else if (cp === 0x5B || cp === 0x5D) {
        in_class = cp === 0x5B;
      } else if (cp === 0x28 && !in_class) {
        const after = [...this.units.slice(k + 1, k + 4), -1, -1, -1];
        count += after[0] !== 0x3F || (after[1] === 0x3C && after[2] !== 0x3D && after[2] !== 0x21) ? 1 : 0;
      }
    }
    return count;
  }

  // Disjunctions and alternatives

  pattern(): Writer {
    const alternatives = this.disjunction();
    if (this.i < this.units.length || [...this.references].some((name) => !this.names.has(name))) { // an unmatched
      throw new Invalid(); // `)`, a `\` that ends it, a lone `]` or `}`; a reference to a name no group has
    }
    return (e) => e.pattern((p: any) => p.alternatives(alternatives));
  }

  disjunction(): Writer[] {
    this.disjunctions += 1;
    this.branch.push([this.disjunctions, 0]);
    const alternatives = [this.alternative()];
    while (this.eat("|")) {
      this.branch[this.branch.length - 1] = [this.branch[this.branch.length - 1]![0], alternatives.length];
      alternatives.push(this.alternative());
    }
    this.branch.pop();
    const after = this.at(0);
    if (after === 0x2A || after === 0x2B || after === 0x3F || after === 0x7B) throw new Invalid(); // nothing to repeat, or a lone `{`
    return alternatives;
  }

  alternative(): Writer {
    const elements: Read[] = [];
    while (this.at(0) !== -1 && this.term(elements));
    return alternative(elements.map((element) => element.write));
  }

  term(elements: Read[]): boolean {
    let quantifiable = this.assertion(elements);
    if (quantifiable === null) {
      if (!(this.unicode ? this.atom(elements) : this.extended_atom(elements))) return false;
      quantifiable = true;
    }
    if (quantifiable) this.quantifier(elements);
    return true;
  }

  // Assertions and quantifiers

  /** An assertion read into `elements`, and whether a quantifier may follow it, or null where there is none:
   * Annex B's lookahead alone. */
  assertion(elements: Read[]): boolean | null {
    const start = this.i;
    for (const [text, kind, negate] of [["^", "start", false], ["$", "end", false], ["\\b", "word", false],
      ["\\B", "word", true]] as const) {
      if (this.eat(text)) {
        elements.push(new Read(R.ASSERTION, assertion(kind, negate), start, -1));
        return false;
      }
    }
    for (const [text, kind, negate] of [["(?=", "lookahead", false], ["(?!", "lookahead", true],
      ["(?<=", "lookbehind", false], ["(?<!", "lookbehind", true]] as const) {
      if (this.eat(text)) {
        const alternatives = this.disjunction();
        if (!this.eat(")")) throw new Invalid();
        elements.push(new Read(R.ASSERTION, lookaround(kind, negate, alternatives), start, -1));
        return kind === "lookahead" && !this.unicode;
      }
    }
    return null;
  }

  /** A braced quantifier's bounds, `{n}`, `{n,}` or `{n,m}`, its `max` null where it is unbounded, or null where
   * there is none here; out of order, or in the `u` and `v` modes incomplete, a pattern that does not parse. */
  braced(): [bigint, bigint | null] | null {
    const start = this.i;
    if (this.eat("{")) {
      const low = this.number(10, this.units.length);
      if (low !== null) {
        let high: bigint | null = low;
        if (this.eat(",")) high = this.number(10, this.units.length);
        if (this.eat("}")) {
          if (high !== null && high < low) throw new Invalid();
          return [low, high];
        }
      }
      if (this.unicode) throw new Invalid();
      this.i = start;
    }
    return null;
  }

  /** A quantifier of the last of `elements`, where one follows it. */
  quantifier(elements: Read[]): void {
    const symbols = new Map<number, [bigint, bigint | null]>([[0x2A, [0n, null]], [0x2B, [1n, null]], [0x3F, [0n, 1n]]]);
    let bounds = symbols.get(this.at(0)) ?? null;
    if (bounds !== null) {
      this.i += 1;
    } else {
      bounds = this.braced();
      if (bounds === null) return;
    }
    const greedy = !this.eat("?");
    const element = elements.pop()!;
    const raw = this.raw(element.start);
    elements.push(new Read(R.QUANTIFIER, quantifier(raw, ...bounds, greedy, element.write), element.start, -1));
  }

  // Atoms

  /** A character as itself. */
  character(elements: Read[]): boolean {
    const [start, cp] = [this.i, this.at(0)];
    this.i += 1;
    elements.push(new Read(R.CHARACTER, character(this.raw(start), cp), start, cp));
    return true;
  }

  /** An atom of the `u` and `v` modes. */
  atom(elements: Read[]): boolean {
    if (!SYNTAX.has(this.at(0))) return this.character(elements);
    return this.dot(elements) || this.escaped(elements) || this.character_class(elements) || this.group(elements);
  }

  /** An atom of Annex B's grammar, without the `u` and `v` modes. */
  extended_atom(elements: Read[]): boolean {
    if (this.dot(elements) || this.escaped(elements)) return true;
    if (this.at(0) === 0x5C && this.at(1) === 0x63) { // `\c` without a control letter: `\` a character
      this.i += 1;
      elements.push(new Read(R.CHARACTER, character("\\", 0x5C), this.i - 1, 0x5C));
      return true;
    }
    if (this.character_class(elements) || this.group(elements)) return true;
    if (this.braced() !== null) throw new Invalid(); // nothing to repeat
    return !EXTENDED.has(this.at(0)) && this.character(elements);
  }

  dot(elements: Read[]): boolean {
    const start = this.i;
    if (!this.eat(".")) return false;
    elements.push(new Read(R.CHARACTERSET, (e) => e.characterset((s: any) => s.raw(".").setKind("any")), start, -1));
    return true;
  }

  /** An atom escape, `\` and what follows it: a backreference, a character set or a character. */
  escaped(elements: Read[]): boolean {
    const start = this.i;
    if (!this.eat("\\")) return false;
    let found = this.backreference(start) ?? this.set_escape(start) ?? this.character_escape(start);
    if (found === null && this.named && this.eat("k")) {
      const name = this.group_name();
      if (name === null) throw new Invalid();
      this.references.add(name);
      found = new Read(R.BACKREFERENCE, backreference(this.text(start), name), start, -1);
    }
    if (found === null) {
      if (this.unicode) throw new Invalid();
      this.i = start;
      return false;
    }
    elements.push(found);
    return true;
  }

  /** The text from `start` to here, which spells no surrogate apart: an escape's, a group's name among it, whose
   * character beyond the Basic Multilingual Plane, read in code units, is one character, as `raw` decodes it. */
  text(start: number): string {
    return this.units.slice(start, this.i).map((cp) => String.fromCodePoint(cp)).join("");
  }

  /** A decimal escape, a backreference to the group it numbers, or without the `u` and `v` modes, where the
   * pattern has fewer groups, null, a legacy octal escape or characters (Annex B). */
  backreference(start: number): Read | null {
    if (!(0x31 <= this.at(0) && this.at(0) <= 0x39)) return null;
    const here = this.i;
    const number = this.number(10, this.units.length);
    if (number !== null && number <= this.groups) {
      return new Read(R.BACKREFERENCE, backreference(this.text(start), number), start, -1);
    }
    if (this.unicode) throw new Invalid();
    this.i = here;
    return null;
  }

  /** A character class escape, its `\` read: `\d`, `\D`, `\s`, `\S`, `\w` or `\W`, and in the `u` and `v`
   * modes a property escape. */
  set_escape(start: number): Read | null {
    const cp = this.at(0);
    if (SETS.has(cp | 0x20)) {
      this.i += 1;
      return new Read(R.CHARACTERSET, escape_set(this.text(start), SETS.get(cp | 0x20)!, cp < 0x61), start, -1);
    }
    if (!this.unicode || (cp | 0x20) !== 0x70) return null;
    this.i += 1;
    if (!this.eat("{")) throw new Invalid();
    const [key, value, strings] = this.property();
    const negate = cp === 0x50;
    if (!this.eat("}") || (negate && strings)) throw new Invalid();
    const write = property_set(this.text(start), negate, strings, key, value);
    return new Read(R.CHARACTERSET, write, start, strings ? STRINGS_SET : -1);
  }

  /** The name or the value of a property here, of ASCII `letters`. */
  word(letters: string): string {
    const start = this.i;
    while (among(this.at(0), letters)) this.i += 1;
    return this.text(start);
  }

  /** A property escape's key, its value and whether it is a property of strings, by Unicode's tables. */
  property(): [string, string | null, boolean] {
    const start = this.i;
    const name = this.word(NAME);
    if (name && this.eat("=")) {
      const value = this.word(VALUE);
      if ((CATEGORY.has(name) && CATEGORIES.has(value)) || (SCRIPT.has(name) && SCRIPTS.has(value))) {
        return [name, value, false];
      }
      throw new Invalid();
    }
    this.i = start;
    const lone = this.word(VALUE);
    if (CATEGORIES.has(lone)) return ["General_Category", lone, false];
    if (BINARY.has(lone) || (this.sets && STRINGS.has(lone))) return [lone, null, STRINGS.has(lone)];
    throw new Invalid();
  }

  /** A character escape, its `\` read: its character, or null. */
  character_escape(start: number): Read | null {
    const value = this.escape_value();
    if (value === null) return null;
    return new Read(R.CHARACTER, character(this.raw(start), value), start, value);
  }

  /** The code point a character escape writes, its `\` read: a control escape, `\c` and a letter, `\0`, a
   * hexadecimal or a Unicode escape, a legacy octal escape (Annex B) or an identity escape; or null. */
  escape_value(): number | null {
    const [cp, after] = [this.at(0), this.at(1)];
    if (CONTROLS.has(cp)) {
      this.i += 1;
      return CONTROLS.get(cp)!;
    }
    if (cp === 0x63 && among(after, LETTERS)) {
      this.i += 2;
      return after % 0x20;
    }
    if (cp === 0x30 && !(0x30 <= after && after <= 0x39)) {
      this.i += 1;
      return 0;
    }
    if (cp === 0x75 || cp === 0x78) {
      this.i += 1;
      const value = cp === 0x78 ? this.hexadecimal(2) : this.unicode_escape(this.unicode);
      if (value !== null) return value;
      if (this.unicode) throw new Invalid();
      this.i -= 1; // Annex B: an identity escape
    }
    if (!this.unicode && 0x30 <= cp && cp <= 0x37) return this.octal();
    let identity: boolean;
    if (this.unicode) {
      identity = SYNTAX.has(cp) || cp === 0x2F;
    } else { // Annex B: any but `c`, and `k` where the pattern names a group
      identity = cp !== -1 && cp !== 0x63 && !(this.named && cp === 0x6B);
    }
    if (identity) {
      this.i += 1;
      return cp;
    }
    return null;
  }

  /** A legacy octal escape's value (Annex B): `\0` to `\377`. */
  octal(): number {
    return Number(this.number(8, this.at(0) <= 0x33 ? 3 : 2)!); // an octal digit stands here
  }

  /** A Unicode escape's code point, its `\u` read: `\uHHHH`, and where `unicode`, a surrogate pair's escapes
   * as one and `\u{H...}`; or null where none stands here. */
  unicode_escape(unicode: boolean): number | null {
    const value = this.hexadecimal(4);
    if (value !== null) {
      const here = this.i;
      if (unicode && 0xD800 <= value && value <= 0xDBFF && this.eat("\\u")) {
        const trail = this.hexadecimal(4);
        if (trail !== null && 0xDC00 <= trail && trail <= 0xDFFF) return 0x10000 + (value - 0xD800) * 0x400 + trail - 0xDC00;
        this.i = here;
      }
      return value;
    }
    const start = this.i;
    if (unicode && this.eat("{")) {
      const big = this.number(16, this.units.length);
      if (big !== null && big <= 0x10FFFF && this.eat("}")) return Number(big);
    }
    this.i = start;
    return null;
  }

  // Groups

  /** A group's name, `<name>`, decoded, or null where no `<` follows; where no name and `>` do, a pattern that
   * does not parse. */
  group_name(): string | null {
    if (!this.eat("<")) return null;
    const name: string[] = [];
    while (true) {
      const here = this.i;
      let cp: number | null = this.at(0);
      if (this.eat("\\u")) {
        cp = this.unicode_escape(true);
        if (cp === null) throw new Invalid();
      } else if (0xD800 <= cp && cp <= 0xDBFF && 0xDC00 <= this.at(1) && this.at(1) <= 0xDFFF) { // a surrogate pair, read in code units
        cp = 0x10000 + (cp - 0xD800) * 0x400 + this.at(1) - 0xDC00;
        this.i += 2;
      } else {
        this.i += 1;
      }
      if (!(name.length ? id_part(cp) : id_start(cp))) {
        this.i = here;
        break;
      }
      name.push(String.fromCodePoint(cp));
    }
    if (!name.length || !this.eat(">")) throw new Invalid();
    return name.join("");
  }

  /** A capturing group, named or not, or a group that captures nothing, with its modifiers (ES2025). */
  group(elements: Read[]): boolean {
    const start = this.i;
    if (!this.eat("(")) return false;
    let [name, mods]: [string | null, Writer | null] = [null, null];
    let captures = !this.eat("?");
    if (!captures) {
      name = this.group_name();
      captures = name !== null;
    }
    if (name !== null) {
      if ((this.names.get(name) ?? []).some((other) => !separated([...this.branch], other))) {
        throw new Invalid(); // named twice where both may match
      }
      if (!this.names.has(name)) this.names.set(name, []);
      this.names.get(name)!.push([...this.branch]);
    } else if (!captures) {
      mods = this.modifiers();
      if (!this.eat(":")) throw new Invalid();
    }
    const alternatives = this.disjunction();
    if (!this.eat(")")) throw new Invalid();
    if (captures) {
      elements.push(new Read(R.CAPTURINGGROUP, capturing(name, alternatives), start, -1));
    } else {
      elements.push(new Read(R.GROUP, group(mods, alternatives), start, -1));
    }
    return true;
  }

  /** A modifiers' letters, `ims`, each once. */
  letters(): string {
    const start = this.i;
    while ([0x69, 0x6D, 0x73].includes(this.at(0))) this.i += 1;
    const spelled = this.text(start);
    if (new Set(spelled).size !== spelled.length) throw new Invalid();
    return spelled;
  }

  /** A group's modifiers, `ims-ims`, or null where it has none. */
  modifiers(): Writer | null {
    const add = this.letters();
    if (!this.eat("-")) return add ? modifiers(add, null) : null;
    const remove = this.letters();
    if (!(add || remove) || [...add].some((letter) => remove.includes(letter))) throw new Invalid();
    return modifiers(add, remove);
  }

  // Classes

  character_class(elements: Read[]): boolean {
    const start = this.i;
    if (!this.eat("[")) return false;
    const negate = this.eat("^");
    let read: Read;
    if (this.sets) {
      read = this.class_set(start, negate);
    } else {
      read = new Read(R.CHARACTERCLASS, _class(false, negate, this.class_ranges()), start, -1);
    }
    if (!this.eat("]")) throw new Invalid();
    elements.push(read);
    return true;
  }

  /** A class's elements, without the `v` mode: characters, character sets and ranges. */
  class_ranges(): Writer[] {
    const out: Read[] = [];
    let low: Read | null;
    while ((low = this.class_atom()) !== null) {
      out.push(low);
      const hyphen = this.i;
      if (!this.eat("-")) continue;
      out.push(new Read(R.CHARACTER, character("-", 0x2D), hyphen, 0x2D));
      const high = this.class_atom();
      if (high === null) break;
      out.push(high);
      if (low.value < 0 || high.value < 0) { // Annex B: a character set as an end, its characters and `-`
        if (this.unicode) throw new Invalid();
        continue;
      }
      if (low.value > high.value) throw new Invalid();
      out.splice(-3);
      out.push(new Read(R.CHARACTERCLASSRANGE, range(low.write, high.write), low.start, -1));
    }
    return out.map((read) => read.write);
  }

  /** A class's character or character set, without the `v` mode, or null where `]` or the end stands here. */
  class_atom(): Read | null {
    const start = this.i;
    let cp = this.at(0);
    if (cp !== -1 && cp !== 0x5C && cp !== 0x5D) {
      this.i += 1;
      return new Read(R.CHARACTER, character(this.raw(start), cp), start, cp);
    }
    if (!this.eat("\\")) return null;
    cp = this.at(0);
    const after = this.at(1);
    let value: number | null = null;
    if (cp === 0x62 || (this.unicode && cp === 0x2D)) { // `\b`, a backspace; `\-`
      [value, this.i] = [cp === 0x62 ? 0x08 : 0x2D, this.i + 1];
    } else if (!this.unicode && cp === 0x63 && ((0x30 <= after && after <= 0x39) || after === 0x5F)) { // Annex B: `\c` and a
      [value, this.i] = [after % 0x20, this.i + 2]; // digit or `_`
    }
    if (value !== null) return new Read(R.CHARACTER, character(this.text(start), value), start, value);
    const found = this.set_escape(start) ?? this.character_escape(start);
    if (found !== null) return found;
    if (this.unicode) throw new Invalid();
    if (cp === 0x63) return new Read(R.CHARACTER, character("\\", 0x5C), start, 0x5C); // Annex B: `\c` without a control letter, `\` a character
    this.i = start; // `\k` where the pattern names a group, or a `\` that ends it
    return null;
  }

  // Classes of the `v` mode: class set expressions

  /** A class of the `v` mode, its `[` and `^` read: a union of operands and ranges, a `characterclass`, or an
   * intersection or a subtraction, an `expressioncharacterclass`; its code point -2 where it may hold strings,
   * which a negated one may not. */
  class_set(start: number, negate: boolean): Read {
    const elements: Read[] = [];
    let strings: boolean;
    if (this.at(0) === 0x5D) {
      strings = false;
    } else if (this.set_character(elements)) {
      strings = false;
      if (!this.set_range(elements)) {
        for (const [operator, tag] of [["&&", R.CLASSINTERSECTION], ["--", R.CLASSSUBTRACTION]] as const) {
          if (this.eat(operator)) return this.operation(start, negate, elements.pop()!, operator, tag, false);
        }
      }
      strings = this.union(elements, strings);
    } else {
      const found = this.set_operand(elements);
      if (found === null) throw new Invalid();
      for (const [operator, tag] of [["&&", R.CLASSINTERSECTION], ["--", R.CLASSSUBTRACTION]] as const) {
        if (this.eat(operator)) return this.operation(start, negate, elements.pop()!, operator, tag, found);
      }
      strings = this.union(elements, found);
    }
    if (negate && strings) throw new Invalid();
    const write = _class(true, negate, elements.map((read) => read.write));
    return new Read(R.CHARACTERCLASS, write, start, strings ? STRINGS_SET : -1);
  }

  /** An intersection or a subtraction of classes, its first `operator` read after its first operand, `left`, an
   * `expressioncharacterclass`: what an intersection holds is a string only where each operand may hold one, what
   * a subtraction holds only where its first may. */
  operation(start: number, negate: boolean, left: Read, operator: string, tag: string, strings: boolean): Read {
    while (true) {
      const operands: Read[] = [];
      const found = this.at(0) === operator.codePointAt(0) ? null : this.set_operand(operands);
      if (found === null) throw new Invalid(); // `&&&`, or no operand
      if (tag === R.CLASSINTERSECTION) strings = strings && found;
      left = new Read(tag, operation(tag, left.write, operands[0]!.write), left.start, -1);
      if (!this.eat(operator)) break;
    }
    if (negate && strings) throw new Invalid();
    return new Read(R.EXPRESSIONCHARACTERCLASS, expression_class(negate, left.write), start,
      strings ? STRINGS_SET : -1);
  }

  /** A union's further operands and ranges, read into `elements`: whether it may hold strings. */
  union(elements: Read[], strings: boolean): boolean {
    while (true) {
      if (this.set_character(elements)) {
        this.set_range(elements);
        continue;
      }
      const found = this.set_operand(elements);
      if (found === null) return strings;
      strings = strings || found;
    }
  }

  /** A range, `a-z`, its first character the last of `elements`. */
  set_range(elements: Read[]): boolean {
    const here = this.i;
    if (this.eat("-")) {
      if (this.set_character(elements)) {
        const [high, low] = [elements.pop()!, elements.pop()!];
        if (low.value > high.value) throw new Invalid();
        elements.push(new Read(R.CHARACTERCLASSRANGE, range(low.write, high.write), low.start, -1));
        return true;
      }
      this.i = here;
    }
    return false;
  }

  /** A class set operand read into `elements`, but a character: a nested class, a character class escape or a
   * class string disjunction, or else a character; whether it may hold strings, or null where none stands here. */
  set_operand(elements: Read[]): boolean | null {
    const start = this.i;
    let read: Read;
    if (this.eat("[")) {
      read = this.class_set(start, this.eat("^"));
      if (!this.eat("]")) throw new Invalid();
    } else if (this.eat("\\q{")) {
      const alternatives: Writer[] = [];
      let strings = false;
      while (true) {
        const characters: Read[] = [];
        while (this.set_character(characters));
        strings = strings || characters.length !== 1;
        alternatives.push(string(characters.map((each) => each.write)));
        if (!this.eat("|")) break;
      }
      if (!this.eat("}")) throw new Invalid();
      read = new Read(R.CLASSSTRINGDISJUNCTION, disjunction(alternatives), start, strings ? STRINGS_SET : -1);
    } else {
      const escape = this.eat("\\") ? this.set_escape(start) : null;
      if (escape === null) {
        this.i = start;
        return this.set_character(elements) ? false : null;
      }
      read = escape;
    }
    elements.push(read);
    return read.value === STRINGS_SET;
  }

  /** A class set character read into `elements`: any but a syntax character or a doubled punctuator, or an
   * escape of a character, of a reserved punctuator, or `\b`. */
  set_character(elements: Read[]): boolean {
    const [start, cp] = [this.i, this.at(0)];
    if (!(cp === this.at(1) && DOUBLE.has(cp)) && cp !== -1 && !CLASS_SYNTAX.has(cp)) return this.character(elements);
    if (!this.eat("\\")) return false;
    let value = this.escape_value();
    if (value === null && (RESERVED.has(this.at(0)) || this.at(0) === 0x62)) {
      value = this.at(0) === 0x62 ? 0x08 : this.at(0);
      this.i += 1;
    }
    if (value === null) {
      this.i = start;
      return false;
    }
    elements.push(new Read(R.CHARACTER, character(this.text(start), value), start, value));
    return true;
  }
}

/** The writer of the `TypeScript RegExp` term a regular expression literal's `pattern` and `flags` encode, a
 * `regexpliteral`, given where a term of the dialect stands; or null where they do not parse: a flag ECMAScript has
 * not, a flag twice, `u` and `v` together, a line terminator in the pattern, or a pattern its flags' grammar
 * rejects. */
export function read(pattern: string, flags: string): Writer | null {
  const letters = Array.from(flags);
  const set = new Set(letters);
  if (letters.some((c) => !FLAGS.has(c)) || set.size !== letters.length || (set.has("u") && set.has("v"))) return null;
  if (codes(pattern).some((cp) => TERMINATORS.has(cp))) return null;
  const [unicode, sets] = [set.has("u"), set.has("v")];
  let body: Writer;
  try {
    let reader = new Reader(pattern, unicode, sets, unicode || sets);
    body = reader.pattern();
    if (reader.names.size && !reader.named) { // a pattern that names a group reads `\k` as a reference to one
      reader = new Reader(pattern, unicode, sets, true);
      body = reader.pattern();
    }
  } catch { // what the reader throws, `Invalid`
    return null;
  }
  if (!flags) return (e) => e.regexpliteral((r: any) => r.pattern(body));
  return (e) => e.regexpliteral((r: any) => r.pattern(body).flags(_flags(flags, FLAGS)));
}
