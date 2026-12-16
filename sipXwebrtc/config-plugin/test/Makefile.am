include $(top_srcdir)/config/utility.am
include $(top_srcdir)/config/java.am
include $(top_srcdir)/config/sipxconfig-integration-testing.am

EXTRA_DIST = \
	$(test_SRC)

precommit : check
	$(MAKE) sipxconfig-reset-integration-test plugin-reset-integration-test check-integration

# No tests written yet: only compile when test sources exist (java.am fails on an empty test_SRC).
noinst_DATA = $(if $(test_SRC),javac-test)

webrtc_test_PKGS = \
	$(sipxconfig_test_integration_PKGS)

webrtc_test_DEPS = \
	$(JAVAROOT) \
	../classes \
	$(srcdir) \
	$(srcdir)/../src \
	$(abspath $(top_srcdir)/../sipXconfig/neoconf/test/) \
	$(call JavaDep, @SIPX_JAVADIR@/sipXcommons @SIPX_JAVADIR@/sipXconfig,$(webrtc_test_PKGS))

test_SRC = $(shell cd $(srcdir); find . \( \
	 -name '*.java' \
	\) )
