"""Build VitalCare's read-only medicine reference snapshot from official inputs.

Pass the FDA NDC text archive and the India NLEM 2022 PDF. Requires pdfplumber
and Pillow. The import does not open the VitalCare inventory database.
"""

import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
from datetime import date
from io import BytesIO, TextIOWrapper
from pathlib import Path
import re
import sqlite3
from urllib.parse import quote
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET
from zipfile import ZipFile

import pdfplumber
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
DAILYMED = "https://dailymed.nlm.nih.gov/dailymed"
NS = {"spl": "urn:hl7-org:v3"}
PACKAGE_CODE = re.compile(r"\b[0-9]{4,5}-[0-9]{3,4}-[0-9]{1,2}\b")
PRODUCT_TYPES = {"HUMAN OTC DRUG", "HUMAN PRESCRIPTION DRUG"}
ALIASES = (("paracetamol", "acetaminophen"), ("salbutamol", "albuterol"), ("levothyroxine", "thyroxine"))
# These official labels seed the image collection. A picture is imported only
# if the SPL panel ties it to one active FDA package code in the source archive.
LABEL_IDS = (
    "3f653262-b931-7d42-e063-6394a90adddd", "4961695d-72f3-533a-e063-6294a90a5a29",
    "201b860d-dc3c-4380-affa-e757bf2103cf", "42321456-d7dd-3b51-e063-6394a90ac292",
    "103d109d-f520-409c-8da2-eb6b0fbec891", "b165db38-b302-4220-8627-77cb07bb078c",
    "f4c1f9fd-2d32-71d3-e053-2a95a90a3ba4", "1a665e64-9f30-be37-4a83-38789f1f1e89",
    "1f01c10a-9434-91a4-2ee4-352315a6b610", "cd3060a5-3b90-42e4-89cd-3b620859045f",
    "5be198b8-396e-4b44-8819-e2e3b5d2ad0e", "cd50b9bc-fba0-4574-8585-7a6514d85b05",
    "583dac53-65e7-4710-912a-ecd89d07ad03", "0230a3c3-34cf-478b-88c3-4d96e5300018",
    "412fc3f4-d9e0-49c5-b042-a6010aea7e5e", "abe173cc-1579-43a5-b12d-a31958d0a539",
    "61a9829b-4792-4caa-b75a-b84812f28d4a", "99103779-6d2f-4e4b-9b7f-0b24d7c6bf4e",
    "3e4f0f03-438b-ddfb-e063-6294a90adb38", "3a4afd36-dffa-44a1-9d09-e93cf66053bf",
    "afb4149a-0714-4a85-b9e8-2379a8e6a302", "4adc198e-39d8-4b3e-bfa4-278aaf4064ae",
    "47424822-14a1-48e0-a62d-df34fe685726", "4be76756-4114-4d50-a36c-fd410f6c773d",
    "1346631f-e6db-4c5c-a6af-5aa7b80a011d", "14124e56-77ba-426d-8f5a-dbe42eda1a20",
    "ecab983e-6ed8-4440-b7b4-7ac4bf39b26c", "d57720ab-9f83-4da9-a57f-0d55e00a605c",
    "ded0df8b-1813-4595-ac2b-5499704bfd48", "27a9b531-f0fd-44ee-b197-ac4b7d64b30c",
)


def search_text(*fields):
    text = " ".join(fields).lower()
    for left, right in ALIASES:
        if re.search(rf"\b(?:{left}|{right})\b", text):
            text += f" {left} {right}"
    return text


def india_rows(pdf_path):
    entries = {}
    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages[85:101]:
            current = None
            for line in page.extract_text().splitlines():
                line = line.strip()
                item = re.match(r"(\d+)\.\s+(.+)", line)
                if item:
                    current = int(item[1])
                    if current in entries:
                        raise ValueError(f"Duplicate NLEM item number {current}")
                    entries[current] = item[2]
                elif current is not None and line and not line.isdigit():
                    entries[current] += " " + line
    if set(entries) != set(range(1, 385)):
        raise ValueError("NLEM source must contain items 1 through 384")
    return [(f"IN-{index}", "IN", name, "", "", "", "", "", search_text(name))
            for index, name in entries.items()]


def archive_rows(archive, file):
    with archive.open(file) as raw, TextIOWrapper(raw, encoding="cp1252", errors="replace", newline="") as stream:
        yield from csv.DictReader(stream, delimiter="\t", quoting=csv.QUOTE_NONE)


def us_rows(zip_path):
    today = date.today().strftime("%Y%m%d")

    def active(row):
        end = row["ENDMARKETINGDATE"]
        return row["NDC_EXCLUDE_FLAG"] == "N" and (not end or end >= today)

    with ZipFile(zip_path) as archive:
        timestamp = date(*archive.getinfo("product.txt").date_time[:3]).isoformat()
        products = {}
        for row in archive_rows(archive, "product.txt"):
            if row["PRODUCTTYPENAME"] not in PRODUCT_TYPES or not active(row):
                continue
            code = row["PRODUCTNDC"]
            name = " ".join(part for part in (row["PROPRIETARYNAME"], row["PROPRIETARYNAMESUFFIX"]) if part)
            generic = row["NONPROPRIETARYNAME"]
            labeler = row["LABELERNAME"]
            form = row["DOSAGEFORMNAME"]
            strengths = row["ACTIVE_NUMERATOR_STRENGTH"].split(";")
            units = row["ACTIVE_INGRED_UNIT"].split(";")
            strength = " + ".join(f"{value.strip()} {unit.strip()}".strip()
                                  for value, unit in zip(strengths, units) if value.strip())
            kind = "U.S. OTC listing" if row["PRODUCTTYPENAME"] == "HUMAN OTC DRUG" else "U.S. prescription listing"
            products[code] = (code, "US", name, generic, labeler, form, strength, kind,
                              search_text(code, name, generic, labeler, form, strength))
        packages = {row["NDCPACKAGECODE"]: row for row in archive_rows(archive, "package.txt")
                    if row["PRODUCTNDC"] in products and active(row)}
    if len(products) < 10000:
        raise ValueError("The FDA archive contains too few active product rows")
    return products, packages, timestamp


def fetch(url, limit):
    request = Request(url, headers={"User-Agent": "VitalCare reference catalog importer/1.0"})
    with urlopen(request, timeout=20) as response:
        body = response.read(limit + 1)
    if len(body) > limit:
        raise ValueError("DailyMed response exceeded the download limit")
    return body


def verified_panels(label_id, packages, asset_dir):
    root = ET.fromstring(fetch(f"{DAILYMED}/services/v2/spls/{label_id}.xml", 12_000_000))
    if root.find("spl:setId", NS).get("root") != label_id:
        return []
    media = {}
    for item in root.findall(".//spl:observationMedia", NS):
        reference = item.find("spl:value/spl:reference", NS)
        if reference is not None:
            media[item.get("ID")] = reference.get("value", "")
    matches = []
    for section in root.findall(".//spl:section", NS):
        code = section.find("spl:code", NS)
        text = section.find("spl:text", NS)
        if code is None or code.get("code") != "51945-4" or text is None:
            continue
        codes = set(PACKAGE_CODE.findall(" ".join(text.itertext())))
        images = {item.get("referencedObject") for item in text.findall(".//spl:renderMultiMedia", NS)}
        if len(codes) != 1 or len(images) != 1:
            continue
        package_code = next(iter(codes))
        package = packages.get(package_code)
        filename = media.get(next(iter(images)), "")
        if not package or not re.fullmatch(r"[\w .-]+\.(?:jpe?g|png)", filename, re.I):
            continue
        local = f"{package_code}-{label_id[:8]}.webp"
        url = f"{DAILYMED}/image.cfm?setid={label_id}&name={quote(filename)}"
        path = asset_dir / local
        if not path.exists():
            with Image.open(BytesIO(fetch(url, 10_000_000))) as image:
                image.thumbnail((1400, 1000))
                image.convert("RGB").save(path, format="WEBP", quality=90)
        matches.append((package["PRODUCTNDC"], package_code, package["PACKAGEDESCRIPTION"],
                        f"/medicine-labels/{local}", label_id))
    return matches


def image_rows(packages, asset_dir):
    asset_dir.mkdir(parents=True, exist_ok=True)

    def get_label(label_id):
        try:
            return verified_panels(label_id, packages, asset_dir)
        except (OSError, ValueError, ET.ParseError, AttributeError) as error:
            print(f"Skipped label {label_id}: {error}")
            return []

    photos = {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        for panels in pool.map(get_label, LABEL_IDS):
            for row in panels:
                photos.setdefault(row[0], row)
    return list(photos.values())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fda", type=Path, required=True)
    parser.add_argument("--india", type=Path, required=True)
    parser.add_argument("--skip-images", action="store_true")
    args = parser.parse_args()
    india = india_rows(args.india)
    usa, packages, date_us = us_rows(args.fda)
    pictures = [] if args.skip_images else image_rows(packages, ROOT / "public" / "medicine-labels")
    output = ROOT / "data" / "medicine-reference.db"
    staging = output.with_suffix(".staging.db")
    if staging.exists():
        raise FileExistsError(f"Remove the incomplete staging file before retrying: {staging}")
    with sqlite3.connect(staging) as db:
        db.executescript("""
            CREATE TABLE reference_products (
                code TEXT PRIMARY KEY, market TEXT NOT NULL, name TEXT NOT NULL,
                generic_name TEXT, labeler TEXT, form TEXT, strength TEXT, kind TEXT, search_text TEXT NOT NULL
            );
            CREATE TABLE reference_images (
                code TEXT PRIMARY KEY REFERENCES reference_products(code), package_code TEXT NOT NULL,
                package_description TEXT, image_path TEXT NOT NULL, set_id TEXT NOT NULL
            );
            CREATE TABLE reference_sources (market TEXT PRIMARY KEY, snapshot_date TEXT NOT NULL);
        """)
        db.executemany("INSERT INTO reference_products VALUES (?,?,?,?,?,?,?,?,?)", [*india, *usa.values()])
        db.executemany("INSERT INTO reference_images VALUES (?,?,?,?,?)", pictures)
        db.executemany("INSERT INTO reference_sources VALUES (?,?)", [("IN", "2022-09-13"), ("US", date_us)])
        db.execute("CREATE INDEX reference_products_market_name ON reference_products(market, name COLLATE NOCASE, code)")
    db.close()
    staging.replace(output)
    print(f"Imported {len(india)} Indian NLEM entries, {len(usa)} U.S. product listings, and {len(pictures)} matched packaging images.")
    print(f"FDA directory snapshot {date_us}")


if __name__ == "__main__":
    main()
