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
    "foot_graph": "index/graph",
    "hero_path": "llunatic-lab // index",
    "term_label": "Lab shell session",
    "term_session": "tty0 · easm",
    "term_status": "stream: live",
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
    "graph_title": "Index Graph",
    "graph_desc": "Classified-index node graph connecting security notes, CVEs, and topics on llunatic-lab.",
    "graph_console_path": "llunatic-lab // index-graph",
    "graph_status_init": "decrypting index…",
    "graph_status_ready": "signal locked",
    "graph_status_filter": "filter",
    "graph_status_match": "match",
    "graph_search_ph": "filter entries or #topic",
    "graph_zoom_in": "Zoom in", "graph_zoom_out": "Zoom out", "graph_fit": "fit",
    "graph_tags_toggle": "topics", "graph_links_toggle": "cross-links",
    "graph_hint": "drag · wheel/pinch · click to inspect",
    "graph_entries": "entries", "graph_topics": "topics",
    "graph_nodes": "nodes", "graph_links": "links",
    "graph_dossier_entry": "dossier // entry",
    "graph_dossier_topic": "index // topic filter",
    "graph_meta_date": "date",
    "graph_meta_read": "read",
    "graph_meta_links": "links",
    "graph_meta_topics": "topics",
    "graph_meta_related": "connected entries",
    "graph_meta_entries": "linked entries",
    "graph_open_article": "open file →",
    "graph_open_tag": "open topic index →",
    "graph_close": "close",
    "graph_click_again": "click node again or open file",
    "graph_topic_again": "click node again for full topic",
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
    "foot_graph": "indeks/graf",
    "hero_path": "llunatic-lab // indeks",
    "term_label": "Sesi shell lab",
    "term_session": "tty0 · easm",
    "term_status": "stream: aktif",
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
    "graph_title": "Graf Indeks",
    "graph_desc": "Graf node indeks keamanan yang menghubungkan catatan, CVE, dan topik di llunatic-lab.",
    "graph_console_path": "llunatic-lab // graf-indeks",
    "graph_status_init": "mendekripsi indeks…",
    "graph_status_ready": "sinyal terkunci",
    "graph_status_filter": "filter",
    "graph_status_match": "cocok",
    "graph_search_ph": "saring catatan atau #topik",
    "graph_zoom_in": "Perbesar", "graph_zoom_out": "Perkecil", "graph_fit": "pas",
    "graph_tags_toggle": "topik", "graph_links_toggle": "lintas-taut",
    "graph_hint": "seret · gulir/cubit · klik untuk inspeksi",
    "graph_entries": "catatan", "graph_topics": "topik",
    "graph_nodes": "node", "graph_links": "tautan",
    "graph_dossier_entry": "berkas // catatan",
    "graph_dossier_topic": "indeks // filter topik",
    "graph_meta_date": "tanggal",
    "graph_meta_read": "baca",
    "graph_meta_links": "koneksi",
    "graph_meta_topics": "topik",
    "graph_meta_related": "catatan terkait",
    "graph_meta_entries": "catatan tertaut",
    "graph_open_article": "buka berkas →",
    "graph_open_tag": "buka indeks topik →",
    "graph_close": "tutup",
    "graph_click_again": "klik node lagi atau buka berkas",
    "graph_topic_again": "klik node lagi untuk indeks topik",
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
def page(title, desc, content, lang, lang_url=None, extra="", body_class="", extra_scripts=""):
    t = (TEMPLATES / "base.html").read_text(encoding="utf-8")
    st = dict(S[lang])
    st["nav_graph_url"] = f"/{pfx(lang)}graph/"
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
          .replace("{{body_class}}", html.escape(body_class))
          .replace("{{extra_scripts}}", extra_scripts))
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

def build_graph_data(arts, lang):
    tag_counts = Counter(t for a in arts for t in a["tags"])
    nodes = []
    for a in arts:
        nodes.append({
            "id": f"a:{a['slug']}",
            "type": "article",
            "slug": a["slug"],
            "label": a["title"],
            "excerpt": a["excerpt"],
            "date": tgl_short(lang, a["date"]),
            "isoDate": a["date"],
            "mins": a["mins"],
            "tags": a["tags"],
            "primaryTag": a["tags"][0] if a["tags"] else "",
            "url": art_url(a["slug"], lang),
        })
    for t, c in sorted(tag_counts.items(), key=lambda kv: (-kv[1], kv[0])):
        nodes.append({
            "id": f"t:{t}",
            "type": "tag",
            "label": f"#{t}",
            "tag": t,
            "count": c,
            "url": tag_url(t, lang),
        })
    edges = []
    for a in arts:
        src = f"a:{a['slug']}"
        for t in a["tags"]:
            edges.append({"source": src, "target": f"t:{t}", "type": "tag"})
    for i in range(len(arts)):
        s1 = set(arts[i]["tags"])
        if len(s1) < 2:
            continue
        for j in range(i + 1, len(arts)):
            shared = sorted(s1 & set(arts[j]["tags"]))
            if len(shared) >= 2:
                edges.append({
                    "source": f"a:{arts[i]['slug']}",
                    "target": f"a:{arts[j]['slug']}",
                    "type": "related",
                    "weight": len(shared),
                    "shared": shared,
                })
    return {"nodes": nodes, "edges": edges}

def graph_console_html(lang, arts_count, tags_count, edge_count):
    st = S[lang]
    graph_json_url = f"/{pfx(lang)}graph.json"
    i18n_payload = {
        "statusInit": st["graph_status_init"],
        "statusReady": st["graph_status_ready"],
        "statusFilter": st["graph_status_filter"],
        "statusMatch": st["graph_status_match"],
        "entries": st["graph_entries"],
        "topics": st["graph_topics"],
        "nodes": st["graph_nodes"],
        "links": st["graph_links"],
        "minShort": st["min_short"],
        "dossierEntry": st["graph_dossier_entry"],
        "dossierTopic": st["graph_dossier_topic"],
        "metaDate": st["graph_meta_date"],
        "metaRead": st["graph_meta_read"],
        "metaLinks": st["graph_meta_links"],
        "metaTopics": st["graph_meta_topics"],
        "metaRelated": st["graph_meta_related"],
        "metaEntries": st["graph_meta_entries"],
        "openArticle": st["graph_open_article"],
        "openTag": st["graph_open_tag"],
        "clickAgain": st["graph_click_again"],
        "topicAgain": st["graph_topic_again"],
    }
    i18n_attr = html.escape(json.dumps(i18n_payload, ensure_ascii=False))
    return f"""<section class="intel-console" data-graph-mount data-graph-src="{graph_json_url}" data-graph-i18n="{i18n_attr}">
      <header class="intel-bar">
        <div class="intel-bar-left">
          <span class="intel-pulse" aria-hidden="true"></span>
          <h1 class="intel-title">{html.escape(st['graph_console_path'])}</h1>
          <span class="intel-sep" aria-hidden="true">//</span>
          <span class="intel-status" data-graph-status>{html.escape(st['graph_status_init'])}</span>
        </div>
        <div class="intel-bar-right">
          <label class="intel-search-wrap">
            <span class="intel-prompt" aria-hidden="true">&gt;</span>
            <input type="search" class="intel-search" placeholder="{html.escape(st['graph_search_ph'])}" aria-label="{html.escape(st['graph_search_ph'])}" autocomplete="off" spellcheck="false">
          </label>
          <div class="intel-controls" role="toolbar" aria-label="Graph controls">
            <button type="button" class="intel-ctrl is-active" data-graph-toggle="tags" aria-pressed="true">{html.escape(st['graph_tags_toggle'])}</button>
            <span class="intel-sep" aria-hidden="true">/</span>
            <button type="button" class="intel-ctrl is-active" data-graph-toggle="related" aria-pressed="true">{html.escape(st['graph_links_toggle'])}</button>
            <span class="intel-sep" aria-hidden="true">|</span>
            <button type="button" class="intel-ctrl intel-ctrl-sym" data-graph-zoom="in" aria-label="{html.escape(st['graph_zoom_in'])}" title="{html.escape(st['graph_zoom_in'])}">+</button>
            <button type="button" class="intel-ctrl intel-ctrl-sym" data-graph-zoom="out" aria-label="{html.escape(st['graph_zoom_out'])}" title="{html.escape(st['graph_zoom_out'])}">−</button>
            <button type="button" class="intel-ctrl" data-graph-zoom="fit" aria-label="{html.escape(st['graph_fit'])}" title="{html.escape(st['graph_fit'])}">{html.escape(st['graph_fit'])}</button>
          </div>
        </div>
      </header>
      <div class="intel-stage">
        <canvas class="intel-canvas" aria-label="{html.escape(st['graph_title'])}"></canvas>
        <div class="intel-vignette" aria-hidden="true"></div>
        <div class="intel-scanlines" aria-hidden="true"></div>
        <aside class="intel-dossier" data-graph-dossier hidden aria-live="polite">
          <div class="dossier-head">
            <span class="dossier-kind" data-dossier-kind></span>
            <button type="button" class="dossier-close" data-dossier-close aria-label="{html.escape(st['graph_close'])}">[×]</button>
          </div>
          <div class="dossier-body" data-dossier-body></div>
          <div class="dossier-foot">
            <a class="dossier-action" data-dossier-link href="#"></a>
            <span class="dossier-hint" data-dossier-hint></span>
          </div>
        </aside>
        <div class="intel-foot">
          <div class="intel-legend">
            <span class="intel-leg-item"><span class="intel-mark intel-mark-entry" aria-hidden="true"></span>{html.escape(st['article'])}</span>
            <span class="intel-leg-item"><span class="intel-mark intel-mark-topic" aria-hidden="true"></span>{html.escape(st['topic_kicker'])}</span>
            <span class="intel-leg-item intel-leg-hide-sm"><span class="intel-mark intel-mark-link" aria-hidden="true"></span>{html.escape(st['graph_links_toggle'])}</span>
          </div>
          <div class="intel-telemetry">
            <span data-graph-stats>{arts_count} {html.escape(st['graph_entries'])} · {tags_count} {html.escape(st['graph_topics'])} · {edge_count} {html.escape(st['graph_links'])}</span>
            <span class="intel-sep intel-leg-hide-sm" aria-hidden="true">·</span>
            <span class="intel-zoom-readout intel-leg-hide-sm" data-graph-zoom-readout>1.00×</span>
            <span class="intel-sep intel-leg-hide-md intel-hint-sep" aria-hidden="true">//</span>
            <span class="intel-hint-text intel-leg-hide-md">{html.escape(st['graph_hint'])}</span>
          </div>
        </div>
      </div>
    </section>"""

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
        graph_data = build_graph_data(arts, lang)
        node_count = len(graph_data["nodes"])
        edge_count = len(graph_data["edges"])
        latest_date = tgl_short(lang, arts[0]["date"]) if arts else ""
        term_tabs = [
            {
                "id": "recon",
                "label": "recon",
                "tty": "tty0 · easm",
                "prompt": "kou@lab:~$",
                "sessions": [
                    {
                        "cmd": "crtsh -d target.lab | dnsx -silent -a -cname",
                        "out": [
                            {"text": "[{{ts}}] api.target.lab      A     203.0.113.14  ct:ok", "tone": "ok"},
                            {"text": "[{{ts}}] vpn.target.lab      A     198.51.100.22 asa", "tone": "warn"},
                            {"text": "[{{ts}}] stage.target.lab    CNAME unclaimed     dangling", "tone": "crit"},
                            {"text": "[{{ts}}] *.dev.target.lab    SAN   rogue-ca      ct-alert", "tone": "warn"},
                            {"text": "# 4 hosts · 1 rogue CT SAN · 1 dangling CNAME", "tone": "dim"},
                        ],
                    },
                    {
                        "cmd": "subfinder -d corp.lab -silent | httpx -sc -td",
                        "out": [
                            {"text": "[{{ts}}] db.corp.lab/adminer.php  [200] Adminer 4.8", "tone": "crit"},
                            {"text": "[{{ts}}] itsm.corp.lab/login      [302] Ivanti ITSM", "tone": "warn"},
                            {"text": "[{{ts}}] app.corp.lab             [200] Next.js 14", "tone": "normal"},
                            {"text": "[{{ts}}] dev.corp.lab:5173        [200] Vite Dev", "tone": "warn"},
                            {"text": "# 4 endpoints fingerprinted · 2 exposed (1.1s)", "tone": "dim"},
                        ],
                    },
                    {
                        "cmd": "agrus-scan --cidr 10.42.0.0/24 --mcp --ai",
                        "out": [
                            {"text": "[{{ts}}] 10.42.0.19:3001  mcp-sse     unauth-tools", "tone": "crit"},
                            {"text": "[{{ts}}] 10.42.0.27:11434 ollama-api  llama3 open", "tone": "warn"},
                            {"text": "[{{ts}}] 10.42.0.44:8080  agent-gw    bearer-ok", "tone": "ok"},
                            {"text": "[{{ts}}] 10.42.0.51:443   halopsa     v2.164 cve", "tone": "warn"},
                            {"text": "# 254 hosts · 2 shadow AI · 1 unauth MCP", "tone": "dim"},
                        ],
                    },
                ],
            },
            {
                "id": "scan",
                "label": "scan",
                "tty": "tty1 · cve-audit",
                "prompt": "kou@lab:~$",
                "sessions": [
                    {
                        "cmd": "cve-audit --host prod-03 --cve CVE-2026-136270",
                        "out": [
                            {"text": "[{{ts}}] glibc 2.40 · GLIBC-SA-2026-0033 (glib*hit)", "tone": "normal"},
                            {"text": "[{{ts}}] unsecvars.h: OUTPUT_CHARSET not stripped", "tone": "crit"},
                            {"text": "[{{ts}}] setuid: /usr/bin/su reachable via UTF-7", "tone": "warn"},
                            {"text": "[{{ts}}] fix: upgrade libc6 >= 2.40-4+deb13u1", "tone": "ok"},
                            {"text": "# CVSS 7.8 local privesc · exploit public", "tone": "dim"},
                        ],
                    },
                    {
                        "cmd": "nuclei -l edge.txt -id CVE-2025-29927,CVE-2026-160778",
                        "out": [
                            {"text": "[{{ts}}] [crit] CVE-2025-29927  app.corp  middleware", "tone": "crit"},
                            {"text": "[{{ts}}] [crit] CVE-2026-160778 itsm.corp halo2shell", "tone": "crit"},
                            {"text": "[{{ts}}] [high] CVE-2026-131524 vpn.corp  asa-ftd", "tone": "warn"},
                            {"text": "[{{ts}}] [ok]   CVE-2026-140097 dev.corp  vite clean", "tone": "ok"},
                            {"text": "# 3 matched · 1 clean · 384 templates (2.1s)", "tone": "dim"},
                        ],
                    },
                    {
                        "cmd": "fleet-audit -l php.txt --check adminer,xmlseclibs",
                        "out": [
                            {"text": "[{{ts}}] [crit] db.corp   Adminer <6.3.4 NUL RCE", "tone": "crit"},
                            {"text": "[{{ts}}] [high] sso.corp  CVE-2026-160417 empty HMAC", "tone": "warn"},
                            {"text": "[{{ts}}] [ok]   web.corp  php-8.3.15 patched", "tone": "ok"},
                            {"text": "[{{ts}}] [warn] wp.corp   wp-rocket CVE-2026-125812", "tone": "warn"},
                            {"text": "# 4 hosts · 1 RCE · 1 SAML forgery · 1 plugin", "tone": "dim"},
                        ],
                    },
                    {
                        "cmd": "entra-ioc --tenant corp.lab --hunt storm-3429",
                        "out": [
                            {"text": "[{{ts}}] [crit] app 9c4f..1a self-issued secret", "tone": "crit"},
                            {"text": "[{{ts}}] [warn] ivanti-itsm  CVE-2026-104935 lag", "tone": "warn"},
                            {"text": "[{{ts}}] [ok]   ca-policy    legacy-auth blocked", "tone": "ok"},
                            {"text": "[{{ts}}] [warn] token-audit  2 stale spn secrets", "tone": "warn"},
                            {"text": "# storm-3429 · rotate secrets + revoke tokens", "tone": "dim"},
                        ],
                    },
                ],
            },
            {
                "id": "logs",
                "label": "logs",
                "tty": "tty2 · telemetry",
                "prompt": "kou@lab:~$",
                "sessions": [
                    {
                        "cmd": "journalctl -u auditd -f | grep OUTPUT_CHARSET",
                        "out": [
                            {"text": "[{{ts}}] ALERT uid=1004 /usr/bin/su OUTPUT_CHARSET", "tone": "crit"},
                            {"text": "[{{ts}}] WAF   POST /adminer.php%00  403  nul-rce", "tone": "warn"},
                            {"text": "[{{ts}}] EDGE  x-middleware-subrequest -> 403", "tone": "warn"},
                            {"text": "[{{ts}}] AUTH  SAML HMAC='' blocked CVE-2026-160417", "tone": "ok"},
                            {"text": "# auditd stream · 4 matched · 0 bypassed", "tone": "dim"},
                        ],
                    },
                    {
                        "cmd": "certstream-watch --org corp.lab --rules ct.yml",
                        "out": [
                            {"text": "[{{ts}}] CT-LOG  api.corp.lab     LetsEncrypt ok", "tone": "ok"},
                            {"text": "[{{ts}}] CT-WARN vpn-sso.corp.lab unknown-ca rogue", "tone": "crit"},
                            {"text": "[{{ts}}] DNS-MON _dmarc.corp.lab  p=reject valid", "tone": "ok"},
                            {"text": "[{{ts}}] CT-LOG  cdn.corp.lab     DigiCert sct3", "tone": "normal"},
                            {"text": "# ct-ledger: 18,412 certs/min · 1 anomaly", "tone": "dim"},
                        ],
                    },
                    {
                        "cmd": "siem-tail --feed intel --filter kev,storm-3429",
                        "out": [
                            {"text": "[{{ts}}] KEV-ADD CVE-2026-136270 glib*hit active", "tone": "crit"},
                            {"text": "[{{ts}}] ENTRA   Add-AppSecret   svc-itsm-sync", "tone": "crit"},
                            {"text": "[{{ts}}] NETFLOW halopsa webhook blocked-ebpf", "tone": "warn"},
                            {"text": "[{{ts}}] SHIRUDO ebpf-shield CVE-2026-114938 ok", "tone": "ok"},
                            {"text": "# intel feed synced · ebpf shield active", "tone": "dim"},
                        ],
                    },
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
        default_session = term_tabs[0]["sessions"][0]
        fallback_ts = ["01:14:02", "01:14:03", "01:14:04", "01:14:05", "01:14:06"]
        default_term_out = "".join(
            f'<div class="term-out-row tone-{html.escape(line["tone"])}">'
            f'{html.escape(line["text"].replace("{{ts}}", fallback_ts[idx % len(fallback_ts)]))}</div>'
            for idx, line in enumerate(default_session["out"])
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
                <div class="hero-term-wrap">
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
                        <span class="term-cmd" data-term-cmd>{html.escape(default_session['cmd'])}</span><span class="term-cursor" aria-hidden="true"></span>
                      </div>
                      <div class="term-out" data-term-out aria-live="polite">{default_term_out}</div>
                    </div>
                    <div class="term-foot">
                      <span data-term-tty>{st['term_session']}</span>
                      <span data-term-status>{st['term_status']}</span>
                    </div>
                    <script type="application/json" class="term-data">{term_json}</script>
                  </aside>
                </div>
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
          <ol class="index-list">{rows}</ol>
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

        # ---- graph.json + dedicated /graph/ page ----
        (pre / "graph.json").write_text(
            json.dumps(graph_data, ensure_ascii=False), encoding="utf-8")
        graph_page_html = graph_console_html(lang, len(arts), len(all_tags), edge_count)
        d = pre / "graph"; d.mkdir(parents=True)
        page._cur = f"/{pfx(lang)}graph/"
        (d / "index.html").write_text(
            page(st["graph_title"], st["graph_desc"], graph_page_html, lang,
                 lang_url=f"/{'id/' if lang == 'en' else ''}graph/",
                 body_class="is-graph",
                 extra_scripts='<script src="/assets/js/graph.js"></script>'),
            encoding="utf-8")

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
        urls.append((f"{pfx(lang)}graph/", newest))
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
