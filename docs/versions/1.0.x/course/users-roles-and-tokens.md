---
title: "Who Is Allowed"
icon: phosphor-duotone:users-three
summary: Move from an open local server to named people with roles, and to access tokens for programs, and see what each can reach.
description: Move from an open local server to named people with roles, and to access tokens for programs, and see what each can reach.
tags: [course, security, tokens, users]
---

# Who Is Allowed

So far the agent has been open: anyone who could reach port 8791 was `local`, and `local` could do everything. That is
right on your own machine and wrong on a network. This lesson closes it, in two ways that fit two kinds of caller:
**people** sign in to the web app with an account, and **programs** (a script, the terminal chat on another machine,
CI) send an access **token**.

!!! info "What you will build"
    The web app with two accounts, `ada` (an admin) and `bo` (a member), the agent API behind tokens, and a token
    for a laptop, a script and a phone, one of which you revoke. About 25 minutes.

## What changes when it is closed

| | Open (so far) | With accounts and tokens |
|---|---|---|
| Who the caller is | `local`, always | The signed-in account, or `token:` and the token's name |
| Conversations and notes | One shared set | Each person's own |
| The agent API | Anyone who can reach the port | A sign-in cookie or an `x-bxagents-token` header, else `401` |
| Admin pages and routes | Everyone | Admins only (`403` to the rest) |

There are two roles. A **member** talks to the agent and sees only their own conversations, notes and preferences. An
**admin** can also do what the operator of the app does: add and remove people, see everyone's conversations, manage access tokens, change
the agent's own notes and the secrets, see where the agent keeps its data. The terminal on the server and an admin
token are admins too.

## 1. Two accounts

`accounts : true` in the web gateway turns them on. The accounts themselves are in the agent's database, where the web
app and the terminal both manage them. Only the **first admin** is named here, so there is somebody to let in: `seedAdmin`
is used at start-up while there is no admin, and never again. Its password is not in the file either, only the name of the
*environment variable* that holds it (or a bcrypt hash, which `bxAgents bcrypt` makes). Replace the gateway file from [The Web App](15-the-generated-web-chat-ui.md) with this one:

```javascript title="acme-support/gateways/web.bx"
class {

	function configure() {
		return {
			exposes   : "webui",
			path      : "/chat",
			accounts  : true,
			seedAdmin : { username : "ada", passwordEnvVar : "ACME_ADA_PASSWORD", displayName : "Ada Lovelace" }
		};
	}

}
```

Without a `seedAdmin`, or when its variable is not set, nobody is made. The page then asks for a setup code that the
server prints in its terminal, so only whoever runs it can make the first admin.

## 2. Tokens for programs

Tokens are made and kept by the agent itself. Turn them on, and let an admin manage them over the API too, with these
lines at the end of `Agent.yml` (`agentApi` is the agent's HTTP API, [the one you called](13-exposing-http-and-mcp.md)
from curl):

<!-- course: append -->
```yaml title="acme-support/Agent.yml"

agentApi:
  tokens: true
  manageTokens: true
```

Rebuild and serve it (Terminal 3), after stopping the old server. The `export` line gives the
first admin a password (at least 12 characters); use your own for a real deployment:

```bash title="Terminal 2"
cd ~/bxagents-course/acme-support
bxAgents build
```

```text title="You see"
Build succeeded: <anything>/acme-support/.build/app
```

<!-- course: background name=serve ready-url=http://127.0.0.1:8791/chat/login.html -->
```bash title="Terminal 3"
cd ~/bxagents-course/acme-support
export ACME_ADA_PASSWORD=ada-demo-password
bxAgents serve --port=8791
```

The agent API has stopped being open, and a call with no credentials is refused. Ada exists. Add Bo, as a member. You
would leave `--passwordHash` out and type a password, hidden; the hash here (of `bo-demo-password`) saves the typing:

```bash title="Terminal 2"
B=http://127.0.0.1:8791/__bxagents
curl -s -o /dev/null -w '%{http_code}\n' $B/whoami
bxAgents users add --name=bo --displayName="Bo Park" --passwordHash='$2a$12$3sTs9/OZvVjs6UDlwVTG3u3OZuPnSVeB8s5g0tAvhVuM7fEbhJYQi'
bxAgents users list
```

```text title="You see"
401
...
USERNAME<anything>ROLE<anything>STATUS<anything>LAST SIGN-IN<anything>NAME
ada<anything>admin<anything>active<anything>Ada Lovelace
bo<anything>member<anything>new password<anything>Bo Park
```

`new password` means Bo has to pick a password of their own at the first sign-in, because somebody else knows this one.
The running server needed no restart. `bxAgents users update --name=bo --admin` would make Bo an admin, and the last admin
can never be demoted, disabled or deleted.

Now make a token. It is printed **once**, and only a hash is stored:

```bash title="Terminal 2"
bxAgents token create --name=laptop
```

```text title="You see"
Token for [laptop] (chat, never expires):

  bxa_<anything>

Copy it now: it is not stored and cannot be shown again. A caller sends it in the x-bxagents-token header;
...
```

A token has a **scope**, `chat` (talk to the agent, the default) or `admin`, and may expire (`--expires=90d`). Make one of
each, call the API with them, and see what the scope allows. The token's *name* is who the caller is, so it is also
the owner of the conversations and notes it creates:

```bash title="Terminal 2"
B=http://127.0.0.1:8791/__bxagents
ADMIN=$(bxAgents token create --name=desk --scope=admin | grep -o 'bxa_[A-Za-z0-9_-]*')
CHAT=$(bxAgents token create --name=phone | grep -o 'bxa_[A-Za-z0-9_-]*')
curl -s -H "x-bxagents-token: $ADMIN" $B/whoami
echo
curl -s -H "x-bxagents-token: $CHAT" $B/whoami
echo
for T in $CHAT $ADMIN; do curl -s -o /dev/null -w '%{http_code} ' -H "x-bxagents-token: $T" $B/logs; done
echo
```

```text title="You see"
{<anything>"scope":"admin"<anything>"id":"token:desk"<anything>}
{<anything>"scope":"chat"<anything>"id":"token:phone"<anything>}
403 200
```

The `logs` route is for admins: the chat token gets `403`, the admin token `200`. Take a token back, and it stops at
once, on the running server. `token list` shows each token's name, scope, status and when it was last used, never the
token itself:

```bash title="Terminal 2"
B=http://127.0.0.1:8791/__bxagents
PHONE=$(bxAgents token create --name=old-phone | grep -o 'bxa_[A-Za-z0-9_-]*')
curl -s -o /dev/null -w '%{http_code}\n' -H "x-bxagents-token: $PHONE" $B/whoami
bxAgents token revoke --name=old-phone
curl -s -o /dev/null -w '%{http_code}\n' -H "x-bxagents-token: $PHONE" $B/whoami
bxAgents token list
```

```text title="You see"
200
Revoked [old-phone]. It stops working at once.
401
NAME<anything>SCOPE<anything>STATUS<anything>CREATED<anything>LAST USED<anything>EXPIRES
...
old-phone<anything>chat<anything>revoked<anything>
...
laptop<anything>chat<anything>active<anything>
```

Use a token with the terminal chat on another machine:

<!-- course: manual -->
```bash title="Terminal 2"
bxAgents chat --connect=http://127.0.0.1:8791 --token=<the token>
```

## 3. Sign in as a person

Open `http://127.0.0.1:8791/chat` in a browser. You are sent to the sign-in form. Sign in as `bo` with `bo-demo-password`:
the page asks for a new password first. Then the chat works, the menu has the Main group only, and an address under the
Admin group answers `403`. Sign out (the header) and sign in as `ada` with `ada-demo-password`: the **Admin** group
appears. **Users** is where people are added, disabled and deleted, and **Access** lists the tokens you made.

![The sign-in form](../assets/webui/login.png)

![The Users page: each person with their role, status and last sign-in](../assets/webui/webui-users.png)

Your name in the header opens **My profile**: your password, and tokens that act as **you**. They need no setting, end
after 90 days and never outrank you, so Bo can use the terminal chat from a laptop and find the same conversations there.

A conversation `bo` starts is invisible to `ada`'s own list (an admin can switch to **Everyone**), and `bo`'s notes are
`bo`'s. A run that stops for an [approval](approvals.md) belongs to whoever started it: `ada` cannot approve `bo`'s
pending routine from their own session.

## What to remember

- **Passwords are never in the file**, only the name of a variable or a bcrypt hash. They are not in a command line
  either, where your shell history would keep them: `users add`, `users password` and `bcrypt` ask for them, hidden.
- **Accounts close the API too.** With `accounts : true`, `/__bxagents` needs the sign-in cookie or a token, whatever `agentApi`
  says. The rest of the course therefore sends a token when it calls the API.
- **Tokens are secrets.** Shown once, kept as a hash, revocable, optionally expiring. `agentApi.tokenEnvVar` adds one
  shared secret that acts as an admin, for a deployment you manage through an environment variable.
- **An admin lets people in.** No self-registration and no reset by email: an admin sets a new password, and the person
  replaces it. [What this is not](../conventions/web-ui.md#what-this-is-not) has the rest.
- **Deleting is for good.** The person's conversations, notes, routines, secrets and tokens go with the account. Backups
  made before still have them.

## Checkpoint

`gateways/web.bx` has `accounts : true` with Ada as the first admin, and `Agent.yml` ends with the `agentApi` block. The accounts and tokens are in
your data home. `kit/resume.sh users-roles-and-tokens` restores the project files; rebuild after.

Full reference: [Accounts](../conventions/web-ui.md#accounts), [access tokens](../conventions/agent-bx.md#access-tokens-for-a-deployed-agent)
and [`token`](../cli-reference.md#token), [`users`](../cli-reference.md#users) and [`bcrypt`](../cli-reference.md#bcrypt).

Next: [Secrets the Agent May Use](the-vault.md)
