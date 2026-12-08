# sipXagent design

Status: draft, 2026-12-05. Source discussion: the "sipXagent design note" Claude Doc in the MBX Operations project. This file is now the source of truth; edit it here.

sipXagent is a new open-source sipXecs module that runs the health checks we now do by hand, and hands failures to an AI model (Claude or a self-hosted model) for diagnosis. It is installed on every sipXecs server, test servers included. It also becomes the sipXconfig home page: a chat-oriented console over a set of agents.

## Goal and scope

First release: detect and diagnose, never change anything. It automates today's manual MBX routine:

- A SIP test call to voicemail (proves registrar, proxy and FreeSWITCH)
- Healthy calls in `/var/log/mbx/server/Sipxecs/mbx-call-trace.log`
- TLS certificates valid, Let's Encrypt renewal working
- Apple and Android push notifications not failing
- sipXecs CDR and SIP registration stats within normal range
- Public ports up: 5061 SIP proxy (self-signed), 5081 SBC (Let's Encrypt), 8443 sipXconfig, 18443 MBX admin, 18444 Twilio texts, 20031 TINP IP

Out of scope: whole-server crashes (GCP already monitors these). Recovery actions come in a later release.

## Architecture

```text
systemd timer (5 min) --> Agent runner (checks, baseline, alerts) --on failure / daily--> Model backend (Claude API or Ollama)
                                 |                                                              |
                                 |                                                         tool calls
                                 v                                                              v
                            Check plugins  <-------------------------------------------  sipXagent MCP server
                                 |
              +------------------+-------------------+
              v                                      v
          sipXdao  -->  sipXecs REST API        Logs, SIP, ports
```

The runner calls the checks directly every 5 minutes, with no model involved. On a failure (and once a day) it hands the results to the configured model, which can only act through the MCP server's tools. Any MCP-capable model works, so Claude and a self-hosted model via Ollama are a config choice. Runner and MCP server run as one long-lived Node service (`sipxagent`) with an HTTP/WebSocket API for the console.

## Repo facts this design builds on

| Where | Relevance |
| --- | --- |
| `mak/modules.mk` | Modules are listed in `sipx_extra`. sipXagent goes there with `sipXagent_DEPS = sipXdao`. |
| `sipXcallQueue/` | Reference module (sipXexample is not maintained): `config-plugin` with `sipxplugin.beans.xml`, `LocationFeature`, CXF JAX-RS API, settings XML in `etc/`, cfengine bundle `etc/00_sipxcallqueue.cf`. |
| `sipXdao/`, `dao/packages/*` | TypeScript, ESM, pnpm, `tsc`. sipXagent follows its conventions (see `.github/agents/sipx-dao.agent.md`). Collections consistent with the sipXecs REST API (users, groups, phones, registrations, ...) are being added. |
| `sipXclient/` | Existing Vite + React app; candidate home for the console UI. |
| `sipXconfig/web/context/WEB-INF/web.xml` | Loads `classpath*:/sipxplugin*.beans.xml`; `/etc/sipxpbx` is on Jetty's extension classpath (how the logo override works). |
| `sipXconfig/neoconf/.../api/CdrApi.java` | `api/cdrs/active` and `api/cdrs/history` (date, from, to, limit, offset). |
| mbx `SipxecsRestHandler.java` | Production use of `rest/user`, `api/phones`, `api/registrations` (incl. `/user/{ext}`, `/serialNo/{id}`). MBX reads CDRs directly from PostgreSQL. |

## Module layout

```text
sipXagent/
  DESIGN.md
  Makefile.am             # pnpm install + pnpm run build:make -> ../build/sipXagent
  configure.ac, sipxagent.spec.in
  package.json            # ESM, pnpm; deps: link:../sipXdao, link:../dao/packages/*, @modelcontextprotocol/sdk
  tsconfig.json           # extends tsconfig.base.json (same settings as sipXdao)
  src/
    index.ts              # public exports
    application/          # SipxAgentApplication extends AbstractSipxApplication
    sdk/                  # AgentCheck / AgentAction interfaces and abstract bases
    checks/               # bundled core check types
    actions/              # bundled actions (none enabled by default)
    agents/               # loading and validating agent JSON definitions
    mcp/                  # MCP server exposing checks + actions as tools
    runner/               # scheduler, baseline, alerting
    models/               # backends: anthropic, openai-compatible (Ollama)
    api/                  # REST/WebSocket API for the console
    data/config/          # defaults, like sipXdao's data/config
  agents/                 # built-in agent JSON, installed to /usr/share/sipxagent/agents/
  etc/systemd/            # sipxagent.service + sipxagent-check.timer
  config-plugin/          # small Java part: LocationFeature, settings page, home-page hook
```

Inside `src/<domain>/` follow the sipXdao source layout (`spec/`, `base/`, `impl/`, `defs/`, `types/`, `backends/`) and code conventions.

One `sipxagent` RPM. Node runtime: RHEL 9 / Rocky 9 AppStream `nodejs:24` (strips TypeScript types natively).

## Agent definitions

An agent is one JSON file, validated against a JSON Schema the SDK publishes. It names the model, schedule and prompt, lists the check types it needs, and configures checks from those types. No agent code.

| Where | Who puts it there | Role |
| --- | --- | --- |
| `/usr/share/sipxagent/agents/<id>.json` | the sipxagent RPM | Built-in agents, for example `health-monitor` |
| `/etc/sipxpbx/sipxagent/agents/<id>.json` | MBX installer, a licence package, or an admin | Same id replaces a built-in agent; a new id adds one |

```json
{
  "id": "mbx-health",
  "name": "MBX health",
  "requires": { "@sipxecs/check-sip-call": "^1.0" },
  "model": { "backend": "default" },
  "schedule": { "every": "5m", "summary": "08:00" },
  "prompt": "You watch the MBX service on a sipXecs server...",
  "checks": [
    { "type": "sip_call", "to": "voicemail", "user": "agent-test" },
    { "type": "tls_cert", "port": 5081, "warnDays": 14 },
    { "type": "tcp_port", "ports": [5061, 8443, 18443, 18444, 20031] },
    { "type": "log_pattern", "file": "/var/log/mbx/server/Sipxecs/mbx-call-trace.log", "pattern": "FAILED", "maxPerHour": 20 },
    { "type": "dao_stat", "collection": "registrations", "minVsBaseline": 0.7 }
  ],
  "tools": ["read_log", "cdr_stats", "sip_registrations"],
  "actions": []
}
```

The runtime reads both locations at start and on reload; `/etc/sipxpbx` wins per id. MBX agents ship with the MBX product only. The runtime's REST API (`/agents`, `/agents/<id>/chat`, `/checks`) feeds the console sidebar, "Add agent", "Import agent" and chat. Java in sipXconfig shrinks to a `LocationFeature` (sipXagent on or off per server), a cfengine bundle that starts and stops the service, and the hook that puts the console on the home page.

## Check and action packages

Agents are data; check and action types are code, each one an npm package (server-side only).

- Bundled core types ship in the RPM: `sip_call`, `tls_cert`, `tcp_port`, `log_pattern`, `dao_stat`, `read_log`, so a server works offline.
- Extra types install from the UI (admin only) from an allowlist of registries (public `@sipxecs` scope, OnRelay's private registry for licensed types) or an uploaded `.tgz`. Versions pinned, integrity and provenance checked, declared permissions shown before install. Installed to `/var/lib/sipxagent/checks/`.
- Each check runs in a child process under Node's permission model, limited to declared files and child processes. Network access is not covered by that model, so network-using types are reviewed before allowlisting.
- Actions: `plan()` describes the change with no side effects, `apply()` runs only after the admin confirms, every run is audited. An agent's `actions` array lists what it may use; empty means read-only.

## SDK interfaces (draft)

```typescript
import type { JSONSchema7 } from "json-schema";

export type CheckStatus = "ok" | "warn" | "fail";

export interface AgentPermissions {
  files?: { read?: string[]; write?: string[] };
  dao?: string[];            // sipXdao collections, e.g. "cdrs", "registrations"
  network?: string[];        // host:port patterns, reviewed before allowlisting
  childProcess?: boolean;
  services?: string[];       // systemd units an action may touch
}

export interface AgentContext {
  server: { name: string; fqdn: string };
  dao: SipxDaoClient;        // placeholder: scoped sipXdao access
  log: Logger;               // placeholder: @dao/common logger
  baseline( key: string ): Promise<number | undefined>;
  signal: AbortSignal;       // timeout / cancel
}

// Rendered by the common console; Markdown is sanitized, no raw HTML or scripts
export type Content =
  | { kind: "markdown"; text: string }
  | { kind: "table"; columns: string[]; rows: (string | number)[][] }
  | { kind: "metric"; label: string; value: number; unit?: string; status?: CheckStatus }
  | { kind: "chart"; type: "line" | "bar"; series: { name: string; points: [string, number][] }[] };

export interface CheckResult {
  status: CheckStatus;
  summary: string;           // one line for alerts and the sidebar
  metrics?: Record<string, number>;
  evidence?: string[];       // redacted before reaching a model
  content?: Content[];
}

interface AgentPackage<C> {
  type: string;              // "sip_call", "restart_service"
  version: string;
  description: string;       // also the MCP tool description
  configSchema: JSONSchema7;
  permissions: AgentPermissions;
}

export interface AgentCheck<C = unknown> extends AgentPackage<C> {
  kind: "check";
  run( ctx: AgentContext, config: C ): Promise<CheckResult>;
}

export interface ActionPlan {
  summary: string;
  changes: { target: string; before?: string; after: string }[];
  risk: "low" | "medium" | "high";
}

export interface ActionResult {
  ok: boolean;
  summary: string;
  auditId: string;
  content?: Content[];
}

export interface AgentAction<C = unknown> extends AgentPackage<C> {
  kind: "action";
  plan( ctx: AgentContext, config: C ): Promise<ActionPlan>;
  apply( ctx: AgentContext, config: C, plan: ActionPlan ): Promise<ActionResult>;
}
```

`AbstractAgentCheck` and `AbstractAgentAction` provide config validation, timeouts and logging. The runtime turns each installed check and action into an MCP tool from `type`, `description` and `configSchema`. `SipxDaoClient` and `Logger` are placeholders until matched to sipXdao's real exports.

## Console

One common chat-oriented UI in Vite + React, served by sipxagent and embedded as the sipXconfig home page. Packages have no UI of their own; the console renders results, plans and settings forms from JSON Schemas and the `Content` blocks.

- Sidebar: active agents with status, plus "Add agent" / "Import agent".
- Main view: "What do you want to do?" chat with the selected agent's model.
- No model configured: latest check results, with Users and Phones one click away.
- The runtime accepts the admin's sipXconfig session (token passed on load). Chat acts with that admin's permissions; every change is confirmed first and audited.

## Safety

- The agent runs as its own `sipxagent` user. The model has no shell; it can only call MCP tools.
- Data access goes through sipXdao only; the model never sees credentials. Agents never choose a backend.
- Writes always go through the sipXconfig REST API (validation, permissions, config replication still apply). Reads use REST by default; named high-volume reads (for example CDR stats) may use a read-only PostgreSQL or MongoDB role limited to those tables.
- Checks run without a model; the model runs only on failure (with a cooldown) and once a day.
- With a hosted model, log excerpts leave the server: phone numbers and SIP URIs are redacted first.

## Local model and open core

- Simple admin tasks can go to a small local model (3B-8B with tool calling); later fine-tune with LoRA on admin-confirmed chat audit records; route hard tasks and diagnosis to a hosted model. Keep a fixed test set of about 50 admin requests.
- Open package (sipXecs, AGPL): runtime, MCP server, core checks, console, local model backend. Licensed (OnRelay): hosted model access via an OnRelay gateway, advanced agents (diagnosis, support triage), curated prompts, support. MBX agents ship with MBX.
- Legal check needed on AGPL and licensed packages.

## Steps

1. Runbook on t02.mbx.onrelay.net (Rocky 9): set the command and thresholds for each check; confirm against us1.
2. Module skeleton, SDK interfaces, core check types, sipXdao collections, MCP server.
3. Runner, alerts, Anthropic then Ollama backend; run on t02, then us1, report only. GCP Uptime Checks for outside reachability of public ports.
4. Console on the sipXconfig home page.
5. Recovery actions with human approval.

## Open questions

- [ ] CDRs: is `api/cdrs/history` good enough for 5-minute stats, or should the sipXdao CDR collection read PostgreSQL read-only as MBX does?
- [ ] Which extension and test user should the SIP test call use?
- [ ] Where do alerts go: email to support@onrelay.net, a chat webhook, or both?
- [ ] What does a healthy TINP IP connection on 20031 look like?
- [ ] Open core: keep a bring-your-own-key backend in the open package?
- [ ] Confirm `nodejs:24` is enabled on t02 and us1.
- [ ] Does the console live in sipXclient or in sipXagent?
