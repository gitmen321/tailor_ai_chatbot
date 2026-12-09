-- Enable pgvector for RAG embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- Users (WhatsApp senders)
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  whatsapp_number text UNIQUE NOT NULL,
  name text,
  machine_brand text,
  machine_model text,
  preferred_language text DEFAULT 'ml',
  created_at timestamptz DEFAULT now()
);

-- Conversation sessions per user
CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at timestamptz DEFAULT now()
);

CREATE INDEX conversations_user_id_idx ON conversations(user_id);

-- Message history (text + optional media metadata)
CREATE TABLE messages (
  id bigserial PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  media_type text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX messages_conversation_id_created_at_idx
  ON messages(conversation_id, created_at DESC);

-- RAG knowledge base: chunked machine manual
CREATE TABLE machine_docs (
  id bigserial PRIMARY KEY,
  machine_model text NOT NULL,
  content text NOT NULL,
  embedding vector(768),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX machine_docs_machine_model_idx ON machine_docs(machine_model);

CREATE INDEX machine_docs_embedding_ivfflat_idx
  ON machine_docs
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- RAG similarity search (cosine distance)
CREATE OR REPLACE FUNCTION match_machine_docs(
  query_embedding vector(768),
  match_machine_model text,
  match_count int DEFAULT 4
)
RETURNS TABLE (
  id bigint,
  content text,
  similarity float
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    md.id,
    md.content,
    1 - (md.embedding <=> query_embedding) AS similarity
  FROM machine_docs md
  WHERE md.machine_model = match_machine_model
  ORDER BY md.embedding <=> query_embedding
  LIMIT match_count;
$$;;
