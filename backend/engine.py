"""
First-Principles Supply Chain Analytics Engine for FarmToTableAtlas.

Computes:
- Standardized 8-stage step counts, elapsed journey time (min/typical/max),
  gross margin waterfalls, transport costs, and post-harvest shrinkage.
- Bidirectional traversal: Table -> Farm (product deconstruction) and
  Farm -> Table (raw source forward fan-out + co-products).
- Multi-granularity aggregation (macro / meso / micro) with explicit
  Miscellaneous / Rest-of-World bucket counts (sub_regions, producer_clusters, examples).
- Pareto 80/20 analytics across 4 lenses (mass, cost, food-miles, journey age).
- Geographic Variety Index (Shannon Entropy H', HHI, Effective Origins, Food-Miles).
- Real-time Shock & Intervention Simulation.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Tuple

from backend.catalogs.stages_catalog import FREIGHT_MODES, STAGE_BY_ID, STANDARD_STAGES


def _safe_float(v: Any, default: float = 0.0) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def resolve_city_anchor(geo: Dict[str, Any], city_id: Optional[str] = None) -> Dict[str, Any]:
    """Return a copy of geo adjusted for a specific destination city anchor (e.g., Chicago, NYC, Dallas, LA, Atlanta)."""
    anchors = geo.get("city_anchors") or []
    if not anchors:
        return geo
    chosen = None
    if city_id:
        chosen = next((c for c in anchors if c["id"] == city_id), None)
    if not chosen:
        chosen = anchors[0]
    g2 = dict(geo)
    g2["anchor_city"] = chosen["name"]
    g2["anchor_lat"] = chosen["lat"]
    g2["anchor_lon"] = chosen["lon"]
    g2["active_city"] = chosen
    return g2


def adapt_source_for_city(source: Dict[str, Any], geo: Dict[str, Any]) -> Dict[str, Any]:
    """
    Dynamically adjust origin shed distances, S6 transit hours, and S6 transport cost
    when the user switches destination US cities (e.g., Chicago -> Los Angeles or NYC).
    """
    active_city = geo.get("active_city")
    anchors = geo.get("city_anchors") or []
    if not active_city or not anchors:
        return source
    base_city = anchors[0]
    if active_city["id"] == base_city["id"]:
        return source

    src_copy = dict(source)
    new_sheds = []
    base_weighted_km = 0.0
    new_weighted_km = 0.0

    for sh in source.get("origin_sheds", []):
        s2 = dict(sh)
        share = _safe_float(s2.get("share_pct", 0.0)) / 100.0
        old_dist = max(50.0, _safe_float(s2.get("distance_km", 500.0)))
        base_weighted_km += old_dist * share

        mode = s2.get("freight_mode", "ambient_truck")
        circuity = 1.24 if mode in ("ambient_truck", "reefer_truck", "rail_freight") else 1.38
        air_dist = _haversine_km(s2["lat"], s2["lon"], active_city["lat"], active_city["lon"])
        # Preserve ocean/intercontinental realism while scaling continental corridors cleanly
        new_dist = max(65.0, round(air_dist * circuity, 0))
        s2["distance_km"] = new_dist
        new_weighted_km += new_dist * share
        new_sheds.append(s2)

    ratio = max(0.35, min(2.4, new_weighted_km / max(100.0, base_weighted_km)))
    new_stages = []
    for st in source.get("stage_profile", []):
        st2 = dict(st)
        if st2.get("stage_id") == "S6" and st2.get("active"):
            st2["transport_usd_per_kg"] = round(_safe_float(st2.get("transport_usd_per_kg", 0.0)) * (0.28 + 0.72 * ratio), 4)
            st2["duration_hours"] = round(max(4.0, _safe_float(st2.get("duration_hours", 12.0)) * (0.25 + 0.75 * ratio)), 1)
        new_stages.append(st2)

    src_copy["origin_sheds"] = new_sheds
    src_copy["stage_profile"] = new_stages
    return src_copy


def format_duration_human(hours: float) -> str:
    if hours <= 0:
        return "0h"
    if hours < 48:
        return f"{hours:.0f}h" if hours >= 10 else f"{hours:.1f}h"
    days = hours / 24.0
    if days < 45:
        return f"{days:.1f}d"
    months = days / 30.4
    return f"{months:.1f} mo"


def _compute_pareto_and_diversity(items: List[Dict[str, Any]], value_key: str = "share_pct") -> Dict[str, Any]:
    """Compute Pareto 80/20 stats, Shannon diversity H', Effective Count exp(H'), and HHI."""
    cleaned = [x for x in items if _safe_float(x.get(value_key, 0.0)) > 0]
    total = sum(_safe_float(x.get(value_key, 0.0)) for x in cleaned)
    if total <= 0:
        return {
            "items": [],
            "count_total": 0,
            "count_to_80_pct": 0,
            "top_20_pct_share": 0.0,
            "shannon_h": 0.0,
            "effective_count": 0.0,
            "hhi": 0.0,
            "pareto_ratio_label": "—",
        }

    # Sort non-misc by descending value; keep misc bucket visible in rank order too
    sorted_items = sorted(cleaned, key=lambda x: _safe_float(x.get(value_key, 0.0)), reverse=True)
    cum = 0.0
    count_to_80 = 0
    h = 0.0
    hhi = 0.0
    enriched = []
    for idx, item in enumerate(sorted_items, start=1):
        val = _safe_float(item.get(value_key, 0.0))
        pct = (val / total) * 100.0
        p = val / total
        if p > 0:
            h -= p * math.log(p)
            hhi += (pct) ** 2
        prev_cum = cum
        cum += pct
        if prev_cum < 80.0:
            count_to_80 = idx
        row = dict(item)
        row["rank"] = idx
        row["norm_share_pct"] = round(pct, 2)
        row["cum_share_pct"] = round(min(100.0, cum), 2)
        row["in_pareto_core"] = prev_cum < 80.0
        enriched.append(row)

    n = len(enriched)
    top_20_n = max(1, math.ceil(n * 0.2))
    top_20_share = sum(x["norm_share_pct"] for x in enriched[:top_20_n])
    eff_n = math.exp(h) if h > 0 else 1.0

    return {
        "items": enriched,
        "count_total": n,
        "count_to_80_pct": count_to_80,
        "top_20_pct_share": round(top_20_share, 1),
        "shannon_h": round(h, 3),
        "effective_count": round(eff_n, 2),
        "hhi": round(hhi, 0),
        "pareto_ratio_label": f"Top {count_to_80} of {n} cover ≥80%",
    }


def _aggregate_sheds_by_granularity(
    sheds: List[Dict[str, Any]],
    granularity: str = "micro",
    shift_to_misc_pct: float = 0.0,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Aggregate origin sheds at macro, meso, or micro granularity.
    Preserves explicit Miscellaneous/Rest bucket counts.
    """
    gran = granularity if granularity in ("macro", "meso", "micro") else "micro"

    # Optionally apply shock shifting share from non-misc into misc backup
    working = []
    shift = max(0.0, min(40.0, _safe_float(shift_to_misc_pct, 0.0)))
    non_misc_total = sum(_safe_float(s["share_pct"]) for s in sheds if not s.get("is_misc_bucket"))
    has_misc = any(s.get("is_misc_bucket") for s in sheds)
    for s in sheds:
        copy_s = dict(s)
        sh = _safe_float(s["share_pct"])
        if shift > 0 and has_misc and non_misc_total > 0:
            if s.get("is_misc_bucket"):
                sh = min(95.0, sh + shift)
            else:
                sh = max(1.0, sh * (1.0 - shift / non_misc_total))
        copy_s["share_pct"] = sh
        working.append(copy_s)

    total_sh = sum(s["share_pct"] for s in working) or 100.0
    for s in working:
        s["share_pct"] = (s["share_pct"] / total_sh) * 100.0

    buckets: Dict[str, Dict[str, Any]] = {}
    misc_summary = {
        "share_pct": 0.0,
        "sub_regions": 0,
        "producer_clusters": 0,
        "countries": 0,
        "named_examples": [],
        "notes": [],
        "bucket_count": 0,
    }

    for s in working:
        is_misc = bool(s.get("is_misc_bucket"))
        if is_misc:
            key = f"MISC::{s.get('macro_region', 'Misc') if gran == 'macro' else s.get('region_id', 'misc')}"
            label = s["name"] if gran == "micro" else (s.get("meso_region") if gran == "meso" else s.get("macro_region", "Misc / Rest"))
            if not label.lower().startswith("misc") and not label.lower().startswith("rest"):
                label = f"Misc / {label}"
        else:
            if gran == "macro":
                key = f"MACRO::{s.get('macro_region', s['country'])}"
                label = s.get("macro_region", s["country"])
            elif gran == "meso":
                key = f"MESO::{s.get('meso_region', s['country'])}"
                label = s.get("meso_region", s["country"])
            else:
                key = f"MICRO::{s['region_id']}"
                label = s["name"]

        sh = s["share_pct"]
        mc = s.get("misc_counts") or {}
        if is_misc:
            misc_summary["share_pct"] += sh
            misc_summary["sub_regions"] += int(mc.get("sub_regions", 1))
            misc_summary["producer_clusters"] += int(mc.get("producer_clusters", 50))
            misc_summary["countries"] = max(misc_summary["countries"], int(mc.get("countries", 1)))
            misc_summary["bucket_count"] += 1
            for ex in mc.get("named_examples", []):
                if ex not in misc_summary["named_examples"]:
                    misc_summary["named_examples"].append(ex)
            if mc.get("notes") and mc["notes"] not in misc_summary["notes"]:
                misc_summary["notes"].append(mc["notes"])

        if key not in buckets:
            buckets[key] = {
                "key": key,
                "region_id": s["region_id"],
                "name": label,
                "meso_region": s.get("meso_region", ""),
                "macro_region": s.get("macro_region", ""),
                "country": s.get("country", ""),
                "lat_w": s["lat"] * sh,
                "lon_w": s["lon"] * sh,
                "dist_w": s["distance_km"] * sh,
                "share_pct": sh,
                "freight_mode": s.get("freight_mode", "ambient_truck"),
                "is_misc_bucket": is_misc,
                "merged_micro_count": int(mc.get("sub_regions", 1)) if is_misc else 1,
                "producer_clusters": int(mc.get("producer_clusters", 0)) if is_misc else 0,
                "named_examples": list(mc.get("named_examples", [])) if is_misc else [s["name"]],
                "notes": mc.get("notes", "") if is_misc else "",
            }
        else:
            b = buckets[key]
            b["lat_w"] += s["lat"] * sh
            b["lon_w"] += s["lon"] * sh
            b["dist_w"] += s["distance_km"] * sh
            b["share_pct"] += sh
            b["merged_micro_count"] += int(mc.get("sub_regions", 1)) if is_misc else 1
            b["producer_clusters"] += int(mc.get("producer_clusters", 0)) if is_misc else 0
            if s["name"] not in b["named_examples"]:
                b["named_examples"].append(s["name"])

    result = []
    for b in buckets.values():
        w = b["share_pct"] or 1.0
        mode_info = FREIGHT_MODES.get(b["freight_mode"], FREIGHT_MODES["ambient_truck"])
        result.append(
            {
                "key": b["key"],
                "region_id": b["region_id"],
                "name": b["name"],
                "meso_region": b["meso_region"],
                "macro_region": b["macro_region"],
                "country": b["country"],
                "lat": round(b["lat_w"] / w, 3),
                "lon": round(b["lon_w"] / w, 3),
                "distance_km": round(b["dist_w"] / w, 1),
                "share_pct": round(b["share_pct"], 2),
                "freight_mode": b["freight_mode"],
                "freight_mode_name": mode_info["name"],
                "freight_icon": mode_info["icon"],
                "is_misc_bucket": b["is_misc_bucket"],
                "merged_micro_count": b["merged_micro_count"],
                "producer_clusters": b["producer_clusters"],
                "named_examples": b["named_examples"][:8],
                "notes": b["notes"],
            }
        )

    misc_summary["share_pct"] = round(misc_summary["share_pct"], 2)
    return result, misc_summary


def compute_source_metrics(
    source: Dict[str, Any],
    granularity: str = "micro",
    shock: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Compute complete 8-stage economics, journey age, losses, and Pareto sheds for one source."""
    sh = shock or {}
    fuel_mult = max(0.5, min(3.0, _safe_float(sh.get("fuel_multiplier", 1.0), 1.0)))
    cold_fail = max(-0.5, min(1.5, _safe_float(sh.get("cold_chain_failure", 0.0), 0.0)))
    delay_days = max(-2.0, min(30.0, _safe_float(sh.get("delay_days_longhaul", 0.0), 0.0)))
    yield_shock_pct = max(-25.0, min(100.0, _safe_float(sh.get("farm_yield_shock_pct", 0.0), 0.0)))
    disint_s3_pct = max(0.0, min(90.0, _safe_float(sh.get("disintermediate_s3_pct", 0.0), 0.0)))
    shift_misc_pct = max(0.0, min(40.0, _safe_float(sh.get("shift_to_misc_pct", 0.0), 0.0)))

    farm_gate_base = _safe_float(source["farm_gate_usd_per_kg"]) * (1.0 + yield_shock_pct / 100.0)
    cold_req = bool(source.get("cold_chain_required"))
    perish = source.get("perishability_tier", "semi_stable")
    perish_factor = {"ultra_fresh": 1.6, "fresh": 1.25, "chilled": 1.1, "semi_stable": 0.45, "shelf_stable": 0.15}.get(perish, 0.5)

    stages_out = []
    active_count = 0
    total_hours = 0.0
    total_min_h = 0.0
    total_max_h = 0.0
    total_val_add = 0.0
    total_margin = 0.0
    total_transport = 0.0
    survival = 1.0

    # Map existing profile by stage_id so all 8 canonical stages are always present in order
    prof_by_id = {st["stage_id"]: st for st in source.get("stage_profile", [])}

    for canon in STANDARD_STAGES:
        sid = canon["id"]
        st = prof_by_id.get(sid)
        active = bool(st and st.get("active", False))
        if not active:
            stages_out.append(
                {
                    "stage_id": sid,
                    "order": canon["order"],
                    "name": canon["name"],
                    "short_name": canon["short_name"],
                    "icon": canon["icon"],
                    "color": canon["color"],
                    "active": False,
                    "operation_label": st.get("operation_label", "Bypassed") if st else "Bypassed",
                    "duration_hours": 0.0,
                    "min_hours": 0.0,
                    "max_hours": 0.0,
                    "duration_human": "—",
                    "value_add_usd_per_kg": 0.0,
                    "margin_usd_per_kg": 0.0,
                    "transport_usd_per_kg": 0.0,
                    "stage_total_usd_per_kg": 0.0,
                    "loss_pct": 0.0,
                    "actor": "Bypassed",
                    "pointer": st.get("pointer", "Stage bypassed for this supply chain.") if st else "Stage bypassed.",
                }
            )
            continue

        active_count += 1
        hrs = _safe_float(st.get("duration_hours", 0.0))
        min_h = _safe_float(st.get("min_hours", hrs * 0.6))
        max_h = _safe_float(st.get("max_hours", hrs * 1.5))
        val_add = _safe_float(st.get("value_add_usd_per_kg", 0.0))
        margin = _safe_float(st.get("margin_usd_per_kg", 0.0))
        transport = _safe_float(st.get("transport_usd_per_kg", 0.0)) * fuel_mult
        loss = _safe_float(st.get("loss_pct", 0.0))

        # Apply shock effects per stage
        if sid == "S3" and disint_s3_pct > 0:
            saved = margin * (disint_s3_pct / 100.0)
            margin -= saved
            # Pass 45% of broker savings back to farmer as fair-trade uplift
            farm_gate_base += saved * 0.45
        if sid == "S6" and delay_days != 0:
            # Delay impacts long-haul ocean/intermodal/truck proportionally
            hrs = max(2.0, hrs + delay_days * 24.0 * (1.0 if hrs >= 24 else 0.35))
            max_h = max(hrs, max_h + max(0.0, delay_days) * 24.0)
            if delay_days > 0 and perish in ("ultra_fresh", "fresh", "chilled"):
                loss += delay_days * 1.15 * perish_factor
        if sid in ("S2", "S5", "S6", "S8") and cold_fail != 0:
            if cold_fail > 0:
                loss += cold_fail * (5.5 if cold_req else 2.2) * perish_factor
            else:
                # Positive packhouse/cold-chain upgrade reduces spoilage
                loss = max(0.2, loss * (1.0 + cold_fail))
        if sid == "S1" and yield_shock_pct > 0:
            loss += (yield_shock_pct / 35.0) * 2.5

        loss = max(0.0, min(48.0, loss))
        total_hours += hrs
        total_min_h += min_h
        total_max_h += max_h
        total_val_add += val_add
        total_margin += margin
        total_transport += transport
        survival *= (1.0 - loss / 100.0)

        stage_cost = val_add + margin + transport
        stages_out.append(
            {
                "stage_id": sid,
                "order": canon["order"],
                "name": canon["name"],
                "short_name": canon["short_name"],
                "icon": canon["icon"],
                "color": canon["color"],
                "active": True,
                "operation_label": st.get("operation_label", canon["name"]),
                "duration_hours": round(hrs, 1),
                "min_hours": round(min_h, 1),
                "max_hours": round(max_h, 1),
                "duration_human": format_duration_human(hrs),
                "value_add_usd_per_kg": round(val_add, 4),
                "margin_usd_per_kg": round(margin, 4),
                "transport_usd_per_kg": round(transport, 4),
                "stage_total_usd_per_kg": round(stage_cost, 4),
                "loss_pct": round(loss, 2),
                "actor": st.get("actor", canon["typical_actors"]),
                "pointer": st.get("pointer", canon["pointer"]),
            }
        )

    total_loss_pct = (1.0 - survival) * 100.0
    # Shrinkage cost penalty: unsold spoiled kg must be absorbed into delivered retail price
    raw_subtotal = farm_gate_base + total_val_add + total_margin + total_transport
    spoilage_surcharge = raw_subtotal * (total_loss_pct / max(40.0, 100.0 - total_loss_pct)) * 0.45
    delivered_retail = raw_subtotal + spoilage_surcharge

    # Farmer total realization = farm-gate base + S1 farmer margin
    s1_margin = next((x["margin_usd_per_kg"] for x in stages_out if x["stage_id"] == "S1"), 0.0)
    s8_margin = next((x["margin_usd_per_kg"] for x in stages_out if x["stage_id"] == "S8"), 0.0)
    farmer_total = farm_gate_base + s1_margin
    midstream_margin = max(0.0, total_margin - s1_margin - s8_margin)

    sheds_agg, misc_summary = _aggregate_sheds_by_granularity(
        source.get("origin_sheds", []),
        granularity=granularity,
        shift_to_misc_pct=shift_misc_pct,
    )
    pareto_origins = _compute_pareto_and_diversity(sheds_agg, "share_pct")
    weighted_km = sum(s["distance_km"] * (s["share_pct"] / 100.0) for s in sheds_agg)

    # Identify where most time is spent (storage vs transport vs curing vs retail)
    storage_hours = next((x["duration_hours"] for x in stages_out if x["stage_id"] == "S5"), 0.0)
    freight_hours = next((x["duration_hours"] for x in stages_out if x["stage_id"] == "S6"), 0.0)
    dominant_time_stage = max(stages_out, key=lambda x: x["duration_hours"]) if stages_out else None

    return {
        "id": source["id"],
        "geo_id": source["geo_id"],
        "name": source["name"],
        "category": source["category"],
        "icon": source["icon"],
        "unit": source.get("unit", "kg"),
        "perishability_tier": perish,
        "cold_chain_required": cold_req,
        "co2_kg_per_kg": round(_safe_float(source.get("co2_kg_per_kg", 1.0)) * (0.85 + 0.15 * fuel_mult), 2),
        "pointer_note": source["pointer_note"],
        "byproducts": source.get("byproducts", []),
        "is_custom": bool(source.get("is_custom", False)),
        "active_stage_count": active_count,
        "total_standard_stages": len(STANDARD_STAGES),
        "journey": {
            "total_hours": round(total_hours, 1),
            "total_days": round(total_hours / 24.0, 2),
            "min_hours": round(total_min_h, 1),
            "max_hours": round(total_max_h, 1),
            "human": format_duration_human(total_hours),
            "storage_share_pct": round((storage_hours / total_hours * 100.0) if total_hours > 0 else 0.0, 1),
            "freight_share_pct": round((freight_hours / total_hours * 100.0) if total_hours > 0 else 0.0, 1),
            "dominant_stage_id": dominant_time_stage["stage_id"] if dominant_time_stage else "S1",
            "dominant_stage_name": dominant_time_stage["short_name"] if dominant_time_stage else "Farm-Gate",
        },
        "economics": {
            "farm_gate_base_usd_per_kg": round(farm_gate_base, 4),
            "farmer_total_usd_per_kg": round(farmer_total, 4),
            "value_add_usd_per_kg": round(total_val_add, 4),
            "midstream_margin_usd_per_kg": round(midstream_margin, 4),
            "retail_margin_usd_per_kg": round(s8_margin, 4),
            "transport_usd_per_kg": round(total_transport, 4),
            "spoilage_surcharge_usd_per_kg": round(spoilage_surcharge, 4),
            "delivered_retail_usd_per_kg": round(delivered_retail, 4),
            "farmer_share_pct": round((farmer_total / delivered_retail * 100.0) if delivered_retail > 0 else 0.0, 1),
            "transport_share_pct": round((total_transport / delivered_retail * 100.0) if delivered_retail > 0 else 0.0, 1),
            "processing_and_midstream_pct": round(((total_val_add + midstream_margin) / delivered_retail * 100.0) if delivered_retail > 0 else 0.0, 1),
            "retail_share_pct": round((s8_margin / delivered_retail * 100.0) if delivered_retail > 0 else 0.0, 1),
            "spoilage_share_pct": round((spoilage_surcharge / delivered_retail * 100.0) if delivered_retail > 0 else 0.0, 1),
            "total_loss_pct": round(total_loss_pct, 1),
        },
        "geography": {
            "granularity": granularity,
            "weighted_distance_km": round(weighted_km, 0),
            "sheds": pareto_origins["items"],
            "pareto": {k: v for k, v in pareto_origins.items() if k != "items"},
            "misc_bucket": misc_summary,
            "unique_countries": len({s["country"] for s in sheds_agg}),
        },
        "stages": stages_out,
    }


def compute_product_metrics(
    product: Dict[str, Any],
    sources_by_id: Dict[str, Dict[str, Any]],
    granularity: str = "micro",
    pareto_lens: str = "mass",
    shock: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Table -> Farm complete deconstruction of a final food product / dish.
    Aggregates every ingredient's origins, 8-stage costs/margins/transport/time,
    Pareto curves, Geographic Variety Index, and Misc/Long-Tail counts.
    """
    ing_rows = []
    total_mass_g = 0.0
    total_ing_retail_usd = 0.0
    total_farm_gate_usd = 0.0
    total_val_add_usd = 0.0
    total_mid_margin_usd = 0.0
    total_retail_margin_usd = 0.0
    total_transport_usd = 0.0
    total_spoilage_usd = 0.0
    total_co2_kg = 0.0

    stage_rollup = {
        s["id"]: {
            "stage_id": s["id"],
            "order": s["order"],
            "name": s["name"],
            "short_name": s["short_name"],
            "icon": s["icon"],
            "color": s["color"],
            "active_ingredient_count": 0,
            "cost_usd": 0.0,
            "margin_usd": 0.0,
            "transport_usd": 0.0,
            "value_add_usd": 0.0,
            "weighted_hours": 0.0,
            "weighted_loss_pct": 0.0,
            "pointer": s["pointer"],
        }
        for s in STANDARD_STAGES
    }

    origin_accum: Dict[str, Dict[str, Any]] = {}
    misc_dish_summary = {
        "mass_share_pct": 0.0,
        "cost_share_pct": 0.0,
        "sub_regions": 0,
        "producer_clusters": 0,
        "countries": set(),
        "named_examples": [],
        "source_breakdown": [],
    }

    computed_sources_cache: Dict[str, Dict[str, Any]] = {}

    for ing in product.get("ingredients", []):
        sid = ing["source_id"]
        raw_src = sources_by_id.get(sid)
        if not raw_src:
            continue
        if sid not in computed_sources_cache:
            computed_sources_cache[sid] = compute_source_metrics(raw_src, granularity=granularity, shock=shock)
        csrc = computed_sources_cache[sid]
        wt_g = _safe_float(ing.get("weight_grams", 0.0))
        wt_kg = wt_g / 1000.0
        total_mass_g += wt_g

        econ = csrc["economics"]
        ing_retail = econ["delivered_retail_usd_per_kg"] * wt_kg
        ing_farm = econ["farmer_total_usd_per_kg"] * wt_kg
        ing_va = econ["value_add_usd_per_kg"] * wt_kg
        ing_mid = econ["midstream_margin_usd_per_kg"] * wt_kg
        ing_ret_m = econ["retail_margin_usd_per_kg"] * wt_kg
        ing_tr = econ["transport_usd_per_kg"] * wt_kg
        ing_sp = econ["spoilage_surcharge_usd_per_kg"] * wt_kg
        ing_co2 = csrc["co2_kg_per_kg"] * wt_kg

        total_ing_retail_usd += ing_retail
        total_farm_gate_usd += ing_farm
        total_val_add_usd += ing_va
        total_mid_margin_usd += ing_mid
        total_retail_margin_usd += ing_ret_m
        total_transport_usd += ing_tr
        total_spoilage_usd += ing_sp
        total_co2_kg += ing_co2

        ing_rows.append(
            {
                "source_id": sid,
                "name": csrc["name"],
                "icon": csrc["icon"],
                "category": csrc["category"],
                "role": ing.get("role", "Ingredient"),
                "form_used": ing.get("form_used", csrc["name"]),
                "weight_grams": round(wt_g, 1),
                "active_stage_count": csrc["active_stage_count"],
                "perishability_tier": csrc["perishability_tier"],
                "cold_chain_required": csrc["cold_chain_required"],
                "journey_hours": csrc["journey"]["total_hours"],
                "journey_days": csrc["journey"]["total_days"],
                "journey_human": csrc["journey"]["human"],
                "dominant_time_stage": csrc["journey"]["dominant_stage_name"],
                "weighted_distance_km": csrc["geography"]["weighted_distance_km"],
                "cost_usd": round(ing_retail, 4),
                "farmer_usd": round(ing_farm, 4),
                "transport_usd": round(ing_tr, 4),
                "farmer_share_pct": econ["farmer_share_pct"],
                "loss_pct": econ["total_loss_pct"],
                "co2_kg": round(ing_co2, 4),
                "top_origin_name": csrc["geography"]["sheds"][0]["name"] if csrc["geography"]["sheds"] else "—",
                "misc_bucket": csrc["geography"]["misc_bucket"],
                "pointer_note": csrc["pointer_note"],
                "sheds": csrc["geography"]["sheds"],
                "stages": csrc["stages"],
            }
        )

        # Stage rollup
        for st in csrc["stages"]:
            sr = stage_rollup[st["stage_id"]]
            if st["active"]:
                sr["active_ingredient_count"] += 1
                sr["value_add_usd"] += st["value_add_usd_per_kg"] * wt_kg
                sr["margin_usd"] += st["margin_usd_per_kg"] * wt_kg
                sr["transport_usd"] += st["transport_usd_per_kg"] * wt_kg
                sr["cost_usd"] += st["stage_total_usd_per_kg"] * wt_kg
                sr["weighted_hours"] += st["duration_hours"] * wt_g
                sr["weighted_loss_pct"] += st["loss_pct"] * wt_g

        # Accumulate geographic origins across ingredients
        for sh in csrc["geography"]["sheds"]:
            sh_frac = sh["share_pct"] / 100.0
            sh_mass_g = wt_g * sh_frac
            sh_cost = ing_retail * sh_frac
            sh_km_mass = sh["distance_km"] * sh_mass_g
            sh_age_mass = csrc["journey"]["total_hours"] * sh_mass_g

            key = f"DISH_MISC::{granularity}" if sh["is_misc_bucket"] else sh["key"]
            if sh["is_misc_bucket"]:
                misc_dish_summary["sub_regions"] += sh.get("merged_micro_count", 1)
                misc_dish_summary["producer_clusters"] += sh.get("producer_clusters", 0)
                if sh.get("country"):
                    misc_dish_summary["countries"].add(sh["country"])
                for ex in sh.get("named_examples", []):
                    if ex not in misc_dish_summary["named_examples"]:
                        misc_dish_summary["named_examples"].append(ex)
                misc_dish_summary["source_breakdown"].append(
                    {
                        "source_id": sid,
                        "source_name": csrc["name"],
                        "source_icon": csrc["icon"],
                        "misc_share_of_source_pct": sh["share_pct"],
                        "mass_g": round(sh_mass_g, 1),
                        "sub_regions": sh.get("merged_micro_count", 1),
                        "producer_clusters": sh.get("producer_clusters", 0),
                        "named_examples": sh.get("named_examples", []),
                        "notes": sh.get("notes", ""),
                    }
                )

            if key not in origin_accum:
                origin_accum[key] = {
                    "key": key,
                    "region_id": "misc_rest_bucket" if sh["is_misc_bucket"] else sh["region_id"],
                    "name": "Misc / Rest of Food Shed (Long Tail)" if sh["is_misc_bucket"] else sh["name"],
                    "meso_region": "Multi-Region Long Tail" if sh["is_misc_bucket"] else sh["meso_region"],
                    "macro_region": "Misc / Long Tail" if sh["is_misc_bucket"] else sh["macro_region"],
                    "country": "Multi-Region" if sh["is_misc_bucket"] else sh["country"],
                    "lat_w": sh["lat"] * sh_mass_g,
                    "lon_w": sh["lon"] * sh_mass_g,
                    "dist_w": sh_km_mass,
                    "age_w": sh_age_mass,
                    "mass_g": sh_mass_g,
                    "cost_usd": sh_cost,
                    "freight_mode": sh["freight_mode"],
                    "freight_icon": sh["freight_icon"],
                    "is_misc_bucket": sh["is_misc_bucket"],
                    "ingredients_supplied": [csrc["name"]],
                    "sub_regions_count": sh.get("merged_micro_count", 1),
                    "producer_clusters": sh.get("producer_clusters", 0),
                    "named_examples": list(sh.get("named_examples", [])),
                }
            else:
                oa = origin_accum[key]
                oa["lat_w"] += sh["lat"] * sh_mass_g
                oa["lon_w"] += sh["lon"] * sh_mass_g
                oa["dist_w"] += sh_km_mass
                oa["age_w"] += sh_age_mass
                oa["mass_g"] += sh_mass_g
                oa["cost_usd"] += sh_cost
                if csrc["name"] not in oa["ingredients_supplied"]:
                    oa["ingredients_supplied"].append(csrc["name"])
                if sh["is_misc_bucket"]:
                    oa["sub_regions_count"] += sh.get("merged_micro_count", 1)
                    oa["producer_clusters"] += sh.get("producer_clusters", 0)
                    for ex in sh.get("named_examples", []):
                        if ex not in oa["named_examples"]:
                            oa["named_examples"].append(ex)

    # Finalize ingredient shares & chronology
    for row in ing_rows:
        row["mass_share_pct"] = round((row["weight_grams"] / total_mass_g * 100.0) if total_mass_g > 0 else 0.0, 1)
        row["cost_share_pct"] = round((row["cost_usd"] / total_ing_retail_usd * 100.0) if total_ing_retail_usd > 0 else 0.0, 1)
        row["food_miles_share_raw"] = row["weighted_distance_km"] * row["weight_grams"]

    total_food_miles_raw = sum(r["food_miles_share_raw"] for r in ing_rows) or 1.0
    for row in ing_rows:
        row["food_miles_share_pct"] = round(row["food_miles_share_raw"] / total_food_miles_raw * 100.0, 1)

    weighted_dish_km = total_food_miles_raw / (total_mass_g or 1.0)
    weighted_dish_hours = sum(r["journey_hours"] * r["weight_grams"] for r in ing_rows) / (total_mass_g or 1.0)
    freshest = min(ing_rows, key=lambda r: r["journey_hours"]) if ing_rows else None
    oldest = max(ing_rows, key=lambda r: r["journey_hours"]) if ing_rows else None
    age_spread_ratio = round((oldest["journey_hours"] / max(1.0, freshest["journey_hours"])) if (freshest and oldest) else 1.0, 1)

    # Dish-level plate financials (ingredients delivered retail + restaurant/table prep cost & margin)
    prep_cost = _safe_float(product.get("prep_cost_usd", 0.0))
    prep_margin = _safe_float(product.get("prep_margin_usd", 0.0))
    final_plate_price_usd = total_ing_retail_usd + prep_cost + prep_margin

    # Finalize origins list & Pareto across chosen lens
    origins_list = []
    for oa in origin_accum.values():
        m = oa["mass_g"] or 1e-6
        mass_pct = (oa["mass_g"] / total_mass_g * 100.0) if total_mass_g > 0 else 0.0
        cost_pct = (oa["cost_usd"] / total_ing_retail_usd * 100.0) if total_ing_retail_usd > 0 else 0.0
        km_pct = (oa["dist_w"] / total_food_miles_raw * 100.0) if total_food_miles_raw > 0 else 0.0
        age_pct = (oa["age_w"] / max(1.0, sum(x["age_w"] for x in origin_accum.values()))) * 100.0
        if oa["is_misc_bucket"]:
            misc_dish_summary["mass_share_pct"] = round(mass_pct, 1)
            misc_dish_summary["cost_share_pct"] = round(cost_pct, 1)
        origins_list.append(
            {
                "key": oa["key"],
                "region_id": oa["region_id"],
                "name": (
                    f"Misc / Rest Bucket ({oa['sub_regions_count']} sub-regions · {oa['producer_clusters']:,} clusters)"
                    if oa["is_misc_bucket"]
                    else oa["name"]
                ),
                "short_name": "Misc / Long Tail" if oa["is_misc_bucket"] else oa["name"],
                "meso_region": oa["meso_region"],
                "macro_region": oa["macro_region"],
                "country": oa["country"],
                "lat": round(oa["lat_w"] / m, 3),
                "lon": round(oa["lon_w"] / m, 3),
                "distance_km": round(oa["dist_w"] / m, 0),
                "avg_age_hours": round(oa["age_w"] / m, 1),
                "mass_g": round(oa["mass_g"], 1),
                "cost_usd": round(oa["cost_usd"], 4),
                "mass_share_pct": round(mass_pct, 2),
                "cost_share_pct": round(cost_pct, 2),
                "food_miles_share_pct": round(km_pct, 2),
                "age_share_pct": round(age_pct, 2),
                "freight_mode": oa["freight_mode"],
                "freight_icon": oa["freight_icon"],
                "is_misc_bucket": oa["is_misc_bucket"],
                "ingredients_supplied": oa["ingredients_supplied"],
                "sub_regions_count": oa["sub_regions_count"],
                "producer_clusters": oa["producer_clusters"],
                "named_examples": oa["named_examples"][:12],
            }
        )

    lens_map = {
        "mass": "mass_share_pct",
        "cost": "cost_share_pct",
        "food_miles": "food_miles_share_pct",
        "age": "age_share_pct",
    }
    origin_pareto_key = lens_map.get(pareto_lens, "mass_share_pct")
    origin_pareto = _compute_pareto_and_diversity(origins_list, origin_pareto_key)
    ing_pareto_cost = _compute_pareto_and_diversity(ing_rows, "cost_share_pct")
    ing_pareto_mass = _compute_pareto_and_diversity(ing_rows, "mass_share_pct")

    # Geographic Variety Score (0-100): Shannon H', unique non-misc origins, countries, and distance span
    non_misc_origins = [o for o in origins_list if not o["is_misc_bucket"]]
    unique_countries = len({o["country"] for o in non_misc_origins} | misc_dish_summary["countries"])
    shannon_norm = min(1.0, origin_pareto["shannon_h"] / 2.4)
    origin_norm = min(1.0, len(non_misc_origins) / 14.0)
    country_norm = min(1.0, unique_countries / 6.0)
    dist_norm = min(1.0, math.log1p(weighted_dish_km) / math.log1p(8000.0))
    variety_score = round((0.40 * shannon_norm + 0.25 * origin_norm + 0.20 * country_norm + 0.15 * dist_norm) * 100.0, 1)

    if variety_score >= 72:
        variety_tier = "Global Tapestry"
    elif variety_score >= 54:
        variety_tier = "Continental Mosaic"
    elif variety_score >= 36:
        variety_tier = "Regional Basket"
    else:
        variety_tier = "Hyper-Local Shed"

    # Stage rollup list
    stages_final = []
    for s in STANDARD_STAGES:
        sr = stage_rollup[s["id"]]
        avg_h = sr["weighted_hours"] / (total_mass_g or 1.0)
        avg_l = sr["weighted_loss_pct"] / (total_mass_g or 1.0)
        stages_final.append(
            {
                "stage_id": sr["stage_id"],
                "order": sr["order"],
                "name": sr["name"],
                "short_name": sr["short_name"],
                "icon": sr["icon"],
                "color": sr["color"],
                "active_ingredient_count": sr["active_ingredient_count"],
                "total_ingredients": len(ing_rows),
                "value_add_usd": round(sr["value_add_usd"], 4),
                "margin_usd": round(sr["margin_usd"], 4),
                "transport_usd": round(sr["transport_usd"], 4),
                "cost_usd": round(sr["cost_usd"], 4),
                "weighted_hours": round(avg_h, 1),
                "weighted_human": format_duration_human(avg_h),
                "weighted_loss_pct": round(avg_l, 2),
                "pointer": sr["pointer"],
            }
        )

    avg_active_steps = round(sum(r["active_stage_count"] for r in ing_rows) / max(1, len(ing_rows)), 1)
    weighted_loss_pct = round(sum(r["loss_pct"] * r["weight_grams"] for r in ing_rows) / (total_mass_g or 1.0), 1)

    # Margin & Cost Waterfall for the Plate
    waterfall = [
        {
            "id": "farm_gate",
            "label": "Farmers (Farm-Gate + S1)",
            "color": "#10b981",
            "usd": round(total_farm_gate_usd, 4),
            "pct": round(total_farm_gate_usd / final_plate_price_usd * 100.0, 1) if final_plate_price_usd else 0.0,
        },
        {
            "id": "processing_handling",
            "label": "Cooling, Milling & Processing (Value-Add)",
            "color": "#38bdf8",
            "usd": round(total_val_add_usd, 4),
            "pct": round(total_val_add_usd / final_plate_price_usd * 100.0, 1) if final_plate_price_usd else 0.0,
        },
        {
            "id": "transport",
            "label": "All-Stage Transportation & Freight",
            "color": "#f43f5e",
            "usd": round(total_transport_usd, 4),
            "pct": round(total_transport_usd / final_plate_price_usd * 100.0, 1) if final_plate_price_usd else 0.0,
        },
        {
            "id": "midstream_margin",
            "label": "Mandi, Cold-Store, Processor & Brand Margins",
            "color": "#f59e0b",
            "usd": round(total_mid_margin_usd, 4),
            "pct": round(total_mid_margin_usd / final_plate_price_usd * 100.0, 1) if final_plate_price_usd else 0.0,
        },
        {
            "id": "retail_and_spoilage",
            "label": "Wholesale/Retail Margin + Spoilage Buffer",
            "color": "#c084fc",
            "usd": round(total_retail_margin_usd + total_spoilage_usd, 4),
            "pct": round((total_retail_margin_usd + total_spoilage_usd) / final_plate_price_usd * 100.0, 1) if final_plate_price_usd else 0.0,
        },
        {
            "id": "table_prep",
            "label": "Final Kitchen / Table Conversion & Margin",
            "color": "#eab308",
            "usd": round(prep_cost + prep_margin, 4),
            "pct": round((prep_cost + prep_margin) / final_plate_price_usd * 100.0, 1) if final_plate_price_usd else 0.0,
        },
    ]

    return {
        "id": product["id"],
        "geo_id": product["geo_id"],
        "name": product["name"],
        "category": product["category"],
        "icon": product["icon"],
        "serving_size_g": round(total_mass_g, 0),
        "description": product["description"],
        "fun_fact_pointer": product["fun_fact_pointer"],
        "is_custom": bool(product.get("is_custom", False)),
        "summary": {
            "final_plate_price_usd": round(final_plate_price_usd, 3),
            "raw_ingredients_retail_usd": round(total_ing_retail_usd, 3),
            "farmer_total_usd": round(total_farm_gate_usd, 3),
            "transport_total_usd": round(total_transport_usd, 3),
            "farmer_share_of_plate_pct": round(total_farm_gate_usd / final_plate_price_usd * 100.0, 1) if final_plate_price_usd else 0.0,
            "farmer_share_of_ingredients_pct": round(total_farm_gate_usd / total_ing_retail_usd * 100.0, 1) if total_ing_retail_usd else 0.0,
            "transport_share_of_plate_pct": round(total_transport_usd / final_plate_price_usd * 100.0, 1) if final_plate_price_usd else 0.0,
            "avg_active_steps": avg_active_steps,
            "weighted_distance_km": round(weighted_dish_km, 0),
            "weighted_age_hours": round(weighted_dish_hours, 1),
            "weighted_age_human": format_duration_human(weighted_dish_hours),
            "freshest_ingredient": {"name": freshest["name"], "hours": freshest["journey_hours"], "human": freshest["journey_human"]} if freshest else None,
            "oldest_ingredient": {"name": oldest["name"], "hours": oldest["journey_hours"], "human": oldest["journey_human"]} if oldest else None,
            "age_spread_ratio": age_spread_ratio,
            "weighted_loss_pct": weighted_loss_pct,
            "total_co2_kg": round(total_co2_kg, 3),
            "variety_score": variety_score,
            "variety_tier": variety_tier,
            "unique_origin_nodes": len(non_misc_origins),
            "unique_countries": unique_countries,
            "ingredient_count": len(ing_rows),
        },
        "waterfall": waterfall,
        "stages": stages_final,
        "ingredients": sorted(ing_rows, key=lambda r: r["journey_hours"]),
        "pareto": {
            "lens": pareto_lens,
            "granularity": granularity,
            "origins": origin_pareto,
            "ingredients_by_cost": ing_pareto_cost,
            "ingredients_by_mass": ing_pareto_mass,
        },
        "misc_bucket": {
            "mass_share_pct": misc_dish_summary["mass_share_pct"],
            "cost_share_pct": misc_dish_summary["cost_share_pct"],
            "sub_regions": misc_dish_summary["sub_regions"],
            "producer_clusters": misc_dish_summary["producer_clusters"],
            "countries": sorted(misc_dish_summary["countries"]),
            "named_examples": misc_dish_summary["named_examples"][:16],
            "source_breakdown": misc_dish_summary["source_breakdown"],
        },
    }


def compute_source_forward(
    source: Dict[str, Any],
    products: List[Dict[str, Any]],
    sources_by_id: Dict[str, Dict[str, Any]],
    granularity: str = "micro",
    shock: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Farm -> Table forward mapping: traces one raw agricultural source forward
    through its 8 standardized steps into all dependent dishes & byproducts.
    """
    csrc = compute_source_metrics(source, granularity=granularity, shock=shock)
    downstream_products = []

    for prod in products:
        matching = [i for i in prod.get("ingredients", []) if i["source_id"] == source["id"]]
        if not matching:
            continue
        cprod = compute_product_metrics(prod, sources_by_id, granularity=granularity, shock=shock)
        ing_detail = next((i for i in cprod["ingredients"] if i["source_id"] == source["id"]), None)
        if not ing_detail:
            continue
        downstream_products.append(
            {
                "product_id": prod["id"],
                "name": prod["name"],
                "icon": prod["icon"],
                "category": prod["category"],
                "role": ing_detail["role"],
                "form_used": ing_detail["form_used"],
                "weight_grams": ing_detail["weight_grams"],
                "mass_share_of_dish_pct": ing_detail["mass_share_pct"],
                "cost_share_of_dish_pct": ing_detail["cost_share_pct"],
                "food_miles_share_of_dish_pct": ing_detail["food_miles_share_pct"],
                "dish_plate_price_usd": cprod["summary"]["final_plate_price_usd"],
                "source_cost_in_dish_usd": ing_detail["cost_usd"],
                "dish_variety_score": cprod["summary"]["variety_score"],
            }
        )

    downstream_products.sort(key=lambda x: x["mass_share_of_dish_pct"], reverse=True)
    csrc["downstream_products"] = downstream_products
    return csrc


def compute_geo_overview(
    geo: Dict[str, Any],
    sources: List[Dict[str, Any]],
    products: List[Dict[str, Any]],
    granularity: str = "micro",
) -> Dict[str, Any]:
    """Compute Geography-wide Observatory KPIs, Pareto origin leaderboard, and product comparison matrix."""
    sources_by_id = {s["id"]: s for s in sources}
    comp_sources = [compute_source_metrics(s, granularity=granularity) for s in sources]
    comp_products = [compute_product_metrics(p, sources_by_id, granularity=granularity) for p in products]

    # Aggregate all origins across all sources to see macro food-shed hubs
    hub_map: Dict[str, Dict[str, Any]] = {}
    total_misc_subregions = 0
    total_misc_clusters = 0
    for cs in comp_sources:
        mb = cs["geography"]["misc_bucket"]
        total_misc_subregions += mb["sub_regions"]
        total_misc_clusters += mb["producer_clusters"]
        for sh in cs["geography"]["sheds"]:
            k = "GLOBAL_MISC" if sh["is_misc_bucket"] else sh["key"]
            if k not in hub_map:
                hub_map[k] = {
                    "key": k,
                    "name": "All Misc / Rest Buckets Combined" if sh["is_misc_bucket"] else sh["name"],
                    "country": "Multi-Region" if sh["is_misc_bucket"] else sh["country"],
                    "lat": sh["lat"],
                    "lon": sh["lon"],
                    "is_misc_bucket": sh["is_misc_bucket"],
                    "share_points": sh["share_pct"],
                    "sources_count": 1,
                    "source_names": [cs["name"]],
                    "distance_km": sh["distance_km"],
                }
            else:
                hub_map[k]["share_points"] += sh["share_pct"]
                hub_map[k]["sources_count"] += 1
                if cs["name"] not in hub_map[k]["source_names"]:
                    hub_map[k]["source_names"].append(cs["name"])

    hub_pareto = _compute_pareto_and_diversity(list(hub_map.values()), "share_points")

    avg_farmer_share = round(
        sum(s["economics"]["farmer_share_pct"] for s in comp_sources) / max(1, len(comp_sources)), 1
    )
    avg_transport_share = round(
        sum(s["economics"]["transport_share_pct"] for s in comp_sources) / max(1, len(comp_sources)), 1
    )
    avg_active_steps = round(
        sum(s["active_stage_count"] for s in comp_sources) / max(1, len(comp_sources)), 1
    )
    avg_variety = round(
        sum(p["summary"]["variety_score"] for p in comp_products) / max(1, len(comp_products)), 1
    )
    avg_food_miles = round(
        sum(p["summary"]["weighted_distance_km"] for p in comp_products) / max(1, len(comp_products)), 0
    )

    return {
        "geography": geo,
        "granularity": granularity,
        "kpis": {
            "product_count": len(comp_products),
            "source_count": len(comp_sources),
            "avg_active_steps": avg_active_steps,
            "avg_farmer_share_pct": avg_farmer_share,
            "avg_transport_share_pct": avg_transport_share,
            "avg_variety_score": avg_variety,
            "avg_food_miles_km": avg_food_miles,
            "total_misc_subregions": total_misc_subregions,
            "total_misc_clusters": total_misc_clusters,
        },
        "products": [
            {
                "id": p["id"],
                "name": p["name"],
                "icon": p["icon"],
                "category": p["category"],
                "is_custom": p["is_custom"],
                "summary": p["summary"],
                "misc_bucket": {
                    "mass_share_pct": p["misc_bucket"]["mass_share_pct"],
                    "sub_regions": p["misc_bucket"]["sub_regions"],
                    "producer_clusters": p["misc_bucket"]["producer_clusters"],
                },
            }
            for p in comp_products
        ],
        "sources": [
            {
                "id": s["id"],
                "name": s["name"],
                "icon": s["icon"],
                "category": s["category"],
                "is_custom": s["is_custom"],
                "perishability_tier": s["perishability_tier"],
                "active_stage_count": s["active_stage_count"],
                "journey": s["journey"],
                "economics": s["economics"],
                "weighted_distance_km": s["geography"]["weighted_distance_km"],
                "pareto_label": s["geography"]["pareto"]["pareto_ratio_label"],
                "misc_bucket": s["geography"]["misc_bucket"],
            }
            for s in comp_sources
        ],
        "shed_pareto": hub_pareto,
    }


def _age_color(hours: float) -> str:
    if hours <= 48:
        return "#10b981"
    if hours <= 360:
        return "#38bdf8"
    if hours <= 2160:
        return "#f59e0b"
    return "#c084fc"


def _category_color(cat: str) -> str:
    return {
        "Produce": "#10b981",
        "Grain & Pulse": "#f59e0b",
        "Dairy & Protein": "#38bdf8",
        "Spice & Oilseed": "#fb923c",
        "Beverage & Cocoa": "#c084fc",
    }.get(cat, "#818cf8")


def compute_sankey_graph(
    geo: Dict[str, Any],
    sources: List[Dict[str, Any]],
    products: List[Dict[str, Any]],
    scope: str = "product",
    target_id: Optional[str] = None,
    granularity: str = "micro",
    weight: str = "mass",
    mode: str = "physical",
) -> Dict[str, Any]:
    """
    Build a multi-column fluid Sankey flow graph for ANY pivot scope:
      - scope='product':   Product -> Ingredients -> Key Processing/Cold Hubs -> Origin Sheds (+ Misc) [-> Value Split]
      - scope='source':    Origin Sheds -> Raw Source -> Active 8-Stages -> Dependent Dishes & Co-Products
      - scope='origin':    Origin Region -> Crops Grown Here -> Processing/Freight Hubs -> All Dependent Dishes
      - scope='geography': Top Origin Belts (+ Misc) -> Shared Crops -> All City Dishes
    Every node carries click-pivot metadata (`pivot_scope`, `pivot_id`) so users can glide fluidly
    in either direction across the entire food web!
    """
    sources_by_id = {s["id"]: s for s in sources}
    w_lens = weight if weight in ("mass", "cost", "food_miles") else "mass"
    mode_kind = mode if mode in ("physical", "value", "age") else "physical"

    nodes: Dict[str, Dict[str, Any]] = {}
    links: List[Dict[str, Any]] = []

    def add_node(nid: str, col: int, label: str, color: str, **meta: Any) -> None:
        if nid not in nodes:
            nodes[nid] = {
                "id": nid,
                "col": col,
                "label": label,
                "color": color,
                **meta,
            }

    def add_link(src_id: str, dst_id: str, value: float, color: str, **meta: Any) -> None:
        if value <= 0.0001:
            return
        # Merge parallel links between same (src_id, dst_id)
        for lk in links:
            if lk["source"] == src_id and lk["target"] == dst_id:
                lk["value"] = round(lk["value"] + value, 4)
                return
        links.append(
            {
                "source": src_id,
                "target": dst_id,
                "value": round(value, 4),
                "color": color,
                **meta,
            }
        )

    def _ing_weight(ing: Dict[str, Any]) -> float:
        if w_lens == "cost":
            return max(0.01, _safe_float(ing.get("cost_usd", 0.05)))
        if w_lens == "food_miles":
            return max(1.0, _safe_float(ing.get("weighted_distance_km", 100.0)) * _safe_float(ing.get("weight_grams", 10.0)) / 1000.0)
        return max(1.0, _safe_float(ing.get("weight_grams", 10.0)))

    unit_label = "g" if w_lens == "mass" else ("$" if w_lens == "cost" else "kg·km")

    # ------------------------------------------------------------------
    # SCOPE 1: PRODUCT (Table -> Farm backward deconstruction)
    # ------------------------------------------------------------------
    if scope == "product":
        prod = next((p for p in products if p["id"] == target_id), None) or (products[0] if products else None)
        if not prod:
            return {"scope": "product", "columns": [], "nodes": [], "links": []}
        cprod = compute_product_metrics(prod, sources_by_id, granularity=granularity, pareto_lens=w_lens)

        col_titles = (
            ["Final Table Product", "Ingredients (Click to Trace)", "Primary Processing & Cold Hub", f"Origin Belts ({granularity.title()})", "Economic Value Capture"]
            if mode_kind == "value"
            else ["Final Table Product", "Ingredients (Click to Trace)", "Processing & Logistics Hub", f"Origin Belts ({granularity.title()})"]
        )

        root_nid = f"prod::{prod['id']}"
        add_node(
            root_nid,
            0,
            f"{prod['icon']} {prod['name']}",
            "#10b981",
            kind="product",
            pivot_scope="geography",
            pivot_id=geo["id"],
            subtitle=f"{geo['anchor_city']} · ${cprod['summary']['final_plate_price_usd']:.2f} plate",
            pointer=prod["fun_fact_pointer"],
            stats={
                "serving_g": cprod["serving_size_g"],
                "plate_usd": cprod["summary"]["final_plate_price_usd"],
                "farmer_pct": cprod["summary"]["farmer_share_of_plate_pct"],
                "age_human": cprod["summary"]["weighted_age_human"],
                "km": cprod["summary"]["weighted_distance_km"],
            },
        )

        # Aggregate hubs & origins cleanly (cap minor origin tail visually while keeping Misc bucket explicit)
        for ing in cprod["ingredients"]:
            w_val = _ing_weight(ing)
            ing_nid = f"src::{ing['source_id']}"
            ing_col = _age_color(ing["journey_hours"]) if mode_kind == "age" else _category_color(ing["category"])
            add_node(
                ing_nid,
                1,
                f"{ing['icon']} {ing['name']}",
                ing_col,
                kind="source",
                pivot_scope="source",
                pivot_id=ing["source_id"],
                subtitle=f"{ing['weight_grams']}g · {ing['journey_human']} · {ing['active_stage_count']}/8 steps",
                pointer=ing["pointer_note"],
                stats={
                    "weight_g": ing["weight_grams"],
                    "cost_usd": ing["cost_usd"],
                    "farmer_pct": ing["farmer_share_pct"],
                    "age_human": ing["journey_human"],
                    "age_hours": ing["journey_hours"],
                    "km": ing["weighted_distance_km"],
                    "loss_pct": ing["loss_pct"],
                },
            )
            add_link(
                root_nid,
                ing_nid,
                w_val,
                ing_col,
                detail=f"{ing['weight_grams']}g ({ing['mass_share_pct']}%) · ${ing['cost_usd']:.2f} · {ing['journey_human']}",
            )

            # Pick the most informative processing/logistics hub (S4 actor if active, else S3/S2)
            s4 = next((st for st in ing["stages"] if st["stage_id"] == "S4" and st["active"]), None)
            s2 = next((st for st in ing["stages"] if st["stage_id"] == "S2" and st["active"]), None)
            s5 = next((st for st in ing["stages"] if st["stage_id"] == "S5" and st["active"]), None)
            hub_stage = s4 or s2 or ing["stages"][0]
            hub_actor = hub_stage["actor"]
            hub_nid = f"hub::{hub_actor}"
            hub_color = "#fb923c" if s4 else "#38bdf8"
            if mode_kind == "age":
                hub_color = _age_color(ing["journey_hours"])
            add_node(
                hub_nid,
                2,
                f"⚙️ {hub_actor}",
                hub_color,
                kind="hub",
                pivot_scope="source",
                pivot_id=ing["source_id"],
                subtitle=f"{hub_stage['operation_label'][:34]} · Buffer: {s5['duration_human'] if s5 else 'Direct'}",
                pointer=hub_stage["pointer"],
                stats={
                    "stage_id": hub_stage["stage_id"],
                    "duration_human": hub_stage["duration_human"],
                    "margin_usd_kg": hub_stage["margin_usd_per_kg"],
                    "loss_pct": hub_stage["loss_pct"],
                },
            )
            add_link(
                ing_nid,
                hub_nid,
                w_val,
                hub_color,
                detail=f"{hub_stage['operation_label']} · Loss {hub_stage['loss_pct']}% · Buffer {s5['duration_human'] if s5 else 'None'}",
            )

            # Flow from Hub -> Origin Sheds (keeping Misc bucket distinct & counted!)
            for sh in ing["sheds"]:
                frac = sh["share_pct"] / 100.0
                if frac <= 0:
                    continue
                is_misc = bool(sh["is_misc_bucket"])
                orig_nid = "orig::MISC_BUCKET" if is_misc else f"orig::{sh['key']}"
                orig_label = (
                    f"🧺 Misc / Rest ({cprod['misc_bucket']['sub_regions']} belts · {cprod['misc_bucket']['producer_clusters']:,} clusters)"
                    if is_misc
                    else f"{sh['freight_icon']} {sh['name']}"
                )
                orig_color = "#f59e0b" if is_misc else (FREIGHT_MODES.get(sh["freight_mode"], {}).get("color", "#38bdf8"))
                if mode_kind == "age":
                    orig_color = _age_color(ing["journey_hours"])
                add_node(
                    orig_nid,
                    3,
                    orig_label,
                    orig_color,
                    kind="misc" if is_misc else "origin",
                    is_misc_bucket=is_misc,
                    pivot_scope="origin" if not is_misc else "geography",
                    pivot_id=sh["key"] if not is_misc else geo["id"],
                    subtitle=(
                        f"{cprod['misc_bucket']['mass_share_pct']}% dish mass · {', '.join(cprod['misc_bucket']['named_examples'][:3])}"
                        if is_misc
                        else f"{sh['meso_region']} · {int(sh['distance_km']):,} km ({sh['freight_mode_name'].split()[0]})"
                    ),
                    pointer=(
                        f"Long-tail swing pool: {', '.join(cprod['misc_bucket']['named_examples'][:6])}"
                        if is_misc
                        else f"Click to pivot onto {sh['name']} and see ALL products fed by this region!"
                    ),
                    stats={
                        "distance_km": sh["distance_km"],
                        "freight_mode": sh["freight_mode_name"],
                        "country": sh["country"],
                        "sub_regions": cprod["misc_bucket"]["sub_regions"] if is_misc else sh.get("merged_micro_count", 1),
                        "clusters": cprod["misc_bucket"]["producer_clusters"] if is_misc else 0,
                    },
                )
                add_link(
                    hub_nid,
                    orig_nid,
                    w_val * frac,
                    orig_color,
                    detail=f"{sh['share_pct']}% of {ing['name']} · {int(sh['distance_km']):,} km via {sh['freight_mode_name']}",
                )

        # Optional 5th column: Economic Value Split (when mode == 'value')
        if mode_kind == "value":
            # Distribute each origin's total incoming flow into the 5 waterfall tiers proportionally
            origin_totals: Dict[str, float] = {}
            for lk in links:
                if lk["target"].startswith("orig::"):
                    origin_totals[lk["target"]] = origin_totals.get(lk["target"], 0.0) + lk["value"]
            for wf in cprod["waterfall"]:
                wf_nid = f"wf::{wf['id']}"
                add_node(
                    wf_nid,
                    4,
                    f"{wf['label'].split('(')[0].strip()} ({wf['pct']}%)",
                    wf["color"],
                    kind="margin",
                    pivot_scope=None,
                    pivot_id=None,
                    subtitle=f"${wf['usd']:.2f} of ${cprod['summary']['final_plate_price_usd']:.2f} plate",
                    pointer=f"Captures {wf['pct']}% (${wf['usd']:.2f}) of the consumer plate price.",
                    stats={"usd": wf["usd"], "pct": wf["pct"]},
                )
                wf_frac = wf["pct"] / 100.0
                for onid, otot in origin_totals.items():
                    add_link(onid, wf_nid, otot * wf_frac, wf["color"], detail=f"{wf['label']}: {wf['pct']}%")

        return {
            "scope": "product",
            "target_id": prod["id"],
            "title": f"{prod['icon']} {prod['name']}",
            "subtitle": f"{geo['anchor_city']} · {cprod['summary']['variety_tier']} ({cprod['summary']['variety_score']}/100) · Age Spread {cprod['summary']['age_spread_ratio']}×",
            "pointer": prod["fun_fact_pointer"],
            "unit": unit_label,
            "weight_lens": w_lens,
            "mode": mode_kind,
            "granularity": granularity,
            "columns": col_titles,
            "nodes": list(nodes.values()),
            "links": links,
            "summary": cprod["summary"],
        }

    # ------------------------------------------------------------------
    # SCOPE 2: SOURCE (Farm -> Table forward trace of one raw crop/protein)
    # ------------------------------------------------------------------
    if scope == "source":
        src = sources_by_id.get(target_id) or (sources[0] if sources else None)
        if not src:
            return {"scope": "source", "columns": [], "nodes": [], "links": []}
        csrc = compute_source_forward(src, products, sources_by_id, granularity=granularity)
        total_flow = 100.0

        col_titles = [
            f"Origin Belts ({granularity.title()})",
            "Raw Agricultural Source",
            "Active 8-Stage Value & Margin Split",
            "Final Products & Co-Products",
        ]

        src_nid = f"src::{src['id']}"
        src_col = _age_color(csrc["journey"]["total_hours"]) if mode_kind == "age" else _category_color(csrc["category"])
        add_node(
            src_nid,
            1,
            f"{src['icon']} {src['name']}",
            src_col,
            kind="source",
            pivot_scope="geography",
            pivot_id=geo["id"],
            subtitle=f"${csrc['economics']['farm_gate_base_usd_per_kg']:.2f} → ${csrc['economics']['delivered_retail_usd_per_kg']:.2f}/kg · {csrc['journey']['human']}",
            pointer=src["pointer_note"],
            stats={
                "farmer_pct": csrc["economics"]["farmer_share_pct"],
                "transport_pct": csrc["economics"]["transport_share_pct"],
                "age_human": csrc["journey"]["human"],
                "km": csrc["geography"]["weighted_distance_km"],
            },
        )

        # Col 0 -> Col 1: Origins -> Source
        for sh in csrc["geography"]["sheds"]:
            is_misc = bool(sh["is_misc_bucket"])
            onid = "orig::MISC_SRC" if is_misc else f"orig::{sh['key']}"
            ocol = "#f59e0b" if is_misc else FREIGHT_MODES.get(sh["freight_mode"], {}).get("color", "#38bdf8")
            lbl = (
                f"🧺 Misc ({sh.get('merged_micro_count', 1)} belts · {sh.get('producer_clusters', 0):,} clusters)"
                if is_misc
                else f"{sh['freight_icon']} {sh['name']}"
            )
            add_node(
                onid,
                0,
                lbl,
                ocol,
                kind="misc" if is_misc else "origin",
                is_misc_bucket=is_misc,
                pivot_scope="origin" if not is_misc else None,
                pivot_id=sh["key"] if not is_misc else None,
                subtitle=f"{sh['share_pct']}% · {int(sh['distance_km']):,} km ({sh['freight_mode_name'].split()[0]})",
                pointer=sh.get("notes") or f"Click to see ALL crops and dishes originating from {sh['name']}.",
            )
            add_link(onid, src_nid, sh["share_pct"], ocol, detail=f"{sh['share_pct']}% of {src['name']} · {int(sh['distance_km']):,} km")

        # Col 1 -> Col 2: Source -> Active Stages (weighted by cost/margin+transport+val_add or equal time share)
        active_stages = [st for st in csrc["stages"] if st["active"]]
        stage_weights = []
        for st in active_stages:
            if mode_kind == "age":
                sw = max(1.0, math.log1p(st["duration_hours"]))
            else:
                sw = max(0.03, st["stage_total_usd_per_kg"] + (csrc["economics"]["farm_gate_base_usd_per_kg"] if st["stage_id"] == "S1" else 0.0))
            stage_weights.append((st, sw))
        sw_sum = sum(x[1] for x in stage_weights) or 1.0

        # Col 3: Dependent Dishes + Byproducts
        downstream = csrc["downstream_products"]
        byprods = csrc["byproducts"][:3]
        dest_items = []
        for dp in downstream:
            dest_items.append(
                {
                    "id": f"prod::{dp['product_id']}",
                    "label": f"{dp['icon']} {dp['name']}",
                    "weight": max(8.0, dp["weight_grams"]),
                    "color": "#10b981",
                    "pivot_scope": "product",
                    "pivot_id": dp["product_id"],
                    "subtitle": f"{dp['weight_grams']}g ({dp['mass_share_of_dish_pct']}% of dish · {dp['cost_share_of_dish_pct']}% input $)",
                    "pointer": f"Click to smoothly deconstruct {dp['name']} backward!",
                }
            )
        if not dest_items:
            for idx, bp in enumerate(byprods):
                dest_items.append(
                    {
                        "id": f"bp::{idx}",
                        "label": f"↳ {bp}",
                        "weight": 25.0,
                        "color": "#818cf8",
                        "pivot_scope": None,
                        "pivot_id": None,
                        "subtitle": "Downstream co-product stream",
                        "pointer": bp,
                    }
                )
        else:
            # Add one compact co-product branch node showing secondary streams
            dest_items.append(
                {
                    "id": "bp::co_products",
                    "label": f"🔄 Other Co-Products ({len(byprods)} streams)",
                    "weight": sum(x["weight"] for x in dest_items) * 0.22,
                    "color": "#818cf8",
                    "pivot_scope": None,
                    "pivot_id": None,
                    "subtitle": ", ".join(byprods),
                    "pointer": f"Industrial/culinary co-products: {', '.join(csrc['byproducts'])}",
                }
            )

        dest_sum = sum(x["weight"] for x in dest_items) or 1.0
        for d in dest_items:
            add_node(
                d["id"],
                3,
                d["label"],
                d["color"],
                kind="product" if d["pivot_scope"] == "product" else "byproduct",
                pivot_scope=d["pivot_scope"],
                pivot_id=d["pivot_id"],
                subtitle=d["subtitle"],
                pointer=d["pointer"],
            )

        for st, sw in stage_weights:
            val = total_flow * (sw / sw_sum)
            st_nid = f"stage::{st['stage_id']}"
            add_node(
                st_nid,
                2,
                f"{st['icon']} {st['stage_id']} {st['short_name']}",
                st["color"],
                kind="stage",
                pivot_scope=None,
                pivot_id=None,
                subtitle=f"{st['duration_human']} · Margin ${st['margin_usd_per_kg']:.2f} · Freight ${st['transport_usd_per_kg']:.2f}/kg",
                pointer=st["pointer"],
            )
            add_link(src_nid, st_nid, val, st["color"], detail=f"{st['operation_label']} ({st['duration_human']}) · Loss {st['loss_pct']}%")
            for d in dest_items:
                add_link(st_nid, d["id"], val * (d["weight"] / dest_sum), d["color"], detail=f"Feeds {d['label']}")

        return {
            "scope": "source",
            "target_id": src["id"],
            "title": f"{src['icon']} {src['name']} — Forward Supply Flow",
            "subtitle": f"{geo['anchor_city']} · Farmer Share {csrc['economics']['farmer_share_pct']}% · {csrc['active_stage_count']}/8 stages · Feeds {len(downstream)} dishes",
            "pointer": src["pointer_note"],
            "unit": "% share",
            "weight_lens": w_lens,
            "mode": mode_kind,
            "granularity": granularity,
            "columns": col_titles,
            "nodes": list(nodes.values()),
            "links": links,
            "summary": csrc["economics"],
        }

    # ------------------------------------------------------------------
    # SCOPE 3: ORIGIN (Geographic Belt -> Crops Grown Here -> All Final Dishes)
    # ------------------------------------------------------------------
    if scope == "origin":
        col_titles = [
            f"Selected Origin Belt ({granularity.title()})",
            "Crops & Proteins Sourced Here",
            "Processing & Freight Hubs",
            f"Final Products in {geo['anchor_city']}",
        ]
        matched_origin_label = target_id or "Origin Belt"
        matched_any = False

        for prod in products:
            cprod = compute_product_metrics(prod, sources_by_id, granularity=granularity, pareto_lens=w_lens)
            for ing in cprod["ingredients"]:
                for sh in ing["sheds"]:
                    if sh["key"] == target_id or sh["region_id"] == target_id:
                        matched_any = True
                        matched_origin_label = f"{sh['freight_icon']} {sh['name']}"
                        val = _ing_weight(ing) * (sh["share_pct"] / 100.0)
                        onid = f"orig::{sh['key']}"
                        add_node(
                            onid,
                            0,
                            matched_origin_label,
                            FREIGHT_MODES.get(sh["freight_mode"], {}).get("color", "#38bdf8"),
                            kind="origin",
                            pivot_scope="geography",
                            pivot_id=geo["id"],
                            subtitle=f"{sh['meso_region']} · {int(sh['distance_km']):,} km to {geo['anchor_city']}",
                            pointer=f"Click to zoom out to the full {geo['anchor_city']} food shed!",
                        )
                        snid = f"src::{ing['source_id']}"
                        scol = _category_color(ing["category"])
                        add_node(
                            snid,
                            1,
                            f"{ing['icon']} {ing['name']}",
                            scol,
                            kind="source",
                            pivot_scope="source",
                            pivot_id=ing["source_id"],
                            subtitle=f"{sh['share_pct']}% of crop from here · {ing['journey_human']}",
                            pointer=ing["pointer_note"],
                        )
                        s4 = next((st for st in ing["stages"] if st["stage_id"] == "S4" and st["active"]), ing["stages"][0])
                        hnid = f"hub::{s4['actor']}"
                        add_node(
                            hnid,
                            2,
                            f"⚙️ {s4['actor']}",
                            "#fb923c",
                            kind="hub",
                            pivot_scope="source",
                            pivot_id=ing["source_id"],
                            subtitle=s4["operation_label"][:36],
                            pointer=s4["pointer"],
                        )
                        pnid = f"prod::{prod['id']}"
                        add_node(
                            pnid,
                            3,
                            f"{prod['icon']} {prod['name']}",
                            "#10b981",
                            kind="product",
                            pivot_scope="product",
                            pivot_id=prod["id"],
                            subtitle=f"${cprod['summary']['final_plate_price_usd']:.2f} plate · Click to deconstruct",
                            pointer=prod["fun_fact_pointer"],
                        )
                        add_link(onid, snid, val, scol, detail=f"{sh['share_pct']}% share of {ing['name']}")
                        add_link(snid, hnid, val, "#fb923c", detail=s4["operation_label"])
                        add_link(hnid, pnid, val, "#10b981", detail=f"Delivers into {prod['name']}")

        if not matched_any:
            return compute_sankey_graph(geo, sources, products, scope="geography", granularity=granularity, weight=w_lens, mode=mode_kind)

        return {
            "scope": "origin",
            "target_id": target_id,
            "title": f"{matched_origin_label} → {geo['anchor_city']} Tables",
            "subtitle": f"Forward regional impact across all mapped dishes in {geo['name']}",
            "pointer": "Click any crop or final dish node to glide directly into its detailed supply web.",
            "unit": unit_label,
            "weight_lens": w_lens,
            "mode": mode_kind,
            "granularity": granularity,
            "columns": col_titles,
            "nodes": list(nodes.values()),
            "links": links,
        }

    # ------------------------------------------------------------------
    # SCOPE 4: GEOGRAPHY (Full City Food-Shed Macro Web — All Dishes Connected!)
    # ------------------------------------------------------------------
    col_titles = [
        f"Top Pareto Origin Belts + Misc ({granularity.title()})",
        "Shared Agricultural Crops & Proteins",
        f"Final Meals in {geo['anchor_city']}",
    ]
    origin_rank_totals: Dict[str, float] = {}
    computed_prods = [compute_product_metrics(p, sources_by_id, granularity=granularity, pareto_lens=w_lens) for p in products]

    # Rank non-misc origins so the macro view shows top 9 Pareto belts cleanly + Misc
    for cp in computed_prods:
        for ing in cp["ingredients"]:
            w_val = _ing_weight(ing)
            for sh in ing["sheds"]:
                if not sh["is_misc_bucket"]:
                    origin_rank_totals[sh["key"]] = origin_rank_totals.get(sh["key"], 0.0) + w_val * (sh["share_pct"] / 100.0)

    top_origin_keys = {k for k, _ in sorted(origin_rank_totals.items(), key=lambda x: x[1], reverse=True)[:9]}

    misc_sub_total = 0
    misc_cluster_total = 0
    for s in sources:
        cs = compute_source_metrics(s, granularity=granularity)
        misc_sub_total += cs["geography"]["misc_bucket"]["sub_regions"]
        misc_cluster_total += cs["geography"]["misc_bucket"]["producer_clusters"]

    for prod, cp in zip(products, computed_prods):
        pnid = f"prod::{prod['id']}"
        add_node(
            pnid,
            2,
            f"{prod['icon']} {prod['name']}",
            "#10b981",
            kind="product",
            pivot_scope="product",
            pivot_id=prod["id"],
            subtitle=f"${cp['summary']['final_plate_price_usd']:.2f} · {int(cp['summary']['weighted_distance_km']):,} km · Click to deconstruct",
            pointer=prod["fun_fact_pointer"],
        )
        for ing in cp["ingredients"]:
            w_val = _ing_weight(ing)
            snid = f"src::{ing['source_id']}"
            scol = _age_color(ing["journey_hours"]) if mode_kind == "age" else _category_color(ing["category"])
            add_node(
                snid,
                1,
                f"{ing['icon']} {ing['name']}",
                scol,
                kind="source",
                pivot_scope="source",
                pivot_id=ing["source_id"],
                subtitle=f"{ing['journey_human']} · Farmer {ing['farmer_share_pct']}%",
                pointer=ing["pointer_note"],
            )
            add_link(snid, pnid, w_val, scol, detail=f"{ing['weight_grams']}g into {prod['name']}")

            for sh in ing["sheds"]:
                frac = sh["share_pct"] / 100.0
                use_misc = bool(sh["is_misc_bucket"]) or (sh["key"] not in top_origin_keys)
                onid = "orig::GEO_MISC" if use_misc else f"orig::{sh['key']}"
                ocol = "#f59e0b" if use_misc else FREIGHT_MODES.get(sh["freight_mode"], {}).get("color", "#38bdf8")
                olbl = (
                    f"🧺 Misc & Secondary Belts ({misc_sub_total}+ sub-regions · {misc_cluster_total:,} clusters)"
                    if use_misc
                    else f"{sh['freight_icon']} {sh['name']}"
                )
                add_node(
                    onid,
                    0,
                    olbl,
                    ocol,
                    kind="misc" if use_misc else "origin",
                    is_misc_bucket=use_misc,
                    pivot_scope=None if use_misc else "origin",
                    pivot_id=None if use_misc else sh["key"],
                    subtitle="Explicitly counted long-tail + secondary belts" if use_misc else f"{sh['meso_region']} · {int(sh['distance_km']):,} km",
                    pointer="Click any named origin belt to isolate all crops & meals depending on it!" if not use_misc else "Aggregates all long-tail swing counties and secondary belts.",
                )
                add_link(onid, snid, w_val * frac, ocol, detail=f"{sh['share_pct']}% of {ing['name']}")

    return {
        "scope": "geography",
        "target_id": geo["id"],
        "title": f"🌍 Full {geo['anchor_city']} Food-Shed Macro Sankey",
        "subtitle": f"See how all {len(products)} meals share the same underlying agricultural corridors — click ANY node to zoom fluidly!",
        "pointer": geo.get("active_city", {}).get("note") or geo["description"],
        "unit": unit_label,
        "weight_lens": w_lens,
        "mode": mode_kind,
        "granularity": granularity,
        "columns": col_titles,
        "nodes": list(nodes.values()),
        "links": links,
    }

