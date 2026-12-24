---
title: "Rotate the Secret, Keep the Intruder: Storm-3429 and the Ivanti ITSM Breach"
date: 2026-12-25
tags: [case-breakdown, ivanti, entra-id, supply-chain]
excerpt: "Attackers reached a database of integration credentials that customers had stored in Ivanti's cloud service desk, then signed in to customer Microsoft tenants as trusted applications. The sharpest lesson is not the theft - it is that in several tenants the actor issued its own new secrets, so rotating the stolen one does not evict anyone."
cover: /assets/covers/ivanti-itsm-storm-3429-self-issued-secrets.jpg
---

Every incident response plan has a satisfying moment: you find the stolen credential, you rotate it, and the intruder's key stops working. The Ivanti [[ITSM]] breach is a case study in why that moment can be an illusion. In several customer tenants, the attacker used the stolen key to mint new keys of its own - and those survive rotation of the original.

## What happened

Ivanti's cloud-hosted IT Service Management platform is the service desk many organizations wire into everything else: email, identity, chat, databases, other vendors' tools. To make those integrations work, customers store credentials in the platform - [[client secret]]s, [[API token]]s, bind-account passwords, certificate private keys.

Ivanti first recorded suspicious activity in one cloud environment on 17 December 2026. By 20 December it was seeing suspicious logins across additional environments, initially from Hong Kong, mainland China, and Singapore. On 21 December it suspended all ITSM cloud environments and stopped its VPN, BIDS, and Anonymous User services as a precaution. There was no estimated restoration time, and Ivanti said the nature of the attack ruled out failing over to its disaster recovery infrastructure.

The core of the incident is a database. Ivanti confirmed that attackers accessed a database storing credentials customers had shared with the hosted service. On 22 December it sharpened the message: credentials shared by all commercial ITSM cloud customers should be considered compromised and rotated, and hundreds of customers had reported attempted exploitation using them. Ivanti said it had not observed compromise of ticket data inside ITSM except for one customer, whom it contacted directly. It also said it does not currently believe a [[zero-day]] vulnerability was used; the attack abused legitimate product functionality, driven by automated AI tooling including a framework called ARTEX.

## The tenant side: Storm-3429

Microsoft tracked the follow-on activity inside customer tenants as Storm-3429, a name for an emerging cluster rather than an attributed actor. The earliest successful sign-in Microsoft observed was at 08:13 UTC on 18 December 2026, against an application named "Ivanti Entra ID Connector" in one customer's [[Entra ID]] tenant.

That detail matters. An integration like this is a [[service principal]]: the application signs in as itself, with its own client secret, inside the permissions the customer granted it. There is no user, no password prompt, and no [[MFA]] challenge to fail. Whoever holds the secret simply is the trusted application, as far as the tenant is concerned. Microsoft assesses that the actor used an [[agentic offensive framework]] to automate the work at scale, combining the stolen application credentials with AI-enabled tooling so reconnaissance and access needed no interactive sign-ins at all.

Once inside, the actor used [[Microsoft Graph]] to map users, roles, and applications, plus managed devices where permissions allowed. It searched mailboxes for passwords and secrets and retrieved selected messages. Where the compromised application also had Azure rights, it went further: retrieving storage account keys and Azure Kubernetes Service cluster admin credentials, and attempting to list Key Vault contents - a step that returns names and attributes, not secret values, but still tells an attacker exactly where the valuable things live.

Then comes the move that defines this case. Between 18 and 21 December, in multiple tenants, the actor added its own client secrets and certificates to other applications and service principals, and later signed in with several of them. Microsoft matched later sign-ins to the added credentials; the added secrets were set to expire in December 2028, the certificates in January 2027. That is [[persistence]] with a two-year fuse, planted in applications that have nothing to do with Ivanti.

## Why rotation alone fails here

[[Credential rotation]] answers the question "can the attacker still use the key they stole?" It does not answer "what keys exist now that did not exist last week?" If the actor added a secret to an unrelated application, rotating every Ivanti credential leaves that secret fully valid. The same logic applies downstream: a retrieved storage account key stays valid until it is regenerated, and AKS admin credentials stay valid until they are rotated, regardless of what happens to the Entra application that fetched them.

There is a second asymmetry. These are single-tenant application registrations living in each customer's own tenant, so Ivanti cannot disable them or rotate their secrets on the customer's behalf. The vendor can take its cloud offline; only the customer can clean its own tenant. And because the sign-ins are application sign-ins, the usual tripwires - user sign-in logs, MFA alerts - never fire. Defenders who only watch people will see nothing.

## What to do if you stored secrets in Ivanti ITSM cloud

1. **Rotate everything you shared, in Ivanti's order.** Start with email and collaboration, then identity and access management, then the rest. The list runs to roughly 30 credential types: Exchange and Graph secrets, Gmail service-account keys, mailbox passwords, Entra ID and [[OAuth]] client secrets, ADFS/SAML certificate private keys, LDAP and Active Directory bind passwords, plus tokens for GitHub, Jira, SAP, Salesforce, databases, webhooks, and more. Do not wait for the service to come back; enter new values when it returns.
2. **Hunt for self-issued credentials across the whole tenant.** Review Entra audit logs from 17 December onward for new client secrets, certificates, permission grants, and ownership changes on any application, not just Ivanti-linked ones. Delete anything your team did not create. Pay special attention to secrets expiring around December 2028 and certificates expiring around January 2027.
3. **Review service principal sign-ins, not user sign-ins.** Look for Ivanti integration apps authenticating from new countries or cloud-hosting ranges, and treat a failed attempt followed by a success as a priority lead. Ivanti advised treating inbound traffic that appears to come from ITSM, especially service principal traffic, as malicious and blocking it while the service is suspended.
4. **Check what Graph and Azure were asked to do.** Look for unusual calls to users, directory roles, and mail folders, mailbox access on service desk and IT support accounts, and any storage key or AKS credential retrieval. Regenerate keys and rotate cluster credentials if those calls succeeded.
5. **Shrink the blast radius for next time.** Apply [[least privilege]] to integration permissions - a service desk rarely needs tenant-wide mail read - and consider [[Conditional Access]] for [[workload identity]] so service principals can only sign in from approved source addresses. Prefer short-lived credentials and alert on credential addition to applications; that single event is where this attack converted access into residency.

## The verdict

Nothing about this case required a spectacular exploit. A vendor held a concentrated store of other companies' keys, an automated framework spent them quickly, and application identities - the quietest identities in any tenant - carried the attacker past controls designed for humans. The durable lesson is about eviction: after any integration-credential theft, the unit of cleanup is not the stolen secret. It is every credential, key, and grant created while the attacker held it. Rotate the secret, by all means. Then go looking for the ones the intruder issued to itself.

## Sources

- Microsoft Threat Intelligence and Microsoft Defender Experts, "Storm-3429 uses AOFs and targets Ivanti integration credentials for Microsoft Graph reconnaissance and mailbox access", 22 December 2026, summarized by The Hacker News - https://thehackernews.com/2026/12/microsoft-links-ivanti-credential-abuse.html
- Beazley Security, "Emerging Threat: Ivanti Cloud IT Service Management Breach Exposes Customer Integration Credentials", 22 December 2026 - https://labs.beazley.security/advisories/BSL-A1275
- The Register, "Ivanti down and out: Pulls IT service management cloud offline after AI-powered attack", 22 December 2026 - https://www.theregister.com/security/2026/12/22/ivanti-down-and-out-pulls-it-service-management-cloud-offline-after-ai-powered-attack/5318108
- Cloud Security Alliance Labs, "Rotated but Still Resident: Storm-3429's Self-Issued Entra App Secrets", December 2026 - https://labs.cloudsecurityalliance.org/research/csa-research-note-storm3429-ivanti-itsm-entra-app-secret-per/
