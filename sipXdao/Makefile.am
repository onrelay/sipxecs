EXTRA_DIST = \
	sipxdao.spec.in

BUILD_DIST = ../build/sipXdao
daodir = @SIPX_VARDIR@/sipxdao

all-local :
	cd $(srcdir) && pnpm install --no-frozen-lockfile
	cd $(srcdir) && pnpm run build:make

clean-local :
	rm -rf $(BUILD_DIST) $(srcdir)/build $(srcdir)/node_modules

install-data-hook :
	$(INSTALL) -d -m 755 $(DESTDIR)$(daodir)
	cp -r $(BUILD_DIST)/* $(DESTDIR)$(daodir)
