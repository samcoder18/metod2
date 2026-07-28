"""Простой in-memory rate-limit (один процесс, MVP). Не потокобезопасен строго,
но для антиспама на публичной записи достаточно."""

import time


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, list[float]] = {}

    def check(self, key: str, limit: int, window_sec: int) -> bool:
        """True — запрос разрешён, False — лимит превышен."""
        now = time.monotonic()
        hits = [t for t in self._hits.get(key, []) if now - t < window_sec]
        if len(hits) >= limit:
            self._hits[key] = hits
            return False
        hits.append(now)
        self._hits[key] = hits
        return True


booking_limiter = RateLimiter()
