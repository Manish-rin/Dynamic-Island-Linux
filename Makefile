UUID := dynamic-island@manish-singh.local
BUNDLE := dist/panelark.shell-extension.zip

.PHONY: pack check-bundle test test-shell test-startup
pack:
	mkdir -p dist
	gnome-extensions pack --force --extra-source=sources.js --extra-source=notifications.js --out-dir=dist extension
	mv dist/$(UUID).shell-extension.zip $(BUNDLE)
	$(MAKE) check-bundle

check-bundle:
	python3 tests/check_bundle.py $(BUNDLE)

test:
	GIO_USE_VFS=local dbus-run-session -- gjs -m tests/sources.js

test-shell:
	bash tests/shell.sh

test-startup: check-bundle
	bash tests/startup.sh
