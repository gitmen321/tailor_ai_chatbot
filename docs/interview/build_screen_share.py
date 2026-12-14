"""Build editable SVG/HTML interview diagrams; print HTML with local Chrome.

This script only writes inside docs/interview. No application or network calls.
"""
from pathlib import Path
from html import escape

OUT = Path(__file__).resolve().parent
W, H = 1600, 900
INK = '#173047'
MUTED = '#4d6375'
BLUE = '#1769aa'
TEAL = '#087e80'
AMBER = '#ae6900'
BG = '#f7fafc'


def rect(x, y, w, h, fill='#ffffff', stroke='#cad9e3', radius=18):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="2"/>'


def txt(x, y, value, size=24, weight=500, color=INK, anchor='middle', family='Arial, Nirmala UI, sans-serif'):
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-family="{family}" font-size="{size}" font-weight="{weight}" fill="{color}">{escape(value)}</text>'


def lines(x, y, values, size=23, gap=31, weight=500, color=INK, anchor='middle'):
    return ''.join(txt(x, y+i*gap, value, size, weight, color, anchor) for i, value in enumerate(values))


def card(x, y, w, h, title, details=(), fill='#ffffff', stroke='#cad9e3', title_color=INK, title_size=27, detail_size=20):
    cx = x+w/2
    out = rect(x, y, w, h, fill, stroke)
    out += txt(cx, y+43, title, title_size, 700, title_color)
    out += lines(cx, y+78, details, detail_size, 27, 400, MUTED)
    return out


def arrow(x1, y1, x2, y2, label=None, color=BLUE, label_x=None, label_y=None, size=18, dashed=False):
    dash = ' stroke-dasharray="9 7"' if dashed else ''
    out = f'<path d="M{x1},{y1} L{x2},{y2}" fill="none" stroke="{color}" stroke-width="3" marker-end="url(#arr)"{dash}/>'
    if label:
        mx = (x1+x2)/2 if label_x is None else label_x
        my = min(y1, y2)-9 if label_y is None else label_y
        out += txt(mx, my, label, size, 600, color)
    return out


def header(n, title, subtitle, status='CURRENT CODE'):
    out = txt(68, 72, f'{n:02d}  {title}', 42, 700, INK, 'start')
    out += txt(69, 111, subtitle, 21, 400, MUTED, 'start')
    out += rect(1332, 42, 216, 44, '#e8f4f0', '#aed9cf', 20)
    out += txt(1440, 71, status, 17, 700, TEAL)
    out += f'<path d="M68,134 H1532" stroke="#dbe5eb" stroke-width="2"/>'
    return out


def footer(n, note):
    out = f'<path d="M68,849 H1532" stroke="#dbe5eb" stroke-width="2"/>'
    out += txt(69, 876, note, 16, 400, MUTED, 'start')
    out += txt(1530, 876, str(n), 17, 700, MUTED, 'end')
    return out


def svg(body):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
<defs><marker id="arr" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M1,1 L9,5 L1,9" fill="none" stroke="{BLUE}" stroke-width="1.8"/></marker></defs>
<rect width="1600" height="900" fill="{BG}"/>{body}</svg>'''


def page1():
    s = header(1, 'Full system architecture', 'One chat request, with guide ingestion shown as a separate feeder')
    s += card(65, 205, 220, 130, 'Tailor + PWA', ['React chat screen', 'Malayalam question'], '#eaf4fd', '#9bc7e5')
    s += card(355, 205, 220, 130, 'Web host', ['/api rewrite', 'Vercel or Netlify'], '#ffffff')
    s += card(645, 205, 225, 130, 'Edge API', ['Deno runtime', 'validates request'], '#eaf4fd', '#9bc7e5')
    s += card(942, 205, 245, 130, 'Chat + agent', ['history, retrieval,', 'prompt + reply'], '#eaf4fd', '#9bc7e5')
    s += card(1275, 205, 250, 130, 'Gemini', ['768D embedding', 'answer generation'], '#eef0ff', '#b8bfe9')
    s += arrow(285, 270, 345, 270, 'token + text', label_y=188)
    s += arrow(575, 270, 635, 270, 'POST /chat', label_y=188)
    s += arrow(870, 270, 932, 270, 'profile + text', label_y=188)
    s += arrow(1187, 270, 1265, 270, 'prompt / vector', label_y=188)
    s += arrow(1275, 318, 1196, 318)
    s += arrow(942, 318, 880, 318)
    s += arrow(645, 318, 585, 318)
    s += arrow(355, 318, 295, 318, 'JSON reply', label_x=345, label_y=359)
    s += card(495, 422, 280, 120, 'Supabase Auth', ['validates bearer token', 'returns Auth user ID'], '#f0f8f4', '#aad7bf')
    s += card(825, 422, 325, 120, 'Postgres chat data', ['profile + conversation', 'messages, account scoped'], '#f0f8f4', '#aad7bf')
    s += card(1195, 422, 330, 120, 'pgvector knowledge', ['machine_docs chunks', 'machine-keyed top 4'], '#f0f8f4', '#aad7bf')
    s += arrow(755, 335, 665, 412, 'token check', label_x=644, label_y=374)
    s += arrow(1000, 335, 995, 412, 'save / load', label_x=1085, label_y=389)
    s += arrow(1120, 335, 1345, 412, 'cosine lookup', label_x=1275, label_y=389)
    s += rect(70, 622, 1455, 178, '#fff9ec', '#ecd2a0')
    s += txt(100, 665, 'SEPARATE INGESTION FLOW', 23, 700, AMBER, 'start')
    s += txt(100, 702, 'Compiled reference guide / uploaded or discovered guide', 22, 500, INK, 'start')
    s += txt(100, 741, 'Manual script or Edge worker  ->  extract + chunk  ->  Gemini 768D embeddings', 22, 500, INK, 'start')
    s += arrow(1140, 717, 1320, 552, 'store chunks', AMBER, 1270, 615, 18, True)
    s += txt(100, 779, 'Worker code exists; new migration, scheduler and live guide rows are unverified.', 18, 500, AMBER, 'start')
    s += footer(1, 'Current UI is not served by Express or FastAPI. WhatsApp uses a separate server-token identity path.')
    return svg(s)


def page2():
    s = header(2, 'Runtime sequence', 'Fictional machine: SampleSew S-100 | question: thread bunches under fabric')
    s += rect(70, 152, 1460, 66, '#eaf4fd', '#9bc7e5')
    s += txt(100, 194, '"തുണിയുടെ അടിയിൽ നൂൽ കെട്ടുന്നു; ആദ്യം എന്ത് പരിശോധിക്കണം?"', 25, 600, INK, 'start', 'Nirmala UI, Arial, sans-serif')
    xs = [160, 455, 750, 1045, 1360]
    names = ['React PWA', 'Deno API', 'Auth + chat DB', 'Vector search', 'Gemini + search']
    for x, name in zip(xs, names):
        s += card(x-105, 248, 210, 76, name, (), '#ffffff', '#b8cddd', title_size=23)
        s += f'<path d="M{x},324 V766" stroke="#c8d8e4" stroke-width="2" stroke-dasharray="7 7"/>'
    rows = [355, 415, 475, 535, 595, 655]
    s += arrow(xs[0]+55, rows[0], xs[1]-70, rows[0], 'Bearer token + question', label_y=340)
    s += arrow(xs[1]+50, rows[1], xs[2]-65, rows[1], 'verify; load profile/chat; save text', label_y=400)
    s += arrow(xs[2]-55, rows[2], xs[1]+70, rows[2], 'Auth ID; machine profile; history', label_y=460)
    s += arrow(xs[1]+50, rows[3], xs[3]-70, rows[3], 'embed query; machine key; top 4', label_y=520)
    s += arrow(xs[3]-55, rows[4], xs[1]+70, rows[4], 'rank by cosine distance', label_y=580)
    s += f'<path d="M{xs[1]+55},625 H{xs[4]-70}" fill="none" stroke="{AMBER}" stroke-width="3" stroke-dasharray="9 7" marker-end="url(#arr)"/>'
    s += txt(902, 614, 'if weak: web + YouTube; failures -> empty', 18, 600, AMBER)
    s += arrow(xs[1]+55, 665, xs[4]-70, 665, 'guide / web context + history -> answer', label_y=651)
    s += arrow(xs[4]-70, 703, xs[1]+70, 703, 'generated reply', label_y=688)
    s += arrow(xs[1]-70, 750, xs[0]+55, 750, 'save answer; JSON -> UI', label_y=735)
    s += rect(73, 776, 1454, 57, '#fff9ec', '#ecd2a0', 12)
    s += txt(98, 811, 'WEAK / EMPTY: omit guide chunks; try web + YouTube; Gemini still answers. Similar model: confirm first.', 20, 600, AMBER, 'start')
    s += footer(2, 'Reply returns as JSON, is saved best-effort, and appears in the chat UI. Model errors surface as API/UI errors.')
    return svg(s)


def page3():
    s = header(3, 'Knowledge ingestion and retrieval', 'Reference content becomes searchable chunks; live ingestion status remains unverified', 'CODE-PRESENT')
    s += card(63, 175, 360, 127, 'Compiled reference guide', ['Markdown in repository', 'manual Node import script'], '#fff9ec', '#ecd2a0', AMBER, 26)
    s += card(63, 333, 360, 127, 'New guide worker', ['upload or trusted URL', 'job + private storage'], '#fff9ec', '#ecd2a0', AMBER, 26)
    s += card(505, 236, 255, 150, 'Prepare text', ['extract; verify model', 'chunk into sections or', 'overlapping text'], '#eaf4fd', '#9bc7e5')
    s += card(845, 236, 255, 150, 'Embed chunks', ['gemini-embedding-001', '768 numbers per chunk'], '#eef0ff', '#b8bfe9')
    s += card(1190, 236, 340, 150, 'machine_docs', ['content + vector(768)', 'machine_key; source', 'optional owner + URL'], '#f0f8f4', '#aad7bf')
    s += arrow(423, 238, 495, 275, 'sections', label_x=455, label_y=216)
    s += arrow(423, 396, 495, 340, 'text', label_x=455, label_y=375)
    s += arrow(760, 311, 835, 311, 'chunks', label_y=286)
    s += arrow(1100, 311, 1180, 311, 'vectors', label_y=286)
    s += rect(70, 526, 1460, 266, '#ffffff', '#bfd4e1')
    s += txt(101, 568, 'AT QUESTION TIME', 24, 700, BLUE, 'start')
    s += card(110, 605, 345, 114, 'Query embedding', ['one question -> 768D'], '#eaf4fd', '#9bc7e5', title_size=26)
    s += card(617, 605, 405, 114, 'SQL candidate gate', ['exact brand|model key', 'shared OR requester-owned'], '#f0f8f4', '#aad7bf', title_size=26)
    s += card(1185, 605, 275, 114, 'Rank + return', ['cosine; top 4', 'agent checks 0.55'], '#eaf4fd', '#9bc7e5', title_size=26)
    s += arrow(455, 662, 607, 662, 'vector', label_y=638)
    s += arrow(1022, 662, 1175, 662, 'candidates', label_y=638)
    s += f'<path d="M1360,386 V504 H820 V595" fill="none" stroke="{BLUE}" stroke-width="3" marker-end="url(#arr)"/>'
    s += txt(1110, 492, 'stored rows', 18, 600, BLUE)
    s += footer(3, 'The compiled guide explicitly says it is not an official instruction manual. New worker deployment is unverified.')
    return svg(s)


def page4():
    s = header(4, 'Data model and access boundaries', 'Only the tables used by account chat and machine knowledge search')
    s += card(72, 189, 284, 146, 'auth.users', ['id  PK', 'Supabase identity'], '#f0f8f4', '#aad7bf')
    s += card(487, 189, 340, 170, 'users', ['id  PK', 'auth_user_id  UNIQUE FK', 'brand + model profile'], '#f0f8f4', '#aad7bf')
    s += card(928, 189, 330, 170, 'conversations', ['id  PK', 'user_id  FK + UNIQUE', 'one chat per profile'], '#f0f8f4', '#aad7bf')
    s += card(928, 454, 330, 153, 'messages', ['id  PK', 'conversation_id  FK', 'role + content + time'], '#f0f8f4', '#aad7bf')
    s += card(72, 454, 515, 188, 'machine_docs', ['id  PK; embedding vector(768)', 'machine_key = brand|model', 'owner_auth_user_id  nullable FK'], '#eaf4fd', '#9bc7e5')
    s += arrow(356, 264, 477, 264, '0..1 profile', label_y=240)
    s += arrow(827, 273, 918, 273, '1 chat', label_y=249)
    s += arrow(1093, 359, 1093, 444, 'many messages', label_x=1198, label_y=408)
    s += arrow(190, 335, 190, 444, 'optional owner', label_x=288, label_y=402, dashed=True)
    s += rect(675, 665, 855, 154, '#fff9ec', '#ecd2a0')
    s += txt(704, 708, 'ACCESS RULES', 24, 700, AMBER, 'start')
    s += lines(704, 746, ['API derives owner from validated token; never trusts a client user ID.',
                            'Read RLS follows auth user -> profile -> conversation -> messages.',
                            'Knowledge RPC allows shared rows or rows owned by requester.'], 19, 27, 500, INK, 'start')
    s += footer(4, 'The Edge database client is privileged: server-side account checks are essential alongside read RLS.')
    return svg(s)


def page5():
    s = header(5, 'Testing and evaluation', 'Existing automated checks are separate from proposed answer-quality measurement')
    s += rect(70, 170, 700, 624, '#eaf4fd', '#9bc7e5')
    s += txt(105, 218, 'EXISTING TESTS', 29, 700, BLUE, 'start')
    s += card(105, 246, 630, 118, 'Agent unit tests', ['mock embeddings, retrieval, web and model', 'cover model approval and weak-match search'], '#ffffff', '#bfd4e1', title_size=25)
    s += card(105, 385, 630, 118, 'API / auth tests', ['injected handlers + local HTTP integration', 'check account routing, profile and errors'], '#ffffff', '#bfd4e1', title_size=25)
    s += card(105, 524, 630, 118, 'Provider + frontend tests', ['mock Gemini transport / retries', 'mock Supabase Auth UI calls'], '#ffffff', '#bfd4e1', title_size=25)
    s += txt(113, 693, 'Logs: request ID, stage timing, error type.', 21, 600, BLUE, 'start')
    s += txt(113, 732, 'No measured retrieval or answer-quality score found.', 20, 700, AMBER, 'start')
    s += rect(828, 170, 702, 624, '#fff9ec', '#ecd2a0')
    s += txt(863, 218, 'PROPOSED EVALUATION', 29, 700, AMBER, 'start')
    s += card(865, 246, 630, 124, '10 labeled questions', ['4 correct-machine known answers', '3 wrong-machine; 3 unanswerable'], '#ffffff', '#ecd2a0', title_size=25)
    s += card(865, 391, 630, 144, 'Score retrieval', ['gold passage in top 4? -> hit@4', 'wrong machine excluded?'], '#ffffff', '#ecd2a0', title_size=25)
    s += card(865, 556, 630, 144, 'Score the answer', ['supported by cited guide passage?', 'clarifies / says unknown when needed?'], '#ffffff', '#ecd2a0', title_size=25)
    s += txt(873, 747, 'These are proposed checks, not production results.', 20, 700, AMBER, 'start')
    s += footer(5, 'A 0.55 similarity cutoff is a routing heuristic, not proof that an answer is correct.')
    return svg(s)


PAGES = [page1(), page2(), page3(), page4(), page5()]
for i, content in enumerate(PAGES, 1):
    (OUT / f'architecture-page-{i:02}.svg').write_text(content, encoding='utf-8')

deck = '''<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: 13.333333in 7.5in; margin: 0; }
html,body { margin:0; padding:0; background:white; }
.page { width:13.333333in; height:7.5in; break-after:page; overflow:hidden; }
.page:last-child { break-after:auto; }
.page img { display:block; width:100%; height:100%; }
</style></head><body>'''
deck += ''.join(f'<section class="page"><img src="architecture-page-{i:02}.svg"></section>' for i in range(1,6))
deck += '</body></html>'
(OUT / 'Tailor_AI_Assistant_Architecture.html').write_text(deck, encoding='utf-8')

notes = '''<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
@page { size: A4; margin: 14mm 16mm; }
body { margin:0; font: 11pt/1.38 Arial, sans-serif; color:#173047; }
h1 { font-size:22pt; margin:0 0 5mm; color:#173047; }
h2 { font-size:15pt; margin:8mm 0 2mm; color:#1769aa; }
h3 { font-size:11pt; margin:5mm 0 1mm; color:#087e80; }
p { margin:0 0 3mm; } .small { font-size:9pt; color:#4d6375; }
.box { border:1px solid #bfd4e1; border-radius:7px; padding:4mm; background:#f7fafc; }
.page { break-before:page; } .page:first-child { break-before:auto; }
code { font-family:Consolas, monospace; font-size:8.8pt; }
ul { margin:1mm 0 3mm 6mm; padding-left:4mm; } li { margin:1mm 0; }
</style></head><body>
<section class="page"><h1>Private walkthrough notes</h1><p class="small">Current main checkout | fictional demo question | repo evidence, not a claim about live production</p>
<h2>30-60 second opening</h2><div class="box"><p>Tailors often need a quick, practical answer while working at a sewing machine, and a generic AI answer can describe the wrong model. I built a Malayalam React chat assistant that keeps each signed-in tailor's machine profile and chat, searches machine-specific reference material in Postgres, and asks Gemini to turn the useful context into a clear answer. The web app calls a Deno Supabase Edge Function. The current code also has a guide-ingestion worker, though I cannot prove from this checkout that its new migration and schedule are live. My main design choice was to ground answers in a machine key while keeping a web-search fallback for gaps in the guide.</p></div>
<h2>Page 1 - Full architecture</h2><p>The browser gets a Supabase session and sends its token with chat text through the configured <code>/api</code> rewrite. The Edge API validates that token, resolves the account's saved machine and chat, retrieves matching chunks, then calls Gemini. The reply comes back as JSON to the React message list. Guide ingestion feeds the knowledge table separately; Express is not the configured web path.</p>
<p class="small"><b>Open live:</b> <code>web/src/screens/ChatScreen.jsx:293-341</code>; <code>web/src/api.js:15-21,141-162</code>; <code>vercel.json:4-16</code> or <code>web/netlify.toml:27-36</code>; <code>supabase/functions/api/index.ts:1-8</code>; <code>supabase/functions/_shared/auth.ts:19-57</code>; <code>supabase/functions/_shared/application/chatService.ts:45-94</code>.</p>
<h2>Page 2 - One question</h2><p>For “thread bunches under the fabric,” the server saves the text and reads recent history after account checks. The agent can first ask the tailor to confirm a similar guide model. Otherwise it embeds the question, requests at most four rows for the machine key, and uses the best cosine similarity to decide whether to include guide chunks. Below 0.55 or with no rows, it omits those chunks and tries web and YouTube; Gemini still generates the answer. That cutoff does not certify correctness.</p>
<p class="small"><b>Open live:</b> <code>supabase/functions/_shared/router.ts:455-547</code>; <code>supabase/functions/_shared/db.ts:50-79,107-120,142-180</code>; <code>supabase/functions/_shared/agent.ts:228-333,348-385</code>; <code>supabase/migrations/20261214120000_shared_machine_knowledge.sql:77-99</code>; <code>web/src/screens/ChatScreen.jsx:364-385</code>.</p></section>
<section class="page"><h1>Private walkthrough notes</h1><p class="small">Pages 3-5 and quick answers</p>
<h2>Page 3 - Ingestion and retrieval</h2><p>The checked-in Markdown is a compiled model-specific reference guide, not an official instruction manual. The older Node import script splits it at headings and embeds sections. New worker code can instead process uploaded or discovered guides: verify machine text, make overlapping chunks, embed each at 768 dimensions, and insert rows with machine identity and source metadata. At question time, SQL filters by exact normalized brand and model plus shared-or-owner access, then ranks candidates by cosine distance and limits to four. I cannot verify the new worker is deployed or that rows exist live.</p>
<p class="small"><b>Open live:</b> <code>server/knowledge/usha-quick-stitch-manual.md:1-22</code>; <code>server/src/scripts/ingestManual.js:19-63,119-157</code>; <code>supabase/functions/_shared/machineKnowledge.ts:192-237,240-264</code>; <code>supabase/functions/_shared/embedText768.ts:4-23,64-83</code>; <code>supabase/functions/_shared/db.ts:142-171</code>.</p>
<h2>Page 4 - Data and access</h2><p>An Auth user ID links to one profile in <code>users</code>, then one conversation and many messages. The Edge service chooses the conversation from the validated token, not a user ID supplied by the browser. Read RLS policies mirror this ownership chain. <code>machine_docs</code> has a nullable owner: shared rows or only requester-owned rows can pass the current search RPC. The Edge client is privileged, so its own identity checks matter.</p>
<p class="small"><b>Open live:</b> <code>supabase/migrations/20260817143220_create_tailor_assistant_schema.sql:5-51</code>; <code>supabase/migrations/20261118130022_enable_rls_on_public_app_tables.sql:1-4</code>; <code>supabase/migrations/20261119130504_multi_user_accounts_and_rls.sql:4-29,64-89</code>; <code>supabase/migrations/20261214120000_shared_machine_knowledge.sql:3-23,77-99</code>; <code>supabase/functions/_shared/infrastructure/supabaseClient.ts:7-19</code>.</p>
<h2>Page 5 - Testing and evaluation</h2><p>Unit tests inject fake retrieval, embeddings and Gemini responses to exercise guide confirmation and weak-match search. API tests use injected dependencies, including a local HTTP handler. Provider tests fake HTTP responses, and frontend Auth tests mock Supabase calls. These checks verify branches and contracts, not whether a real answer is supported by a real guide. I found no measured retrieval or generation-quality score. I would label ten questions and score hit@4, wrong-machine exclusion, answer support, and correct clarification or abstention.</p>
<p class="small"><b>Open live:</b> <code>supabase/functions/_shared/agent_test.ts:75-169</code>; <code>supabase/functions/_shared/api_integration_test.ts:6-83,133-143</code>; <code>supabase/functions/_shared/gemini_test.ts:5-53</code>; <code>web/src/services/auth/authService.test.js:28-99</code>; <code>supabase/functions/_shared/logger.ts:1-8</code>.</p></section>
<section class="page"><h1>Private walkthrough notes</h1><p class="small">Short interview answers and boundaries</p>
<h2>Why RAG?</h2><p>Because machine instructions should come from retrieved, model-relevant reference text instead of the model's memory alone. The answer prompt treats guide chunks as primary evidence, although fallback answers can still be less grounded.</p>
<h2>Why machine filtering?</h2><p>A similar symptom can require different steps on another model. The search uses a normalized brand-and-model key and excludes other machines before cosine ranking. A possible similar guide requires user confirmation before use.</p>
<h2>What happens when retrieval is weak?</h2><p>No result or a top similarity below 0.55 causes the agent to omit guide chunks and try optional web and YouTube search. Failed optional search yields empty results; the Gemini call still happens. The prompt asks for a clarifying question only when needed. There is no guaranteed abstention.</p>
<h2>How did you test it?</h2><p>I can point to mocked agent, API, Gemini and frontend Auth tests. They test behavior and isolation decisions, not live retrieval quality. My next evaluation would use four answerable same-machine questions, three wrong-machine questions and three unanswerable ones, with hand-labeled source passages and answer-support review. Those would be proposed metrics, not measured results.</p>
<h2>What I can and cannot claim</h2><ul><li><b>Current code:</b> React PWA, Deno Edge API, Supabase Auth, account-scoped chat, machine-keyed vector search, Gemini answer, optional search, and guide-worker code.</li><li><b>Separate legacy paths:</b> Express runtime and Baileys WhatsApp. WhatsApp uses a server token and sender-number conversation identity.</li><li><b>Not verified live:</b> active web host, deployed commit, new shared-knowledge migration, scheduled worker, guide rows, production usage or answer quality.</li><li><b>Not a PWA feature yet:</b> guide upload control. The signed-in API route exists in code.</li></ul>
<p class="small"><b>Open live:</b> <code>supabase/functions/_shared/agent.ts:138-180,279-385</code>; <code>supabase/functions/_shared/router.ts:239-282,497-547</code>; <code>server/src/index.js:43-59</code>; <code>whatsapp/src/index.js:14-37</code>; <code>DEPLOY.md:96-114</code>.</p></section>
</body></html>'''
(OUT / 'Tailor_AI_Private_Walkthrough_Notes.html').write_text(notes, encoding='utf-8')
print('Wrote 5 SVG diagram sources and 2 editable HTML print sources.')
