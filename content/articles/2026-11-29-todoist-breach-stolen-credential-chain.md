---
title: "Todoist Breach: How One Stolen Credential Chained Its Way Into Production"
date: 2026-11-29
tags: [case-breakdown, todoist, credential-theft, incident-response]
excerpt: "Between November 22 and 23, a single stolen developer credential let an attacker rewrite CI workflows, seize an employee sign-in system, and walk into Todoist's production databases — exposing email addresses and decade-old password hashes for about 6% of users. The breach is a textbook case of credential chaining, and of technical debt that outlived its welcome."
cover: /assets/covers/todoist-breach-stolen-credential-chain.jpg
---

Your to-do list knows a lot about you. It knows your projects, your deadlines, your half-formed ideas — and, for a surprising number of people, your passwords. On November 23, 2026, an attacker got inside Todoist's production systems and spent the afternoon rummaging through exactly that kind of data. The way in was not a zero-day, not a firewall failure, and not a phishing email aimed at a user. It was one stolen developer credential — and a chain of trust that let that single credential unlock everything else.

This is the anatomy of that chain, told from Todoist's own incident report, and what it means for anyone who builds software or stores secrets in a notes app.

## The chain, hour by hour

Todoist published a detailed timeline of the attack, and it reads like a guided tour of modern [[lateral movement]] — each step small, each step opening the next door.

**November 22, 14:04 UTC.** The attacker first used a stolen credential tied to Todoist's [[version control]] system. Instead of reading code and leaving, they modified automated workflows in three repositories. Those workflows run with privileges the attacker didn't have — so tampering with them was a way to harvest *more* credentials. The attacker could also read Todoist's source code during this window. Todoist says its investigation found no changes to application code.

**November 23, 06:06 UTC.** One of the harvested credentials unlocked an infrastructure automation workflow, which handed the attacker an administrative credential for the system employees use to sign in — the company's internal [[identity provider]].

**06:33–06:54 UTC.** The attacker changed an employee's authentication settings and signed in to Todoist's cloud infrastructure *as that employee*. At this point the intruder was no longer an outsider poking at a repo. They were, to the cloud platform, a legitimate employee.

**08:20–08:22 UTC.** The attacker created additional accounts inside the infrastructure — a [[persistence]] move, so that losing any single credential wouldn't lock them out.

**09:08 UTC onward.** The attacker accessed production databases and ran commands inside production infrastructure.

**12:45–12:51 UTC.** The attacker exported and downloaded a file of account records.

**13:05–17:12 UTC.** The attacker made targeted queries for account tokens, accessed connected Outlook mailboxes, and searched customer content for credentials.

**17:01 UTC.** Todoist's security monitoring flagged an unexpected administrator account, and the incident response began. Within 41 minutes, the team had disabled an attacker-created access key in the main production account, removed the attacker-created accounts, and restricted remote command execution.

The whole intrusion, from first credential use to eviction, lasted about 27 hours. The attacker spent roughly four of those hours inside production databases.

## What was actually taken

Todoist splits the affected accounts into four groups, with minimal overlap:

- **About 6% of users:** email addresses, [[password hash]]es, and account creation dates. These were users whose passwords were stored with an older method — salted [[SHA-1]] — because they hadn't changed their password since Todoist stopped using that method *over a decade ago*. Todoist is blunt about this: "We should have retired support for it sooner and have now done so." A salted SHA-1 hash is not a plaintext password, but SHA-1 is fast enough that weak passwords can be cracked by guessing at scale — which is why the age of the hashing method matters more than the presence of a salt.
- **About 0.003% of users:** Todoist [[API token]]s and Slack integration tokens. For a smaller subset, the attacker used the exposed API token to pull project, task, and comment data through Todoist's `/sync` API endpoint.
- **About 0.001% of users:** content that looked like credentials. The attacker searched task and comment text, attachment filenames, and project names for terms like `seed`, `seed phrase`, `mnemonic`, `private key`, `metamask`, and `recovery phrase`, plus recognizable formats for API keys, cloud credentials, and Slack webhooks. A later automated scanner widened the net to credential patterns for GitHub, AWS, Google, Azure, Cloudflare, OpenAI, Anthropic, Stripe, Slack, Discord, Telegram, and more. Manual searches returned the first 300–320 characters of matching entries; the automated scanner requested up to 700. Short entries could therefore have been captured in full.
- **About 0.001% of users:** connected Outlook mailboxes. Using credentials stolen from the Todoist for Outlook add-in, the attacker requested email subjects, sender information, the first 255 characters of messages, and attachment names — previews of the 10 most recent messages per mailbox, plus keyword searches for terms like `password`, `api key`, `AWS`, `VPN`, and crypto exchange names.

The company disabled affected passwords, revoked API tokens, disconnected connected [[OAuth]] applications, and ended active sessions. It also disabled the Outlook add-in on November 24.

One fact Todoist does *not* know: how the original credential was stolen. Its leading theory is that an employee's device may have been compromised — but it stresses this is unconfirmed.

## Why this breach is worth studying

Three lessons stand out, and none of them is specific to Todoist.

**1. CI/CD is an identity system, not just a build tool.** The attacker never broke into a server. They edited a workflow file, and the workflow's own privileges did the rest. Every [[CI/CD]] pipeline is a machine that runs code with powerful credentials — and any credential that can modify a pipeline is effectively a credential for everything the pipeline can touch. If your workflows can reach production credentials, your version control system *is* your production perimeter. Treat repository write access accordingly: require review on workflow changes, pin actions to hashes, and give workflows the narrowest permissions that still work.

**2. Legacy password hashes are a debt that compounds.** The 6% group was not hit because their passwords were weak in 2026. They were hit because a hashing method retired more than ten years ago was still quietly honored for accounts that had never changed their password. [[Hashing]] algorithms don't expire loudly — they sit in a database, working fine, until the day someone downloads the file. If your system still verifies any legacy hash format, force a migration: on next login, re-hash with a modern algorithm, and set a deadline after which un-migrated accounts must reset. Todoist learned this in public; everyone else can learn it for free.

**3. Your to-do app is a secrets vault, whether you planned it that way or not.** The most revealing part of the incident is the attacker's shopping list: seed phrases, private keys, API tokens, Wi-Fi passwords. They didn't search Todoist for tasks. They searched it for *credentials* — because they knew, correctly, that people paste secrets into task managers, notes apps, and comments. Every app that holds user-written text is a potential credential store, and attackers have learned to grep it. If a secret lives in a task, a comment, or a note, assume it can be searched, copied, and used — and put it in a real secrets manager instead.

## What to do

**If you use Todoist:** check whether you received an email from `no-reply@notify.todoist.com`. If you didn't, Todoist says there's nothing to do. If you did, follow that email's instructions — reset your password, change it anywhere else you reused it, reconnect Slack and Outlook integrations, and rotate any API token or secret you ever pasted into a task or comment. Deleting the content doesn't help: a copied secret stays valid until you revoke it. And watch for phishing emails pretending to be Todoist's notification — the company says it will never ask for your password or ask you to install software about this incident.

**If you build software:** audit what your CI workflows can reach. A workflow that can read a cloud credential is a credential in itself. Enforce short-lived tokens, restrict which changes can trigger sensitive workflows, and add automated review that flags changes to workflow files and anything that could exfiltrate data — which is exactly what Todoist has now added. Review your own legacy hash formats with the same urgency you'd give a live vulnerability, because to an attacker with a downloaded file, they are one.

**If you run an identity system:** an admin credential for your employee sign-in system is a skeleton key. Monitor for unexpected administrator accounts and changed authentication settings the way you'd monitor for a breach — because that *is* the breach. Todoist caught the intruder through exactly that signal, about four hours after the attacker reached production. Without it, the timeline could have been much longer.

## The takeaway

The Todoist breach had no exotic vulnerability and no sophisticated malware. It had a stolen credential, a pipeline that trusted too much, an identity system with too much power in one place, and a decade-old hash format that nobody had forced into retirement. Each link in that chain was individually reasonable. Together, they carried an attacker from a repository to a production database in under a day.

Security is rarely defeated by one catastrophic failure. It is defeated by chains — and chains are built out of the small, ordinary trusts we stop noticing. Audit yours before someone else walks them.
