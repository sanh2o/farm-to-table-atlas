"""Smoke test: seed a throwaway database, start the server on a free port, and open every geography, dish and source.

Run from main/:  python3 -m unittest -q tests.test_api
It never touches data/farm_to_table.db: the database path is pointed at a temporary folder first.
"""
from __future__ import annotations

import json
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

from backend import db, seeder, server


class ApiSmoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        db.DATA_DIR = Path(cls.tmp.name)
        db.DB_PATH = db.DATA_DIR / "farm_to_table.db"
        cls.seeded = seeder.seed_all()
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), server.FarmAtlasHandler)
        cls.base = f"http://127.0.0.1:{cls.srv.server_address[1]}"
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        cls.tmp.cleanup()

    def get(self, path):
        with urllib.request.urlopen(self.base + path, timeout=30) as r:
            self.assertEqual(r.status, 200, path)
            return json.loads(r.read())

    def post(self, path, payload):
        req = urllib.request.Request(self.base + path, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=30) as r:
            self.assertEqual(r.status, 200, path)
            return json.loads(r.read())

    def test_front_page(self):
        with urllib.request.urlopen(self.base + "/", timeout=30) as r:
            self.assertEqual(r.status, 200)
            self.assertIn(b"<html", r.read().lower())

    def test_every_geography_dish_and_source(self):
        meta = self.get("/api/meta")
        self.assertEqual(len(meta["stages"]), 8)
        geos = [g["id"] for g in meta["geographies"]]
        self.assertEqual(len(geos), self.seeded["geographies"])
        n_prod = n_src = 0
        for geo in geos:
            for gran in ("macro", "meso", "micro"):
                self.get(f"/api/overview?geo={geo}&granularity={gran}")
            for p in db.list_products(geo):
                for lens in ("mass", "cost"):
                    self.get(f"/api/products/{p['id']}?granularity=micro&lens={lens}")
                n_prod += 1
            for s in db.list_sources(geo):
                self.get(f"/api/sources/{s['id']}?granularity=micro")
                n_src += 1
            self.get(f"/api/sankey?geo={geo}&scope=geography")
        self.assertEqual((n_prod, n_src), (self.seeded["products"], self.seeded["sources"]))

    def test_shock(self):
        geo = self.get("/api/meta")["geographies"][0]["id"]
        prod = db.list_products(geo)[0]["id"]
        out = self.post("/api/simulate-shock", {"product_id": prod, "shock": {}})
        self.assertTrue(out)


if __name__ == "__main__":
    unittest.main()
