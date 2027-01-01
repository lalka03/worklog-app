"""Build the reviewed app function ZIP, including the version-two profile contract."""
import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

MODULES = ("index", "security", "service", "store", "work_profile")


def build(destination):
    root = Path(__file__).resolve().parents[1]
    files = [(f"backend/{name}.py", root / "backend" / f"{name}.py") for name in MODULES]
    files.append(("requirements.txt", root / "backend" / "requirements.txt"))
    for _, source in files:
        if not source.is_file():
            raise FileNotFoundError(f"Required backend module missing: {source.name}")
    with ZipFile(destination, "w", ZIP_DEFLATED) as archive:
        archive.writestr("index.py", "from backend.index import handler\n")
        archive.writestr("backend/__init__.py", "")
        for name, source in files:
            archive.write(source, name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    build(parser.parse_args().destination)
