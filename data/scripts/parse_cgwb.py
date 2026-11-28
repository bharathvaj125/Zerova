"""Extract district-wise stage of groundwater extraction from the CGWB Telangana 2024 report.

Source: CGWB, "Dynamic Ground Water Resources of Telangana State, 2024" (January 2025),
Annexure-II "District-wise ground water resources availability, utilization and stage of extraction".
https://cgwb.gov.in/cgwbpnm/publication-detail/1541   (PDF: https://cgwb.gov.in/cgwbpnm/download/1541)

Writes data/templates/groundwater_manual.csv (read by build_frozen.py).
Run from repo root:  backend/.venv/Scripts/python data/scripts/parse_cgwb.py
"""
import csv
import re
import urllib.request
from datetime import date
from pathlib import Path

import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
PDF = ROOT / "raw" / "cgwb_1541.pdf"
URL = "https://cgwb.gov.in/cgwbpnm/download/1541"
SOURCE = "https://cgwb.gov.in/cgwbpnm/publication-detail/1541"
OUT = ROOT / "templates" / "groundwater_manual.csv"

# CGWB district names -> geoBoundaries district names used in districts.geojson
ALIASES = {
    "Bhadradri Kothagudem": "Bhadradri", "Hanumakonda": "Warangal (U)", "Warangal": "Warangal (R)",
    "Jayashankar Bhupalapally": "Jayashankar", "Jogulamba Gadwal": "Jogulamba",
    "Komarambheem Asifabad": "Komaram Bheem", "Medchal Malkajgiri": "Medchal", "Mulug": "Mulugu",
    "Yadadri Bhuvanagiri": "Yadadri Bhongiri", "Rajanna Siricilla": "Rajanna Sircilla", "Peddapalle": "Peddapalli",
}
ROW = re.compile(r"^(\d{1,2})\s+([A-Za-z][A-Za-z .()-]*?)\s+((?:[\d.]+\s+){13}[\d.]+)\s*$")


def category(stage: float) -> str:
    return "safe" if stage <= 70 else "semi_critical" if stage <= 90 else "critical" if stage <= 100 else "over_exploited"


def main():
    if not PDF.exists():
        req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0 zerova-data-pipeline"})
        with urllib.request.urlopen(req, timeout=300) as r:
            PDF.write_bytes(r.read())
    rows = []
    with pdfplumber.open(PDF) as pdf:
        for page in pdf.pages:
            text = page.extract_text() or ""
            if "Annexure-II" not in text or "District-wise" not in text:
                continue
            for line in text.splitlines():
                m = ROW.match(line.strip())
                if not m:
                    continue
                name, numbers = m.group(2).strip(), m.group(3).split()
                stage = float(numbers[-1])
                rows.append({"district": ALIASES.get(name, name), "cgwb_name": name,
                             "stage_of_extraction_pct": stage, "category": category(stage),
                             "net_availability_ham": float(numbers[-2]),
                             "assessment_year": 2024, "source_url": SOURCE, "date_checked": date.today().isoformat()})
    if not rows:
        raise SystemExit("Annexure-II table not found")
    with OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} districts written to {OUT.name}")
    for r in sorted(rows, key=lambda r: -r["stage_of_extraction_pct"])[:5]:
        print(f"  {r['cgwb_name']}: {r['stage_of_extraction_pct']}% ({r['category']})")


if __name__ == "__main__":
    main()
