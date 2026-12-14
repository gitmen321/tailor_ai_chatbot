# Tailor AI Assistant: live interview diagrams

The screen-share pack is available as the [five-page architecture PDF](Tailor_AI_Assistant_Architecture.pdf) and [private walkthrough notes PDF](Tailor_AI_Private_Walkthrough_Notes.pdf). Its editable print sources are [architecture HTML](Tailor_AI_Assistant_Architecture.html), [notes HTML](Tailor_AI_Private_Walkthrough_Notes.html), and the five `architecture-page-*.svg` diagrams. The overview is embedded in the [project README](../../README.md#architecture-and-security).

**Scope:** Current `main` checkout inspected read-only on 14 December 2026. The working tree was clean at inspection. These diagrams describe repository code and deployment configuration; they do not prove which migration, function, guide rows, or scheduler are live in production. The example user and machine are fictional.

Open the Mermaid sources in this order: [architecture](01-architecture.mmd), [request sequence](02-request-sequence.mmd), [chat data model](03-chat-data-model.mmd), [deployment boundaries](04-deployment-boundaries.mmd). Each source requests a light theme. The main flow uses seven large boxes for screen sharing.

**SVG previews:** [architecture](01-architecture.svg), [sequence](02-request-sequence.svg), [data model](03-chat-data-model.svg), [deployment](04-deployment-boundaries.svg). They were produced by the included offline [render script](render_svg.py) as equivalent layouts, because Mermaid CLI is not installed here. The SVG files were XML-validated and visually checked in a local headless browser. The `.mmd` files remain the editable source; after changing them, update the offline previews to match. Mermaid CLI rendering itself was not available to verify.

## 1. Architecture and data flow

**Diagram:** [01-architecture.mmd](01-architecture.mmd)

**Say this (about 45 seconds):** “A tailor needs a practical answer to a machine question in Malayalam. The React PWA sends the question and a Supabase Auth token through the web host’s `/api` rewrite to a Deno Edge Function. The API validates the account, loads that account’s profile and recent chat, embeds the question, and searches model-matched knowledge in Postgres with pgvector. It sends useful context to Gemini and returns the answer to the chat screen. Search providers can add context when retrieval is weak. The trade-off is that fallback coverage is wider, but its advice is less firmly grounded in a machine guide.”

**Likely follow-ups:**

1. **Is `machine_docs` a separate vector database?** No. It is a Postgres table with a `vector(768)` column and a cosine index; the diagram separates it only to make its role clear.
2. **Does Gemini search the database?** No. Edge code creates the query embedding, calls a Postgres RPC, builds the prompt, and then calls Gemini for the answer.

**Open these exact lines:** `web/src/screens/ChatScreen.jsx:293-341` (`handleSend` and rendering); `web/src/api.js:15-21,141-162` (bearer token and POST); `vercel.json:4-16` or `web/netlify.toml:27-36` (rewrite); `supabase/functions/api/index.ts:1-8` (Deno entry); `supabase/functions/_shared/auth.ts:19-57` (token validation); `supabase/functions/_shared/agent.ts:268-281,326-385` (retrieval and answer); `supabase/migrations/20260817143220_create_tailor_assistant_schema.sql:38-51` (vector column and index).

## 2. One question and the weak-match branch

**Diagram:** [02-request-sequence.mmd](02-request-sequence.mmd)

**Example:** A fictional `SampleSew S-100` owner asks, “എന്റെ മെഷീനിൽ സൂചി പൊട്ടുന്നു; ആദ്യം എന്ത് പരിശോധിക്കണം?” The weak-match branch illustrates the code path; it is not a claim about live guide contents or a measured score.

**Say this (about 55 seconds):** “A tailor wants to know why a needle keeps breaking. The UI posts the question with the account token, and the Edge API verifies the account before finding its profile and conversation. It saves the question and loads recent messages. After the client-record check, the agent checks known guide labels, embeds the question, and asks Postgres for the top four matching chunks. If there is no chunk or the best similarity is below `0.55`, it omits weak chunks and tries web and YouTube search. Gemini writes the reply and the UI displays it. The trade-off is that the model may still answer when external search returns no useful evidence.”

**Likely follow-ups:**

1. **What does `4` mean?** It is the maximum number of retrieved chunks, not a similarity score. The `0.55` value is the agent’s weak-match cutoff.
2. **Is the question stored as a vector?** Normally no. Its text is saved in `messages`; its query vector is used for that search. Separately, a verified web-derived answer may be embedded and saved as a learned knowledge row.

**Open these exact lines:** `supabase/functions/_shared/router.ts:455-547` (chat identity and dispatch); `supabase/functions/_shared/application/chatService.ts:45-79,80-94` (question/history/reply persistence); `supabase/functions/_shared/application/clientChatService.ts:54-71` (intent classifier); `supabase/functions/_shared/embedText768.ts:4-23` (768-dimensional query vector); `supabase/functions/_shared/db.ts:142-180` (knowledge RPC); `supabase/migrations/20261214120000_shared_machine_knowledge.sql:77-99` (model-key filter and cosine ordering); `supabase/functions/_shared/agent.ts:279-333,348-385` (weak match, optional search, generation); `web/src/screens/ChatScreen.jsx:324-359,505-535` (reply and error display).

**One other branch to mention if asked:** If the profile name resembles a known manual label, the agent can ask the user to confirm that guide before embedding or retrieval (`supabase/functions/_shared/agent.ts:230-268`; `web/src/screens/ChatScreen.jsx:364-385`).

## 3. Chat data model

**Diagram:** [03-chat-data-model.mmd](03-chat-data-model.mmd)

**Say this (about 40 seconds):** “A tailor needs private chat history and machine-specific guidance. The Auth user ID connects to one profile row in `users`. That row has at most one conversation, and the conversation has many messages. Knowledge lives in `machine_docs`: a row has content, an embedding, a machine key made from brand and model, and an optional owner for account-private legacy rows. The SQL search accepts shared knowledge or the requester’s own rows for the machine key. The trade-off is that the Edge API uses a privileged database client, so server-side identity checks remain essential even with RLS policies.”

**Likely follow-ups:**

1. **How can one account see only its own chat?** The Edge API derives the account ID from the validated token, resolves that account’s conversation, and the SQL migration also defines ownership-based read policies for profiles, conversations, and messages.
2. **Why is `owner_auth_user_id` nullable in `machine_docs`?** Null represents shared knowledge; a populated owner represents a private row. The current shared-search RPC allows shared rows and only rows owned by the requesting account.

**Open these exact lines:** `supabase/migrations/20260817143220_create_tailor_assistant_schema.sql:5-51` (base tables and vector); `supabase/migrations/20261119130504_multi_user_accounts_and_rls.sql:4-29,64-89` (Auth link, one conversation per user, read policies); `supabase/migrations/20261214120000_shared_machine_knowledge.sql:3-23,77-99` (machine key, nullable owner search); `supabase/functions/_shared/db.ts:46-79,82-139,142-171` (profile/conversation/messages/search); `supabase/functions/_shared/infrastructure/supabaseClient.ts:7-19` (privileged server client).

## 4. Deployment boundaries and background knowledge ingestion

**Diagram:** [04-deployment-boundaries.mmd](04-deployment-boundaries.mmd)

**Say this (about 50 seconds):** “A tailor needs the chat to answer quickly, while adding a guide can take longer. The web PWA is configured for Vercel or Netlify, with `/api` rewritten to a Supabase Edge API. A separate Edge worker handles guide jobs: it reads an uploaded file from private storage or discovers a guide URL, extracts text, chunks and embeds it, then writes `machine_docs`. The deployment guide describes a scheduled worker call, but I have not verified that the scheduler or new migration is live. The trade-off is that asynchronous ingestion keeps chat responsive, but adds job status and deployment coordination.”

**Likely follow-ups:**

1. **Can users upload a guide in the PWA today?** The Edge API has a signed-in upload endpoint, but the current PWA has no upload control. The repository cannot prove the route or worker is deployed.
2. **Is WhatsApp or Express serving this web app?** The configured web rewrite targets the Deno Edge API. Express remains a separate Node runtime, and Baileys WhatsApp is a separate process that can call a chat API with a server-only token; neither is the demonstrated PWA path.

**Open these exact lines:** `vercel.json:4-16`; `web/netlify.toml:27-36`; `supabase/config.toml:4-10` (function declarations); `supabase/functions/_shared/router.ts:239-282` (upload route); `supabase/functions/_shared/application/profileService.ts:12-21` (queue discovery on profile save); `supabase/functions/_shared/machineKnowledge.ts:22-35,38-83,192-237,240-264` (jobs and ingestion); `supabase/functions/machine-knowledge-worker/index.ts:1-18` (worker entry); `supabase/migrations/20261214120000_shared_machine_knowledge.sql:25-58,60-75` (job table, private bucket, claim function); `DEPLOY.md:96-114` (deployment and scheduling instructions); `server/src/index.js:43-59` and `whatsapp/src/index.js:14-37` (separate paths).

## Current, separate, and unverified

- **Current checkout:** React PWA, Deno chat API, account-scoped chat and vector retrieval, optional external search, plus code for guide jobs and a worker. The `main` branch was clean when inspected.
- **Separate/legacy:** `server/src/index.js` is an Express runtime and `whatsapp/src/index.js` is a Baileys integration. The web host rewrite does not point to Express.
- **Unverified in production:** Which frontend host is active, which commit is deployed, whether the new shared-knowledge migration and worker schedule were applied, and which guide rows currently exist. Do not present the deployment diagram’s scheduler as observed running infrastructure.
