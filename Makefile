UUID := dynamic-island@manish-singh.local
BUNDLE := dist/$(UUID).shell-extension.zip

.PHONY: pack test test-shell
pack:
	mkdir -p dist
	gnome-extensions pack --force --extra-source=sources.js --out-dir=dist extension
	unzip -t $(BUNDLE)

test:
	GIO_USE_VFS=local dbus-run-session -- gjs -m tests/sources.js

test-shell:
	bash tests/shell.sh
