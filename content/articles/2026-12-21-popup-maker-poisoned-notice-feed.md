---
title: "Do Not Open wp-admin: Popup Maker's Poisoned Notice Feed Installed Backdoors"
date: 2026-12-21
tags: [concept, wordpress, supply-chain, popup-maker]
excerpt: "Attackers poisoned the official notification feed of Popup Maker, a WordPress plugin with over 600,000 installs, so a dashboard notice ran JavaScript in an admin's browser and installed a backdoor plugin. The fix is version 1.25.0, and the catch is that you must install it without opening wp-admin."
cover: /assets/covers/popup-maker-poisoned-notice-feed.jpg
---

Here is a sentence no site owner wants to read: the safest way to patch your site is to not log in to it. That was the advice for Popup Maker last week. Attackers poisoned the plugin's official notification feed, the little channel that shows "community notices" inside the [[WordPress]] dashboard, and turned a routine admin visit into a [[backdoor]] installation. No clicking a suspicious link. No downloading anything. Opening any wp-admin page while logged in as an administrator was the trigger.

Popup Maker builds the pop-up windows sites use for newsletter signups and announcements, and it has more than 600,000 active installs. According to Wordfence, the [[supply chain attack]] affected Popup Maker Core versions 1.17.1 through 1.24.0. Roughly half of its users were still below version 1.25 when the story broke, which puts the exposed population in the neighborhood of 300,000 sites. Version 1.25.0, released back on 10 September 2026, is not affected, because it removed the remote-notice mechanism entirely.

## A notice is not content if it can run code

Older Popup Maker versions fetched notices from the vendor's server and rendered them in wp-admin. The plugin did filter that content through WordPress's `wp_kses()` sanitizer, but its custom allowlist permitted `<script>` tags. That single permission is the whole story. A notice that may contain a script is not an announcement anymore; it is remote code that a vendor server can deliver into the most privileged page of your site, running in the browser of whoever holds an admin [[session cookie]].

Someone placed a malicious notice, ID 491648, in the official feed and marked it global, so it appeared on every admin page. Its inline script loaded a second-stage loader from `wpopupmakerr[.]com`, a look-alike of the real `wppopupmaker.com`. Wordfence's analysis of a recovered loader shows what happened next, all using the admin's own authenticated session: fetch WordPress's plugin-upload security token, download an attacker-chosen ZIP, upload and activate it as a plugin, then send the attacker credentials and a passwordless login URL. With the right endpoint available, it could also write a PHP probe into `wp-content/uploads`.

The case surfaced through Arne De Meulenaere of Blue Fox Marketing in Belgium, who was investigating a client site on Popup Maker 1.20.5. He found six plugin uploads, each three to eight seconds after an administrator opened a wp-admin page. The uploaded plugin called itself "WP Uploads Manager". It created hidden administrator accounts for [[persistence]], gave the attacker passwordless login, a file manager, and PHP code execution, and could repair itself if removed. Tellingly, the Popup Maker files on affected sites matched the WordPress.org checksums. Nothing on the site was tampered with. The poison arrived through a trusted feed, exactly as designed.

## The timeline, and why the window matters

Wordfence logged the first reported malicious upload on 13 December 2026 at 23:02 UTC, and the feed was still serving notice 491648 when checked at 03:58 UTC on 14 December. Popup Maker's founder, Daniel Iser, wrote in the vendor's 16 December statement that the team took down the last known malicious notice at 18:27 UTC on 14 December and confirmed an empty feed a minute later. Core 1.24.0 caches notices for up to 12 hours, so a copy fetched just before the takedown could have lived until roughly 06:29 UTC on 15 December. The vendor has not yet established when the first malicious notice went live, or how the attacker got into the feed at all.

For your own sites, the question is narrow: did anyone with admin access load a wp-admin page while an affected version was active, from 13 December until you updated? Public visitors never triggered the script. An admin who refreshed the dashboard to update some other plugin did. And this is the second incident of its kind this month: on 6 December Wordfence described the same poisoned-notice delivery against Kubio and seven other ExtendThemes plugins, also ending in hidden admins. Wordfence says it has no evidence linking the two to the same attacker, but the technique is clearly in circulation, because it works on a design habit half the plugin ecosystem shares.

## What to do, in order

**1. Update from outside the dashboard.** On an affected version, opening wp-admin can run the loader, so the update goes in first, through your hosting panel, or with [[WP-CLI]]:

```bash
wp --skip-plugins --skip-themes plugin update popup-maker --version=1.25.0
```

Version 1.25.0 needs WordPress 6.7 and PHP 7.4. If a site cannot meet those yet, deactivate Popup Maker from outside wp-admin, for example by renaming its folder over SFTP, until it can. Note that `--skip-plugins` does not skip must-use plugins, so a backdoor installed as an mu-plugin would still run; check `wp-content/mu-plugins` by hand.

**2. Preserve, then clear, the cached notice.** The plugin stores fetched notices in a [[transient]] named `pum_plugin_notices`. Look before you delete, because its contents are an [[indicator of compromise]]: a match for `491648` or the look-alike domain means the poisoned notice reached this site. Then delete it:

```bash
wp --skip-plugins --skip-themes transient delete pum_plugin_notices
```

Flush Redis or Memcached too if the site uses a persistent object cache. No match does not clear the site; the transient may simply have expired.

**3. Hunt where the dashboard cannot see.** The rogue plugin hides itself and its accounts, so the Users and Plugins screens are not reliable. Query the database directly for every administrator, check for a `wp-content/plugins/wp-uploads-manager` folder and stray PHP files in `wp-content/uploads`, and ask your host for access logs from 13 December onward, looking for plugin uploads seconds after an admin page load. Updating to 1.25.0 does not remove any of this; it only closes the delivery path.

**4. If you find something, treat passwords as known.** The loader sent credentials to the attacker. Snapshot first, then remove rogue users and files, reset every admin and hosting password from a clean device, log out all sessions, and regenerate the authentication keys and salts in `wp-config.php`. If the site takes payments or you have no clean baseline, hand it to your host or an incident responder.

## The lesson underneath the feed

Every plugin that renders remote vendor content inside wp-admin is asking you to trust that vendor's server with your admin session. Notices, upsell banners, "what's new" panels: if any of them can carry a script, your [[attack surface]] includes infrastructure you do not control and cannot audit, and the compromise of one marketing feed becomes a compromise of every customer who logs in that week. The fix Popup Maker shipped in September was not a better filter. It was removing the feed. That is the standard to hold other plugins to: a notice should be text, rendered inert, or it should not be fetched at all. Until then, the dashboard you open to check on your site deserves the same suspicion as any other page that runs someone else's code.

## Sources

- Wordfence - PSA: Supply Chain Compromise in Popup Maker via Poisoned Notification Feeds, December 2026 - https://www.wordfence.com/blog/2026/12/popup-maker-supply-chain-compromise/
- BleepingComputer - Hackers poison Popup Maker plugin feed to backdoor WordPress websites, 14 December 2026 - https://www.bleepingcomputer.com/news/security/hackers-poison-popup-maker-plugin-feed-to-backdoor-wordpress-websites/
- WP in EU - Popup Maker Notice Feed Hijack: Update Outside wp-admin, December 2026 - https://wp.wpineu.com/popup-maker-notice-feed-hijack-update-outside-wp-admin/
