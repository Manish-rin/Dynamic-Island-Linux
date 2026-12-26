"""Validate the shipped GNOME extension without installing it or running its code."""

import json
import re
from pathlib import Path
import sys
from zipfile import ZipFile

source = Path(__file__).resolve().parents[1] / "extension"
bundle = Path(sys.argv[1])
files = {"LICENSE": source.parent / "LICENSE"}
for path in source.rglob("*"):
    if (path.is_file() and not path.name.startswith(".") and path.name != "gschemas.compiled"
            and "__pycache__" not in path.parts and path.suffix != ".pyc"):
        files[path.relative_to(source).as_posix()] = path
with ZipFile(bundle) as archive:
    if sorted(archive.namelist()) != sorted(files):
        sys.exit("Archive contents differ from extension/. Run make pack.")
    for name in files:
        if archive.read(name) != files[name].read_bytes():
            sys.exit(f"{name} is out of date in {bundle}. Run make pack.")
    metadata = json.loads(archive.read("metadata.json"))

if metadata["uuid"] != "dynamic-island@manish-singh.local":
    sys.exit("Extension ID changed. Existing installations would no longer upgrade in place.")
build = metadata.get("version")
if metadata["name"] != "Panelark" or type(build) is not int or build < 1:
    sys.exit("Check the project name and positive integer GNOME build in metadata.json.")
version = metadata.get("version-name")
number = r"(?:0|[1-9][0-9]*)"
if (not isinstance(version, str) or len(version) > 16 or
        not re.fullmatch(rf"{number}\.{number}\.{number}", version)):
    sys.exit("version-name must be MAJOR.MINOR.PATCH, at most 16 characters, without leading zeroes.")
print(f"{metadata['name']} v{version} (GNOME build {build}) matches extension/ ({len(files)} files)")
