"""SystemVerilog as a language of mbse-programs, IEEE 1800-2005 to IEEE 1800-2023 with Verilog (IEEE 1364-1995 to
IEEE 1364-2005) its subset: its items, statements and their parts (`Statements`), as value objects refining
`Programs.Framework.Statement`, whose expressions, data types, patterns, sequences and properties, constraints and
directives are the terms of mbse-expressions' SystemVerilog family; source read into a store through slang (`Parse`),
printed from it (`Print`), the names it declares resolved (`Definitions`), and checked against an edition of IEEE 1364
or IEEE 1800 (`Check`, over the standards `Standards` records).

`INSTALLS` lists, in the order they run, the installs a store needs to hold SystemVerilog programs, each in a
transaction of its own; `store()` gives a new store with each run. Checking an edition needs the standards as data too,
which `Standards.prepare(store)` writes, so `store()` leaves it to the caller that checks, as C's does."""

from typing import Any

from mbse.Expressions import Framework as Expressions
from mbse.Expressions.SystemVerilog.Assertions import Expressions as SVAssertions
from mbse.Expressions.SystemVerilog.Constraints import Expressions as SVConstraints
from mbse.Expressions.SystemVerilog.Expressions import Expressions as SVExpressions
from mbse.Expressions.SystemVerilog.Patterns import Expressions as SVPatterns
from mbse.Expressions.SystemVerilog.Preprocessor import Expressions as SVPreprocessor
from mbse.Expressions.SystemVerilog.Types import Expressions as SVTypes
from mbse.Schemas.Framework import Builders

from ..Framework import Model
from . import Check, Definitions, Parse, Print, Standards, Statements
from .Statements import install

INSTALLS = (Expressions.install, SVExpressions.install, SVTypes.install, SVPatterns.install, SVAssertions.install,
            SVConstraints.install, SVPreprocessor.install, Model.install, Statements.install)


def store() -> Any:
    """A new store holding every schema a SystemVerilog program needs: `INSTALLS`, each run in a transaction of its
    own."""
    made = Builders.Store()
    for each in INSTALLS:
        made.transaction(each)
    return made


__all__ = ["Check", "Definitions", "INSTALLS", "Parse", "Print", "Standards", "Statements", "install", "store"]
