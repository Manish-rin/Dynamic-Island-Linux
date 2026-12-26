BUNDLE := dist/panelark.shell-extension.zip

.PHONY: pack check-bundle test test-shell test-startup test-gtk
pack:
	glib-compile-schemas --dry-run --strict extension/schemas
	python3 scripts/package.py $(BUNDLE)
	$(MAKE) check-bundle
	cd dist && sha256sum $(notdir $(BUNDLE)) > SHA256SUMS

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
