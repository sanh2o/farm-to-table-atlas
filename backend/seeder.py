"""
Idempotent SQLite seeder for FarmToTableAtlas.
Loads all built-in geography packs while preserving user-created custom entries.
"""

from __future__ import annotations

from backend import db
from backend.catalogs import geo_europe_hub, geo_india_metro, geo_na_metro, geo_us_qsr

PACKS = [geo_us_qsr, geo_india_metro, geo_na_metro, geo_europe_hub]


def seed_all() -> dict:
    db.init_db()
    geo_count = 0
    src_count = 0
    prod_count = 0

    for pack in PACKS:
        db.upsert_geography(pack.GEOGRAPHY, is_custom=False)
        geo_count += 1
        for src in pack.SOURCES:
            db.upsert_source(src, is_custom=False)
            src_count += 1
        for prod in pack.PRODUCTS:
            db.upsert_product(prod, is_custom=False)
            prod_count += 1

    return {"geographies": geo_count, "sources": src_count, "products": prod_count}


if __name__ == "__main__":
    summary = seed_all()
    print(f"Seeded FarmToTableAtlas: {summary}")
