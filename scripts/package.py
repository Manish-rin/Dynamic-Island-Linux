"""Create an installable ZIP with stable file order, permissions and timestamps."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
source = root / 'extension'
target = Path(sys.argv[1])
files = {'LICENSE': root / 'LICENSE'}
for pattern in ('*.js', 'print-status.py', 'metadata.json', 'stylesheet.css', 'NOTICE',
                'schemas/*.gschema.xml'):
    for path in source.glob(pattern):
        if not path.name.startswith('.'):
            files[path.relative_to(source).as_posix()] = path

target.parent.mkdir(parents=True, exist_ok=True)
with TemporaryDirectory(dir=target.parent) as tmp:
    bundle = Path(tmp) / target.name
    with ZipFile(bundle, 'w') as archive:
        for name, path in sorted(files.items()):
            if path.is_symlink() or not path.resolve().is_relative_to(root):
                raise ValueError(f'Unexpected source path: {name}')
            info = ZipInfo(name)
            info.external_attr = 0o100644 << 16
            archive.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED)
    bundle.replace(target)
