"""What the case studies share: `outline`, which shows a stored tree one syntax node or term per line; `at`, which reads
the place an anchor names; and `rewrite`, which writes at it.

A file is a reference object that the workspace owns by its path, and it holds its tree as one value: its statements are
value objects of its language's kinds, its expressions mbse-expressions' terms, values too. Both helpers read the tree
through mbse-expressions' readers (`Objects.properties`), the same for every language. Case study 1 explains the tree,
and case study 2 rewriting.
"""

from mbse.Expressions.Framework import Objects
from mbse.Programs.Framework import Model
from mbse.Schemas.Framework import Schemas


def _branch(value):
    """A union value's one branch, as its tag and its value object; a value object as it is, without a tag."""
    if isinstance(value.as_schema(), Schemas.OfObject.Data):
        return None, value
    ((tag, record),) = Objects.properties(value).items()
    return tag, record


def _shown(value):
    return f"'{value}'" if isinstance(value, str) else str(value)


def outline(value, label="", depth=0):
    """The tree under `value`, a syntax node or a term read within the transaction open, one per line, indented by
    depth: its kind (its schema's name without its module) and the attributes it has set, under the property that
    holds it, such as `left: Variable(name='width')` under a `BinOp`."""
    _, held_node = _branch(value)
    attributes, children = [], []
    for name, held in Objects.properties(held_node).items():
        if isinstance(held, Objects.Listed) and all(Objects.is_object(v) for v in held.values):
            children += [(f"{name}[{i}]", v) for i, v in enumerate(held.values)]
        elif Objects.is_object(held):
            children.append((name, held))
        elif isinstance(held, Objects.Listed):
            attributes.append(f"{name}=[{', '.join(_shown(v) for v in held.values)}]")
        else:
            attributes.append(f"{name}={_shown(held)}")
    kind = held_node.as_schema().name.rsplit(".", 1)[-1]
    lines = ["  " * depth + label + kind + (f"({', '.join(attributes)})" if attributes else "")]
    lines += [outline(child, f"{name}: ", depth + 1) for name, child in children]
    return "\n".join(lines)


def _steps(anchor):
    """The steps from a file to the place an anchor names: its statement's path (`body[1].body[0]`), then its property
    and the place's path within that property's value, each a property's name or a container's index."""
    steps = []
    for part in str(anchor.statement).split("."):
        if part:
            name, _, index = part.partition("[")
            steps += [name, int(index[:-1])] if index else [name]
    return steps + ([anchor.property, *anchor.term] if anchor.property is not None else [])


def at(file, anchor):
    """What the place an anchor names holds, in `file`, a file read within the transaction open: a statement, a term or
    a value object."""
    value = file
    for step in _steps(anchor):
        if isinstance(step, int):
            value = value.values[step]
        else:
            value = Objects.properties(_branch(value)[1])[step]
    return value


def _down(value, steps, spec):
    """The spec that writes `spec` at the end of `steps` below `value`, read within the transaction open, through each
    union the branch it holds: what it gives holds no visitor."""
    if not steps:
        return spec
    tag, held_node = _branch(value)
    if tag is not None:
        inner = _down(held_node, steps, spec)
        return lambda union: getattr(union, tag)(inner)
    name, rest = steps[0], steps[1:]
    held = Objects.properties(held_node)[name]
    if rest and isinstance(rest[0], int):
        index, inner = rest[0], _down(held.values[rest[0]], rest[1:], spec)
        return lambda builder: getattr(builder, name)({index: inner})
    inner = _down(held, rest, spec)
    return lambda builder: getattr(builder, name)(inner)


def rewrite(store, path, anchor, spec):
    """Writes `spec` at `anchor`, a place in the file the workspace holds at `path` that the language's `Definitions`
    gave, in a transaction of its own: one upsert of the file, which writes down to the place through the builders and
    merges into what the file holds, leaving the rest of its tree as it was."""
    with store.transaction():
        file = store.singleton(Model.WORKSPACE).files({"path": path})
        kind, write = file.as_schema().name, _down(file, _steps(anchor), spec)
    symbols = {"ws": store.registered("Programs.Framework.Workspace"), "file": store.registered(kind)}
    store.transaction(lambda txn: txn.uid(path).mutations([lambda mu: mu.upsert(lambda u: u.exists([lambda p: p
        .symbols(symbols)
        .spec([lambda _: _.ws.files({path: lambda e: e.file(_.file)}), lambda _: write(_.file)])]))]))
