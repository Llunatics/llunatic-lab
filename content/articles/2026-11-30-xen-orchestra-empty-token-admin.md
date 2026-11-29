---
title: "The Empty Token That Logged Attackers In as Admin: Xen Orchestra CVE-2026-133469"
date: 2026-11-30
tags: [threat-intel, xen-orchestra, authentication-bypass, cve]
excerpt: "On November 10, Vates disclosed a critical flaw in Xen Orchestra: a single crafted cookie carrying an empty JSON object — {} — could log an attacker in as administrator, no password required. It is actively exploited, it leaves no trace in the auth logs, and CISA gave federal agencies three days to fix it."
cover: /assets/covers/xen-orchestra-empty-token-admin.jpg
---

Two characters broke into the control room of countless virtualization setups this month: `{}`. Not a password. Not a stolen session. An empty JSON object, sent as a cookie, that the server politely turned into an administrator session.

On November 10, 2026, Vates published security advisory VSA-2026-062 for [[Xen Orchestra]], the web console that manages [[XCP-ng]] and XenServer infrastructure. The flaw, now tracked as [[CVE]]-2026-133469, scores 9.8 on the [[CVSS]] scale — and it is not a theoretical one. Vates states plainly that it is actively exploited by a threat actor. On November 25, [[CISA]] added it to its [[Known Exploited Vulnerabilities]] catalog with a three-day remediation deadline — November 28 — plus a forensic triage requirement, which is the government's way of saying: don't just patch, investigate, because the exploitation was already happening when the entry was written.

## Why this one console matters so much

[[Xen Orchestra]] — usually just XO — is the [[control plane]] for virtual infrastructure built on the Xen [[hypervisor]]. Where the hypervisor runs the virtual machines, XO is the web console administrators use to see them, start and stop them, back them up, and delegate access to them. One XO installation can manage many pools of [[XCP-ng]] hosts, each host running many virtual machines, each virtual machine running workloads the organization depends on.

That position is what makes an [[authentication bypass]] here so dangerous. The console does not merely display the infrastructure; it controls it. An administrator in XO can create and delete virtual machines, reach their consoles, and run commands through the management layer. Vates' own impact statement says it directly: "An adversary can bypass authentication and perform actions with 'Admin' privilege. Xen Orchestra compromise can lead to arbitrary code execution on managed pools and a full XCP-ng node takeover as root."

From a compromised node, an attacker can read the memory and disks of every virtual machine on that node — databases, credentials, keys, data — and move laterally to anything those machines can reach. The researchers credited with the discovery are at TDC NET Security.

## How an empty object becomes an admin

The flaw lives in how XO's REST API parses its login cookie. When a user logs in, the server issues an authentication token and the browser stores it in a cookie named `authenticationToken`. The cookie's value is a JSON-encoded string: the letter `j:` followed by the JSON representation of the token. On each request, the server reads the cookie, decodes the JSON, and checks the token against its collection of issued tokens.

The vulnerability is a [[type confusion]]: the server never checks that the decoded value is actually a string. An attacker can send a cookie whose JSON value is not a token string at all, but an empty object:

```
Cookie: authenticationToken=j:%7B%7D
```

`%7B%7D` is just the URL-encoded form of `{}`. The REST cookie parser decodes that into the empty object, and the authentication code passes the object straight to the token provider without requiring it to be a string. The token collection then treats `{}` as an unfiltered lookup — a query with no conditions — and returns the first token in the collection. In most installations, the first token belongs to an administrator, because the administrator is usually the first account created and the first to log in. The attacker is now authenticated as an administrator, without ever knowing a password or a token.

From there, the attack completes itself through the product's own API. The authenticated route `/rest/v0/users/me/authentication_tokens` returns the list of reusable login token IDs for the current user — real, working tokens the attacker can reuse at will. The empty-object trick is only needed once; after that, the attacker holds legitimate tokens for an administrator account.

One honest caveat: the attacker doesn't choose which token comes back. The bypass needs that first token to be unexpired and to belong to an existing user. In practice, on a console the admin logs into regularly, that condition is usually met.

## The worst part: it leaves no log

Two details make this flaw worse than it first sounds. First, the attack is silent by design. Vates states that in the case of a successful exploitation, there is no log to detect unauthenticated access. The authentication system itself is the thing that was bypassed, so it records nothing about the bypass — the request looks, in the logs, like an ordinary authenticated request. A clean authentication log proves nothing here. The only way to see the attack is to look at the raw HTTP requests, before the application logs them, and search for the cookie pattern itself.

Second, the flaw is in the REST API's cookie handling, which means it is reachable from any client that can send an HTTP request to the XO web interface. No client-side check, no browser behavior, no user interaction. The entire attack is a single request.

## What the observed campaign leaves behind

Vates published detection methods and indicators for the campaign it identified, and the footprint is worth checking for even if you patched the day the fix shipped. The campaign's calling cards include a virtual machine named `pivot2` running on compromised infrastructure — a staging point for pivoting further into the victim network — and persistence files on the XCP-ng hosts, including cron entries under `/etc/cron.d/zz-ustar*` and hidden files `/.ustar5` and `/.ustar6`, plus `/etc/ld.so.preload`. The attacker infrastructure includes the address 91.211.251.112 on port 8001 and a Tor onion service, which makes the command-and-control traffic harder to trace and harder to block by IP alone.

Vates is careful to note that its detection methods cover only the specific campaign identified so far. Exploitation by other threat actors, using different tactics and infrastructure, cannot be ruled out — and the absence of the published indicators alone is not sufficient to conclude that no compromise has occurred.

## What to do now

**Patch first.** The fix shipped with the advisory on November 10: upgrade to Xen Orchestra 6.9.2 on the stable channel (xo-server 5.211.2) or 6.10.1 on the latest channel (xo-server 5.213.1). The Xen Orchestra Appliance is affected in the same versions and needs the same upgrade. Source installs should update to a build containing the fix (PR #10748). Confirm the running version on the About page after upgrading — and then investigate for pre-patch compromise anyway, because the fix has been out since November 10 and the exploitation window is measured in weeks.

**Hunt, don't just check logs.** Search your raw HTTP traffic — proxy logs, packet captures, WAF logs — for the cookie pattern `authenticationToken=j:%7B%7D` or `authenticationToken=j:{}`. Any request carrying that value is an exploitation attempt, whether or not it succeeded. Then check the infrastructure itself: look for a virtual machine named `pivot2`, for virtual machines carrying the `hvm_serial: file` parameter, and for the persistence files listed above on your hosts. If your environment does not retain HTTP request logs for the management interface, start retaining them now — and treat the absence of logs as a gap, not as evidence of safety.

**If you find signs of compromise, assume the worst.** Vates recommends rotating every password and secret XO uses: proxies, backup remotes (NFS, S3, Azure, SMB), root accounts, pool secrets, user accounts, OTP secrets, and mail server credentials. And it recommends a full reinstallation after a confirmed compromise, because cleanup alone cannot guarantee every backdoor is gone.

**If the upgrade has to wait,** take XO off the internet — Vates says not to expose it — and restrict the web interface to trusted networks only. A reverse proxy or WAF rule blocking the empty-token cookie pattern can help as a stopgap, but Vates warns it can be bypassed with other formats. None of these replaces the update.

## The lesson in two characters

This is a flaw that a single line of validation would have stopped: check that the decoded token is a string before handing it to the token provider. It sat in a parser that every login request passes through, in a console that guards entire virtual infrastructures, and the only thing standing between an attacker and admin was a type check nobody wrote.

The pattern is worth remembering beyond Xen Orchestra. Whenever your code decodes untrusted input into a loosely typed value — JSON in a cookie, a query parameter, a deserialized object — ask what happens when the value is the right shape for the parser but the wrong type for the logic. An empty object is not nothing. In the wrong lookup, it is everything.

Patch to 6.9.2 or 6.10.1, hunt the cookie pattern in your traffic, and treat a clean auth log as what it is here: silence, not safety.

## Sources

- Vates security advisory VSA-2026-062 — https://docs.vates.tech/security-advisories/advisories/2026/vates-sa-2026-062/
- NVD entry for CVE-2026-133469 — https://nvd.nist.gov/vuln/detail/CVE-2026-133469
- CISA Known Exploited Vulnerabilities catalog — https://www.cisa.gov/known-exploited-vulnerabilities-catalog?field_cve=CVE-2026-133469
- GitHub advisory GHSA-2r3w-c2vx-fv5g — https://github.com/vatesfr/xen-orchestra/security/advisories/GHSA-2r3w-c2vx-fv5g
