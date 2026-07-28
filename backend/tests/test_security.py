from datetime import timedelta

import pytest
from jose import JWTError

from app.core.security import (
    hash_password, verify_password, create_token, decode_token,
)


def test_password_hash_roundtrip():
    h = hash_password("secret123")
    assert h != "secret123"
    assert verify_password("secret123", h)
    assert not verify_password("wrong", h)


def test_jwt_roundtrip():
    token = create_token(42, "access", timedelta(minutes=5))
    payload = decode_token(token)
    assert payload["sub"] == "42"
    assert payload["kind"] == "access"


def test_jwt_rejects_garbage():
    with pytest.raises(JWTError):
        decode_token("not-a-token")
