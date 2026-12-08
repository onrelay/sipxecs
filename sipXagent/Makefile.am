include config/utility.am
include config/project.am

EXTRA_DIST = \
	configure.ac \
	package.json \
	sipxagent.spec.in \
	tsconfig.json \
	bin \
	etc \
	src

SUBDIRS = \
	bin \
	etc \
	config-plugin

agentdir = @SIPX_VARDIR@/sipxagent
systemddir = /usr/lib/systemd/system
settingsdir = @SIPX_DATADIR@/sipxagent
BUILD_DIST = ../build/sipXagent
WEBAPP_DIST = src/webapp/dist

all-local :
	cd $(srcdir) && pnpm install --no-frozen-lockfile
	cd $(srcdir) && pnpm run build:make

clean-local :
	rm -rf $(BUILD_DIST) $(WEBAPP_DIST) $(srcdir)/build $(srcdir)/src/webapp/dist $(srcdir)/node_modules $(srcdir)/src/webapp/node_modules

install-data-hook :
	$(INSTALL) -d -m 755 $(DESTDIR)$(agentdir)
	cp -r $(BUILD_DIST)/* $(DESTDIR)$(agentdir)
	$(INSTALL) -d -m 755 $(DESTDIR)$(agentdir)/webapp
	cp -r $(WEBAPP_DIST)/* $(DESTDIR)$(agentdir)/webapp
	$(INSTALL) -d -m 755 $(DESTDIR)$(settingsdir)
	$(INSTALL) -m 644 $(srcdir)/etc/sipxagent.xml $(DESTDIR)$(settingsdir)/sipxagent.xml
	$(INSTALL) -d -m 755 $(DESTDIR)$(systemddir)
	$(INSTALL) -m 644 $(srcdir)/etc/sipxagent.service $(DESTDIR)$(systemddir)/sipxagent.service
	$(INSTALL) -m 644 $(srcdir)/etc/sipxagent.timer $(DESTDIR)$(systemddir)/sipxagent.timer
