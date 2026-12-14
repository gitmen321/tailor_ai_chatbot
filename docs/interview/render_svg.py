"""Offline SVG previews for the four editable Mermaid interview diagrams.

This is a small layout renderer for the checked-in content, not Mermaid CLI.
Run from the repository root: python docs/interview/render_svg.py
"""

from html import escape
from pathlib import Path
import xml.etree.ElementTree as ET


HERE = Path(__file__).resolve().parent
INK = "#172b45"
LINE = "#536b88"


def svg_start(width, height, title):
    return [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" role="img" aria-label="{escape(title)}">',
        f'<title>{escape(title)}</title>',
        '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#536b88"/></marker></defs>',
        f'<rect x="0" y="0" width="{width}" height="{height}" fill="#ffffff"/>',
        f'<text x="55" y="66" fill="{INK}" font-family="Arial, sans-serif" font-size="36" font-weight="700">{escape(title)}</text>',
    ]


def finish(items, path):
    items.append('</svg>')
    path.write_text('\n'.join(items) + '\n', encoding='utf-8')
    ET.parse(path)


def box(items, x, y, w, h, lines, kind="app", size=25):
    colors = {
        "app": ("#e8f2ff", "#3b6ea5"),
        "edge": ("#eaf8f3", "#2f8065"),
        "data": ("#fff4df", "#a46d26"),
        "provider": ("#f2edff", "#7352a7"),
        "muted": ("#f4f6f9", "#8190a2"),
    }
    fill, stroke = colors[kind]
    items.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="17" fill="{fill}" stroke="{stroke}" stroke-width="3"/>')
    height = len(lines) * (size + 7)
    first = y + (h - height) / 2 + size
    for idx, line in enumerate(lines):
        items.append(f'<text x="{x+w/2}" y="{first+idx*(size+7):.0f}" text-anchor="middle" fill="{INK}" font-family="Arial, sans-serif" font-size="{size}" font-weight="600">{escape(line)}</text>')


def path(items, d, label="", lx=None, ly=None, dotted=False, font=19):
    dash = ' stroke-dasharray="10 8"' if dotted else ''
    items.append(f'<path d="{d}" fill="none" stroke="{LINE}" stroke-width="3" marker-end="url(#arrow)"{dash}/>')
    if label and lx is not None and ly is not None:
        text_width = max(145, len(label) * font * 0.52 + 26)
        items.append(f'<rect x="{lx-text_width/2:.0f}" y="{ly-font-2:.0f}" width="{text_width:.0f}" height="{font+12}" rx="8" fill="#ffffff" opacity="0.96"/>')
        items.append(f'<text x="{lx}" y="{ly}" text-anchor="middle" fill="{INK}" font-family="Arial, sans-serif" font-size="{font}">{escape(label)}</text>')


def note(items, x, y, text, size=18):
    items.append(f'<text x="{x}" y="{y}" fill="#56677d" font-family="Arial, sans-serif" font-size="{size}">{escape(text)}</text>')


def architecture():
    s = svg_start(1530, 900, "One chat request: current code")
    box(s, 55, 360, 220, 110, ["React PWA"])
    box(s, 345, 360, 255, 110, ["Web host", "rewrite"])
    box(s, 680, 360, 265, 110, ["Deno Edge", "API"], "edge")
    box(s, 1100, 125, 345, 105, ["Supabase Auth"], "data")
    box(s, 1100, 300, 345, 105, ["Postgres", "chat tables"], "data")
    box(s, 1100, 480, 345, 105, ["Postgres machine docs", "+ pgvector"], "data", 23)
    box(s, 1100, 660, 345, 110, ["Gemini + search", "providers"], "provider")
    path(s, "M275 405 L345 405", "question + token", 310, 345)
    path(s, "M600 405 L680 405", "POST /api/chat", 640, 345)
    path(s, "M945 390 Q1020 205 1100 177", "token / account ID", 1018, 248)
    path(s, "M945 405 L1100 352", "profile + messages", 1030, 371)
    path(s, "M945 425 L1100 533", "query / top 4 chunks", 1035, 482)
    path(s, "M860 470 Q970 720 1100 716", "embed + answer", 1013, 626)
    path(s, "M805 470 L805 520 L475 520 L475 470", "reply JSON", 630, 555)
    path(s, "M475 470 L475 590 L165 590 L165 470", "render reply", 315, 622)
    note(s, 55, 820, "Chat tables and machine docs are two logical parts of the same Supabase Postgres database.")
    finish(s, HERE / "01-architecture.svg")


def sequence():
    s = svg_start(2410, 1960, "One question and the weak-match fallback")
    names = ["User", "React chat", "Web rewrite", "Deno API", "Supabase Auth", "Postgres", "Gemini APIs", "Web + YouTube"]
    xs = [130, 430, 730, 1030, 1330, 1630, 1930, 2260]
    for x, name in zip(xs, names):
        box(s, x - 116, 105, 232, 72, [name], "app" if x < 1030 else "data", 21)
        s.append(f'<line x1="{x}" y1="177" x2="{x}" y2="1870" stroke="#c7d4e0" stroke-width="2" stroke-dasharray="7 8"/>')
    events = [
        (0, 1, "Ask fictional machine question"),
        (1, 2, "POST /api/chat + bearer token"),
        (2, 3, "Rewrite to Edge Function"),
        (3, 4, "Validate access token"),
        (4, 3, "Account ID"),
        (3, 5, "Get profile and chat; save question"),
        (5, 3, "Profile + recent history"),
        (3, 6, "Classify client-record intent"),
        (6, 3, "No client-record action"),
        (3, 5, "List known guides for profile brand"),
        (5, 3, "No similar guide to confirm"),
        (3, 6, "Embed question: 768 numbers"),
        (6, 3, "Query vector"),
        (3, 5, "Match machine key; top 4"),
        (5, 3, "Chunks + similarity scores"),
        (3, 7, "Weak match: try web + YouTube"),
        (7, 3, "Search results or empty lists"),
        (3, 6, "Generate Malayalam answer"),
        (6, 3, "Answer text"),
        (3, 5, "Try to save assistant message"),
        (5, 3, "Saved or logged save error"),
        (3, 2, "Reply JSON + optional videos"),
        (2, 1, "Reply JSON"),
        (1, 0, "Render answer or error"),
    ]
    start, step = 235, 66
    for i, (a, b, label) in enumerate(events):
        y = start + i * step
        x1, x2 = xs[a], xs[b]
        left, right = sorted((x1, x2))
        if i in (15, 16):
            s.append(f'<rect x="985" y="{y-32}" width="1335" height="64" rx="9" fill="#fff5e8" opacity="0.75"/>')
        path(s, f"M{x1} {y} L{x2} {y}")
        note(s, min(x1, x2) + 16, y - 10, f"{i+1}. {label}", 20)
    note(s, 55, 1905, "If the top result is at least 0.55, the API includes retrieved chunks and skips weak-match search.")
    finish(s, HERE / "02-request-sequence.svg")


def entity(items, x, y, w, title, fields):
    h = 75 + 36 * len(fields)
    items.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="#fff9eb" stroke="#a46d26" stroke-width="3"/>')
    items.append(f'<rect x="{x}" y="{y}" width="{w}" height="55" rx="14" fill="#ffe9bd" stroke="#a46d26" stroke-width="3"/>')
    items.append(f'<text x="{x+18}" y="{y+37}" fill="{INK}" font-family="Arial, sans-serif" font-size="26" font-weight="700">{escape(title)}</text>')
    for i, field in enumerate(fields):
        items.append(f'<text x="{x+18}" y="{y+92+i*36}" fill="{INK}" font-family="Arial, sans-serif" font-size="20">{escape(field)}</text>')
    return h


def data_model():
    s = svg_start(1630, 1150, "Chat tables and machine knowledge")
    entity(s, 55, 140, 370, "auth.users", ["id  PK"])
    entity(s, 540, 140, 440, "public.users", ["id  PK", "auth_user_id  FK + unique", "machine_brand", "machine_model"])
    entity(s, 1115, 140, 445, "conversations", ["id  PK", "user_id  FK + unique"])
    entity(s, 1115, 505, 445, "messages", ["id  PK", "conversation_id  FK", "role: user | assistant", "content"])
    entity(s, 85, 585, 590, "machine_docs", ["id  PK", "owner_auth_user_id  FK, nullable", "machine_key: brand + model", "source: manual | learned", "content; embedding: vector(768)"])
    path(s, "M425 212 L540 212", "account profile", 482, 115)
    path(s, "M980 230 L1115 230", "one chat", 1047, 115)
    path(s, "M1337 287 L1337 505", "many messages", 1440, 398)
    path(s, "M205 252 L205 585", "optional owner", 345, 420)
    note(s, 55, 1055, "Shared knowledge rows have no owner. Account-private rows use owner_auth_user_id.")
    note(s, 55, 1090, "Chat read policies follow auth.users -> users -> conversations -> messages.")
    finish(s, HERE / "03-chat-data-model.svg")


def deployment():
    s = svg_start(1900, 1030, "Deployment boundaries in the repository")
    box(s, 55, 415, 285, 115, ["Vercel or Netlify", "React PWA"], "app", 24)
    box(s, 430, 415, 285, 115, ["Supabase Edge", "chat API"], "edge", 24)
    box(s, 855, 250, 300, 115, ["Supabase", "Postgres"], "data", 24)
    box(s, 855, 670, 300, 115, ["Private guide", "storage"], "data", 24)
    box(s, 1290, 145, 335, 115, ["Scheduled call", "unverified live"], "muted", 24)
    box(s, 1280, 475, 345, 115, ["Guide ingestion", "Edge worker"], "edge", 24)
    box(s, 1690, 475, 175, 115, ["Search +", "Gemini"], "provider", 22)
    path(s, "M340 472 L430 472", "/api rewrite", 385, 430)
    path(s, "M715 445 L855 307", "chat + jobs", 785, 355)
    path(s, "M570 530 L570 890 L1777 890 L1777 590", "chat / embed", 1300, 860)
    path(s, "M1458 260 L1458 475", "invoke if set up", 1585, 380, dotted=True)
    path(s, "M1280 510 L1155 335", "claim + write", 1240, 405)
    path(s, "M1280 550 L1155 725", "read guide", 1245, 650)
    path(s, "M1625 530 L1690 530", "extract / embed", 1655, 450)
    note(s, 55, 965, "Configured code is shown. Production deployment, migration, and schedule were not checked.")
    finish(s, HERE / "04-deployment-boundaries.svg")


if __name__ == "__main__":
    for name in ("01-architecture", "02-request-sequence", "03-chat-data-model", "04-deployment-boundaries"):
        assert (HERE / f"{name}.mmd").is_file(), f"Missing Mermaid source: {name}"
    architecture()
    sequence()
    data_model()
    deployment()
    print("Wrote and XML-validated four SVG previews.")
