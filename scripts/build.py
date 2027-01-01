#!/usr/bin/env python3
"""llunatic-lab static site generator — stdlib only, bilingual EN/ID."""
import re, json, html, shutil
from collections import Counter
from pathlib import Path
from datetime import datetime
from email.utils import format_datetime

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content" / "articles"
GLOSSARY = ROOT / "content" / "glossary.json"
TEMPLATES = ROOT / "templates"
ASSETS = ROOT / "assets"
PUBLIC = ROOT / "public"
SITE_URL = "https://lab.llunaticsys.web.id"

HOME_LATEST_COUNT = 12
HOME_TICKER_COUNT = 10
HOME_TOPICS_VISIBLE = 24
HOME_CATEGORIES = [
    "threat-intel",
    "hands-on",
    "tools",
    "case-breakdown",
    "concept",
    "cve",
]
HOME_CAT_ITEMS = 5

MONTHS = {
    "en": ["", "January", "February", "March", "April", "May", "June",
           "July", "August", "September", "October", "November", "December"],
    "id": ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
           "Juli", "Agustus", "September", "Oktober", "November", "Desember"],
}
MONTHS_SHORT = {
    "en": ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun",
           "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    "id": ["", "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
           "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
}

S = {
"en": {
    "lang": "en", "other_lang": "id", "other_label": "ID",
    "nav_archive": "Archive", "nav_about": "About",
    "skip_to_content": "Skip to content",
    "back_to_top": "Back to top",
    "rss_url": "/rss.xml",
    "search_ph": "Search index…",
    "search_hint": "Type 2+ characters · Esc to close · Ctrl K",
    "search_empty": "No matching entries.",
    "foot_tag": "Independent security research & field notes",
    "hero_path": "llunatic-lab // index",
    "term_label": "Interactive lab terminal",
    "term_session": "tty0 // lab",
    "term_note": "static sample · click tabs",
    "hero_scroll": "Scroll to entries",
    "hero_cta_archive": "Full archive",
    "hero_h1": "Security <em>notes</em> for those who refuse to be the <em>next victim.</em>",
    "lede": ("Threat intel, hands-on tutorials, and case breakdowns. "
             "Technical terms carry inline definitions — <strong>hover</strong> "
             "or tap any dotted word."),
    "latest": "Latest entries", "all_archive": "Full archive →",
    "topics_head": "Topics", "topics_all": "All {n} topics",
    "cat_archive_head": "Archive by category", "cat_all": "view all →",
    "min_read": "min read", "min_short": "min", "article": "Entry",
    "prev": "← Previous", "next": "Next →",
    "contents": "Contents",
    "archive_kicker": "Archive", "archive_h1": "All <em>writings.</em>",
    "archive_title": "Archive", "archive_desc": "Every article on llunatic-lab.",
    "topic_kicker": "Topic",
    "about_kicker": "About", "about_h1": "A small lab for <em>cybersecurity.</em>",
    "about_title": "About", "about_desc": "About llunatic-lab.",
    "home_title": "Cybersecurity notes",
    "home_desc": "Threat intel, tutorials, and cybersecurity case breakdowns — llunatic-lab.",
    "rss_desc": "Threat intel, tutorials, and cybersecurity case breakdowns",
    "author_kicker": "Author",
    "author_bio": ("<strong>kou</strong> — field notes on threat intelligence, "
                  "attack surface analysis, and practical defense."),
    "about_p1": ("llunatic-lab is a public notebook for cybersecurity: threat intelligence, "
                 "attack surface mapping, vulnerability analysis, and practical defense."),
    "about_p2": ("Written so practitioners can scan quickly while newer readers never hit an "
                 "unexplained acronym. Every highlighted term includes an inline glossary definition."),
    "about_p3": ("Published in English and Indonesian. Technical corrections and errata "
                 "are always welcome."),
    "about_s1": "Entries", "about_s2": "Topics", "about_s3": "Languages",
},
"id": {
    "lang": "id", "other_lang": "en", "other_label": "EN",
    "nav_archive": "Arsip", "nav_about": "Tentang",
    "skip_to_content": "Langsung ke konten",
    "back_to_top": "Kembali ke atas",
    "rss_url": "/id/rss.xml",
    "search_ph": "Cari di indeks…",
    "search_hint": "Ketik 2+ huruf · Esc untuk tutup · Ctrl K",
    "search_empty": "Tidak ada entri yang cocok.",
    "foot_tag": "Riset keamanan independen & catatan teknis",
    "hero_path": "llunatic-lab // indeks",
    "term_label": "Terminal lab interaktif",
    "term_session": "tty0 // lab",
    "term_note": "contoh statis · klik tab",
    "hero_scroll": "Gulir ke tulisan",
    "hero_cta_archive": "Semua arsip",
    "hero_h1": "Catatan <em>keamanan</em> untuk yang tidak mau jadi korban <em>berikutnya.</em>",
    "lede": ("Threat intel, tutorial praktis, dan bedah kasus keamanan siber. "
             "Istilah teknis dilengkapi definisi — <strong>arahkan kursor</strong> "
             "atau ketuk kata bergaris titik."),
    "latest": "Tulisan terbaru", "all_archive": "Semua arsip →",
    "topics_head": "Topik", "topics_all": "Semua {n} topik",
    "cat_archive_head": "Arsip per kategori", "cat_all": "lihat semua →",
    "min_read": "mnt baca", "min_short": "mnt", "article": "Catatan",
    "prev": "← Sebelumnya", "next": "Berikutnya →",
    "contents": "Daftar isi",
    "archive_kicker": "Arsip", "archive_h1": "Semua <em>tulisan.</em>",
    "archive_title": "Arsip", "archive_desc": "Semua artikel di llunatic-lab.",
    "topic_kicker": "Topik",
    "about_kicker": "Tentang", "about_h1": "Lab kecil untuk <em>keamanan siber.</em>",
    "about_title": "Tentang", "about_desc": "Tentang llunatic-lab.",
    "home_title": "Catatan keamanan siber",
    "home_desc": "Threat intel, tutorial, dan bedah kasus keamanan siber — llunatic-lab.",
    "rss_desc": "Threat intel, tutorial, dan bedah kasus keamanan siber",
    "author_kicker": "Penulis",
    "author_bio": ("<strong>kou</strong> — catatan lapangan threat intelligence, "
                  "analisis attack surface, dan pertahanan praktis."),
    "about_p1": ("llunatic-lab adalah catatan publik untuk keamanan siber: threat intelligence, "
                 "pemetaan attack surface, analisis kerentanan, dan pertahanan praktis."),
    "about_p2": ("Ditulis ringkas untuk praktisi namun tetap jelas diikuti pemula. "
                 "Istilah teknis dibiarkan dalam bahasa Inggris dengan definisi instan saat disentuh."),
    "about_p3": ("Diterbitkan dalam bahasa Inggris dan Indonesia. Koreksi teknis "
                 "dan masukan selalu terbuka."),
    "about_s1": "Tulisan", "about_s2": "Topik", "about_s3": "Bahasa",
},
}

# ---------------- frontmatter ----------------
def parse_md(path):
    text = path.read_text(encoding="utf-8")
    fm, body = {}, text
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", text, re.S)
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                fm[k.strip()] = v.strip().strip('"').strip("'")
        body = m.group(2)
    stem = path.stem
    lang = "id" if stem.endswith(".id") else "en"
    if lang == "id":
        stem = stem[:-3]
    tags = [t.strip() for t in fm.get("tags", "").strip("[]").split(",") if t.strip()]
    # deep-5 (2026-10-20): tags flow into unescaped href attributes and
    # anchor text (tag_url / chips). Same allowlist as slugs.
    tags = [re.sub(r"[^a-z0-9-]", "-", t.lower()).strip("-") for t in tags]
    tags = [t for t in tags if t]
    slug = fm.get("slug") or re.sub(r"^\d{4}-\d{2}-\d{2}-", "", stem)
    # deep-5 (2026-10-20): slug flows into filesystem paths
    # (pre/"artikel"/slug) and unescaped href attributes. Restrict to
    # [a-z0-9-] so a hostile frontmatter slug can neither traverse
    # directories nor break out of HTML attributes.
    slug = re.sub(r"[^a-z0-9-]", "-", slug.lower()).strip("-") or "untitled"
    return {"slug": slug, "lang": lang, "date": fm.get("date", "2026-01-01"),
            "title": fm.get("title", slug), "tags": tags,
            "excerpt": fm.get("excerpt", ""), "cover": fm.get("cover", ""),
            "body": body}

def tgl(lang, d):
    dt = datetime.strptime(d, "%Y-%m-%d")
    return f"{dt.day} {MONTHS[lang][dt.month]} {dt.year}"

def tgl_short(lang, d):
    dt = datetime.strptime(d, "%Y-%m-%d")
    return f"{dt.day:02d} {MONTHS_SHORT[lang][dt.month]} {dt.year}"

def tgl_compact(lang, d):
    dt = datetime.strptime(d, "%Y-%m-%d")
    return f"{dt.day:02d} {MONTHS_SHORT[lang][dt.month]}"

# ---------------- urls ----------------
def pfx(lang):
    return "id/" if lang == "id" else ""

def art_url(slug, lang):
    return f"/{pfx(lang)}artikel/{slug}/"

def tag_url(t, lang):
    return f"/{pfx(lang)}tag/{t}/"

# ---------------- inline markdown ----------------
def inline_md(s, glossary, lang):
    s = html.escape(s)
    def gterm(m):
        term = m.group(1)
        key = next((k for k in glossary if k.lower() == term.lower()), None)
        if not key:
            return term
        d = glossary[key]
        definition = d.get(lang, d.get("en", "")) if isinstance(d, dict) else d
        return (f'<span class="gterm" data-term="{html.escape(key)}" '
                f'data-def="{html.escape(definition)}">{html.escape(term)}</span>')
    s = re.sub(r"\[\[([^\]]+)\]\]", gterm, s)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", s)
    # URL: tolak scheme berbahaya (javascript:, data:, vbscript:, …) — http/https,
    # path relatif, dan anchor tetap boleh. URL jahat -> jadi teks polos.
    def _safe_url(u):
        u = u.strip()
        m = re.match(r"(?i)^([a-z][a-z0-9+.-]*):", u)
        if m and m.group(1).lower() not in ("http", "https"):
            return ""
        return u
    def _img(m):
        src = _safe_url(m.group(2))
        return (f'<img src="{src}" alt="{m.group(1)}" loading="lazy">' if src
                else m.group(1))
    def _link(m):
        href = _safe_url(m.group(2))
        return f'<a href="{href}">{m.group(1)}</a>' if href else m.group(1)
    s = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", _img, s)
    s = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", _link, s)
    return s

def slugify(t):
    t = re.sub(r"<[^>]+>", "", t).lower()
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    return t or "bagian"

# ---------------- block markdown ----------------
def md_to_html(body, glossary, lang):
    codes = []
    def stash(m):
        codes.append((m.group(1) or "code", m.group(2)))
        return f"\x00CODE{len(codes)-1}\x00"
    body = re.sub(r"```(\w*)\n(.*?)```", stash, body, flags=re.S)

    out, toc = [], []
    lines = body.split("\n")
    i, h2n = 0, 0
    in_ul, in_ol = False, False
    seen_ids = {}

    def close_lists():
        nonlocal in_ul, in_ol
        if in_ul: out.append("</ul>"); in_ul = False
        if in_ol: out.append("</ol>"); in_ol = False

    while i < len(lines):
        line = lines[i]
        s = line.strip()
        mcode = re.match(r"\x00CODE(\d+)\x00", s)
        if mcode:
            close_lists()
            lg, code = codes[int(mcode.group(1))]
            out.append(f'<pre><code class="language-{html.escape(lg)}">'
                       f'{html.escape(code.rstrip())}</code></pre>')
            i += 1; continue
        if not s:
            close_lists(); i += 1; continue
        if re.match(r"^---+$", s):
            close_lists(); out.append("<hr>"); i += 1; continue
        mh = re.match(r"^(#{1,4})\s+(.*)", s)
        if mh:
            close_lists()
            lvl, txt = len(mh.group(1)), mh.group(2)
            hid = slugify(txt)
            # heading kembar -> id unik agar TOC & anchor tidak tabrakan
            seen_ids[hid] = seen_ids.get(hid, 0) + 1
            if seen_ids[hid] > 1:
                hid = f"{hid}-{seen_ids[hid]}"
            inner = inline_md(txt, glossary, lang)
            if lvl == 2:
                h2n += 1
                toc.append((2, hid, re.sub(r"<[^>]+>", "", txt)))
                out.append(f'<h2 id="{hid}"><span class="hnum">{h2n:02d}</span>{inner}</h2>')
            elif lvl == 3:
                toc.append((3, hid, re.sub(r"<[^>]+>", "", txt)))
                out.append(f'<h3 id="{hid}">{inner}</h3>')
            else:
                out.append(f"<h{lvl}>{inner}</h{lvl}>")
            i += 1; continue
        if s.startswith(">"):
            close_lists()
            qs = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                qs.append(lines[i].strip()[1:].strip()); i += 1
            out.append("<blockquote>" + "<br>".join(inline_md(q, glossary, lang) for q in qs) + "</blockquote>")
            continue
        mu = re.match(r"^[-*]\s+(.*)", s)
        if mu:
            if in_ol: out.append("</ol>"); in_ol = False
            if not in_ul: out.append("<ul>"); in_ul = True
            out.append(f"<li>{inline_md(mu.group(1), glossary, lang)}</li>")
            i += 1; continue
        mo = re.match(r"^\d+[.)]\s+(.*)", s)
        if mo:
            if in_ul: out.append("</ul>"); in_ul = False
            if not in_ol: out.append("<ol>"); in_ol = True
            out.append(f"<li>{inline_md(mo.group(1), glossary, lang)}</li>")
            i += 1; continue
        # GFM-style table: header row + separator row, then body rows
        if s.startswith("|") and i + 1 < len(lines) and re.match(
                r"^\|?[\s:|\-]+\|?$", lines[i + 1].strip()) and "-" in lines[i + 1]:
            close_lists()
            def cells(row):
                return [c.strip() for c in row.strip().strip("|").split("|")]
            header = cells(s)
            i += 2
            body_rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                body_rows.append(cells(lines[i].strip())); i += 1
            thead = "<tr>" + "".join(
                f"<th>{inline_md(c, glossary, lang)}</th>" for c in header) + "</tr>"
            tbody = "".join(
                "<tr>" + "".join(
                    f"<td>{inline_md(c, glossary, lang)}</td>" for c in r
                ) + "</tr>" for r in body_rows)
            out.append(f'<div class="tbl-wrap"><table><thead>{thead}</thead>'
                       f"<tbody>{tbody}</tbody></table></div>")
            continue
        close_lists()
        buf = [s]; i += 1
        while i < len(lines) and lines[i].strip() and not re.match(
                r"^(#{1,4}\s|```|[-*]\s|\d+[.)]\s|>|\||---+$|\x00CODE)", lines[i].strip()):
            buf.append(lines[i].strip()); i += 1
        out.append(f"<p>{inline_md(' '.join(buf), glossary, lang)}</p>")

    close_lists()
    return "\n".join(out), toc

# ---------------- templates ----------------
def page(title, desc, content, lang, lang_url=None, extra="", body_class=""):
    t = (TEMPLATES / "base.html").read_text(encoding="utf-8")
    st = dict(S[lang])
    st["nav_archive_url"] = f"/{pfx(lang)}arsip/"
    st["nav_about_url"] = f"/{pfx(lang)}tentang/"
    st["home_url"] = f"/{pfx(lang)}"
    hreflang = ""
    if lang_url:
        other = st["other_lang"]
        hreflang = (f'<link rel="alternate" hreflang="{lang}" href="{SITE_URL}{page._cur}">'
                    f'<link rel="alternate" hreflang="{other}" href="{SITE_URL}{lang_url}">')
    t = (t.replace("{{title}}", html.escape(title))
          .replace("{{description}}", html.escape(desc))
          .replace("{{content}}", content)
          .replace("{{extra_head}}", extra + hreflang)
          .replace("{{body_class}}", html.escape(body_class)))
    for k, v in st.items():
        t = t.replace("{{s:" + k + "}}", v)
    if lang_url:
        t = t.replace("{{s:lang_url}}", lang_url)
    else:
        t = re.sub(r'<a class="lang-toggle"[^>]*>.*?</a>', "", t)
        t = t.replace("{{s:lang_url}}", "#")
    return t

def tag_links(tags, lang):
    return ' <span class="sep" aria-hidden="true">/</span> '.join(
        f'<a class="tag" href="{tag_url(t, lang)}">#{t}</a>' for t in tags
    )

def index_row(a, n, lang):
    url = art_url(a["slug"], lang)
    cat = a["tags"][0] if a["tags"] else ""
    rest_tags = a["tags"][1:] if len(a["tags"]) > 1 else []
    cat_html = (
        f'<a class="row-cat" href="{tag_url(cat, lang)}">/{cat}</a>'
        if cat else ""
    )
    tags = tag_links(rest_tags, lang)
    tags_html = f'<div class="row-tags">{tags}</div>' if tags else ""
    thumb_html = (
        f'<a class="row-thumb" href="{url}" tabindex="-1" aria-hidden="true">'
        f'<img src="{a["cover"]}" alt="" loading="lazy"></a>'
        if a["cover"] else ""
    )
    return f"""<li class="index-row rv">
      <div class="row-num" aria-hidden="true">{n:02d}</div>
      <div class="row-meta">
        {cat_html}
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>{tgl_short(lang, a['date'])}</span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>{a['mins']} {S[lang]['min_short']}</span>
      </div>
      <div class="row-body">
        <h3><a href="{url}">{html.escape(a['title'])}</a></h3>
        <p class="excerpt">{html.escape(a['excerpt'])}</p>
        {tags_html}
      </div>
      {thumb_html}
    </li>"""

def topic_list_html(items, lang):
    lis = "".join(
        f'<li class="topic-item"><a href="{tag_url(t, lang)}">'
        f'<span class="topic-name">{t}</span>'
        f'<span class="topic-leader" aria-hidden="true"></span>'
        f'<span class="topic-cnt">{c:02d}</span></a></li>'
        for t, c in items
    )
    return f'<ul class="topic-list">{lis}</ul>'

def category_archive_html(arts, lang):
    st = S[lang]
    blocks = []
    for cat in HOME_CATEGORIES:
        cat_arts = [a for a in arts if cat in a["tags"]]
        if not cat_arts:
            continue
        rows = "".join(
            f'<li><a href="{art_url(a["slug"], lang)}">'
            f'<span class="cat-date">{tgl_compact(lang, a["date"])}</span>'
            f'<span class="cat-title-text">{html.escape(a["title"])}</span>'
            f'</a></li>'
            for a in cat_arts[:HOME_CAT_ITEMS]
        )
        blocks.append(f"""<section class="cat-group rv">
          <div class="cat-head">
            <h3><a href="{tag_url(cat, lang)}">/{cat}</a></h3>
            <div class="cat-head-right">
              <span class="cat-count">{len(cat_arts):02d}</span>
              <a class="cat-all" href="{tag_url(cat, lang)}">{st['cat_all']}</a>
            </div>
          </div>
          <ul class="cat-list">{rows}</ul>
        </section>""")
    return f'<div class="cat-grid">{"".join(blocks)}</div>'

def toc_html(toc, lang):
    if not toc: return ""
    items = "".join(
        f'<li class="toc-sub"><a href="#{hid}">{html.escape(txt)}</a></li>'
        if lvl > 2 else f'<li><a href="#{hid}">{html.escape(txt)}</a></li>'
        for lvl, hid, txt in toc)
    return (f'<aside class="toc"><h4>{S[lang]["contents"]}</h4><ol>{items}</ol></aside>')

def author_box(lang):
    st = S[lang]
    return (f'<div class="author-box rv"><div class="author-label">{st["author_kicker"]}</div>'
            f'<p>{st["author_bio"]}</p></div>')

# ---------------- build ----------------
def main():
    glossary = json.loads(GLOSSARY.read_text(encoding="utf-8"))
    parsed = [parse_md(p) for p in CONTENT.glob("*.md")]
    # pair by slug
    pairs = {}
    for a in parsed:
        pairs.setdefault(a["slug"], {})[a["lang"]] = a
    slugs = sorted(pairs, key=lambda s: pairs[s].get("en", pairs[s].get("id"))["date"],
                   reverse=True)

    for slug, versions in pairs.items():
        for lang, a in versions.items():
            a["html"], a["toc"] = md_to_html(a["body"], glossary, lang)
            words = len(re.findall(r"\w+", a["body"]))
            a["mins"] = max(1, round(words / 200))

    if PUBLIC.exists(): shutil.rmtree(PUBLIC)
    (PUBLIC / "assets").mkdir(parents=True)
    for sub in ("css", "js", "covers"):
        src = ASSETS / sub
        if src.exists():
            shutil.copytree(src, PUBLIC / "assets" / sub)

    for lang in ("en", "id"):
        st = S[lang]
        arts = [pairs[s][lang] for s in slugs if lang in pairs[s]]
        if not arts:
            continue
        all_tags = sorted({t for a in arts for t in a["tags"]})
        pre = PUBLIC / pfx(lang)
        pre.mkdir(parents=True, exist_ok=True)

        # ---- home ----
        latest_arts = arts[:HOME_LATEST_COUNT]
        rows = "\n".join(index_row(a, i + 1, lang) for i, a in enumerate(latest_arts))
        ticker_items = "".join(
            f'<a class="ticker-item" href="{art_url(a["slug"], lang)}">{html.escape(a["title"])}</a>'
            for a in arts[:HOME_TICKER_COUNT]
        )
        tag_counts = Counter(t for a in arts for t in a["tags"])
        ranked_tags = sorted(tag_counts.items(), key=lambda kv: (-kv[1], kv[0]))
        top_topics = topic_list_html(ranked_tags[:HOME_TOPICS_VISIBLE], lang)
        more_topics = topic_list_html(ranked_tags[HOME_TOPICS_VISIBLE:], lang)
        more_block = (
            f'<details class="topics-more rv"><summary>{st["topics_all"].format(n=len(ranked_tags))}</summary>'
            f'{more_topics}</details>'
            if len(ranked_tags) > HOME_TOPICS_VISIBLE else ""
        )
        cat_archive = category_archive_html(arts, lang)
        latest_date = tgl_short(lang, arts[0]["date"]) if arts else ""
        term_tabs = [
            {
                "id": "recon",
                "label": "recon",
                "prompt": "kou@lab:~$",
                "cmd": "subfinder -d target.lab | httpx -sc",
                "out": [
                    {"text": "https://api.target.lab   [200]  v2-gateway", "tone": "ok"},
                    {"text": "https://auth.target.lab  [302]  sso-portal", "tone": "normal"},
                    {"text": "https://dev.target.lab   [403]  nginx/1.26", "tone": "warn"},
                    {"text": "https://cdn.target.lab   [200]  edge-cache", "tone": "ok"},
                    {"text": "# 4 live hosts · 1 tls mismatch · 0.8s", "tone": "dim"},
                ],
            },
            {
                "id": "scan",
                "label": "scan",
                "prompt": "kou@lab:~$",
                "cmd": "nuclei -l hosts.txt -t cves/2026/",
                "out": [
                    {"text": "[high]   middleware-bypass   dev.target.lab", "tone": "warn"},
                    {"text": "[medium] metrics-exposed     api.target.lab", "tone": "ok"},
                    {"text": "[info]   tls-cert-expiry     auth.target.lab", "tone": "normal"},
                    {"text": "[info]   csp-header-missing  cdn.target.lab", "tone": "normal"},
                    {"text": "# 2 findings · 0 false positives · 412 tmpl", "tone": "dim"},
                ],
            },
            {
                "id": "logs",
                "label": "logs",
                "prompt": "kou@lab:~$",
                "cmd": "tail -n 4 /var/log/lab/audit.log",
                "out": [
                    {"text": "01:14:02  POST /oauth/token  401  198.51.100.42", "tone": "warn"},
                    {"text": "01:14:09  GET  /.git/HEAD    404  203.0.113.19", "tone": "normal"},
                    {"text": "01:14:15  GET  /api/health   200  10.24.0.8", "tone": "ok"},
                    {"text": "01:14:21  SSH  invalid-user  403  192.0.2.77", "tone": "warn"},
                    {"text": "# stream: read-only · filter: anomaly · 4 rows", "tone": "dim"},
                ],
            },
        ]
        term_json = json.dumps(term_tabs, ensure_ascii=False).replace("</", "<\\/")
        tab_buttons = "".join(
            f'<button type="button" class="term-tab{" is-active" if idx == 0 else ""}" '
            f'role="tab" id="term-tab-{tab["id"]}" aria-selected="{"true" if idx == 0 else "false"}" '
            f'aria-controls="term-panel" data-term-tab="{tab["id"]}">{tab["label"]}</button>'
            for idx, tab in enumerate(term_tabs)
        )
        default_term_out = "".join(
            f'<div class="term-out-row tone-{html.escape(line["tone"])}">{html.escape(line["text"])}</div>'
            for line in term_tabs[0]["out"]
        )
        home = f"""
        <section class="hero hero-landing">
          <div class="hero-stage">
            <div class="wrap">
              <div class="hero-grid">
                <div class="hero-main">
                  <div class="hero-path hero-in" style="--d:0ms"><span>{st['hero_path']}</span><span class="sep" aria-hidden="true">/</span><span>{latest_date}</span><span class="sep" aria-hidden="true">·</span><span>{len(arts):02d} {st['about_s1'].lower()}</span></div>
                  <h1 class="hero-in" style="--d:70ms">{st['hero_h1']}</h1>
                  <p class="lede hero-in" style="--d:140ms">{st['lede']}</p>
                  <div class="hero-actions hero-in" style="--d:200ms">
                    <a class="hero-scroll-link" href="#latest"><span>{st['hero_scroll']}</span><span class="scroll-arrow" aria-hidden="true">↓</span></a>
                    <span class="sep" aria-hidden="true">/</span>
                    <a class="hero-meta-link" href="/{pfx(lang)}arsip/">{st['hero_cta_archive']} →</a>
                  </div>
                </div>
                <aside class="hero-term hero-in" style="--d:180ms" aria-label="{st['term_label']}">
                  <div class="term-bar">
                    <div class="term-tabs" role="tablist" aria-label="{st['term_label']}">{tab_buttons}</div>
                    <div class="term-meta">
                      <span class="session-dot" aria-hidden="true"></span>
                      <span class="term-clock" data-clock>--:--:--</span>
                    </div>
                  </div>
                  <div class="term-body" id="term-panel" role="tabpanel" aria-labelledby="term-tab-recon">
                    <div class="term-line">
                      <span class="term-prompt" data-term-prompt aria-hidden="true">{html.escape(term_tabs[0]['prompt'])}</span>
                      <span class="term-cmd" data-term-cmd>{html.escape(term_tabs[0]['cmd'])}</span><span class="term-cursor" aria-hidden="true"></span>
                    </div>
                    <div class="term-out" data-term-out aria-live="polite">{default_term_out}</div>
                  </div>
                  <div class="term-foot">
                    <span>{st['term_session']}</span>
                    <span>{st['term_note']}</span>
                  </div>
                  <script type="application/json" class="term-data">{term_json}</script>
                </aside>
              </div>
            </div>
          </div>
          <div class="ticker hero-in" style="--d:260ms" role="region" aria-label="{st['latest']}"><div class="ticker-track">{ticker_items}</div></div>
        </section>

        <section id="latest" class="home-section home-first-section"><div class="wrap">
          <div class="sec-head rv">
            <h2><span class="idx">01</span>{st['latest']}</h2>
            <a class="more" href="/{pfx(lang)}arsip/">{st['all_archive']}</a>
          </div>
          <ol class="index-list home-list">{rows}</ol>
        </div></section>

        <section class="home-section topics-section"><div class="wrap">
          <div class="sec-head rv">
            <h2><span class="idx">02</span>{st['topics_head']}</h2>
            <span class="sec-meta">{len(ranked_tags):02d}</span>
          </div>
          <div class="rv">{top_topics}</div>
          {more_block}
        </div></section>

        <section class="home-section cat-archive-section"><div class="wrap">
          <div class="sec-head rv">
            <h2><span class="idx">03</span>{st['cat_archive_head']}</h2>
            <a class="more" href="/{pfx(lang)}arsip/">{st['all_archive']}</a>
          </div>
          {cat_archive}
        </div></section>"""
        page._cur = f"/{pfx(lang)}"
        (pre / "index.html").write_text(
            page(st["home_title"], st["home_desc"], home, lang,
                 lang_url=f"/{'id/' if lang == 'en' else ''}", body_class="is-home"), encoding="utf-8")

        # ---- article pages ----
        for idx, slug in enumerate([s for s in slugs if lang in pairs[s]]):
            a = pairs[slug][lang]
            others = [s for s in slugs if lang in pairs[s]]
            prev_a = pairs[others[idx + 1]][lang] if idx + 1 < len(others) else None
            next_a = pairs[others[idx - 1]][lang] if idx - 1 >= 0 else None
            tags = tag_links(a["tags"], lang)
            tags_html = f'<div class="row-tags">{tags}</div>' if tags else ""
            cover = (f'<img class="cover" src="{a["cover"]}" alt="{html.escape(a["title"])}">'
                     if a["cover"] else "")
            other_lang = st["other_lang"]
            has_other = other_lang in pairs[slug]
            lang_url = art_url(slug, other_lang) if has_other else None
            pager = '<nav class="pager rv" aria-label="Article navigation">'
            pager += (f'<a class="pager-item" href="{art_url(prev_a["slug"], lang)}"><span class="dir">{st["prev"]}</span>'
                      f'<span class="t">{html.escape(prev_a["title"])}</span></a>'
                      if prev_a else '<span class="pager-empty"></span>')
            pager += (f'<a class="pager-item next" href="{art_url(next_a["slug"], lang)}"><span class="dir">{st["next"]}</span>'
                      f'<span class="t">{html.escape(next_a["title"])}</span></a>'
                      if next_a else '<span class="pager-empty"></span>')
            pager += "</nav>"
            art = f"""
            <article class="article-hero"><div class="wrap-narrow">
              <div class="article-head">
                <div class="hero-path"><span>{st['article']}</span><span class="sep" aria-hidden="true">/</span><span>{tgl(lang, a['date'])}</span><span class="sep" aria-hidden="true">·</span><span>{a['mins']} {st['min_read']}</span></div>
                <h1>{html.escape(a['title'])}</h1>
                <div class="article-meta">{tags_html}</div>
              </div>
              {cover}
            </div></article>
            <div class="article-body"><div class="wrap">
              <div class="article-grid">
                <div class="prose">{a['html']}{author_box(lang)}{pager}</div>
                {toc_html(a['toc'], lang)}
              </div>
            </div></div>"""
            d = pre / "artikel" / slug
            d.mkdir(parents=True)
            page._cur = art_url(slug, lang)
            (d / "index.html").write_text(
                page(a["title"], a["excerpt"], art, lang, lang_url=lang_url,
                     extra=(f'<meta property="og:image" content="{SITE_URL}{a["cover"]}">' if a["cover"] else "")),
                encoding="utf-8")

        # ---- archive ----
        by_year = {}
        for a in arts:
            by_year.setdefault(a["date"][:4], []).append(a)
        arch = (f'<div class="page-head"><div class="wrap"><div class="hero-path">'
                f'<span>{st["archive_kicker"]}</span><span class="sep" aria-hidden="true">/</span><span>{len(arts):02d}</span></div>'
                f'<h1>{st["archive_h1"]}</h1></div></div><div class="wrap">')
        for year in sorted(by_year, reverse=True):
            arch += f'<div class="arch-year rv">{year}</div><ol class="index-list">'
            arch += "\n".join(index_row(a, i + 1, lang)
                              for i, a in enumerate(sorted(by_year[year],
                                                           key=lambda x: x["date"], reverse=True)))
            arch += "</ol>"
        arch += "</div>"
        d = pre / "arsip"; d.mkdir(parents=True)
        page._cur = f"/{pfx(lang)}arsip/"
        (d / "index.html").write_text(
            page(st["archive_title"], st["archive_desc"], arch, lang,
                 lang_url=f"/{'id/' if lang == 'en' else ''}arsip/"), encoding="utf-8")

        # ---- tag pages ----
        for t in all_tags:
            tagged = [a for a in arts if t in a["tags"]]
            rows = "\n".join(index_row(a, i + 1, lang) for i, a in enumerate(tagged))
            c = (f'<div class="page-head"><div class="wrap"><div class="hero-path">'
                 f'<span>{st["topic_kicker"]}</span><span class="sep" aria-hidden="true">/</span><span>{len(tagged):02d}</span></div>'
                 f'<h1><span class="tag-hash">#</span>{t}</h1></div></div>'
                 f'<div class="wrap"><ol class="index-list">{rows}</ol></div>')
            d = pre / "tag" / t; d.mkdir(parents=True)
            page._cur = tag_url(t, lang)
            (d / "index.html").write_text(
                page(f"#{t}", f"{st['topic_kicker']}: {t}", c, lang,
                     lang_url=tag_url(t, st["other_lang"])), encoding="utf-8")

        # ---- about ----
        about = f"""
        <div class="page-head"><div class="wrap">
          <div class="hero-path"><span>{st['about_kicker']}</span></div>
          <h1>{st['about_h1']}</h1>
        </div></div>
        <div class="wrap"><div class="about-grid rv"><div>
          <p class="big">{st['about_p1']}</p>
          <p class="muted">{st['about_p2']}</p>
        </div><div>
          <p class="muted">{st['about_p3']}</p>
          <dl class="spec-list">
            <div class="spec-row"><dt>{st['about_s1']}</dt><dd>{len(arts):02d}</dd></div>
            <div class="spec-row"><dt>{st['about_s2']}</dt><dd>{len(all_tags):02d}</dd></div>
            <div class="spec-row"><dt>{st['about_s3']}</dt><dd>EN / ID</dd></div>
          </dl>
        </div></div></div>"""
        d = pre / "tentang"; d.mkdir(parents=True)
        page._cur = f"/{pfx(lang)}tentang/"
        (d / "index.html").write_text(
            page(st["about_title"], st["about_desc"], about, lang,
                 lang_url=f"/{'id/' if lang == 'en' else ''}tentang/"), encoding="utf-8")

        # ---- search.json ----
        (pre / "search.json").write_text(json.dumps(
            [{"title": a["title"], "excerpt": a["excerpt"], "tags": a["tags"],
              "date": tgl(lang, a["date"]), "url": art_url(a["slug"], lang)}
             for a in arts], ensure_ascii=False), encoding="utf-8")

        # ---- rss ----
        items = "".join(
            f"""<item><title>{html.escape(a['title'])}</title>
            <link>{SITE_URL}{art_url(a['slug'], lang)}</link>
            <description>{html.escape(a['excerpt'])}</description>
            <pubDate>{format_datetime(datetime.strptime(a['date'], '%Y-%m-%d'))}</pubDate>
            <guid>{SITE_URL}{art_url(a['slug'], lang)}</guid></item>"""
            for a in arts[:20])
        rss = (f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n'
               f"<title>llunatic-lab ({lang})</title><link>{SITE_URL}/{pfx(lang)}</link>\n"
               f"<description>{html.escape(st['rss_desc'])}</description>\n"
               f"<language>{lang}</language>\n{items}\n</channel>\n</rss>")
        (pre / "rss.xml").write_text(rss, encoding="utf-8")

    # ---- sitemap (both langs) ----
    urls = []
    # deep-5 (2026-10-20): index/archive/about/tag lastmod follows the newest
    # article date instead of the build day, so rebuilds are byte-identical
    # across days when content is unchanged.
    newest = max((a["date"] for s in slugs for a in pairs[s].values()
                  if a.get("date")), default=datetime.now().strftime("%Y-%m-%d"))
    for lang in ("en", "id"):
        arts = [pairs[s][lang] for s in slugs if lang in pairs[s]]
        if not arts:
            continue
        urls.append((f"{pfx(lang)}", newest))
        urls.append((f"{pfx(lang)}arsip/", newest))
        urls.append((f"{pfx(lang)}tentang/", newest))
        urls += [(f"{pfx(lang)}artikel/{a['slug']}/", a["date"]) for a in arts]
        urls += [(f"{pfx(lang)}tag/{t}/", newest)
                 for t in sorted({t for a in arts for t in a["tags"]})]
    sm = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset '
          'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
          f"  <url><loc>{SITE_URL}/{u}</loc><lastmod>{d}</lastmod></url>\n"
          for u, d in urls) + "</urlset>")
    (PUBLIC / "sitemap.xml").write_text(sm, encoding="utf-8")

    total = sum(1 for v in pairs.values() for _ in v)
    print(f"built {total} pages ({len(slugs)} slugs) -> {PUBLIC}")

if __name__ == "__main__":
    main()
