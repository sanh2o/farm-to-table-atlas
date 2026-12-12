"""
SQLite WAL storage layer for FarmToTableAtlas.

Stores seeded geography packs, food sources, final food products, custom user-built
mappings, game session scores, and persistent research notes.
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DB_PATH = DATA_DIR / "farm_to_table.db"


def get_conn() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS geographies (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                subtitle TEXT NOT NULL,
                anchor_city TEXT NOT NULL,
                anchor_lat REAL NOT NULL,
                anchor_lon REAL NOT NULL,
                currency_code TEXT NOT NULL,
                currency_symbol TEXT NOT NULL,
                usd_rate REAL NOT NULL,
                map_bounds_json TEXT NOT NULL,
                granularity_labels_json TEXT NOT NULL,
                city_anchors_json TEXT NOT NULL DEFAULT '[]',
                description TEXT NOT NULL,
                is_custom INTEGER NOT NULL DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS sources (
                id TEXT PRIMARY KEY,
                geo_id TEXT NOT NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                icon TEXT NOT NULL,
                unit TEXT NOT NULL DEFAULT 'kg',
                farm_gate_usd_per_kg REAL NOT NULL,
                perishability_tier TEXT NOT NULL,
                cold_chain_required INTEGER NOT NULL DEFAULT 0,
                co2_kg_per_kg REAL NOT NULL DEFAULT 1.0,
                pointer_note TEXT NOT NULL,
                origin_sheds_json TEXT NOT NULL,
                stage_profile_json TEXT NOT NULL,
                byproducts_json TEXT NOT NULL,
                is_custom INTEGER NOT NULL DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (geo_id) REFERENCES geographies(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS products (
                id TEXT PRIMARY KEY,
                geo_id TEXT NOT NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                icon TEXT NOT NULL,
                serving_size_g REAL NOT NULL,
                prep_margin_usd REAL NOT NULL DEFAULT 0.0,
                prep_cost_usd REAL NOT NULL DEFAULT 0.0,
                prep_time_hours REAL NOT NULL DEFAULT 0.5,
                description TEXT NOT NULL,
                fun_fact_pointer TEXT NOT NULL,
                ingredients_json TEXT NOT NULL,
                is_custom INTEGER NOT NULL DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (geo_id) REFERENCES geographies(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS game_scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                mode TEXT NOT NULL,
                geo_id TEXT NOT NULL,
                subject_id TEXT NOT NULL,
                subject_name TEXT NOT NULL,
                direction TEXT NOT NULL,
                score INTEGER NOT NULL,
                stars INTEGER NOT NULL,
                details_json TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                geo_id TEXT NOT NULL,
                title TEXT NOT NULL,
                body TEXT NOT NULL,
                tag TEXT NOT NULL DEFAULT 'observation',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );

            CREATE INDEX IF NOT EXISTS idx_sources_geo ON sources(geo_id);
            CREATE INDEX IF NOT EXISTS idx_products_geo ON products(geo_id);
            CREATE INDEX IF NOT EXISTS idx_scores_geo ON game_scores(geo_id);
            """
        )
        # Safe additive migration for existing SQLite DBs
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(geographies)").fetchall()]
        if "city_anchors_json" not in cols:
            conn.execute("ALTER TABLE geographies ADD COLUMN city_anchors_json TEXT NOT NULL DEFAULT '[]'")


def _row_to_geo(row: sqlite3.Row) -> Dict[str, Any]:
    city_anchors = []
    if "city_anchors_json" in row.keys() and row["city_anchors_json"]:
        city_anchors = json.loads(row["city_anchors_json"])
    return {
        "id": row["id"],
        "name": row["name"],
        "subtitle": row["subtitle"],
        "anchor_city": row["anchor_city"],
        "anchor_lat": row["anchor_lat"],
        "anchor_lon": row["anchor_lon"],
        "currency_code": row["currency_code"],
        "currency_symbol": row["currency_symbol"],
        "usd_rate": row["usd_rate"],
        "map_bounds": json.loads(row["map_bounds_json"]),
        "granularity_labels": json.loads(row["granularity_labels_json"]),
        "city_anchors": city_anchors,
        "description": row["description"],
        "is_custom": bool(row["is_custom"]),
    }


def _row_to_source(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "geo_id": row["geo_id"],
        "name": row["name"],
        "category": row["category"],
        "icon": row["icon"],
        "unit": row["unit"],
        "farm_gate_usd_per_kg": row["farm_gate_usd_per_kg"],
        "perishability_tier": row["perishability_tier"],
        "cold_chain_required": bool(row["cold_chain_required"]),
        "co2_kg_per_kg": row["co2_kg_per_kg"],
        "pointer_note": row["pointer_note"],
        "origin_sheds": json.loads(row["origin_sheds_json"]),
        "stage_profile": json.loads(row["stage_profile_json"]),
        "byproducts": json.loads(row["byproducts_json"]),
        "is_custom": bool(row["is_custom"]),
    }


def _row_to_product(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "geo_id": row["geo_id"],
        "name": row["name"],
        "category": row["category"],
        "icon": row["icon"],
        "serving_size_g": row["serving_size_g"],
        "prep_margin_usd": row["prep_margin_usd"],
        "prep_cost_usd": row["prep_cost_usd"],
        "prep_time_hours": row["prep_time_hours"],
        "description": row["description"],
        "fun_fact_pointer": row["fun_fact_pointer"],
        "ingredients": json.loads(row["ingredients_json"]),
        "is_custom": bool(row["is_custom"]),
    }


def upsert_geography(geo: Dict[str, Any], is_custom: bool = False) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO geographies (
                id, name, subtitle, anchor_city, anchor_lat, anchor_lon,
                currency_code, currency_symbol, usd_rate, map_bounds_json,
                granularity_labels_json, city_anchors_json, description, is_custom
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                name=excluded.name,
                subtitle=excluded.subtitle,
                anchor_city=excluded.anchor_city,
                anchor_lat=excluded.anchor_lat,
                anchor_lon=excluded.anchor_lon,
                currency_code=excluded.currency_code,
                currency_symbol=excluded.currency_symbol,
                usd_rate=excluded.usd_rate,
                map_bounds_json=excluded.map_bounds_json,
                granularity_labels_json=excluded.granularity_labels_json,
                city_anchors_json=excluded.city_anchors_json,
                description=excluded.description
            WHERE geographies.is_custom = 0 OR excluded.is_custom = 1
            """,
            (
                geo["id"],
                geo["name"],
                geo["subtitle"],
                geo["anchor_city"],
                float(geo["anchor_lat"]),
                float(geo["anchor_lon"]),
                geo["currency_code"],
                geo["currency_symbol"],
                float(geo["usd_rate"]),
                json.dumps(geo["map_bounds"]),
                json.dumps(geo["granularity_labels"]),
                json.dumps(geo.get("city_anchors", [])),
                geo["description"],
                1 if is_custom else 0,
            ),
        )


def upsert_source(src: Dict[str, Any], is_custom: bool = False) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO sources (
                id, geo_id, name, category, icon, unit, farm_gate_usd_per_kg,
                perishability_tier, cold_chain_required, co2_kg_per_kg,
                pointer_note, origin_sheds_json, stage_profile_json,
                byproducts_json, is_custom
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                geo_id=excluded.geo_id,
                name=excluded.name,
                category=excluded.category,
                icon=excluded.icon,
                unit=excluded.unit,
                farm_gate_usd_per_kg=excluded.farm_gate_usd_per_kg,
                perishability_tier=excluded.perishability_tier,
                cold_chain_required=excluded.cold_chain_required,
                co2_kg_per_kg=excluded.co2_kg_per_kg,
                pointer_note=excluded.pointer_note,
                origin_sheds_json=excluded.origin_sheds_json,
                stage_profile_json=excluded.stage_profile_json,
                byproducts_json=excluded.byproducts_json
            WHERE sources.is_custom = 0 OR excluded.is_custom = 1
            """,
            (
                src["id"],
                src["geo_id"],
                src["name"],
                src["category"],
                src["icon"],
                src.get("unit", "kg"),
                float(src["farm_gate_usd_per_kg"]),
                src["perishability_tier"],
                1 if src.get("cold_chain_required") else 0,
                float(src.get("co2_kg_per_kg", 1.0)),
                src["pointer_note"],
                json.dumps(src["origin_sheds"]),
                json.dumps(src["stage_profile"]),
                json.dumps(src.get("byproducts", [])),
                1 if is_custom else 0,
            ),
        )


def upsert_product(prod: Dict[str, Any], is_custom: bool = False) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO products (
                id, geo_id, name, category, icon, serving_size_g,
                prep_margin_usd, prep_cost_usd, prep_time_hours,
                description, fun_fact_pointer, ingredients_json, is_custom
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                geo_id=excluded.geo_id,
                name=excluded.name,
                category=excluded.category,
                icon=excluded.icon,
                serving_size_g=excluded.serving_size_g,
                prep_margin_usd=excluded.prep_margin_usd,
                prep_cost_usd=excluded.prep_cost_usd,
                prep_time_hours=excluded.prep_time_hours,
                description=excluded.description,
                fun_fact_pointer=excluded.fun_fact_pointer,
                ingredients_json=excluded.ingredients_json
            WHERE products.is_custom = 0 OR excluded.is_custom = 1
            """,
            (
                prod["id"],
                prod["geo_id"],
                prod["name"],
                prod["category"],
                prod["icon"],
                float(prod["serving_size_g"]),
                float(prod.get("prep_margin_usd", 0.0)),
                float(prod.get("prep_cost_usd", 0.0)),
                float(prod.get("prep_time_hours", 0.5)),
                prod["description"],
                prod["fun_fact_pointer"],
                json.dumps(prod["ingredients"]),
                1 if is_custom else 0,
            ),
        )


def list_geographies() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM geographies ORDER BY is_custom ASC, id ASC").fetchall()
        return [_row_to_geo(r) for r in rows]


def get_geography(geo_id: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM geographies WHERE id = ?", (geo_id,)).fetchone()
        return _row_to_geo(row) if row else None


def list_sources(geo_id: str) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM sources WHERE geo_id = ? ORDER BY is_custom ASC, category ASC, name ASC",
            (geo_id,),
        ).fetchall()
        return [_row_to_source(r) for r in rows]


def get_source(source_id: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM sources WHERE id = ?", (source_id,)).fetchone()
        return _row_to_source(row) if row else None


def list_products(geo_id: str) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM products WHERE geo_id = ? ORDER BY is_custom ASC, category ASC, name ASC",
            (geo_id,),
        ).fetchall()
        return [_row_to_product(r) for r in rows]


def get_product(product_id: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        return _row_to_product(row) if row else None


def delete_custom_product(product_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM products WHERE id = ? AND is_custom = 1", (product_id,))
        return cur.rowcount > 0


def delete_custom_source(source_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM sources WHERE id = ? AND is_custom = 1", (source_id,))
        return cur.rowcount > 0


def save_game_score(payload: Dict[str, Any]) -> Dict[str, Any]:
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO game_scores (mode, geo_id, subject_id, subject_name, direction, score, stars, details_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload["mode"],
                payload["geo_id"],
                payload["subject_id"],
                payload["subject_name"],
                payload.get("direction", "table_to_farm"),
                int(payload["score"]),
                int(payload["stars"]),
                json.dumps(payload.get("details", {})),
            ),
        )
        row = conn.execute("SELECT * FROM game_scores WHERE id = ?", (cur.lastrowid,)).fetchone()
        return {
            "id": row["id"],
            "mode": row["mode"],
            "geo_id": row["geo_id"],
            "subject_id": row["subject_id"],
            "subject_name": row["subject_name"],
            "direction": row["direction"],
            "score": row["score"],
            "stars": row["stars"],
            "details": json.loads(row["details_json"]),
            "created_at": row["created_at"],
        }


def list_game_scores(geo_id: Optional[str] = None, limit: int = 30) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        if geo_id:
            rows = conn.execute(
                "SELECT * FROM game_scores WHERE geo_id = ? ORDER BY score DESC, created_at DESC LIMIT ?",
                (geo_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM game_scores ORDER BY score DESC, created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [
            {
                "id": r["id"],
                "mode": r["mode"],
                "geo_id": r["geo_id"],
                "subject_id": r["subject_id"],
                "subject_name": r["subject_name"],
                "direction": r["direction"],
                "score": r["score"],
                "stars": r["stars"],
                "details": json.loads(r["details_json"]),
                "created_at": r["created_at"],
            }
            for r in rows
        ]


def save_note(geo_id: str, title: str, body: str, tag: str = "observation") -> Dict[str, Any]:
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO notes (geo_id, title, body, tag) VALUES (?, ?, ?, ?)",
            (geo_id, title, body, tag),
        )
        r = conn.execute("SELECT * FROM notes WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(r)


def list_notes(geo_id: Optional[str] = None) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        if geo_id:
            rows = conn.execute("SELECT * FROM notes WHERE geo_id = ? ORDER BY created_at DESC", (geo_id,)).fetchall()
        else:
            rows = conn.execute("SELECT * FROM notes ORDER BY created_at DESC").fetchall()
        return [dict(r) for r in rows]
