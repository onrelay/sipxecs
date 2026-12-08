include $(top_srcdir)/config/utility.am
include $(top_srcdir)/config/java.am
include $(top_srcdir)/config/sipxconfig.am

EXTRA_DIST = \
	plugin \
	src

jardir = @SIPX_JAVADIR@/sipXconfig/plugins
JAR_FILE = sipxagent-config.jar
jar_DATA = $(JAR_FILE)

sipxagent_SRC = $(shell cd $(srcdir); find src -type f -name '*.java')
sipxagent_RESOURCES = $(shell cd $(srcdir)/src; find -type f -not -name '*.java')
plugin_RESOURCES = $(shell cd $(srcdir); find plugin -type f)

sipxagent_PKGS = \
	sipxconfig-neoconf \
	sipxconfig-web \
	$(sipxconfig_web_PKGS)

sipxagent_DEPS = \
	$(call JavaDep,@SIPX_JAVADIR@/sipXcommons @SIPX_JAVADIR@/sipXconfig,$(sipxagent_PKGS))

$(JAR_FILE) : javac-sipxagent $(addprefix src/,$(sipxagent_RESOURCES))
	jar cf $@ \
	  $(call JarInclude,$(JAVAROOT),.) \
	  $(call JarInclude,$(srcdir),$(plugin_RESOURCES)) \
	  $(call JarInclude,$(srcdir)/src,$(sipxagent_RESOURCES))
