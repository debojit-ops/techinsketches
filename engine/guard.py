"""Runs a short AI-written teaching snippet from stdin with everything risky removed.

Only a small set of Python is allowed: no files, network, or access to Python's internals.
Exit code 3 means the code was refused before running.
"""
import ast
import builtins
import sys

ALLOWED_MODULES = {"math", "itertools", "collections", "heapq", "bisect", "functools"}
ALLOWED_BUILTINS = """abs all any ascii bin bool bytearray bytes callable chr classmethod complex dict divmod enumerate
filter float format frozenset hash hex id int isinstance issubclass iter len list map max min next object oct ord pow print
property range repr reversed round set slice sorted staticmethod str sum super tuple type zip True False None NotImplemented
Ellipsis __build_class__ BaseException Exception ArithmeticError AssertionError AttributeError IndexError KeyError LookupError
NameError OverflowError RecursionError RuntimeError StopIteration TypeError UnboundLocalError ValueError ZeroDivisionError""".split()
FRAME_ATTRS = {"gi_frame", "gi_code", "gi_yieldfrom", "cr_frame", "cr_code", "ag_frame", "ag_code",
               "f_back", "f_globals", "f_locals", "f_builtins", "f_code", "tb_frame", "tb_next"}


def refuse(why):
    print(why, file=sys.stderr)
    sys.exit(3)


def check(tree):
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names = [a.name for a in node.names]
        elif isinstance(node, ast.ImportFrom):
            names = [node.module or "."]
            if any(a.name.startswith("_") for a in node.names):
                refuse("private import")
        else:
            names = []
        for name in names:
            if name not in ALLOWED_MODULES:
                refuse(f"import of {name} is not allowed")
        if isinstance(node, ast.Attribute):
            own = isinstance(node.value, ast.Name) and node.value.id == "self"
            if node.attr.startswith("__") or node.attr in FRAME_ATTRS or (node.attr.startswith("_") and not own):
                refuse(f"access to {node.attr} is not allowed")
        if isinstance(node, ast.Name) and node.id.startswith("__") and node.id != "__name__":
            refuse(f"use of {node.id} is not allowed")
        if isinstance(node, ast.Constant) and isinstance(node.value, str) and "__" in node.value and node.value != "__main__":
            refuse("double underscores in text are not allowed")
        if type(node).__name__ == "MatchClass" and any(a.startswith("_") for a in node.kwd_attrs):
            refuse("private pattern")


def safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    if level or name not in ALLOWED_MODULES:
        raise ImportError(name)
    return __import__(name, None, None, fromlist, 0)


def main():
    sys.stdout.reconfigure(encoding="utf-8", newline="\n")
    source = sys.stdin.buffer.read().decode("utf-8")
    try:
        import resource  # not available on Windows
        resource.setrlimit(resource.RLIMIT_AS, (512 * 2**20,) * 2)
    except ImportError:
        pass
    try:
        tree = ast.parse(source)
        check(tree)
        code = compile(tree, "<slide>", "exec")
    except SyntaxError:
        print("SyntaxError")
        return
    allowed = {n: getattr(builtins, n) for n in ALLOWED_BUILTINS}
    allowed["__import__"] = safe_import
    try:
        exec(code, {"__builtins__": allowed, "__name__": "__main__"})
    except Exception as e:  # puzzles may crash on purpose: the error name is part of the answer
        print(type(e).__name__)


main()
