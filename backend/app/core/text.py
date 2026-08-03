def short_name(name: str) -> str:
    """«Анна Смирнова» → «Анна С.» — для публичных отзывов."""
    parts = name.split()
    if len(parts) > 1 and parts[1]:
        return f"{parts[0]} {parts[1][0]}."
    return parts[0]
