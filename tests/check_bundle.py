"""Validate the shipped GNOME extension without installing it or running its code."""

import json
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
if metadata["name"] != "Panelark" or not isinstance(metadata["version"], int):
    sys.exit("Check the project name and extension version in metadata.json.")
print(f"{metadata['name']} v{metadata['version']} matches extension/ ({len(files)} files)")
