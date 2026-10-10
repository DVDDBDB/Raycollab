import re

PATTERNS = [
    ("email", "medium", re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+", re.I)),
    ("email", "medium", re.compile(r"\b[\w.+-]+\s*[\[(]\s*at\s*[\])]\s*[\w-]+\s*[\[(]?\s*(dot|\.)\s*[\])]?\s*(com|in|net|org|io|co)\b", re.I)),
    ("phone", "medium", re.compile(r"(?<![\w])\+?\d[\d\s().-]{7,}\d(?![\w])")),
    ("messaging_app", "medium", re.compile(r"\b(whats\s?app|wa\.me|telegram|t\.me/\S*|signal app|wechat|skype|viber)\b", re.I)),
    ("payment_link", "high", re.compile(
        r"(\b[\w.-]+@(okaxis|oksbi|okhdfcbank|okicici|ybl|paytm|upi|apl|ibl)\b|\b(paypal(\.me)?|venmo|cash\s?app|upi\s?id|gpay|google pay|phonepe|paytm|zelle|wise\.com|revolut|iban|swift code|usdt|btc wallet|crypto wallet)\b)",
        re.I)),
    ("off_platform", "high", re.compile(
        r"\b(outside (of )?(the )?(platform|app|raycollab)|off[- ]?platform|pay (me )?directly|deal directly|avoid (the )?(fees?|commission)|skip (the )?(platform|raycollab|fees?))\b",
        re.I)),
    ("external_link", "low", re.compile(r"(https?://|www\.)\S+", re.I)),
]

MASK_TYPES = {"email", "phone", "messaging_app", "payment_link"}
SEVERITY_RANK = {"low": 1, "medium": 2, "high": 3}
SUSPICIOUS = re.compile(r"\b(call|text me|ping|reach me|contact|number|directly|outside|whats|mail|gmail|dm me|digits)\b", re.I)
MASK_LABEL = "[contact hidden by RayCollab]"


def detect_contact(text):
    found = []
    for kind, severity, rx in PATTERNS:
        for m in rx.finditer(text or ""):
            if kind == "phone" and len(re.sub(r"\D", "", m.group(0))) < 9:
                continue
            found.append({"type": kind, "severity": severity, "span": [m.start(), m.end()]})
    return found


def max_severity(found):
    if not found:
        return None
    return max((f["severity"] for f in found), key=lambda s: SEVERITY_RANK[s])


def mask_text(text, found):
    spans = sorted([f["span"] for f in found if f["type"] in MASK_TYPES])
    merged = []
    for s, e in spans:
        if merged and s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    for s, e in reversed(merged):
        text = text[:s] + MASK_LABEL + text[e:]
    return text


def summarize_types(found):
    return sorted({f["type"] for f in found})
