# FarmToTable Atlas — Bidirectional Farm-to-Table Supply Observatory & Game

**Live page:** https://sanh2o.github.io/farm-to-table-atlas/. It needs no server: answers are prepared in advance, and custom inputs run this repository's own Python in your browser (Pyodide).

A modular, zero-dependency observatory and visually interactive logistics game for mapping food supply chains in **both directions** (`Table → Farm` and `Farm → Table`), analyzing **Pareto 80/20 concentration**, **Geographic Variety (Shannon $H'$, HHI, Food-Miles)**, **Standardized 8-Stage Intermediate Steps**, **Journey Age ("Age of Every Bite")**, **Tier-by-Tier Margins & Transportation Costs**, and **Explicit Counted Miscellaneous/Rest Buckets** across endlessly extensible geography packs.

![Sankey view: a Mumbai mango lassi traced back to the farms its ingredients come from](docs/screenshots/01_sankey.png)

![Pareto view: which origin regions supply 80% of the dish](docs/screenshots/02_pareto.png)

> **Open-licensed, as-is project.** Released under the [MIT License](LICENSE) for education and exploration, at your own
> risk, without support or maintenance guarantees.
>
> **The numbers are illustrative, not sourced.** Farm-gate prices, margins, distances, spoilage, journey times and CO₂
> figures in the geography packs are plausible teaching values drafted with an AI assistant; none of them cites a source yet. Use the
> tool to see how a supply chain is shaped and to try "what if" shocks, not for business, policy or investment decisions.
> Corrections with sources are welcome.
>
> **Real names, unverified links.** The US fast-food pack names real restaurant chains and food companies to identify
> well-known dishes. The supplier relationships, purchase volumes, recipes and costs it attributes to them are unverified
> estimates, not statements of fact about those companies.

## Quickstart

```bash
git clone https://github.com/sanh2o/farm-to-table-atlas.git && cd farm-to-table-atlas
python3 -m backend.server --host 127.0.0.1 --port 8767    # then open http://127.0.0.1:8767
```

Python 3 standard library only. The first start creates `data/farm_to_table.db` (SQLite) and loads the geography packs into it; custom dishes, leaderboard scores and notes are kept there.

Test (uses a throwaway database): `python3 -m unittest -q tests.test_api`.

## Architecture

```text
farm-to-table-atlas/
├── backend/
│   ├── db.py                     # SQLite WAL schema & persistence
│   ├── engine.py                 # Pareto 80/20, Shannon/HHI, 8-Stage Economics & Shock engine
│   ├── seeder.py                 # Idempotent seeder for geography packs
│   ├── server.py                 # Stdlib ThreadingHTTPServer API + SPA server (127.0.0.1:8767)
│   └── catalogs/
│       ├── stages_catalog.py     # Canonical 8-Stage Spine, Freight Modes & Shock Presets
│       ├── geo_india_metro.py    # Pack 1: India Urban Plate (Mumbai / Pune Metro)
│       ├── geo_na_metro.py       # Pack 2: North America Urban Plate (NYC / Toronto Metro)
│       ├── geo_europe_hub.py     # Pack 3: European Cross-Border Hub (London / Amsterdam)
│       └── geo_us_qsr.py         # Pack 4: US Cities fast-food plate (Chicago / New York / Dallas / Los Angeles / Atlanta)
├── frontend/
│   ├── index.html                # 6-tab Observatory + Game Studio + Custom Mapper SPA
│   ├── styles.css                # Dark botanical-cartographic theme
│   ├── map_canvas.js             # 60fps animated world/regional bidirectional flow map
│   ├── charts.js                 # Dual-axis Pareto 80/20 Canvas charts
│   ├── game.js                   # Route & Step Builder (animated dispatch) + Margin/Age Detective + Leaderboard
│   └── app.js                    # Main controller, Granularity switcher, Shock Lab, Geo Pack Import/Export
└── tests/
    └── test_api.py               # Smoke test: throwaway database, every geography, dish and source
```

## Key API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/meta` | `GET` | 8 standardized stages, 6 freight modes, shock presets, and available geography packs |
| `/api/overview?geo=india_metro&granularity=micro` | `GET` | Geography KPIs, product/source summaries, and shed-level Pareto rollup |
| `/api/products/<id>?granularity=micro&lens=mass` | `GET` | Table → Farm deconstruction: origins, Pareto, Misc bucket counts, Age Gantt, 8-stage & margin waterfall |
| `/api/sources/<id>?granularity=micro` | `GET` | Farm → Table forward fan-out: per-kg 8-stage economics, co-products, and all dependent dishes |
| `/api/simulate-shock` | `POST` | Live baseline-vs-shocked recalculation for any dish + shock parameters |
| `/api/products` & `/api/sources` | `POST` | Persist custom user-mapped products or raw sources in SQLite |
| `/api/export-geo/<geo_id>` & `/api/import-geo` | `GET`/`POST` | Export or import complete Geography Pack JSONs |
| `/api/game/scores` & `/api/notes` | `GET`/`POST` | Persistent game leaderboard and research notes |
