#!/bin/sh
# Container only: point resolv.conf at sipX's own named first.
#
# Docker writes /etc/resolv.conf with only its embedded resolver (127.0.0.11),
# so sipXproxy can't see the SRV records in sipX's named zone (for example
# _sip._tcp.rr.<fqdn> for the registrar), and REGISTERs end in 408.
# Docker DNS stays second: named's DNSSEC validation fails on Docker's
# forwarded answers (SERVFAIL), and glibc then falls back to it.
grep -q '^nameserver 127.0.0.1$' /etc/resolv.conf && exit 0
[ -f /etc/resolv.conf.docker-orig ] || cp -p /etc/resolv.conf /etc/resolv.conf.docker-orig
domain=$(hostname -d)
{
  echo "# Written by sipxecs-resolv.service (docker/sipxecs-resolv.sh)"
  echo "search ${domain:-local}"
  echo "nameserver 127.0.0.1"
  echo "nameserver 127.0.0.11"
  echo "options ndots:0"
} > /etc/resolv.conf
