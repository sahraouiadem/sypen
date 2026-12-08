"""Only used by the opt-in PostgreSQL run (EM_TEST_PG_DSN, see env.py): release the last test's checkpoint
connections and databases, so a full suite never exhausts the server's connections."""
from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

# the knowledge package (sealed cards) and the contracts from THIS checkout, whatever an editable install points at
for _pkg in ("contracts", "knowledge"):
    _p = str(Path(__file__).resolve().parents[2] / _pkg)
    if _p not in sys.path:
        sys.path.insert(0, _p)


@pytest.fixture(autouse=True)
def _postgres_cleanup():
    yield
    if os.environ.get("EM_TEST_PG_DSN"):
        import env
        env.release_pg()
