---
title: "Agrus Scanner: The Network Sweep That Finds the AI Services Nobody Approved"
date: 2026-12-14
tags: [tools, shadow-ai, network-scanning, mcp]
excerpt: "Someone on your network is probably running an Ollama instance, an MCP server, or an LLM gateway with no authentication — and nobody filed a ticket for it. Agrus Scanner, whose detection catalog grew to 136 probes on 13 December 2026, sweeps a subnet and names every AI service it finds."
cover: /assets/covers/agrus-scanner-shadow-ai-discovery.jpg
---

Ask a security team what AI is running inside the company and you will get a list: the approved chatbot, the sanctioned coding assistant, maybe an internal gateway. Then walk the office subnet and you will find the rest — an [[Ollama]] instance on a developer's workstation, a [[vector database]] full of support tickets, an [[MCP]] server bridging an agent to a file share, an [[LLM]] gateway holding production API keys. None of it was approved. None of it is monitored. That gap has a name now: [[shadow AI]].

The numbers say this is not a fringe habit. In PagerDuty's June 2026 survey of 1,250 office professionals at organizations with at least $500 million in revenue, 66% said they had used AI tools or services at work even though they believed company policy did not allow it. Most of that use lives in a browser, where a network scanner cannot see it. But a growing share has moved onto the LAN itself, because self-hosting got easy: one container command and a model server is listening on the office network, often with no authentication at all.

That is the slice **Agrus Scanner** was built to find. It is a Windows network scanner by NYBaywatch, released under the MIT license, whose detection catalog reached 136 probe definitions with the signature update of 13 December 2026 — the newest addition being Bifrost, a self-hosted LLM gateway that ships with no built-in authentication by default and was being identified by its web UI title on port 8080. That single entry captures the whole problem: a gateway designed to hold provider keys, reachable by anyone who can route to it, protected by nothing.

## From open ports to named services

A conventional [[port scanning]] tool tells you that something listens on port 11434. Agrus goes one step further and asks the service what it is. A scan starts with a [[ping sweep]] — ICMP discovery at up to 256 concurrent hosts — then TCP connect scans using preset profiles: Quick (6 ports), Common (22), Extended (58), AI Scan (49 AI-specific ports with service probing), or Deep AI Scan (all 65,535 ports, slow but complete). For each open service, the prober sends AI-specific API requests and pulls back model names, versions, GPU details, and container information, so a result reads like `[LLM] Ollama :11434 (llama3, mistral)` instead of a bare port number.

The catalog covers more than 100 services across a dozen categories: LLM runtimes (Ollama, vLLM, llama.cpp, LM Studio, LiteLLM, Bifrost), image and voice generation (ComfyUI, Stable Diffusion, whisper.cpp), ML platforms (MLflow, Ray Serve, Triton), AI front ends (Open WebUI, LibreChat, Dify, n8n), agent platforms (Langflow, OpenHands, AutoGen Studio), [[RAG]] stacks (RAGFlow, Onyx, Khoj), vector databases (Qdrant, ChromaDB, Weaviate, Milvus), GPU exporters, and AI containers enumerated through an exposed [[Docker API]] with more than 70 image-pattern matches. The MCP detection is the most modern piece: it recognizes MCP servers over Streamable HTTP and legacy HTTP+SSE, and reports the server's name, version, and its tools, resources, and prompts — the exact inventory you need before deciding whether an agent should be allowed anywhere near it.

Two safety choices matter here. The probes are bounded and read-only: POST requests are limited to MCP `initialize`, `server/discover`, and `ping`, sessions opened during detection are closed immediately, and no MCP tool is ever invoked. And the scanner is honest about being observable — ICMP sweeps and connect scans are exactly the traffic a defender's monitoring should notice, which makes Agrus a tool for networks you own or are explicitly authorized to assess, not a stealth instrument.

## Signatures that cannot become code

The design decision worth stealing is how detection updates work. Since version 1.0, what Agrus can detect is separate from the app itself, the way an antivirus separates its engine from its definitions. Every probe lives in one catalog; a baseline copy ships inside each release so the app works fully offline, and new signatures arrive through a signed feed, typically weekly. Packages are ECDSA P-256 signed in CI, verified against a public key embedded in the app, and rejected if they fail verification, are older than the active set, or fail structural checks.

The constraint that makes this trustworthy: a signature package can only add or refine detection. It cannot add code, cannot expand which ports are scanned beyond the AI preset, and cannot make the scanner send anything beyond its fixed set of read-only discovery requests. A compromised feed therefore degrades to "the scanner labels things wrong," not "the scanner runs attacker code on a security admin's machine." For a tool whose whole job is touching untrusted services, that is the right failure mode. The installer itself is Authenticode-signed, and the two optional outbound requests — an app update check and the signature feed check — can both be switched off; scan traffic goes only to the IP range you enter.

Agrus also exposes itself as an MCP server, so an agent such as Claude Code can call `scan_network`, `probe_host`, `export_results`, and `list_presets` directly. The desktop mode binds to `localhost:8999` only and validates Host headers against [[DNS rebinding]]; the headless cross-platform build refuses a non-loopback listener unless a bearer token is configured. That detail is the tool practicing what it preaches — the irony of a shadow-AI finder becoming an unauthenticated network service itself would be hard to live down.

## Running a sweep that means something

The GUI flow is deliberately plain: enter a [[CIDR]] range, pick the AI Scan preset, start, export to CSV or TXT. The useful work happens after the export:

1. **Classify every finding by owner.** A service with no owner is the finding. Everything else is a conversation.
2. **Check the bind address and auth first.** A model server on [[loopback]] is a personal tool; the same server on `0.0.0.0` with no authentication is an internal API anyone on the segment can call — and, for gateways like Bifrost or LiteLLM, potentially spend your provider budget or read your keys' traffic.
3. **Close the dangerous doors.** An exposed Docker API is effectively root on that host. An MCP server with file or shell tools is remote code execution with extra steps. These two outrank everything else on the list.
4. **Segment what survives.** Approved AI services belong behind authentication and [[network segmentation]], reachable by the teams that need them — not by every printer and guest laptop on the flat LAN.
5. **Re-scan on a schedule.** Shadow AI is not a one-time cleanup; it regrows at the speed of `docker run`. A weekly sweep with a diff against last week's export turns discovery into inventory.

## Honest limits

Agrus sees only what the network can reach. It will not find the personal chatbot account in a browser tab, the AI feature quietly enabled inside a SaaS tool, or a model server bound to loopback and tunneled out — which, to be fair, is most of shadow AI by volume. The GUI is Windows 10/11 only (the headless MCP build is cross-platform), authentication-protected services may reveal little beyond an open port, and the Deep AI preset across a large subnet is slow and noisy enough that you should warn whoever watches the IDS. It is also a small, young project; treat its catalog as a strong starting inventory, not ground truth.

None of that undercuts the point. You cannot govern AI services you cannot name, and right now most organizations cannot name theirs. A scanner that turns "something is listening on 8080" into "an unauthenticated LLM gateway, owned by nobody, holding keys" is the difference between a policy document and an inventory. Run the sweep on your own network before someone less friendly runs theirs.

## Sources

- NYBaywatch — AgrusScanner repository and README (signature update 13 December 2026) — https://github.com/NYBaywatch/AgrusScanner
- PagerDuty / Wakefield Research — Shadow AI survey, June 2026 — https://cdn.pagerduty.com/wp-content/uploads/2026/06/FINAL-PagerDuty-Shadow-AI-Report-June-11-2026-1.pdf
- TrustedTech / Censuswide — Shadow AI in the Workplace, March 2026 — https://storage.pardot.com/1073191/177852515937c8gWj3/Shadow_AI_in_the_Workplace.pdf
