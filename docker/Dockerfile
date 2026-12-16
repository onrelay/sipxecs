# sipXecs build-and-run container (Rocky Linux 9, x86_64)
#
# One container both builds the RPMs from the host checkout mounted at
# /src/sipxecs and runs the installed sipXecs services under systemd.
# See docker/README.md for usage.

FROM --platform=linux/amd64 docker.io/rockylinux/rockylinux:9

ENV container=docker \
    LANG=C.UTF-8

# Base tools. Build dependencies themselves are installed by
# `sipxecs-build --configure` so the list stays in one place.
RUN dnf -y update \
 && dnf -y install systemd sudo git wget which procps-ng hostname iproute \
        dnf-plugins-core yum-utils less vim-minimal openssh-clients tmux \
 && dnf clean all

# Artifact Registry plugin, needed to read the sipxcom dnf repo outside Google Cloud
# (see sipXwiki/environment.rst).
RUN wget -O /etc/yum.repos.d/artifact-registry-plugin.repo \
        https://storage.googleapis.com/sipxecs/artifact-registry/artifact-registry-plugin.repo \
 && dnf -y install yum-plugin-artifact-registry \
 && dnf clean all

# sipx user with passwordless sudo (see sipXwiki/building.rst).
RUN groupadd -r sipx \
 && useradd -M -r -g sipx -d /etc/sipxpbx -s /bin/bash -c sipx sipx \
 && echo 'sipx ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/sipx \
 && chmod 0440 /etc/sudoers.d/sipx \
 && git config --system --add safe.directory /src/sipxecs \
 && printf 'set -g mouse on\nset -g history-limit 50000\n' > /etc/tmux.conf

# SELinux can't be enforced in a container. Pre-seed the config as disabled so
# sipxecs-build's checkSELinux doesn't reboot the container after the build deps
# pull in selinux-policy and create /etc/selinux/config as enforcing.
RUN mkdir -p /etc/selinux \
 && printf 'SELINUX=disabled\nSELINUXTYPE=targeted\n' > /etc/selinux/config

# Strip systemd units that make no sense in a container.
RUN cd /lib/systemd/system/sysinit.target.wants/ \
 && for i in *; do [ "$i" = systemd-tmpfiles-setup.service ] || rm -f "$i"; done \
 && rm -f /lib/systemd/system/multi-user.target.wants/* \
          /etc/systemd/system/*.wants/* \
          /lib/systemd/system/local-fs.target.wants/* \
          /lib/systemd/system/sockets.target.wants/*udev* \
          /lib/systemd/system/sockets.target.wants/*initctl* \
          /lib/systemd/system/basic.target.wants/* \
          /lib/systemd/system/anaconda.target.wants/* \
 && systemctl set-default multi-user.target \
 && systemctl enable dbus.socket   # its enable link was just removed above; postgresql-setup needs D-Bus

# Units that must not run in a privileged container: udev would act on the Docker VM's
# devices, NetworkManager would take over eth0 from Docker, and kernel modules can't be
# loaded. Masking holds even when the sipX RPMs later pull these packages in.
# firewalld is installed only so sipxecs-setup's `systemctl stop/disable firewalld`
# succeeds; masked, it never runs (sipX manages iptables itself).
# php-fpm (required by sipxpbx) puts its socket in /run, a tmpfs. Docker Desktop's
# LinuxKit kernel has no CONFIG_TMPFS_POSIX_ACL, so the stock `listen.acl_users`
# makes php-fpm fail to start. Use owner/group/mode instead. www.conf is
# %config(noreplace), so the change survives the sipX RPM install.
RUN dnf -y install php-fpm \
 && dnf clean all \
 && sed -i -e 's/^listen.acl_users = /;listen.acl_users = /' \
           -e 's/^;listen.owner = nobody/listen.owner = apache/' \
           -e 's/^;listen.group = nobody/listen.group = apache/' \
           -e 's/^;listen.mode = 0660/listen.mode = 0660/' /etc/php-fpm.d/www.conf \
 && grep -q '^listen.owner = apache' /etc/php-fpm.d/www.conf

# sshd: sipXconfig's Mongo health check and multi-node management ssh to this host
# as sipx (sipxecs-setup writes the keys). Logins also need /run/nologin removed,
# which is systemd-user-sessions' job, and the unit cleanup above dropped it.
# rsyslog: cfengine's rsyslog_config edits /etc/sysconfig/rsyslog.
# iptables: cfengine writes IPTABLES_MODULES (ip_conntrack_ftp/tftp) from
# sipXconfig, and iptables.service fails when modprobe can't load them. Kernel
# modules come from the host (Docker Desktop here), so make modprobe a no-op
# for those. The firewall rules still apply.
RUN dnf -y install openssh-server rsyslog \
 && dnf clean all \
 && systemctl enable sshd.service rsyslog.service \
 && systemctl add-wants multi-user.target systemd-user-sessions.service \
 && printf '%s\n' '# Container: kernel modules come from the host; modprobe cannot load them.' \
      'install ip_conntrack_ftp /bin/true' 'install ip_conntrack_tftp /bin/true' \
      'install nf_conntrack_ftp /bin/true' 'install nf_conntrack_tftp /bin/true' \
      > /etc/modprobe.d/sipxecs-container.conf

RUN dnf -y install firewalld \
 && dnf clean all \
 && systemctl mask firewalld.service \
        systemd-udevd.service systemd-udevd-kernel.socket systemd-udevd-control.socket \
        systemd-udev-trigger.service systemd-udev-settle.service \
        systemd-modules-load.service \
        NetworkManager.service NetworkManager-wait-online.service NetworkManager-dispatcher.service

# DNS: put sipX's named ahead of Docker's resolver (see sipxecs-resolv.sh).
COPY --chmod=755 sipxecs-resolv.sh /usr/local/sbin/sipxecs-resolv.sh
COPY sipxecs-resolv.service /etc/systemd/system/sipxecs-resolv.service
RUN systemctl enable sipxecs-resolv.service

WORKDIR /src/sipxecs
STOPSIGNAL SIGRTMIN+3
CMD ["/usr/sbin/init"]
