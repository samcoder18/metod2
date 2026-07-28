from app.core.encryption import decrypt_text, encrypt_text


def test_encrypt_decrypt_roundtrip():
    blob = encrypt_text("боли в пояснице")
    assert blob != "боли в пояснице"
    assert "боли" not in blob
    assert decrypt_text(blob) == "боли в пояснице"
