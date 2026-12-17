# Convenience targets for the sipXecs Docker container.
# Usage: make -C docker <target>   (or run make inside docker/)

SHELL      := /bin/bash
.SHELLFLAGS := -o pipefail -c

COMPOSE    ?= docker compose
SVC        ?= sipxecs
SUBPROJECT ?= sipx
DEV_IMAGE       = onrelay/sipxecs-rocky9:dev
SNAPSHOT_IMAGE ?= onrelay/sipxecs-rocky9:installed
EXEC_SIPX   = $(COMPOSE) exec -u sipx -w /src/sipxecs $(SVC)
EXEC_ROOT   = $(COMPOSE) exec $(SVC)
# Build output is appended here: tail -f docker/logs/sipxecs-build.log
LOG        ?= logs/sipxecs-build.log
TEE         = 2>&1 | tee -a $(LOG)
STAMP       = @mkdir -p $(dir $(LOG)) && echo "===== make $@ $$(date) =====" >> $(LOG)

.PHONY: help image up down shell root-shell tmux tmux-logs configure build rpm install all setup status logs clean snapshot

help:
	@echo "make image      Build the Rocky Linux 9 image"
	@echo "make up         Start the container (systemd as PID 1)"
	@echo "make configure  Install build deps and run configure (sipxecs-build --configure --rpm)"
	@echo "make rpm        Build RPMs into build/repo   (SUBPROJECT=$(SUBPROJECT))"
	@echo "make install    Install the newest RPMs from build/repo"
	@echo "make all        configure + rpm + install in one go"
	@echo "make build      Compile without RPMs (sipxecs-build --build)"
	@echo "make setup      Run sipxecs-setup interactively"
	@echo "make status     Show sipX service status"
	@echo "make shell      Shell as sipx in /src/sipxecs"
	@echo "make tmux       Join the shared root tmux session 'build' (su sipx to build)"
	@echo "make tmux-logs  Join the shared root tmux session 'logs' (log tails)"
	@echo "make snapshot   Stop the container, commit it to $(SNAPSHOT_IMAGE) and use that image from now on"
	@echo "make down       Stop and remove the container (volumes kept)"
	@echo "make clean      Remove container, image and all volumes (build tree included)"

image:
	SIPXECS_IMAGE=$(DEV_IMAGE) $(COMPOSE) build

up:
	$(if $(SIPXECS_IMAGE),SIPXECS_IMAGE=$(SIPXECS_IMAGE) )$(COMPOSE) up -d

# Saves the installed system (sipX, MBX, databases, config) as an image and records
# it in .env, so the next `make up` (after a compose.yaml change) recreates from it
# instead of the empty dev image. Volumes are not part of the image and stay as they are.
# Back to a fresh install: delete docker/.env, then make down and make up.
snapshot:
	docker stop -t 300 $(SVC)
	docker commit -m "sipxecs installed system $$(date +%F)" $(SVC) $(SNAPSHOT_IMAGE)
	echo "SIPXECS_IMAGE=$(SNAPSHOT_IMAGE)" > .env
	docker start $(SVC)
	@echo "Snapshot $(SNAPSHOT_IMAGE) recorded in .env. Run 'make up' to recreate from it."

down:
	$(COMPOSE) down

shell:
	$(EXEC_SIPX) bash -l

tmux:
	$(COMPOSE) exec -u root -w /src/sipxecs $(SVC) tmux new-session -A -s build

tmux-logs:
	$(COMPOSE) exec -u root -w /src/sipxecs $(SVC) tmux new-session -A -s logs

root-shell:
	$(EXEC_ROOT) bash -l

configure: up
	$(STAMP)
	$(EXEC_SIPX) sudo ./sipxecs-build --configure --rpm -s=$(SUBPROJECT) $(TEE)

rpm: up
	$(STAMP)
	$(EXEC_SIPX) sudo ./sipxecs-build --build --rpm -s=$(SUBPROJECT) $(TEE)

install: up
	$(STAMP)
	$(EXEC_SIPX) sudo ./sipxecs-build --rpm --install -s=$(SUBPROJECT) $(TEE)

all: up
	$(STAMP)
	$(EXEC_SIPX) sudo ./sipxecs-build --configure --build --rpm --install -s=$(SUBPROJECT) $(TEE)

build: up
	$(STAMP)
	$(EXEC_SIPX) sudo ./sipxecs-build --build -s=$(SUBPROJECT) $(TEE)

setup: up
	$(EXEC_ROOT) sipxecs-setup

status:
	$(EXEC_ROOT) bash -c 'systemctl list-units --all "sipx*" mongod* postgresql* freeswitch* httpd* --no-pager'

logs:
	$(EXEC_ROOT) journalctl -f

clean:
	$(COMPOSE) down --rmi local -v
