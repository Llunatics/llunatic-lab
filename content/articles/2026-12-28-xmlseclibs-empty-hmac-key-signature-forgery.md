---
title: "Signed With Nothing: How an Empty HMAC Key Forged XML Signatures"
date: 2026-12-28
tags: [concept, xml-signature, saml, php]
excerpt: "On 26 December 2026, xmlseclibs patched CVE-2026-160417: its signature check accepted an empty HMAC key, so anyone could sign forged XML - including login assertions - with a secret that is literally nothing. The bug is small; the lesson about what verification actually proves is not."
cover: /assets/covers/xmlseclibs-empty-hmac-key-signature-forgery.jpg
---

A signature check is supposed to answer one question: did someone who holds the secret approve this exact document? On 26 December 2026, the PHP library xmlseclibs shipped versions 3.2.1 and 5.0.3 to fix a case where the answer was yes even though nobody held any secret at all. The flaw, tracked as [[CVE]]-2026-160417 and rated [[CVSS]] v4.0 9.1 by its numbering authority VulnCheck, let forged XML pass verification when the [[HMAC]] key used to check it was empty - or, on older 3.x releases, never loaded in the first place.

That sounds like a narrow edge case. It is not. xmlseclibs sits underneath widely used [[SAML]] libraries such as onelogin/php-saml and simplesamlphp/saml2, the plumbing behind a large share of [[single sign-on]] logins. When the document being checked is a login assertion that says "this person is an administrator", a signature that verifies with nothing is an authentication bypass wearing a cryptographic costume.

## What verification actually proves

Start with the concept, because the bug only makes sense once the concept is clear. An [[XML signature]] does not encrypt anything. It attaches a value computed from the document plus a key. The verifier recomputes that value and compares. If the two match, the verifier concludes the document was not altered and was produced by whoever holds the matching key.

There are two families. With asymmetric signatures (RSA, ECDSA), the signer uses a private key and anyone can verify with the public key; forging requires stealing the private half. With HMAC, both sides share one secret: the same key signs and verifies. That symmetry is the whole security argument - if only you and the identity provider know the secret, a matching HMAC proves the document came from one of you.

Notice the load-bearing assumption: the secret exists and is secret. An empty string satisfies neither. HMAC computed with an empty key is a value anyone on Earth can reproduce, because the "secret" is public knowledge - it is nothing. A verifier that accepts it has not verified identity; it has verified arithmetic.

## How nothing became a valid key

The advisory (GHSA-mwcm-wf7h-hmgq, reported by Rahil Sahu) describes the mechanism precisely. In `XMLSecurityKey::verifySignature()`, a helper decided whether the loaded key was acceptable HMAC material. It existed to reject certificates or public keys mistakenly used as HMAC secrets, and it returned "acceptable" for `null` and for the empty string, because neither contains certificate structure to detect. PHP then quietly converted `null` to `''` when computing `hash_hmac()`, and the expected signature became the HMAC of the document under the empty key - exactly the value an attacker would compute at home.

The second half is [[algorithm confusion]]: who chooses the algorithm? On 3.x, the common pattern `XMLSecurityDSig::locateKey()` reads the signature algorithm from the incoming document itself and builds a key object for it, without loading any key material. So an attacker submits XML declaring HMAC-SHA1, the application obediently constructs an unset HMAC key, and verification compares the attacker's empty-key signature against its own empty-key computation. Match. The document chose the lock, and the lock had no keyhole.

Exposure depends on the branch. Before 3.2.1, unset and empty keys were accepted by default. On 4.0.0 to 4.0.2, unset keys are rejected but empty ones still pass. On 5.0.0 to 5.0.2, empty keys pass only if HMAC-SHA1 was enabled through legacy mode or the allowed-algorithms list, or if `verifySignature()` is called directly. Applications that always load a non-empty secret, certificate, or public key are not affected - which is the single most important sentence in the advisory, and the one most teams cannot answer about their own code without looking.

## Why "not affected" is hard to claim

Here is the uncomfortable part. Most applications never call xmlseclibs directly; it arrives as a transitive dependency of a SAML library, and the verification path is assembled from configuration: a certificate path here, a secret from an environment variable there. If that environment variable is missing in one deployment, a config value defaults to an empty string, or a fallback path builds the key from the document, the application can slide into the vulnerable pattern without a single line of obviously wrong code.

That is the generalizable lesson, and it reaches far beyond PHP. Any verification routine has three inputs: the document, the algorithm, and the key. Security requires the verifier - not the document - to pin the algorithm, and requires the key to be present and non-trivial before any comparison happens. A check that proceeds when its inputs are missing is not [[fail closed]]; it is fail open with extra steps. The fix in 3.2.1 is one line of exactly this reasoning: accept only a scalar key whose string form is not empty. Version 5.0.3 goes further and throws an explicit exception, because in security code, a loud crash beats a quiet yes.

There is also no key to rotate after the fact. The empty key was never a secret, so there is nothing to revoke - but any assertion that path accepted in the past is suspect, and a forged signature leaves a successful verification in the logs, not an error. As of 27 December 2026, no in-the-wild exploitation had been reported and the CVE was not in CISA's Known Exploited Vulnerabilities catalog. The forgery is, however, reproducible by anyone who can submit a document, so that status should be treated as a head start, not a verdict.

## What to do about it

1. **Inventory the dependency, including transitive copies.**

```bash
composer show robrichards/xmlseclibs
composer why robrichards/xmlseclibs
grep -n -A 3 '"name": "robrichards/xmlseclibs"' composer.lock
```

2. **Upgrade to the fixed line.** Move 1.x, 2.x, and 3.x installs to 3.2.1 or later, and 4.x or 5.x installs to 5.0.3 or later - there is no 4.x patch, so 4.x users cross a major version and should test their signature paths. Then redeploy and recreate containers; a lock-file change does not alter a running process.

3. **Audit the verification path, not just the version.** Search for `locateKey` and HMAC-SHA1 references, and read the surrounding code: is a real key or certificate always loaded before `verify()` runs, on every path, including error and fallback paths? If you cannot upgrade immediately, loading a non-empty key everywhere is the workaround - but it must cover SAML, SOAP, and custom XML alike, because one forgotten path keeps the door open.

4. **Pin the algorithm on the verifier side.** Decide in your own configuration which signature algorithms you accept, and reject documents that declare anything else. The moment the document picks the algorithm, you are one library quirk away from verifying with whatever key the attacker had in mind.

5. **Check the logs for the wrong algorithm.** If your deployment expects RSA or ECDSA assertions, search for HMAC-SHA1 showing up in signature metadata. A hit is a lead, not proof - some deployments use HMAC legitimately - but correlate it with accounts and actions you cannot explain.

## The verdict

CVE-2026-160417 is a one-line bug with a textbook moral: a signature check proves possession of a secret only if the code refuses to run without one. "Empty" must be treated as "absent", absent must mean reject, and the algorithm must come from the verifier's policy, never from the document asking to be trusted. Patch xmlseclibs to 3.2.1 or 5.0.3, then go read your own verification paths and ask the question this bug forces: if the key silently failed to load tonight, would my login fail - or would it start accepting signatures from anyone?

## Sources

- Ostorlab, "xmlseclibs Signature Forgery via Empty HMAC Key (CVE-2026-160417)", 27 December 2026 - https://blog.ostorlab.co/xmlseclibs-signature-forgery-empty-hmac-cve-2026-160417.html
- Valitron, "Flash: Forged XML signatures via empty HMAC key in xmlseclibs (CVE-2026-160417)", 27 December 2026 - https://www.valitron.se/lang/en/news/2026-12-27-xmlseclibs-cve-2026-160417/
- ForeThreat, "xmlseclibs fixes a signature forgery flaw that accepts an empty HMAC key", 26 December 2026 - https://forethreat.com/news/xmlseclibs-cve-2026-160417-signature-forgery-dec-2026/
