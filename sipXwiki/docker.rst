.. index:: docker

.. _docker:

======
Docker
======

sipXcom can be built and run in a single privileged Rocky Linux 9 container that
runs systemd. The container builds the RPMs from your checkout with the normal
mock flow (see :ref:`Building <building>`), installs them and runs the full system,
so you can test changes on a workstation without a separate VM.

The files are in the ``docker/`` folder of the repository: ``Dockerfile``,
``compose.yaml``, a ``Makefile`` with shortcuts, ``README.md`` and the
``sipxecs-resolv`` helper.

There are two use cases, with different network setups:

- **Local testing on a PC or Mac** (Docker Desktop or Docker Engine): bridge
  network with published ports, for SIP clients running on the same machine.
  This is the setup in the repository today.
- **Server containers** (a Linux host in production or staging): host networking
  and persistent volumes. This is a design that has not been implemented or
  validated yet. See `Server containers`_.

.. note::

   sipXcom is validated on Rocky Linux 9 VMs and cloud images (see
   :ref:`Environment <environment>`). The local Docker setup has been used to
   build 27.01, run ``sipxecs-setup`` and make calls on an Intel Mac with Docker
   Desktop. Other platforms are untested.


Local testing on a PC or Mac
============================

How it works
------------

- One container named ``sipxecs`` (image ``onrelay/sipxecs-rocky9:dev``),
  host name ``sipxecs.sipx.local``. That name is also the SIP domain.
- The repository root is bind-mounted at ``/src/sipxecs``, so builds use the
  sources on disk.
- The build tree ``/src/sipxecs/build`` (configure output, mock chroot and the
  RPM repo) is on the named volume ``sipxecs-build``. A build on a macOS bind
  mount is many times slower.
- The container runs on the compose network ``sipxecs_default``, pinned to
  ``172.18.0.0/16``. The gateway is ``172.18.0.1`` and the container is always
  ``172.18.0.2``.

Published ports on the workstation:

.. list-table::
   :header-rows: 1

   * - Workstation
     - Container
   * - 80/tcp, 443/tcp
     - 80, 443 (sipXconfig over https until MBX takes these ports)
   * - 8443/tcp
     - 8443 (sipXconfig once MBX is installed)
   * - 5060/udp, 5060/tcp
     - 5060 (SIP)
   * - 5061/tcp
     - 5061 (SIP TLS)
   * - 5080-5081/udp, 5080-5081/tcp
     - 5080-5081 (sipXbridge, the SBC/ITSP side)
   * - 30000-32000/udp
     - 30000-32000 (media relay RTP, the MBX default range)
   * - 18443-18445/tcp
     - 18443-18445 (MBX admin, Twilio SMS webhook, API)
   * - 20030-20032/tcp
     - 20030-20032 (MBX gateway)
   * - 22, 5222, 5432, 6666, 7443, 9094, 27017/tcp, on 127.0.0.1 only
     - the same ports (see `Desktop tools`_)

Publishing about 2000 UDP ports can make the container start more slowly on
Docker Desktop. sipXbridge's internal port 5090 faces the proxy inside the
container and isn't published.

The MBX ports match the GCP firewall, except 50000-65535, which is far too many ports
for Docker Desktop.

Requirements
------------

- Docker Desktop on macOS or Windows, or Docker Engine on Linux, with Compose v2.
- x86_64 images only. On Apple Silicon the image runs under emulation: enable
  *Use Rosetta for x86_64/amd64 emulation* in Docker Desktop, and expect slow builds.
- About 8 GB RAM for Docker and 50 GB of disk.
- ``make`` and a shell on the workstation.

Platform notes:

- **macOS:** tested on Intel with Docker Desktop 4.35.
- **Windows (untested):** use Docker Desktop with the WSL 2 backend. Clone the
  repository inside the WSL file system, not on ``C:``, and with LF line
  endings (``git config --global core.autocrlf false``). Scripts with CRLF
  endings fail in the container. Run ``make`` from the WSL shell.
- **Linux desktop (untested):** Docker Engine runs natively, so a bind-mounted
  build tree would be fast. The volume setup also works unchanged. The network
  settings below apply as well: traffic to published ports on ``127.0.0.1`` still
  reaches the container from the gateway ``172.18.0.1``. On Linux you can also
  use host networking instead, as described in `Server containers`_. Docker
  Desktop's host networking runs in its VM and doesn't avoid the NAT settings.

Quick path
----------

From scratch to working calls:

#. Build the image and start the container, in the ``docker`` folder:

   .. code-block:: bash

      make image && make up

#. Open shells. ``make tmux`` opens a shared root tmux session ``build``, and
   ``make tmux-logs`` opens a session ``logs``. Without make, use
   ``docker exec -it -u root sipxecs tmux new -A -s build``.

#. Build and install. In the ``build`` session run ``su sipx``, then in
   ``/src/sipxecs``:

   .. code-block:: bash

      sudo ./sipxecs-build --configure --build --rpm
      sudo ./sipxecs-build --install

   The RPMs end up in ``/src/sipxecs/build/repo/Rocky_9/x86_64`` in the container.
   ``sipxecs-build`` builds version 27.01 by default. It takes the third-party
   dependencies from the 25.01 sipxcom repository (``--deps-version``), because
   no 27.01 dependency repository is published yet. To copy the RPMs out, run
   ``docker cp sipxecs:/src/sipxecs/build/repo <dest>``, or use Docker Desktop's
   Volumes view.

#. Run ``sipxecs-setup`` as root. Answer **no** to the network settings question;
   Docker manages the container's network, host name and ``/etc/hosts``.

#. Log in at https://localhost/sipxconfig/app (self-signed certificate;
   https://localhost:8443/sipxconfig/app once MBX is installed) and
   set the superadmin password on the first visit.

Placing a call from a local client
----------------------------------

The minimal settings for a call from a SIP client on the same machine, after
install and ``sipxecs-setup``. The image handles everything else (DNS, sshd,
php-fpm, D-Bus, iptables).

#. **System > Internet Calling > Intranet Subnets:** ``172.18.0.2/32``. Remove
   ``172.16.0.0/12``. This setting isn't the SIP domain, which stays
   ``sipxecs.sipx.local``.
#. **System > NAT traversal > Public address:** ``127.0.0.1``.
#. **Services:** enable the proxy, registrar, media relay and media services (for
   voicemail on 101) if setup didn't. Wait for cfengine to apply them.
#. **A user** with a known SIP password.
#. **Softphone:** domain ``sipxecs.sipx.local``, outbound proxy
   ``127.0.0.1:5060``, the extension with its SIP password, STUN and ICE off.
   Call 101 to test (see `Softphones`_).

The media relay's RTP range (System > Servers > *server* > NAT tab) must lie
within the UDP range published in ``compose.yaml``, 30000-32000 (the MBX
default). sipX's default 30000-31000 fits, so no change is needed.

.. note::

   Recommended, but not needed for a call: disable the NTP service, so it can't
   change the Docker VM's clock. If a call connects without audio right after you
   save NAT settings, run ``systemctl restart sipxproxy`` (see `Troubleshooting`_).

Follow the logs with ``tail -F /var/log/sipxpbx/*.log`` in the ``logs`` session.

Make targets
------------

.. list-table::
   :header-rows: 1
   :widths: 25 75

   * - Target
     - What it does
   * - ``make image``
     - Builds the Rocky 9 image.
   * - ``make up``
     - Starts the container (systemd as PID 1).
   * - ``make down``
     - Stops and removes the container. The volumes are kept.
   * - ``make snapshot``
     - Stops the container, commits it to ``onrelay/sipxecs-rocky9:installed``
       and records that image in ``docker/.env``. See `Snapshots`_.
   * - ``make tmux``
     - Attaches to the shared root tmux session ``build``.
   * - ``make tmux-logs``
     - Attaches to the shared root tmux session ``logs``.
   * - ``make shell``
     - Opens a shell as ``sipx`` in ``/src/sipxecs``.
   * - ``make configure``
     - ``sipxecs-build --configure --rpm``
   * - ``make rpm``
     - ``sipxecs-build --build --rpm``. Use ``SUBPROJECT=sipXconfig`` for a
       single subproject.
   * - ``make install``
     - ``sipxecs-build --rpm --install``
   * - ``make all``
     - Configure, build and install.
   * - ``make setup``
     - Runs ``sipxecs-setup`` interactively.
   * - ``make status``
     - Shows the service status.
   * - ``make clean``
     - Removes the container, the image and all volumes.

The make targets append their output to ``docker/logs/sipxecs-build.log``. Inside
the build session you can also run ``sipxecs-build`` directly, as shown above.

Copying files in
----------------

The repository is bind-mounted, so anything in the checkout is already at
``/src/sipxecs`` in the container. For other files use ``docker cp``, for example
``docker cp ~/Downloads/file.rpm sipxecs:/tmp/``, or the **Files** tab of the
container in Docker Desktop. MBX has its own ``docker-copy`` script in
``mbx/Server/Target/opt/OnRelay``.

Desktop tools
-------------

For desktops only. These container ports are published on ``127.0.0.1``, so only the
workstation itself can reach them. If one is already in use there, the container won't
start; change the middle number in ``compose.yaml``.

.. list-table::
   :header-rows: 1

   * - Port
     - Use
     - sipXconfig firewall rule
   * - 22
     - ssh, sftp
     - already public
   * - 5222
     - XMPP clients
     - already public
   * - 5432
     - PostgreSQL, for example pgAdmin
     - set **PostgreSQL** to PUBLIC
   * - 6666
     - sipX REST API, for example Postman
     - already public
   * - 7443
     - sipXwebrtc secure websocket
     - needs a rule once sipXwebrtc runs
   * - 9094
     - Openfire admin console
     - set **IM Web Server** to PUBLIC
   * - 27017
     - MongoDB, for example Compass
     - set **Distributed DB** to PUBLIC

Set the rules once in sipXconfig's Firewall page. MongoDB and PostgreSQL have no
password, so never publish them, or make their rules PUBLIC, on a server. Use an SSH
tunnel there.

- **Compass:** ``mongodb://127.0.0.1:27017/?directConnection=true``. Without
  ``directConnection`` it tries the replica set name ``sipxecs.sipx.local``.
- **ssh:** ``ssh <user>@127.0.0.1``, with a user that has a password in the container.
  Set one with ``docker exec -it sipxecs passwd <user>``. As installed, root has no
  password and sshd accepts only a key for root.
- **Wireshark** needs no port:
  ``docker exec sipxecs tcpdump -i any -U -w - 'not port 22' | wireshark -k -i -``.

A container created before a port was added to ``compose.yaml`` needs a recreate (take a
snapshot first, see `Snapshots`_).

When to use --configure
-----------------------

``--configure`` works only at the top level. It installs the build dependencies,
sets the version in ``configure.ac``, runs ``autoreconf`` and generates
``build/Makefile``, ``build/mak/*.mk`` and the mock configs from their ``.in``
templates. A normal ``--build --rpm`` already reconfigures every subproject it
rebuilds.

Use ``--configure``:

- on a new container
- after changing the top-level ``configure.ac`` or ``mak/rpm.m4``
- after changing a ``mak/*.mk.in`` or ``mak/mock/*.cfg.in`` template
- after changing ``mak/modules.mk``, to be safe
- after changing the build dependencies or the dependency repo

It isn't needed for changes inside a subproject: its ``configure.ac``,
``Makefile.am``, spec file or sources.

What survives a restart
-----------------------

- A container **restart** (``docker restart``, or a reboot of the workstation)
  keeps everything.
- A **recreate** (``make down`` then ``make up``, or a changed ``compose.yaml``)
  keeps only the volumes: the RPMs and the dnf and mock caches. The installed
  RPMs, the build dependencies, ``/etc/sipxpbx``, ``/var/sipxdata`` and the
  PostgreSQL and MongoDB data are lost. Redo the install, ``sipxecs-setup`` and
  the sipXconfig settings, or take a snapshot first.

Snapshots
---------

Docker can't change a container's published ports or other compose settings in
place: it recreates the container. To keep the installed system (sipX, MBX, the
databases and all settings) across a recreate, take a snapshot first:

.. code-block:: bash

   make snapshot
   make up

``make snapshot`` stops the container cleanly, commits it to the image
``onrelay/sipxecs-rocky9:installed``, writes
``SIPXECS_IMAGE=onrelay/sipxecs-rocky9:installed`` to ``docker/.env``
(gitignored) and starts the container again. From then on ``make up`` recreates
from the snapshot with the current ``compose.yaml``. The volumes aren't part of
the image and stay as they are. The image is about 8 GB; a new snapshot replaces
it. ``make image`` always builds the plain dev image.

To go back to a fresh install, delete ``docker/.env``, then run ``make down``
and ``make up``.

Network settings
----------------

Docker forwards published ports through its own proxy, so every client reaches
the container from the gateway ``172.18.0.1``, with rewritten source ports.
sipX has to treat that address as a remote client behind NAT, so that the media
relay is used and the SDP carries an address the client can reach.

#. **Intranet Subnets** (System > Internet Calling) is sipX's local topology,
   written to ``<localtopology>`` in ``nattraversalrules.xml``. Replace the default
   ``172.16.0.0/12`` with ``172.18.0.2/32``. A ``/12`` or the whole
   ``172.18.0.0/16`` includes the gateway. The client then counts as local and
   the relay is skipped. The call connects, but the SDP carries ``172.18.0.2``
   and there is no audio. If you change the subnet in ``compose.yaml``, change
   this entry to match.

#. **Public address** (System > NAT traversal): ``127.0.0.1``. Clients on the
   workstation send RTP to ``127.0.0.1:300xx``, Docker forwards it, and the
   relay latches on to the rewritten ports. The address stays valid when a laptop
   changes networks. Phones on a LAN can't reach it; use a real test server for
   those.

#. **RTP port range** (System > Servers > *server* > NAT tab): must lie within
   the UDP range ``compose.yaml`` publishes, ``30000`` to ``32000`` (the MBX
   default). sipX's default 30000-31000 and MBX's 30000-32000 both fit. If the relay picks a port outside the published range, the audio
   is dropped. FreeSWITCH's own RTP range can stay as it is: with the relay in
   the path, FreeSWITCH only talks to the relay inside the container.

Softphones
----------

- **Domain:** ``sipxecs.sipx.local``. Don't use ``127.0.0.1`` as the domain: the
  proxy doesn't recognise it, forwards the request elsewhere, and the phone
  gets ``408 Request timeout``.
- **User and authentication user:** the extension, with the user's **SIP
  password** (Users > *user*), not the voicemail PIN.
- **Outbound proxy:** ``127.0.0.1:5060``. With an outbound proxy set, the phone
  doesn't need to resolve ``sipxecs.sipx.local``.
- Turn STUN and ICE off.

Container adjustments
---------------------

The image makes these changes to run sipX under systemd in a container. They are
in the ``Dockerfile`` and need no action.

- **SELinux:** ``/etc/selinux/config`` is pre-set to disabled. Otherwise the
  build dependencies create it as enforcing, and ``sipxecs-build`` reboots the
  container.
- **Masked units:** udev, kernel module loading, NetworkManager and firewalld
  would act on the Docker VM or take ``eth0`` away from Docker.
- **D-Bus** stays enabled. ``postgresql-setup --initdb`` asks systemd for
  PGDATA as the postgres user, and that needs D-Bus.
- **systemd-user-sessions** is enabled so ``/run/nologin`` is removed at boot.
  Otherwise sshd refuses the ``sipx`` login that sipXconfig's MongoDB health
  check uses.
- **sshd and rsyslog** are installed and enabled. sipXconfig connects to its
  own host over ssh, and cfengine configures rsyslog.
- **php-fpm** uses owner/group permissions on its socket instead of ACLs.
  Docker Desktop's kernel doesn't support ACLs on tmpfs.
- **Kernel modules:** ``/etc/modprobe.d/sipxecs-container.conf`` turns loading
  the ip/nf_conntrack ftp/tftp helpers into a no-op, so ``iptables.service``
  doesn't fail.
- **DNS:** ``sipxecs-resolv.service`` puts sipX's named (``127.0.0.1``) first
  in ``/etc/resolv.conf``, with Docker's resolver (``127.0.0.11``) as fallback.
  Without it, sipXproxy can't find the registrar's SRV record
  ``_sip._tcp.rr.<fqdn>``. Docker's resolver stays as fallback because named
  can't validate DNSSEC on Docker's forwarded answers and returns SERVFAIL.

Troubleshooting
---------------

.. list-table::
   :header-rows: 1
   :widths: 45 55

   * - Symptom
     - Cause and fix
   * - REGISTER ends in ``408``, with ``ALARM_DNS_LOOKUP_FAILED`` for ``rr.<fqdn>`` in sipXproxy.log
     - resolv.conf doesn't list named first. Check that ``sipxecs-resolv.service`` ran.
   * - REGISTER ends in ``408``, and the request URI is ``sip:127.0.0.1``
     - The phone's domain is wrong. Use ``sipxecs.sipx.local``.
   * - Call connects with no audio, and the SDP shows ``172.18.0.2``
     - The relay was skipped: fix Intranet Subnets. Or the proxy started before the relay: ``systemctl restart sipxproxy``.
   * - Call connects with no audio, and the SDP shows the public address with a port above 32000
     - The relay picked an unpublished port. Keep the RTP range on the server's NAT tab within the UDP range in ``compose.yaml``.
   * - sipxconfig doesn't start (``dependency`` failed)
     - PostgreSQL isn't initialised. If ``/var/lib/pgsql/data`` has files but no ``PG_VERSION``, move them aside and rerun ``sipxecs-setup``.
   * - ``Connection refused`` on port 22 in sipxconfig.log
     - sshd isn't running, or ``/run/nologin`` exists.

After a NAT configuration change, cfengine restarts sipxrelay and sipxproxy
together. If the proxy logs ``MediaRelay::initialize() sign in failed:
Initialization in progress``, restart sipxproxy once the relay is up.


Server containers
=================

.. warning::

   This section is a design for running sipXcom in containers on Linux servers.
   It is not implemented in the repository and has not been validated. Use the
   usual RPM installation for production until it is.

Goals: one image per release, upgrades by replacing the image, quick rollback,
and running on any Linux host or private cloud.

Image
-----

- A separate runtime image: Rocky Linux 9 with the release RPMs installed from
  the release repository. It has no build tools, mock or source mount, and the
  image tag is the release version.
- Keep the container adjustments from the local image: systemd as PID 1,
  privileged, ``cgroup: host``, tmpfs ``/run``, D-Bus, systemd-user-sessions,
  sshd, rsyslog, the masked udev and NetworkManager units, and
  ``sipxecs-resolv``.

Networking
----------

Use ``network_mode: host``. The container uses the host's interfaces and IP
addresses, so there are no published ports, no gateway address and no port
rewriting. NAT traversal, Intranet Subnets, the public address and the RTP
ranges are configured as on a normal installation. None of the Docker settings
from the local section apply.

The container takes the host's name. It must be the server's FQDN, because the
location, certificates, MongoDB replica set and ssh keys depend on it.

Persistent data
---------------

Everything sipX writes must be on host directories, so a new image can be
started against the same data:

- ``/var/lib/pgsql`` and ``/var/lib/mongo``
- ``/var/sipxdata`` (voicemail, music on hold, prompts, cfdata, backups)
- ``/etc/sipxpbx``, including ``.cfagent`` and ``.ssh``
- ``/var/log/sipxpbx``
- ``/var/named``
- ``/etc/httpd/conf.d/ssl``
- the Openfire configuration, and the FreeSWITCH database and recordings

Host settings
-------------

- **Firewall:** with host networking and a privileged container, sipX's
  iptables rules apply to the host. Either let sipX manage the firewall and
  disable firewalld on the host, or set the firewall to unmanaged in sipXconfig
  and manage it on the host.
- **Time:** run either sipX's ntpd or the host's chronyd, not both.
- **Kernel modules:** load the ``nf_conntrack_ftp`` and ``nf_conntrack_tftp``
  helpers on the host (``/etc/modules-load.d``).
- **DNS:** sipX's named binds port 53 on the host, so stop any other resolver
  using that port (systemd-resolved, dnsmasq).
- **SELinux:** label the host directories for the container (``:Z``) or disable
  labelling for the container.
- **UID/GID:** the RPMs create the ``sipx``, ``postgres`` and ``mongod`` users in
  the image. Keep their numeric IDs the same in every image version, or files in
  the host directories end up with the wrong owner after an upgrade.

Upgrades
--------

Between releases with the same PostgreSQL and MongoDB major versions, stop the
container, snapshot the data directories, and start the new image against them.
sipXconfig applies its schema updates when it starts. To roll back, start the
old image against the snapshot.

When the database major versions change, or when moving from an RPM
installation, use sipX backup and restore (configuration, voicemail and CDR)
instead of reusing data directories:

#. Take a backup on the old system.
#. Stop and disable the host's sipX services. Under host networking they would
   collide on the same ports.
#. Start the new container and restore the backup.
#. Phones register again by themselves.

To roll back, stop the container and enable the host's services again.

Multi-node
----------

Each node runs the same image with host networking. The ssh keys, the MongoDB
replica set and the server locations work as on an RPM installation, as long as
every node keeps its FQDN.

Host operating system
---------------------

The container also separates the sipX release from the host OS. A host can be
upgraded, for example to Rocky Linux 10, while it still runs the Rocky Linux 9
sipX image.

Test the image on a staging server first, as for RPM releases.
