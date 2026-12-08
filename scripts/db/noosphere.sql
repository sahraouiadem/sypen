-- The Noosphere vault: sealed cards, the hash-chained ledger, security alerts (sypen design: secure Noosphere cards).
-- Applied idempotently by the agent service at start (energymind_knowledge.vaultstore.PostgresVaultStore.setup):
-- every statement is CREATE ... IF NOT EXISTS, so running it twice changes nothing.
--
-- cards      sealed envelopes only (ciphertext, signature, wrapped keys, content hash): never the card in the clear
-- candidates reduced candidate cards waiting for a client or STEG-operator decision (no house id, no timestamp)
-- ledger     append-only and hash-chained: hash = sha256(prev_hash + canonical body); events are publish, read,
--            denied, revoke, tamper_detected. A body names an event, a card id and a site, never card content.
-- alerts     what the technical manager is told: integrity and unauthorized_access

CREATE SCHEMA IF NOT EXISTS noosphere;

CREATE TABLE IF NOT EXISTS noosphere.cards (
    card_id        text PRIMARY KEY,
    version        integer NOT NULL,
    origin         text NOT NULL,
    sealed         jsonb NOT NULL,
    status         text NOT NULL DEFAULT 'sealed',      -- sealed | quarantined | revoked
    fingerprint    text NOT NULL,                       -- of the origin's signing key
    equipment_class text,
    k              integer,
    valid_until    date,
    candidate_id   text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    revoked_reason text
);

CREATE TABLE IF NOT EXISTS noosphere.candidates (
    candidate_id text PRIMARY KEY,
    status       text NOT NULL DEFAULT 'pending',       -- pending | approved | declined | refused
    body         jsonb NOT NULL,
    reason       text NOT NULL DEFAULT '',
    created_at   timestamptz NOT NULL DEFAULT now(),
    decided_at   timestamptz
);

CREATE TABLE IF NOT EXISTS noosphere.ledger (
    idx        bigint PRIMARY KEY,
    body       jsonb NOT NULL,
    prev_hash  text NOT NULL,
    hash       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS noosphere.alerts (
    id          bigserial PRIMARY KEY,
    kind        text NOT NULL,                          -- integrity | unauthorized_access
    severity    text NOT NULL,
    card_id     text NOT NULL,
    reader_site text NOT NULL,
    reason      text NOT NULL,
    outcome     text NOT NULL,
    count       integer NOT NULL DEFAULT 1,
    created_at  timestamptz NOT NULL DEFAULT now(),
    acked_at    timestamptz,
    acked_by    text
);

CREATE INDEX IF NOT EXISTS alerts_open ON noosphere.alerts (acked_at) WHERE acked_at IS NULL;

-- The ledger is append-only in the database too: UPDATE and DELETE are refused, except inside the transaction of the
-- audited admin demo "edit a ledger row" (vaultstore.ledger_tamper sets noosphere.demo_tamper = on for itself only).
CREATE OR REPLACE FUNCTION noosphere.ledger_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF coalesce(current_setting('noosphere.demo_tamper', true), '') = 'on' THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'noosphere.ledger is append-only (% refused)', TG_OP;
END $$;
CREATE OR REPLACE TRIGGER ledger_append_only BEFORE UPDATE OR DELETE ON noosphere.ledger
    FOR EACH ROW EXECUTE FUNCTION noosphere.ledger_append_only();
