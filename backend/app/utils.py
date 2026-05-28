import csv
import hashlib
import io
import re
from typing import Any

from openpyxl import load_workbook


def now_iso_summary(text: str, limit: int = 240) -> str:
    compact = re.sub(r"\s+", " ", text).strip()
    return compact[:limit]


def make_job_fingerprint(title: str, company: str, city: str, jd: str, link: str = "") -> str:
    key = "|".join(
        [
            re.sub(r"\s+", "", title.lower()),
            re.sub(r"\s+", "", company.lower()),
            re.sub(r"\s+", "", city.lower()),
            link.strip().lower(),
            re.sub(r"\s+", "", jd[:300].lower()),
        ]
    )
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def parse_job_csv(content: bytes) -> list[dict[str, Any]]:
    text = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))
    return [normalize_job_row(row) for row in reader]


def parse_job_xlsx(content: bytes) -> list[dict[str, Any]]:
    wb = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    sheet = wb.active
    rows = list(sheet.iter_rows(values_only=True))
    if not rows:
        return []
    headers = [str(cell or "").strip() for cell in rows[0]]
    output = []
    for row in rows[1:]:
        raw = {headers[idx]: row[idx] for idx in range(min(len(headers), len(row)))}
        output.append(normalize_job_row(raw))
    return output


def normalize_job_row(row: dict[str, Any]) -> dict[str, Any]:
    aliases = {
        "title": ["title", "岗位", "岗位名称", "职位", "职位名称"],
        "company": ["company", "公司", "公司名称"],
        "city": ["city", "城市", "地点", "工作地点"],
        "direction": ["direction", "方向", "岗位方向"],
        "salary": ["salary", "薪资", "日薪"],
        "jd": ["jd", "JD", "描述", "岗位描述", "要求"],
        "link": ["link", "链接", "投递链接", "url", "URL"],
    }
    normalized: dict[str, Any] = {}
    for key, keys in aliases.items():
        value = ""
        for candidate in keys:
            if candidate in row and row[candidate] is not None:
                value = str(row[candidate]).strip()
                break
        normalized[key] = value
    if not normalized["title"]:
        normalized["title"] = "未命名岗位"
    if not normalized["jd"]:
        normalized["jd"] = normalized["title"]
    normalized["source"] = "import"
    return normalized
