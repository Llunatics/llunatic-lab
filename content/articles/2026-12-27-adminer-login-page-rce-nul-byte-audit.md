---
title: "The Login Page Was the Exploit: Auditing Adminer After the 9.8 NUL-Byte RCE"
date: 2026-12-27
tags: [hands-on, adminer, php, database]
excerpt: "Adminer 6.3.4, released 25 December 2026, fixes a critical flaw that let any visitor who could open the login page run code on the web server - no account, no password. The trap is the update path: the official Docker image still shipped the vulnerable 6.3.2, so pulling latest did not patch you. Here is how the chain works and how to audit every copy you own."
cover: /assets/covers/adminer-login-page-rce-nul-byte-audit.jpg
---

Most login pages are boring by design: type a password, get checked, get in or get rejected. Adminer's login page turned out to do the interesting part first. On 25 December 2026 the project released version 6.3.4 to close a [[pre-authentication]] [[remote code execution]] flaw rated 9.8 out of 10, with an advisory title that doubles as the whole attack model: anyone who can open the login page can run code on the server.

Adminer is the single-file PHP database manager that quietly lives everywhere - dropped into a web root on a dev box, bundled in a Docker compose stack, left running in a DMZ because it is convenient. One `adminer.php` file gives you MySQL, PostgreSQL, SQLite, and more in a browser. That convenience is exactly why this flaw deserves a fleet audit rather than a shrug, especially since the obvious update command did not actually deliver the fix.

## What happened

The advisory, tracked as GHSA-ppcf-545x-q33p (and PKSA-spqx-vywz-bqz9 on Packagist), was published on 25 December 2026, the same day as the 6.3.4 release. The maintainer rates it Critical, [[CVSS]] 3.1 score 9.8, with no account and no user interaction required. As of publication there was no CVE number assigned, which matters for defenders: a scanner or ticket rule that only matches CVE IDs will not flag this one. It was reported by a researcher credited as thecasual, and the advisory includes a complete working [[proof of concept]].

Every Adminer release through 6.3.3 is in the affected range, including the 5.x line, for which no fixed release was listed at publication time. The same 6.3.4 release separately fixes GHSA-g58q-jvwr-x3pg, a flaw where importing a database dump could execute text from a table row as the administrator's own SQL on MySQL and MariaDB.

No attacks on real installations had been publicly reported when The Hacker News covered the release on 25 December. That is the good news, and it has an expiry date: a working proof of concept in a public advisory tends to shorten the distance between disclosure and scanning.

## The chain: connect first, check later

The root cause is an ordering problem. Adminer lets the visitor choose the database system, server, username, password, and database name on the login form - and it opens a connection to the server the visitor named before it checks the login. The password is verified afterward. A strong password therefore does nothing here, because the vulnerable code runs before the password is ever looked at.

The second ingredient is a [[NUL byte]] - the character that marks the end of a text string in C-style handling - placed in the database name parameter. In the [[PDO]] PostgreSQL driver, Adminer builds a [[connection string]] with the database name wrapped in quotes, escaping quotes and backslashes but not NUL bytes. PHP cuts the connection string at the NUL byte, the closing quote is lost, and the username the visitor typed is then parsed as connection options instead of a username. One of those options, `sslkey`, can make OpenSSL load a file as a program library - and the visitor can upload that file in the same request. The result is code execution as the web server's account.

There is a bitter detail in the history: version 6.3.1 had already added a NUL check to the plain `pgsql` driver, but the PDO variant had none, and a request parameter lets a visitor pick the PDO path even when both drivers are installed. Version 6.3.4 moves the check into the shared PDO code, which the advisory says covers every PDO driver. Fixing the instance you found is not the same as fixing the class - this is what that gap looks like in practice.

The published attack needs four conditions: the `pdo_pgsql` driver is present in PHP, the web server can open an outbound connection to a host the attacker controls, the temporary directory allows programs to run (not mounted [[noexec]]), and OpenSSL 3.x with engine support is in use. Note what is not on that list: actually using PostgreSQL. A team that only ever connects Adminer to MySQL can still have the PostgreSQL driver installed in its PHP runtime, and that is enough. The advisory reports the attack demonstrated on the 6.3.3, 6.3.2, 5.4.2, and 5.0.6 Docker images, and with 6.3.3 on Debian 13 under both Apache with mod_php and nginx with PHP-FPM.

Code runs as the web server account, not root, and no escape to the Docker host was demonstrated. But in the official Docker image that account owns the web directory, so an attacker could modify Adminer itself and harvest the database logins people type into it. The login page becomes a credential collection point for every admin who uses it afterward.

## The update trap

Here is the part that should worry anyone running the container. Shortly after 15:30 UTC on 25 December, the official image's `latest` tag still pointed at 6.3.2 - an affected release whose standard build installs the very driver the attack needs. The tags had been pushed the previous week, before the fix existed. Docker Hub counts more than 100 million pulls of the image, a figure for downloads rather than running copies, but it tells you how routine `docker pull adminer` is in people's stacks.

So the standard reflex - pull latest, recreate, move on - silently left you vulnerable while feeling patched. Version numbers inside the running container are the only truth here; the tag name is a promise someone else has to keep.

## Audit your copies

1. **Find every Adminer, not just the one you remember.** Search web roots and compose files for the file and the image, including copies renamed to something obscure:

```bash
find /var/www /srv /opt -iname '*adminer*' 2>/dev/null
grep -RIn "image:.*adminer" /srv /opt 2>/dev/null
docker ps --format '{{.Names}} {{.Image}}' | grep -i adminer
```

2. **Replace the PHP file with 6.3.4 or later.** If you deploy the single file, swap it directly from the official release. If you run the Docker image, check the version inside the container and, until a fixed tag exists, mount or build with the 6.3.4 file rather than trusting `latest`. The 5.x line is affected with no fixed release listed, so treat staying on 5.x as staying vulnerable.

3. **Check whether the driver is even there.** On the PHP runtime serving Adminer:

```bash
php -m | grep -i pdo_pgsql
```

If it is absent, this specific chain cannot fire - but patch anyway, because the next pre-auth flaw may need a different driver, and Adminer's recent record (an unauthenticated code execution via the MSSQL driver in July, two pre-auth SSRF flaws in September, and an older SSRF, CVE-2021-21311, sitting in CISA's Known Exploited Vulnerabilities catalog since September 2025) says the login page keeps being the interesting surface.

4. **Shrink who can reach the login page.** Until updated, limit access at the network or web server level. The advisory is explicit that the `login-ip` plugin does not stop this attack, because the connection happens before that check. It lists HTTP authentication in front of Adminer and refusing requests with `%00` in the query string as options, both marked untested. Longer term, a database admin tool reachable from the open internet is [[attack surface]] you chose on purpose - put it behind a VPN or an authenticated [[reverse proxy]] and keep it there.

5. **Hunt the logs.** Search web access logs for requests to Adminer where the `db` parameter carries `%00` and the username carries `sslkey`. That combination is the published chain's fingerprint. If you find it from an address you do not recognize, patching is no longer the whole job: compare the deployed Adminer file against a known-good copy, and rotate database credentials that were typed into a possibly tampered installation.

## The verdict

Nothing in this chain is exotic: a connection opened before an auth check, a string terminator nobody rejected, a driver installed but never used, and an update tag that lagged the fix. Each layer looked reasonable in isolation. That is precisely why the audit matters more than the patch - the patch is one file, but the questions it raises (what else connects before it authenticates, what drivers ride along unused, which of my "latest" tags are actually current) apply to every admin tool you run. Update Adminer to 6.3.4, verify the version inside the thing that is actually serving traffic, and then go ask those questions about the rest of the toolbox.

## Sources

- The Hacker News, "Adminer Fixes Critical Pre-Auth RCE Flaw, But Official Docker Image Still Ships Vulnerable Version", 25 December 2026 - https://thehackernews.com/2026/12/adminer-fixes-critical-pre-auth-rce.html
- Adminer security advisory GHSA-ppcf-545x-q33p, "Anyone who can open the login page can run code on the server (PDO PostgreSQL, NUL byte in db)", 25 December 2026, via the analysis at https://dev.to/dohyeontech/open-the-login-page-run-code-on-the-server-adminers-pre-auth-rce-is-a-nul-byte-in-db-14ag
- Frame, "Adminer 6.3.4 patches a critical login-page flaw", 26 December 2026 - https://frameprivacy.com/blog/adminer-preauth-rce-postgresql-6-3-4-2026
