from cryptography.fernet import Fernet

from app.config import settings

fernet = Fernet(settings.fernet_key.encode())


def encrypt_text(plain: str) -> str:
    return fernet.encrypt(plain.encode()).decode()


def decrypt_text(token: str) -> str:
    return fernet.decrypt(token.encode()).decode()
