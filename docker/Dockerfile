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
 && systemctl set-default multi-user.target

# Units that must not run in a privileged container: udev would act on the Docker VM's
# devices, NetworkManager would take over eth0 from Docker, and kernel modules can't be
# loaded. Masking holds even when the sipX RPMs later pull these packages in.
# firewalld is installed only so sipxecs-setup's `systemctl stop/disable firewalld`
# succeeds; masked, it never runs (sipX manages iptables itself).
RUN dnf -y install firewalld \
 && dnf clean all \
 && systemctl mask firewalld.service \
        systemd-udevd.service systemd-udevd-kernel.socket systemd-udevd-control.socket \
        systemd-udev-trigger.service systemd-udev-settle.service \
        systemd-modules-load.service \
        NetworkManager.service NetworkManager-wait-online.service NetworkManager-dispatcher.service

WORKDIR /src/sipxecs
STOPSIGNAL SIGRTMIN+3
CMD ["/usr/sbin/init"]
