UUID := dynamic-island@manish-singh.local
BUNDLE := dist/panelark.shell-extension.zip
MODULES := $(filter-out extension/extension.js extension/prefs.js,$(wildcard extension/*.js))

.PHONY: pack check-bundle test test-shell test-startup test-gtk
pack:
	glib-compile-schemas --dry-run --strict extension/schemas
	mkdir -p dist
	gnome-extensions pack --force --extra-source=print-status.py $(addprefix --extra-source=,$(notdir $(MODULES))) --out-dir=dist extension
	mv dist/$(UUID).shell-extension.zip $(BUNDLE)
	$(MAKE) check-bundle

check-bundle:
	python3 tests/check_bundle.py $(BUNDLE)

test:
	python3 tests/printing.py
	GIO_USE_VFS=local dbus-run-session -- gjs -m tests/sources.js

test-shell:
	bash tests/shell.sh

test-startup: check-bundle
	bash tests/startup.sh

test-gtk: check-bundle
	bash tests/gtk.sh
