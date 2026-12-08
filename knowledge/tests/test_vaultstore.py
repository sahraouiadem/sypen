"""The VaultStore contract, on the test-only memory backend always and on the real PostgreSQL backend when
EM_TEST_PG_DSN is set (the compose `postgres`; each test gets a fresh database, dropped afterwards):

    set EM_TEST_PG_DSN=postgresql://energymind:<POSTGRES_PASSWORD>@127.0.0.1:5432/energymind
"""
from __future__ import annotations

import os
import uuid

import pytest

from energymind_knowledge.cardvault import GENESIS, verify_chain
from energymind_knowledge.vaultstore import MemoryVaultStore, PostgresVaultStore, VaultUnavailable

PG = os.environ.get("EM_TEST_PG_DSN")


@pytest.fixture(params=["memory", pytest.param("postgres", marks=pytest.mark.skipif(not PG, reason="EM_TEST_PG_DSN not set"))])
def store(request):
    if request.param == "memory":
        s = MemoryVaultStore()
        s.setup()
        yield s
        return
    import psycopg
    name = "t_vault_" + uuid.uuid4().hex[:10]
    with psycopg.connect(PG, autocommit=True) as conn:
        conn.execute(f'CREATE DATABASE "{name}"')
    try:
        s = PostgresVaultStore(PG.rsplit("/", 1)[0] + "/" + name)
        s.setup()
        s.setup()                                    # idempotent
        yield s
    finally:
        with psycopg.connect(PG, autocommit=True) as conn:
            conn.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')


def card_row(cid="N-1"):
    return {"card_id": cid, "version": 1, "origin": "tunis-feeder", "sealed": {"ciphertext": "x"}, "status": "sealed",
            "fingerprint": "ab", "equipment_class": "meter_1ph", "k": 3, "valid_until": "2027-06-01",
            "candidate_id": "K-1", "created_at": "2026-12-08T09:30:00+00:00"}


def test_cards_are_stored_once_and_updated_in_place(store):
    assert store.card_put(card_row()) is True and store.card_put(card_row()) is False
    assert store.card_get("N-1")["sealed"] == {"ciphertext": "x"} and store.card_get("nope") is None
    store.card_update("N-1", status="revoked", revoked_reason="why")
    assert store.card_get("N-1")["status"] == "revoked" and [c["card_id"] for c in store.card_list()] == ["N-1"]
    store.card_set_sealed("N-1", {"ciphertext": "y"})
    assert store.card_get("N-1")["sealed"] == {"ciphertext": "y"}
    with pytest.raises(ValueError):
        store.card_update("N-1", sealed={})


def test_candidates(store):
    row = {"candidate_id": "K-1", "status": "pending", "body": {"a": 1}, "reason": "", "created_at": "2026-12-08T09:30:00+00:00"}
    assert store.candidate_put(row) is True and store.candidate_put(row) is False
    store.candidate_update("K-1", status="refused", reason="k")
    assert store.candidate_get("K-1")["status"] == "refused" and store.candidate_list("pending") == []
    assert len(store.candidate_list()) == 1


def test_the_ledger_is_a_chain_and_an_out_of_band_edit_breaks_it(store):
    rows = [store.ledger_append({"event": "read", "card_id": f"N-{i}", "ts": "2026-12-08T09:30:00+00:00"}) for i in range(3)]
    assert [r["idx"] for r in rows] == [0, 1, 2] and rows[0]["prev_hash"] == GENESIS
    assert verify_chain(store.ledger_rows()) is None
    store.ledger_tamper(1)
    assert verify_chain(store.ledger_rows()) == 1


def test_the_ledger_refuses_raw_data(store):
    with pytest.raises(ValueError):
        store.ledger_append({"event": "read", "card_id": "N-1", "samples": [1.0]})


def test_alerts_are_listed_acknowledged_and_counted(store):
    a = store.alert_add({"kind": "integrity", "severity": "critical", "card_id": "N-1", "reader_site": "x",
                         "reason": "r", "outcome": "TAMPERED", "count": 1, "created_at": "2026-12-08T09:30:00+00:00"})
    assert a["id"] and store.alert_get(a["id"])["acked_at"] is None and len(store.alert_list(open_only=True)) == 1
    store.alert_update(a["id"], count=2, acked_at="2026-12-08T10:00:00+00:00", acked_by="tech_manager")
    assert store.alert_get(a["id"])["count"] == 2 and store.alert_list(open_only=True) == []


def test_a_dsn_that_is_not_postgres_is_refused_and_an_unreachable_one_says_so():
    with pytest.raises(ValueError):
        PostgresVaultStore("sqlite:///x.db")
    with pytest.raises(VaultUnavailable):
        PostgresVaultStore("postgresql://nobody:x@127.0.0.1:1/none", connect_timeout_s=1).setup()


@pytest.mark.skipif(not PG, reason="EM_TEST_PG_DSN not set")
def test_postgres_refuses_ledger_edits_outside_the_demo(store):
    if isinstance(store, MemoryVaultStore):
        pytest.skip("the trigger is PostgreSQL's")
    import psycopg
    store.ledger_append({"event": "read", "card_id": "N-1", "ts": "2026-12-08T09:30:00+00:00"})
    for sql in ("UPDATE noosphere.ledger SET hash = 'x'", "DELETE FROM noosphere.ledger"):
        with psycopg.connect(store.dsn) as conn, pytest.raises(psycopg.errors.RaiseException):
            conn.execute(sql)
    assert verify_chain(store.ledger_rows()) is None and len(store.ledger_rows()) == 1
