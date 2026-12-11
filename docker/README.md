# sipXecs in Docker (Rocky Linux 9)

One privileged Rocky Linux 9 x86_64 container that **builds** sipXecs from this
checkout and **runs** it under systemd. The repo root is bind-mounted at
`/src/sipxecs`, so the build uses whatever is on disk, and RPMs land on the host
in `build/repo/Rocky_9/x86_64` (inside the container), following the normal flow in
`sipXwiki/building.rst`.

> sipXecs is only validated on Rocky 9 VMs. Running it in Docker is
> experimental (see `sipXwiki/environment.rst`).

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

Then open sipXconfig at https://localhost:8443.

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

- Answer **no** to "configure your system's network settings" (it opens `nmtui`).
- `/etc/hosts`, `/etc/hostname` and `/etc/resolv.conf` are bind mounts managed by
  Docker, and cfengine can't replace them. They already resolve
  `sipxecs.sipx.local` to the container IP. In sipXconfig, leave DNS / resolv.conf
  unmanaged.
- NTP: with `privileged: true` the container can set the clock of the Docker VM, and
  `cap_drop: [SYS_TIME]` is ignored alongside privileged. Disable the NTP service for
  this server in sipXconfig so ntpd doesn't fight Docker Desktop's time sync.
- Firewall: sipX's iptables rules apply only inside the container. Port-forwarded
  traffic arrives from the bridge gateway (e.g. 172.18.0.1). If the rules get in the
  way, set the firewall to unmanaged in sipXconfig.
- NAT: sipX detects the container IP (e.g. 172.18.0.2), which phones on your LAN
  can't reach. In sipXconfig, set the NAT public address to the host's LAN IP, and
  restrict the sipXrelay and FreeSWITCH RTP ranges to the published range
  (30000-30099/udp; widen it in `compose.yaml` for more calls). Docker Desktop
  forwards UDP slowly. For real call testing, a Linux host or VM is more reliable.
