---
title: connectors
icon: phosphor-duotone:plugs-connected
summary: Ready-made connections to 38 services, in groups: GitHub, Stripe, Notion, Slack, Linear, Vercel and more. Each person connects their own account.
description: The connector catalog that ships with BX Agents, how a person connects one, how an admin limits them, and how they behave in the web page, the terminal and chat gateways.
tags: [conventions, mcp, secrets]
---

# Connectors

A **connector** is a ready-made connection to a service that has an MCP server. BX Agents ships with 38, in groups (Developer, Productivity, Sales, Finance, Analytics, Microsoft 365, Social Media, Advertising and Apps): [the connector catalog](connector-catalog.md) lists each one. Every agent offers them by default. Offering one does not connect it: nothing contacts a service until a person connects their own account.

- **Personal.** A token or sign in belongs to one person. The agent uses it only when that person asks, and two people never share a token or a session.
- **Sealed.** Tokens are stored in the [vault](vault.md), locked to the host of the service. The model never sees one.
- **Your own servers still work.** The services you write under `mcpServers` in [Agent.yml](agent-yaml.md) are separate. An `mcpServers` entry with the same name as a connector replaces that connector, and the build warns.

<video controls preload="metadata" poster="/assets/video/connectors-poster.png" style="max-width:100%">
  <source src="/assets/video/connectors.mp4" type="video/mp4">
  <source src="/assets/video/connectors.webm" type="video/webm">
  <track kind="captions" src="/assets/video/connectors.vtt" srclang="en" label="English" default>
</video>

![The Connectors page: the built-in connectors, each with its risk and how it signs in](../assets/webui/connectors.png)

## States

| State | Meaning |
|---|---|
| available | Offered, not connected by you |
| connected | Connected, its tools are on |
| needs attention | Connected, but the service refused the token (it failed, expired or was revoked), at connect time or during a call. Connect again |
| needs a program | A local program the connector runs (such as `uvx` for Git) is not installed |

## Limit them in Agent.yml

```yaml
# Agent.yml
connectors:                  # leave the key out to offer every connector
  only: [ github, notion ]   # just these
  override:
    github:
      timeout: 30000
      options: { readonly: true }
      tools: [ search_repositories ]
  toolWarning: 100           # warn a person above this many tools
```

Or offer everything except some:

```yaml
connectors:
  exclude: [ stripe ]
```

`exclude` names connectors that `only` would offer, so using both for different connectors is an error at build.

`connectors: none` turns the catalog off. The order of evaluation is `only`, then `exclude`, then `override`. `override` accepts `timeout` (milliseconds, 1000 to 600000), `options` (the values a connector asks for), `scopes` (only for connectors with a sign in) and `tools` (the most a person may switch on: a ceiling, not a default). `toolWarning` is a whole number from 10 to 2000 (100 by default). Everything is checked when the project is built, and `bxAgents inspect` shows what each agent offers.

## Connecting

A connector asks for either a token or a sign in, shown on its page in the [catalog](connector-catalog.md).

| Where | How |
|---|---|
| Web page | The **Connectors** page, with tabs for All, Connected, Needs attention and In Agent.yml, each at its own address (`<path>/connectors/all`, `connected`, `attention`, `agent`). See [web-ui](web-ui.md#connectors) |
| Chat in the terminal | `/connect`, `/connect NAME`, `/connect NAME off`, `/connect NAME tools` |
| CLI | `bxAgents connect`, `bxAgents connect NAME` |
| Gateways | `/connect` lists them. A token is never typed in a chat: the reply points to the web page |

Medium and high risk connectors show what they can do and ask for confirmation first. A token is checked with the service before it is sealed. At the terminal the token goes in a hidden box. For scripts:

```bash
bxAgents connect github --token-env=GITHUB_TOKEN --confirm
printf '%s' "$TOKEN" | bxAgents connect github --stdin --confirm
bxAgents connect github tools off delete_file    # also: tools on NAME, tools off all, tools readonly
bxAgents connect github options repository=/path/to/repo   # connectors with options
```

In chat, `--token-env` is honored only on the terminal (`tui`) transport. A token connected on the web belongs to that web account, not to the same person's chat identity on a platform. Programs the agent runs on its own machine (Git) are connected by an admin when the agent is served. Switching it off stops the process, and changing an option restarts it with the new value, at once.

## Tools and the tool count

Each person can turn tools on and off from the drawer on the web page or with `tools` in the terminal. The drawer groups the tools by the word before the first underscore (`issue_create` is in `issue`), shows how many of each group are on, and has a switch for the whole group, All on, All off, Expand all, Collapse all and a search. A list of more than 20 tools starts with its groups closed, and a search opens the groups that match. A group switch is one request (`tools` and `on`), and turning a group on leaves alone a tool the admin turned off. When the total on exceeds `toolWarning`, the page warns that the model may choose worse. An admin's `tools` override sets the ceiling for everyone. A tool that is off, over the ceiling or not connected is refused when the model calls it, not only hidden from it.

## Scheduled runs

A [routine](routines.md) runs as the person who made it, so it uses that person's connectors. A `schedules/*.bx` file belongs to no person and gets no connector tools.

## API

| Route | Does |
|---|---|
| `GET /connectors` | The connectors, your state for each, and your tool count. Never a token |
| `POST /connectors/connect` | Connect one (token, sign in, or local program) |
| `POST /connectors/disconnect` | Disconnect one |
| `POST /connectors/options` | Change a connector's options |
| `GET`, `POST /connectors/tools` | List and switch tools |

## Ways a connector can ask you in

Most connectors take a sign in or a token. A few need something else, and the catalog files say so:

- **A token in another header.** A token method may name its `header` and `prefix`: `header: x-api-key` with `prefix: ""` sends the key alone in that header, `Authorization` with `prefix: ""` sends it without `Bearer`. The default is `Authorization: Bearer <token>`. A header that belongs to the connection (Host, Cookie, Content-Type and a few more) is refused when the file is checked. The token is still sealed in the vault and sent only to the connector's host.
- **A host chosen from a list.** The address may be `https://{site}/mcp`, with one option of `target: host` that lists the hosts it may be (`choices`, each a host name and a label) and a default. A value that is not on the list is never used, at connect time or when the connector is called, so nobody can point a connector at a server of their own. A token is sealed for every host on the list. A connector with a sign in uses the host the admin sets in `connectors.override`; one with a token lets each person choose.
- **A public server.** `auth: [ { type: none } ]` on a web connector means it asks for nothing. A person switches it on for themselves, no secret is stored, and the entry's risk note says that what the agent sends goes to a third party.
- **A sign in through an app of your own.** Some services do not allow dynamic client registration, so no sign in can be made for them out of the box. Their files have `app: own` on the oauth method. Until an admin has set the app, the connector says so, with how to register it, and nobody can connect it. The admin registers an app with the service, gives it the redirect address (the app's public address followed by `<api path>/connect/callback`, `/__bxagents/connect/callback` by default) and sets the client id, and the client secret when the service gives one, under the names the file lists (`SLACK_CLIENT_ID` and `SLACK_CLIENT_SECRET` for Slack) as secrets of the agent in the vault or as environment variables, then restarts the agent. They are read when the agent starts and held in memory: never written to a file, never returned by the API.

## Google: Gmail, Calendar and Drive

Google's terms for agents (the Workspace AI Tools Addendum) say an agent must use Google's own MCP servers and not call its REST APIs directly. So these three connectors are Google's MCP servers, and BxAgents does the sign in itself, with Google's addresses written in the connector file (`endpoints`), because those servers' discovery metadata does not fit what an MCP client finds on its own.

- **Sign in.** Each person is sent to Google's sign-in page, agrees to the permissions, and comes back to the agent: the app's public address followed by `<api path>/connect/callback` on the web, a short-lived listener on `127.0.0.1` at a terminal. The tokens are sealed in the vault, per person, only for Google's hosts, and renewed before they run out (the sign in asks for offline access). Disconnecting revokes the grant at Google and forgets the tokens.
- **Admin setup, once for all three.** In the Google Cloud console (Google Auth Platform, Clients) make an OAuth client with **Use this client for an AI-powered agent** ticked, enable the Gmail, Calendar and Drive APIs and their MCP services in the project, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as secrets of the agent in the vault or as environment variables, then restart the agent. For the web app the client is a Web application client with the callback address above as an authorized redirect address; for the terminal it is a Desktop app client, which takes any loopback address. Without these the connectors say an admin has to set them up.
- **Who can sign in.** An app in testing mode gives people 7-day refresh tokens and is limited to 100 test users; an app in "personal mode" (only its creator) has neither limit; an internal Workspace app needs no verification. A public app reading Gmail needs Google's verification and a security assessment. Google's standard tier allows a daily number of MCP requests per project and product.
- **What is kept.** The agent keeps a person's own messages and the answers it gave, and no tool results. Google's terms say user data obtained through an agent may not be kept after the person disconnects, so a conversation that used one of these connectors is marked (`onDisconnect: purge` in the connector file), and when the person disconnects it the agent replaces its answers in those conversations with a note. Their own messages stay. If the agent was not running at that moment (the terminal's `connect` command), it finishes the job when it starts.

## Adding a connector

The catalog is the YAML files in `src/main/bx/catalog/connectors/`. Add one file, run `bxAgents connectors check`, then regenerate the [catalog page](connector-catalog.md) with `tools/generate-connector-docs.bxs`. A spec fails if the page is stale. Every entry records the date it was checked against the service's own documentation (`verifiedOn`).

## Needs bx-ai 3.8

Signing in to a served agent needs the bx-ai fix for web requests (argument `form` reserved in web requests, bx-ai issue 334). Tokens connected by hand are not affected.
