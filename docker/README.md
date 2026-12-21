# sipXecs in Docker (Rocky Linux 9)

One privileged Rocky Linux 9 x86_64 container that **builds** sipXecs from this
checkout and **runs** it under systemd. The repo root is bind-mounted at
`/src/sipxecs`, so the build uses whatever is on disk, and RPMs land on the host
in `build/repo/Rocky_9/x86_64` (inside the container), following the normal flow in
`sipXwiki/building.rst`.

> sipXecs is only validated on Rocky 9 VMs. Running it in Docker is
> experimental (see `sipXwiki/environment.rst`).

## Quick path (Mac, Docker Desktop)

From scratch to working calls. Details are in the sections below.

1. **Image and container** (on the Mac, in `sipxecs/docker`): `make image && make up`.
   The container fixes are baked into the image (see [Notes](#notes)).
2. **Shells:** `make tmux` (root session `build`) and `make tmux-logs` (session `logs`).
   See [Shared shell](#shared-shell).
3. **Build and install** (in `build`: `su sipx`, then in `/src/sipxecs`):
   `sudo ./sipxecs-build --configure --build --rpm`, then `sudo ./sipxecs-build --install`.
   Use `--configure` only on a fresh container or after top-level changes
   ([When to use `--configure`](#when-to-use---configure)); later rebuilds are `--build --rpm`.
4. **Setup** (as root): `sipxecs-setup`. Answer **no** to network settings.
   FQDN and SIP domain: `sipxecs.sipx.local`. See
   [Running sipxecs-setup in the container](#running-sipxecs-setup-in-the-container).
5. **First login:** <https://localhost/sipxconfig/app> (self-signed; <https://localhost:8443/sipxconfig/app> once MBX is installed). Set the
   superadmin password on the first visit.
6. **Minimal settings for a call from a local client**
   ([Making calls from the Mac](#making-calls-from-the-mac)):
   1. System → Internet Calling → Intranet Subnets: `172.18.0.2/32`. Remove
      `172.16.0.0/12`. This isn't the SIP domain, which stays `sipxecs.sipx.local`.
   2. System → NAT traversal → Public address: `127.0.0.1`.
   3. Services: enable the proxy, registrar, media relay and media services (for
      voicemail on 101) if setup didn't. Wait for cfengine to apply them.
   4. A user with a known SIP password.
   5. Softphone: domain `sipxecs.sipx.local`, outbound proxy `127.0.0.1:5060`,
      the extension with its SIP password, STUN/ICE off. Call 101 to test.

   Recommended, not needed for a call: disable the NTP service. If a call
   connects without audio right after you save NAT settings, run
   `systemctl restart sipxproxy`.

The relay's RTP range (System → Servers → *server* → NAT tab) must lie within
the UDP range published in compose.yaml, 30000–32000 (the MBX default). sipX's
default 30000–31000 fits, so no change is needed.

Ports on the Mac, same numbers as in the container: 80, 443 and 8443 (web;
sipXconfig is on 443 until MBX moves it to 8443; stop the container if another
local web server needs 80/443), 5060 udp/tcp, 5061 tcp (SIP),
5080–5081 udp/tcp (sipXbridge, the SBC/ITSP side) and UDP 30000–32000 (media).
Publishing ~2000 UDP ports can make container start slower on Docker Desktop. A container **restart** keeps everything. A **recreate**
(`make down`/`up`, or a changed compose.yaml) keeps only the volumes (RPMs and
caches), so redo steps 3 (install) to 6, unless you take a snapshot first (see
"Snapshots" below). Logs: `tail -F /var/log/sipxpbx/*.log`.
For MBX: tcp 18443 (admin), 18444 (Twilio SMS), 18445 (API) and 20030–20032
(gateway), as in the GCP firewall. Not published: 50000–65535 (too many for
Docker Desktop). For ssh, databases and APIs see "Desktop tools" below.

## Requirements

- Docker Desktop (or Docker Engine) with Compose v2.
- x86_64 only. On Apple Silicon the image runs under emulation
  (enable *Use Rosetta for x86_64/amd64 emulation* in Docker Desktop). Expect a slow build.
- About 8 GB RAM and 50 GB disk for Docker.

## Quick start

```bash
cd docker
make image        # build the Rocky 9 image
make all          # configure + build RPMs + install them in the container
make setup        # run sipxecs-setup interactively
make status       # check that services are up
```

Then open sipXconfig at https://localhost (https://localhost:8443 once MBX is installed).

## Step by step

| Target            | What it runs inside the container                                  |
|-------------------|--------------------------------------------------------------------|
| `make up`         | Starts the container (systemd as PID 1)                            |
| `make configure`  | `sudo ./sipxecs-build --configure --rpm`: installs build deps, autoreconf, configure |
| `make rpm`        | `sudo ./sipxecs-build --build --rpm`: builds RPMs into `build/repo` |
| `make install`    | `sudo ./sipxecs-build --rpm --install`: installs the newest RPMs   |
| `make build`      | `sudo ./sipxecs-build --build`: compile only, no RPMs              |
| `make shell`      | Shell as `sipx` in `/src/sipxecs`                                  |
| `make down`       | Stops and removes the container. The dnf and mock cache volumes are kept |
| `make snapshot`   | Stops the container, commits it to `onrelay/sipxecs-rocky9:installed` and records that image in `docker/.env` |
| `make clean`      | Also removes the image and all volumes, including the build tree |

### Shared shell

Two shared tmux sessions, both as root in `/src/sipxecs`. Everyone who attaches,
including Claude, sees the same screen:

- `make tmux`: session `build`. Run `su sipx`, then `sudo ./sipxecs-build ...`.
  Other commands that need root run here too.
- `make tmux-logs`: session `logs`, for tailing logs (mock's `build/repo/...`,
  `journalctl`).

Both sessions live on root's tmux server, so `tmux ls` as root lists them both.
Detach with `Ctrl-b d` to leave a session running.

Build a single subproject with `SUBPROJECT`, for example `make rpm SUBPROJECT=sipXconfig`.

### Snapshots

Docker can't change a container's published ports or other compose settings in
place: it recreates the container, which loses everything installed in it. To
keep the installed system (sipX, MBX, the databases and all settings) across a
recreate, take a snapshot first:

```bash
make snapshot
```

```bash
make up
```

`make snapshot` stops the container cleanly, commits it to the image
`onrelay/sipxecs-rocky9:installed`, writes `SIPXECS_IMAGE=onrelay/sipxecs-rocky9:installed`
to `docker/.env` (gitignored) and starts the container again. From then on
`make up` recreates from the snapshot, with the current compose.yaml. The volumes
aren't part of the image and stay as they are. The image is about 8 GB; a new
snapshot replaces it. `make image` always builds the plain dev image.

To go back to a fresh install, delete `docker/.env`, then run `make down` and
`make up`.

### Copying files in

The repository is bind-mounted, so anything in the checkout is already at
`/src/sipxecs` in the container. For other files use `docker cp`, for example
`docker cp ~/Downloads/file.rpm sipxecs:/tmp/`, or the **Files** tab of the
container in Docker Desktop. MBX has its own `docker-copy` script in
`mbx/Server/Target/opt/OnRelay`.

### Desktop tools

For desktops only. These container ports are published on `127.0.0.1`, so only this
computer can reach them. If one is already in use here the container won't start;
change the middle number in compose.yaml.

| Port | Use | sipXconfig firewall rule |
|---|---|---|
| 22 | ssh, sftp | already public |
| 5222 | XMPP clients | already public |
| 5432 | PostgreSQL, for example pgAdmin | set **PostgreSQL** to PUBLIC |
| 6666 | sipX REST API, for example Postman | already public |
| 7443 | sipXwebrtc secure websocket | needs a rule once sipXwebrtc runs |
| 9094 | Openfire admin console | set **IM Web Server** to PUBLIC |
| 27017 | MongoDB, for example Compass | set **Distributed DB** to PUBLIC |

Set the rules once in sipXconfig's Firewall page. MongoDB and PostgreSQL have no
password, so never publish them, or make their rules PUBLIC, on a server. Use an SSH
tunnel there.

- **Compass:** `mongodb://127.0.0.1:27017/?directConnection=true`. Without
  `directConnection` it tries the replica set name `sipxecs.sipx.local`.
- **ssh:** `ssh <user>@127.0.0.1`, with a user that has a password in the container.
  Set one with `docker exec -it sipxecs passwd <user>`. As installed, root has no
  password and sshd accepts only a key for root.
- **Wireshark** needs no port:
  `docker exec sipxecs tcpdump -i any -U -w - 'not port 22' | wireshark -k -i -`.

A container created before a port was added to compose.yaml needs a recreate (take a
snapshot first).

### When to use `--configure`

`sipxecs-build --configure` works at the top level only. It installs the build deps
with dnf, sets `AC_INIT` in the top-level `configure.ac`, runs `autoreconf`, and
runs `../configure --enable-rpm` in `build/`. That generates `build/Makefile`,
`build/mak/*.mk` and the mock configs `build/mak/mock/*.cfg` from their `.in`
templates. The top level doesn't regenerate these by itself.

A plain `--build --rpm` already runs `autoreconf` and `configure` for every
subproject it rebuilds (`<proj>.dist` depends on `<proj>.autoreconf` and
`<proj>.configure`), so subproject changes never need `--configure`.

Use `--configure` after changing:

- the top-level `configure.ac` or `mak/rpm.m4`
- any `mak/*.mk.in` or `mak/mock/*.cfg.in` template
- `mak/modules.mk` (module lists and `_DEPS`), to be safe
- build dependencies or the deps repo, and always on a fresh container

It isn't needed for changes inside a subproject: its `configure.ac`,
`Makefile.am`, `.spec.in` or sources. When in doubt, `--configure` is safe.
On a configured container it only adds a few minutes.

## Notes

- The whole build tree (`/src/sipxecs/build`: configure output, mock chroot,
  RPM repo) lives on the named volume `sipxecs-build`, not on the bind mount.
  Docker Desktop's macOS file sharing made the build many times slower. The
  host's `build/` folder is hidden inside the container. The RPMs are in the
  volume at `/src/sipxecs/build/repo`. Fetch them with
  `docker cp sipxecs:/src/sipxecs/build/repo <dest>`, or browse them in Docker
  Desktop's Volumes view. `make clean` removes the volume.
- Build output from `make configure/rpm/install/all/build` is appended to
  `docker/logs/sipxecs-build.log` (gitignored). Follow it with
  `tail -f docker/logs/sipxecs-build.log`.
- Build dependencies are installed by `sipxecs-build --configure` into the
  running container. They survive `docker compose stop/start`, but `make down`
  removes them, so run `make configure` again after it.
- `sipxecs-build` runs `chown -R sipx` on the source tree and rewrites
  `AC_INIT` in `configure.ac`. On Docker Desktop for macOS, chown on a bind mount
  doesn't change host ownership.
- The image ships `/etc/selinux/config` with `SELINUX=disabled`. Without it,
  the build deps create the file as enforcing, and `sipxecs-build`'s SELinux
  check reboots the container on the next run.
- `sipxecs-build` defaults to version 27.01, but uses the 25.01 sipxcom
  dependency repo (`--deps-version`), because no 27.01 repo is published yet.
- Host name inside the container is `sipxecs.sipx.local`. Use it in `sipxecs-setup`.
- The image masks udev, kernel module loading and NetworkManager (they would act
  on the Docker VM's devices or take eth0 away from Docker), and ships firewalld
  installed but masked so `sipxecs-setup` can stop/disable it.

## Running sipxecs-setup in the container

- The image keeps D-Bus enabled (`dbus.socket`). `postgresql-setup --initdb`, which
  sipX's postgres.cf runs, looks up PGDATA through `systemctl` as the postgres user,
  and that needs D-Bus.
- sshd and rsyslog are installed and enabled: sipXconfig's Mongo health check
  connects to the host itself over ssh, and cfengine configures rsyslog.
  `systemd-user-sessions` is enabled so that `/run/nologin` gets removed;
  otherwise sshd refuses non-root logins. `/etc/modprobe.d/sipxecs-container.conf`
  makes the ip/nf_conntrack ftp/tftp helpers no-ops, so iptables.service doesn't
  fail on modprobe. cfengine owns IPTABLES_MODULES, so that line is left alone.
  The firewall rules themselves still apply.
- php-fpm's pool socket uses owner/group instead of ACLs, because tmpfs on Docker
  Desktop has no ACL support.
- If a setup run fails after cfengine has written files into an empty
  `/var/lib/pgsql/data` (no `PG_VERSION`), move them aside before re-running.
  initdb refuses a non-empty data directory.

- Answer **no** to "configure your system's network settings" (it opens `nmtui`).
- `/etc/hosts`, `/etc/hostname` and `/etc/resolv.conf` are bind mounts managed by
  Docker, and cfengine can't replace them. They already resolve
  `sipxecs.sipx.local` to the container IP. In sipXconfig, leave DNS / resolv.conf
  unmanaged.
- `sipxecs-resolv.service` (`sipxecs-resolv.sh`) rewrites the resolv.conf contents
  at boot to `nameserver 127.0.0.1` (sipX named) followed by `127.0.0.11` (Docker).
  Without it, sipXproxy can't find the registrar's SRV record
  (`_sip._tcp.rr.<fqdn>`, alarm `ALARM_DNS_LOOKUP_FAILED`), and every REGISTER
  ends in 408. Docker DNS stays as the fallback because named's DNSSEC validation
  fails on Docker's forwarded answers (SERVFAIL). Docker's original is kept as
  `/etc/resolv.conf.docker-orig`.
- NTP: with `privileged: true` the container can set the clock of the Docker VM, and
  `cap_drop: [SYS_TIME]` is ignored alongside privileged. Disable the NTP service for
  this server in sipXconfig so ntpd doesn't fight Docker Desktop's time sync.
- Firewall: sipX's iptables rules apply only inside the container. Port-forwarded
  traffic arrives from the bridge gateway (e.g. 172.18.0.1). If the rules get in the
  way, set the firewall to unmanaged in sipXconfig.
- NAT: sipX detects the container IP (e.g. 172.18.0.2), which clients outside
  the container can't reach. See [Making calls from the Mac](#making-calls-from-the-mac)
  for the public address, Intranet Subnets and relay RTP range settings. Docker Desktop
  forwards UDP slowly. For real call testing, a Linux host or VM is more reliable.

## Making calls from the Mac

Docker Desktop forwards the published ports through its own proxy, so every
client reaches the container as Docker's gateway **172.18.0.1**, with rewritten source ports.
sipX's NAT traversal and media relay have to treat that as a remote client
behind NAT. This setup is for SIP clients running on the Mac only; phones on
a LAN are out of scope here (use a real test server).

**Softphone** (tested with Bria):
- Domain: `sipxecs.sipx.local` (the SIP domain; *not* 127.0.0.1, or the proxy
  forwards the request elsewhere and you get 408)
- User / auth user: the extension, with that user's **SIP password**
  (Users → user, not the voicemail PIN)
- Outbound proxy: `127.0.0.1:5060`. With an outbound proxy set, the phone doesn't need to resolve
  `sipxecs.sipx.local`.

**sipXconfig NAT settings** (all needed for audio):
1. Local topology = **Intranet Subnets** on System → Internet Calling (sipX's
   default SBC routes, written to `<localtopology>` in nattraversalrules.xml):
   remove `172.16.0.0/12` and add `172.18.0.2/32`. Don't use a /12 or the
   whole `172.18.0.0/16`: they include the gateway 172.18.0.1, which then counts
   as local, so the relay is skipped. The call connects but the SDP carries the
   container's 172.18.0.2, and there's no audio. compose.yaml pins the network
   (`172.18.0.0/16`, gateway `172.18.0.1`) and the container's address
   (`172.18.0.2`), so `172.18.0.2/32` stays correct across recreates. If you
   change the subnet in compose.yaml, change Intranet Subnets to match.
2. Public address (System → NAT traversal): **`127.0.0.1`**. Clients on the Mac
   send RTP to 127.0.0.1:300xx, Docker forwards it, and the relay latches onto
   Docker's rewritten ports. It never changes when the MacBook moves between
   networks.
3. RTP port range (System → Servers → *server* → **NAT** tab): must lie within
   the UDP range compose.yaml publishes, `30000`–`32000` (the MBX default).
   sipX's default 30000–31000 and MBX's 30000–32000 both fit. If
   the relay picks a port outside the published range, the audio is dropped. FreeSWITCH's own RTP range can stay; with the
   relay in the path it only talks to the relay inside the container.

**DNS:** sipXproxy finds the registrar through SRV records in sipX's own named
zone (`_sip._tcp.rr.<fqdn>`). `sipxecs-resolv.service` puts named first in
resolv.conf (see Notes). Without it every REGISTER ends in 408 with
`ALARM_DNS_LOOKUP_FAILED` in sipXproxy.log.

**Proxy/relay start race:** after a NAT config change cfengine restarts
sipxrelay and sipxproxy together. If the proxy comes up first it logs
`MediaRelay::initialize() sign in failed: -1:'Initialization in progress'` (or
`ALARM_PROXY_LOST_CONTACT_WITH_MEDIA_RELAY` after a relay restart) and may run
without the relay. The symptom: answers carry the FreeSWITCH/172.18.0.2 address
instead of the public one. Fix: `systemctl restart sipxproxy` once sipxrelay
is up.
