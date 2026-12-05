class CivicSpike:
    @staticmethod
    def classify(text: str) -> str:
        t = text.lower()
        if "pothole" in t:
            return "POTHOLE"
        if "garbage" in t or "trash" in t:
            return "GARBAGE"
        return "OTHER"

    @staticmethod
    def severity(text: str) -> int:
        return 4 if "deep" in text.lower() else 2

    @staticmethod
    def similarity(a: str, b: str) -> float:
        ta, tb = set(a.lower().split()), set(b.lower().split())
        return len(ta & tb) / len(ta | tb) if (ta | tb) else 0.0
