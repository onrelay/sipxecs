EXTRA_DIST = \
	sipxapp.spec.in \
	package.json \
	packages

BUILD_DIST = ../build/sipXapp/dist
clientdir = @SIPX_VARDIR@/sipxapp

all-local :
	cd $(srcdir) && pnpm --dir packages/configuration install --no-frozen-lockfile
	cd $(srcdir) && pnpm --dir packages/webapp install --no-frozen-lockfile
	cd $(srcdir) && pnpm run build:make

clean-local :
	rm -rf $(BUILD_DIST) $(srcdir)/packages/webapp/build $(srcdir)/packages/webapp/node_modules

install-data-hook :
	$(INSTALL) -d -m 755 $(DESTDIR)$(clientdir)
	cp -r $(BUILD_DIST)/* $(DESTDIR)$(clientdir)
