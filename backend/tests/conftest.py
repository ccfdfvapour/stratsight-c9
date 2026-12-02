import pytest
from fastapi.testclient import TestClient
from backend.main import create_app
from backend.models import Event


@pytest.fixture
def event():
    def make(kind="round_start", **details):
        values = {"id": "e1", "match_id": "test-match", "map": "Ascent", "round": 1, "time": 0, "type": kind}
        values.update(details)
        return Event(**values)
    return make


@pytest.fixture
def client(tmp_path):
    app = create_app(tmp_path / "test.sqlite", seed=False)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="module")
def demo_client(tmp_path_factory):
    app = create_app(tmp_path_factory.mktemp("demo") / "demo.sqlite")
    with TestClient(app) as test_client:
        yield test_client
