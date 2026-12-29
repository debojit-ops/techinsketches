"""Runs a short AI-written teaching snippet from stdin with everything risky removed.

Only a small set of Python is allowed: no files, network, or access to Python's internals.
Exit code 3 means the code was refused before running.
"""
import ast
import builtins
import sys

ALLOWED_MODULES = {"math", "statistics", "itertools", "collections", "heapq", "bisect", "functools"}
LIBRARIES = {"numpy", "pandas"}  # taught on the website, so their examples are run too, with files, network and programs blocked
UNSAFE = {"lib", "ctypeslib", "f2py", "testing", "distutils", "memmap", "DataSource", "load", "save", "savez", "savez_compressed", "savetxt",
          "loadtxt", "genfromtxt", "fromfile", "tofile", "dump", "dumps", "eval", "query", "io", "compat", "util", "api", "core", "os", "sys"}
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


def libraries(tree):
    names = {a.name for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names}
    return (names | {n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom)}) & LIBRARIES


def lock():
    """From here on Python itself stops files being opened, except the libraries' own, and all network and programs."""
    import os
    import sysconfig
    homes = {sysconfig.get_paths()[k] for k in ("stdlib", "platstdlib", "purelib", "platlib")}
    homes |= {os.path.dirname(os.path.dirname(m.__file__)) for m in map(sys.modules.get, LIBRARIES) if m}
    homes = tuple(os.path.normcase(os.path.realpath(h)) + os.sep for h in homes)
    normal, real, reading = os.path.normcase, os.path.realpath, os.O_WRONLY | os.O_RDWR | os.O_CREAT
    blocked = ("socket.", "subprocess.", "shutil.", "ctypes.", "winreg.", "urllib.", "http.", "ftplib.", "smtplib.", "tempfile.")
    system = {"os.system", "os.exec", "os.posix_spawn", "os.spawn", "os.fork", "os.forkpty", "os.remove", "os.rename", "os.rmdir", "os.mkdir",
              "os.link", "os.symlink", "os.chmod", "os.chown", "os.truncate", "os.putenv", "os.kill", "os.startfile"}

    def watch(event, args):
        if event == "open":
            path, mode, flags = args
            if isinstance(path, (str, bytes)) and not (flags or 0) & reading and normal(real(os.fsdecode(path))).startswith(homes):
                return
            refuse("files are not allowed")
        if event in system or event.startswith(blocked):
            refuse(f"{event} is not allowed")

    sys.addaudithook(watch)


def check(tree):
    uses_library = bool(libraries(tree))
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
            if name not in ALLOWED_MODULES | LIBRARIES:
                refuse(f"import of {name} is not allowed")
        if isinstance(node, ast.Attribute):
            own = isinstance(node.value, ast.Name) and node.value.id == "self"
            if (node.attr.startswith("__") and node.attr != "__name__") or node.attr in FRAME_ATTRS or (node.attr.startswith("_") and not own and node.attr != "__name__"):
                refuse(f"access to {node.attr} is not allowed")
            if uses_library and (node.attr in UNSAFE or node.attr.startswith("read_")):
                refuse(f"{node.attr} is not allowed")
        if isinstance(node, ast.Name) and node.id.startswith("__") and node.id != "__name__":
            refuse(f"use of {node.id} is not allowed")
        if isinstance(node, ast.Constant) and isinstance(node.value, str) and "__" in node.value and node.value != "__main__":
            refuse("double underscores in text are not allowed")
        if type(node).__name__ == "MatchClass" and any(a.startswith("_") for a in node.kwd_attrs):
            refuse("private pattern")


def safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    # The libraries load their own parts while they run. The snippet's own imports were already checked in check().
    if level or name not in ALLOWED_MODULES and name.split(".")[0] not in LIBRARIES:
        raise ImportError(name)
    return __import__(name, None, None, fromlist, 0)


def main():
    sys.stdout.reconfigure(encoding="utf-8", newline="\n")
    source = sys.stdin.buffer.read().decode("utf-8")
    try:
        tree = ast.parse(source)
        check(tree)
        needs = libraries(tree)
        try:
            import resource  # not available on Windows
            resource.setrlimit(resource.RLIMIT_AS, ((4096 if needs else 512) * 2**20,) * 2)
        except ImportError:
            pass
        if needs:
            import os
            os.environ["OPENBLAS_NUM_THREADS"] = os.environ["OMP_NUM_THREADS"] = "1"
            for name in needs:
                try:
                    __import__(name)
                except ImportError:
                    refuse(f"{name} is not installed here")
            lock()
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
