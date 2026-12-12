"""
Zero-dependency ThreadingHTTPServer REST API + SPA static server for FarmToTableAtlas.
Runs on 127.0.0.1:8767 by default.
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import re
import time
import urllib.parse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

from backend import db, engine, seeder
from backend.catalogs.stages_catalog import FREIGHT_MODES, SHOCK_PRESETS, STANDARD_STAGES

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


def _slug(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return s[:40] or f"item_{int(time.time())}"


class FarmAtlasHandler(BaseHTTPRequestHandler):
    server_version = "FarmToTableAtlas/1.0"
    _PROXY_HEADERS = ("Cf-Connecting-Ip", "X-Forwarded-For", "Forwarded", "Cf-Ray")
    _MAX_BODY_BYTES = 262_144

    def _is_proxied(self) -> bool:
        return any(self.headers.get(h) for h in self._PROXY_HEADERS)

    def log_message(self, fmt: str, *args: Any) -> None:
        # Clean concise logging
        print(f"[{time.strftime('%H:%M:%S')}] {self.address_string()} - {fmt % args}", flush=True)

    def _send_json(self, data: Any, status: int = 200) -> None:
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(raw)

    def _send_error_json(self, message: str, status: int = 400) -> None:
        self._send_json({"error": message}, status=status)

    def _read_json_body(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        if length > self._MAX_BODY_BYTES:
            raise ValueError("Request body exceeds 256 KB limit")
        raw = self.rfile.read(length)
        parsed = json.loads(raw.decode("utf-8"))
        if not isinstance(parsed, dict):
            raise ValueError("JSON object expected")
        return parsed

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        try:
            if path == "/api/health":
                return self._send_json({"ok": True, "service": "FarmToTableAtlas"})

            if path == "/api/meta":
                return self._send_json(
                    {
                        "stages": STANDARD_STAGES,
                        "freight_modes": list(FREIGHT_MODES.values()),
                        "shock_presets": SHOCK_PRESETS,
                        "geographies": db.list_geographies(),
                    }
                )

            if path == "/api/overview":
                geo_id = qs.get("geo", ["us_qsr_cities"])[0]
                gran = qs.get("granularity", ["micro"])[0]
                city_id = qs.get("city", [None])[0]
                geo = db.get_geography(geo_id)
                if not geo:
                    return self._send_error_json(f"Unknown geography: {geo_id}", 404)
                geo = engine.resolve_city_anchor(geo, city_id)
                sources = [engine.adapt_source_for_city(s, geo) for s in db.list_sources(geo_id)]
                products = db.list_products(geo_id)
                return self._send_json(engine.compute_geo_overview(geo, sources, products, granularity=gran))

            if path == "/api/sankey":
                geo_id = qs.get("geo", ["us_qsr_cities"])[0]
                scope = qs.get("scope", ["product"])[0]
                target_id = qs.get("id", [None])[0]
                gran = qs.get("granularity", ["micro"])[0]
                weight = qs.get("weight", ["mass"])[0]
                mode = qs.get("mode", ["physical"])[0]
                city_id = qs.get("city", [None])[0]
                geo = db.get_geography(geo_id)
                if not geo:
                    return self._send_error_json(f"Unknown geography: {geo_id}", 404)
                geo = engine.resolve_city_anchor(geo, city_id)
                sources = [engine.adapt_source_for_city(s, geo) for s in db.list_sources(geo_id)]
                products = db.list_products(geo_id)
                result = engine.compute_sankey_graph(
                    geo,
                    sources,
                    products,
                    scope=scope,
                    target_id=target_id,
                    granularity=gran,
                    weight=weight,
                    mode=mode,
                )
                result["geography_meta"] = geo
                return self._send_json(result)

            if path.startswith("/api/products/"):
                prod_id = urllib.parse.unquote(path[len("/api/products/") :]).strip("/")
                prod = db.get_product(prod_id)
                if not prod:
                    return self._send_error_json(f"Product not found: {prod_id}", 404)
                gran = qs.get("granularity", ["micro"])[0]
                lens = qs.get("lens", ["mass"])[0]
                city_id = qs.get("city", [None])[0]
                geo = engine.resolve_city_anchor(db.get_geography(prod["geo_id"]), city_id)
                sources = [engine.adapt_source_for_city(s, geo) for s in db.list_sources(prod["geo_id"])]
                sources_by_id = {s["id"]: s for s in sources}
                result = engine.compute_product_metrics(prod, sources_by_id, granularity=gran, pareto_lens=lens)
                result["geography_meta"] = geo
                return self._send_json(result)

            if path.startswith("/api/sources/"):
                src_id = urllib.parse.unquote(path[len("/api/sources/") :]).strip("/")
                src = db.get_source(src_id)
                if not src:
                    return self._send_error_json(f"Source not found: {src_id}", 404)
                gran = qs.get("granularity", ["micro"])[0]
                city_id = qs.get("city", [None])[0]
                geo = engine.resolve_city_anchor(db.get_geography(src["geo_id"]), city_id)
                sources = [engine.adapt_source_for_city(s, geo) for s in db.list_sources(src["geo_id"])]
                products = db.list_products(src["geo_id"])
                sources_by_id = {s["id"]: s for s in sources}
                src_adapted = sources_by_id[src["id"]]
                result = engine.compute_source_forward(src_adapted, products, sources_by_id, granularity=gran)
                result["geography_meta"] = geo
                return self._send_json(result)

            if path.startswith("/api/export-geo/"):
                geo_id = urllib.parse.unquote(path[len("/api/export-geo/") :]).strip("/")
                geo = db.get_geography(geo_id)
                if not geo:
                    return self._send_error_json(f"Unknown geography: {geo_id}", 404)
                return self._send_json(
                    {
                        "schema_version": "1.0",
                        "geography": geo,
                        "sources": db.list_sources(geo_id),
                        "products": db.list_products(geo_id),
                    }
                )

            if path == "/api/game/scores":
                geo_id = qs.get("geo", [None])[0]
                return self._send_json({"scores": db.list_game_scores(geo_id=geo_id)})

            if path == "/api/notes":
                geo_id = qs.get("geo", [None])[0]
                return self._send_json({"notes": db.list_notes(geo_id=geo_id)})

            # Static frontend SPA files
            return self._serve_static(path)
        except Exception as exc:
            self._send_error_json(f"Server error: {exc}", 500)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json_body()

            if path == "/api/simulate-shock":
                prod_id = body.get("product_id")
                gran = body.get("granularity", "micro")
                lens = body.get("lens", "mass")
                city_id = body.get("city")
                shock = body.get("shock", {})
                prod = db.get_product(prod_id)
                if not prod:
                    return self._send_error_json(f"Product not found: {prod_id}", 404)
                geo = engine.resolve_city_anchor(db.get_geography(prod["geo_id"]), city_id)
                sources = [engine.adapt_source_for_city(s, geo) for s in db.list_sources(prod["geo_id"])]
                sources_by_id = {s["id"]: s for s in sources}
                baseline = engine.compute_product_metrics(prod, sources_by_id, granularity=gran, pareto_lens=lens, shock={})
                shocked = engine.compute_product_metrics(prod, sources_by_id, granularity=gran, pareto_lens=lens, shock=shock)
                return self._send_json(
                    {
                        "baseline": baseline,
                        "shocked": shocked,
                        "deltas": {
                            "plate_price_usd": round(
                                shocked["summary"]["final_plate_price_usd"] - baseline["summary"]["final_plate_price_usd"], 3
                            ),
                            "plate_price_pct": round(
                                (
                                    (shocked["summary"]["final_plate_price_usd"] - baseline["summary"]["final_plate_price_usd"])
                                    / max(0.01, baseline["summary"]["final_plate_price_usd"])
                                )
                                * 100.0,
                                1,
                            ),
                            "transport_usd": round(
                                shocked["summary"]["transport_total_usd"] - baseline["summary"]["transport_total_usd"], 3
                            ),
                            "age_hours": round(
                                shocked["summary"]["weighted_age_hours"] - baseline["summary"]["weighted_age_hours"], 1
                            ),
                            "loss_pct": round(
                                shocked["summary"]["weighted_loss_pct"] - baseline["summary"]["weighted_loss_pct"], 1
                            ),
                            "farmer_share_pct": round(
                                shocked["summary"]["farmer_share_of_plate_pct"]
                                - baseline["summary"]["farmer_share_of_plate_pct"],
                                1,
                            ),
                        },
                    }
                )

            if path != "/api/simulate-shock" and self._is_proxied():
                return self._send_error_json("Read-only over public link.", 403)

            if path == "/api/products":
                geo_id = body.get("geo_id")
                name = (body.get("name") or "").strip()
                ingredients = body.get("ingredients") or []
                if not geo_id or not db.get_geography(geo_id):
                    return self._send_error_json("Valid geo_id is required.", 400)
                if not name or not ingredients:
                    return self._send_error_json("Product name and at least one ingredient are required.", 400)
                prod_id = body.get("id") or f"custom_{geo_id}_{_slug(name)}_{int(time.time()) % 10000}"
                total_g = sum(float(i.get("weight_grams", 0)) for i in ingredients) or 250.0
                prod = {
                    "id": prod_id,
                    "geo_id": geo_id,
                    "name": name,
                    "category": body.get("category", "Custom Dish"),
                    "icon": body.get("icon", "🍽️"),
                    "serving_size_g": total_g,
                    "prep_cost_usd": float(body.get("prep_cost_usd", 0.5)),
                    "prep_margin_usd": float(body.get("prep_margin_usd", 1.2)),
                    "prep_time_hours": float(body.get("prep_time_hours", 0.35)),
                    "description": body.get("description", "Custom mapped food product."),
                    "fun_fact_pointer": body.get("fun_fact_pointer", "User-mapped custom food product."),
                    "ingredients": ingredients,
                }
                db.upsert_product(prod, is_custom=True)
                sources = {s["id"]: s for s in db.list_sources(geo_id)}
                return self._send_json(engine.compute_product_metrics(prod, sources), status=201)

            if path == "/api/sources":
                geo_id = body.get("geo_id")
                name = (body.get("name") or "").strip()
                if not geo_id or not db.get_geography(geo_id):
                    return self._send_error_json("Valid geo_id is required.", 400)
                if not name:
                    return self._send_error_json("Source name is required.", 400)
                src_id = body.get("id") or f"custom_{geo_id}_{_slug(name)}_{int(time.time()) % 10000}"
                sheds = body.get("origin_sheds") or []
                if not sheds:
                    return self._send_error_json("At least one origin shed is required.", 400)
                stages = body.get("stage_profile") or []
                if not stages:
                    return self._send_error_json("Stage profile is required.", 400)
                src = {
                    "id": src_id,
                    "geo_id": geo_id,
                    "name": name,
                    "category": body.get("category", "Produce"),
                    "icon": body.get("icon", "🌱"),
                    "unit": body.get("unit", "kg"),
                    "farm_gate_usd_per_kg": float(body.get("farm_gate_usd_per_kg", 0.5)),
                    "perishability_tier": body.get("perishability_tier", "fresh"),
                    "cold_chain_required": bool(body.get("cold_chain_required", False)),
                    "co2_kg_per_kg": float(body.get("co2_kg_per_kg", 1.0)),
                    "pointer_note": body.get("pointer_note", "Custom mapped agricultural source."),
                    "origin_sheds": sheds,
                    "stage_profile": stages,
                    "byproducts": body.get("byproducts", [name]),
                }
                db.upsert_source(src, is_custom=True)
                return self._send_json(engine.compute_source_metrics(src), status=201)

            if path == "/api/import-geo":
                geo = body.get("geography")
                sources = body.get("sources") or []
                products = body.get("products") or []
                if not geo or not geo.get("id") or not geo.get("name"):
                    return self._send_error_json("Pack JSON must include geography {id, name, ...}.", 400)
                db.upsert_geography(geo, is_custom=True)
                for s in sources:
                    s["geo_id"] = geo["id"]
                    db.upsert_source(s, is_custom=True)
                for p in products:
                    p["geo_id"] = geo["id"]
                    db.upsert_product(p, is_custom=True)
                return self._send_json(
                    {
                        "imported_geo_id": geo["id"],
                        "sources_imported": len(sources),
                        "products_imported": len(products),
                    },
                    status=201,
                )

            if path == "/api/game/scores":
                saved = db.save_game_score(body)
                return self._send_json(saved, status=201)

            if path == "/api/notes":
                title = (body.get("title") or "").strip()
                note_body = (body.get("body") or "").strip()
                if not title or not note_body:
                    return self._send_error_json("Title and body are required.", 400)
                saved = db.save_note(
                    body.get("geo_id", "india_metro"),
                    title,
                    note_body,
                    body.get("tag", "observation"),
                )
                return self._send_json(saved, status=201)

            return self._send_error_json("Unknown endpoint", 404)
        except Exception as exc:
            self._send_error_json(f"POST error: {exc}", 400)

    def do_DELETE(self) -> None:
        if self._is_proxied():
            return self._send_error_json("Read-only over public link.", 403)
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if path.startswith("/api/products/"):
            pid = urllib.parse.unquote(path[len("/api/products/") :]).strip("/")
            ok = db.delete_custom_product(pid)
            return self._send_json({"deleted": ok}, status=200 if ok else 404)
        if path.startswith("/api/sources/"):
            sid = urllib.parse.unquote(path[len("/api/sources/") :]).strip("/")
            ok = db.delete_custom_source(sid)
            return self._send_json({"deleted": ok}, status=200 if ok else 404)
        return self._send_error_json("Unknown delete route", 404)

    def _serve_static(self, path: str) -> None:
        rel = "index.html" if path in ("", "/") else path.lstrip("/")
        target = (FRONTEND_DIR / rel).resolve()
        if not target.is_relative_to(FRONTEND_DIR.resolve()) or not target.is_file():
            target = FRONTEND_DIR / "index.html"
        content = target.read_bytes()
        ctype, _ = mimetypes.guess_type(str(target))
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", f"{ctype or 'application/octet-stream'}; charset=utf-8" if (ctype or "").startswith("text/") or ctype == "application/javascript" else (ctype or "application/octet-stream"))
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)


def main() -> None:
    parser = argparse.ArgumentParser(description="FarmToTableAtlas API & SPA server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8767)
    args = parser.parse_args()

    summary = seeder.seed_all()
    print(f"FarmToTableAtlas seeded: {summary}", flush=True)
    srv = ThreadingHTTPServer((args.host, args.port), FarmAtlasHandler)
    print(f"Serving FarmToTableAtlas on http://{args.host}:{args.port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
