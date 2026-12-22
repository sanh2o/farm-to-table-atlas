/**
 * Interactive 60fps Bidirectional Supply-Chain Cartographic Canvas.
 *
 * Features:
 * - Zero-dependency stylized world continent outlines + graticule
 * - Auto-fit, Regional zoom, and Full-World projection modes
 * - Animated Bézier supply arcs color-coded by freight mode
 * - Bidirectional particle flow: Farm -> Table (forward) or Table -> Farm (rewind)
 * - Distinct glowing dashed ring for the Miscellaneous / Rest Long-Tail Bucket
 * - Hover pointer tooltips & click-to-inspect / flip direction
 */

(function () {
  // Simplified crisp world landmass polylines (lon, lat) for offline/instant cartography
  const LAND_POLYGONS = [
    // North America
    [[-165, 65], [-140, 69], [-115, 68], [-95, 63], [-80, 62], [-64, 52], [-55, 48], [-66, 44], [-75, 36], [-81, 25], [-83, 30], [-90, 29], [-97, 26], [-96, 19], [-88, 21], [-83, 10], [-78, 8], [-85, 11], [-93, 15], [-105, 20], [-110, 25], [-117, 32], [-124, 41], [-125, 49], [-136, 58], [-152, 60], [-165, 65]],
    // South America
    [[-78, 9], [-72, 11], [-62, 10], [-50, 1], [-35, -6], [-38, -14], [-42, -23], [-52, -33], [-64, -41], [-68, -54], [-74, -52], [-72, -37], [-70, -18], [-81, -5], [-78, 9]],
    // Europe
    [[-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 58], [5, 61], [15, 69], [28, 70], [42, 66], [50, 56], [42, 47], [30, 46], [26, 41], [22, 37], [16, 40], [12, 44], [5, 43], [-5, 36], [-9, 37]],
    // UK / Ireland
    [[-6, 50], [-2, 51], [1, 52], [-2, 58], [-6, 57], [-6, 50]],
    // Africa
    [[-17, 15], [-13, 28], [-6, 36], [10, 37], [11, 33], [24, 32], [33, 31], [43, 12], [51, 12], [41, -2], [35, -25], [20, -35], [15, -26], [12, -6], [9, 4], [-8, 5], [-17, 15]],
    // Asia + India + Middle East + SE Asia
    [[35, 36], [42, 42], [52, 40], [60, 52], [75, 68], [105, 72], [142, 68], [162, 60], [142, 52], [134, 43], [126, 35], [122, 31], [114, 22], [108, 16], [104, 10], [100, 14], [97, 16], [90, 22], [86, 20], [80, 14], [77, 8], [73, 18], [68, 24], [61, 25], [56, 26], [49, 29], [44, 13], [36, 28], [35, 36]],
    // Japan
    [[130, 31], [136, 34], [141, 38], [145, 43], [140, 42], [136, 36], [130, 31]],
    // Indonesia / Sumatra / Java
    [[95, 5], [105, -6], [115, -8], [114, -6], [104, -2], [96, 4], [95, 5]],
    // Australia
    [[114, -22], [129, -14], [142, -11], [153, -27], [149, -37], [136, -35], [115, -34], [114, -22]],
  ];

  const MODE_COLORS = {
    tractor_local: "#22c55e",
    ambient_truck: "#f59e0b",
    reefer_truck: "#38bdf8",
    rail_freight: "#a78bfa",
    ocean_container: "#06b6d4",
    air_freight: "#fb7185",
  };

  class SupplyMapCanvas {
    constructor(canvasId, tooltipId) {
      this.canvas = document.getElementById(canvasId);
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.tooltip = document.getElementById(tooltipId);
      this.nodes = [];
      this.anchor = { lat: 18.96, lon: 73.12, label: "Table" };
      this.regionalBounds = { min_lat: 6, max_lat: 36, min_lon: 66, max_lon: 98 };
      this.viewMode = "auto";
      this.direction = "table_to_farm"; // or farm_to_table
      this.paused = false;
      this.t = 0;
      this.hovered = null;
      this.screenNodes = [];
      this.onNodeClick = null;

      if (this.canvas) {
        this._bindEvents();
        this._loop();
      }
    }

    setData({ anchor, regionalBounds, nodes, direction }) {
      this.anchor = anchor;
      this.regionalBounds = regionalBounds || this.regionalBounds;
      this.nodes = nodes || [];
      this.direction = direction || "table_to_farm";
    }

    setViewMode(mode) {
      this.viewMode = mode;
    }

    togglePause() {
      this.paused = !this.paused;
      return this.paused;
    }

    _computeBounds() {
      if (this.viewMode === "world") {
        return { minLat: -56, maxLat: 74, minLon: -140, maxLon: 165 };
      }
      if (this.viewMode === "regional") {
        const b = this.regionalBounds;
        return { minLat: b.min_lat, maxLat: b.max_lat, minLon: b.min_lon, maxLon: b.max_lon };
      }
      // Auto-fit around anchor + all active nodes with generous padding
      const lats = [this.anchor.lat, ...this.nodes.map((n) => n.lat)];
      const lons = [this.anchor.lon, ...this.nodes.map((n) => n.lon)];
      let minLat = Math.min(...lats);
      let maxLat = Math.max(...lats);
      let minLon = Math.min(...lons);
      let maxLon = Math.max(...lons);

      const spanLat = Math.max(10, maxLat - minLat);
      const spanLon = Math.max(16, maxLon - minLon);
      minLat = Math.max(-58, minLat - spanLat * 0.24);
      maxLat = Math.min(76, maxLat + spanLat * 0.24);
      minLon = Math.max(-150, minLon - spanLon * 0.2);
      maxLon = Math.min(170, maxLon + spanLon * 0.2);

      // Keep aspect ratio roughly matched to canvas (2.08:1)
      const targetAspect = this.canvas.width / this.canvas.height;
      const curAspect = (maxLon - minLon) / Math.max(1, maxLat - minLat);
      if (curAspect < targetAspect) {
        const neededLon = (maxLat - minLat) * targetAspect;
        const pad = (neededLon - (maxLon - minLon)) / 2;
        minLon = Math.max(-165, minLon - pad);
        maxLon = Math.min(175, maxLon + pad);
      } else {
        const neededLat = (maxLon - minLon) / targetAspect;
        const pad = (neededLat - (maxLat - minLat)) / 2;
        minLat = Math.max(-62, minLat - pad);
        maxLat = Math.min(80, maxLat + pad);
      }
      return { minLat, maxLat, minLon, maxLon };
    }

    _project(lon, lat, b) {
      const w = this.canvas.width;
      const h = this.canvas.height;
      const x = ((lon - b.minLon) / Math.max(0.01, b.maxLon - b.minLon)) * w;
      const y = ((b.maxLat - lat) / Math.max(0.01, b.maxLat - b.minLat)) * h;
      return { x, y };
    }

    _drawFrame() {
      const ctx = this.ctx;
      if (!ctx) return;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const b = this._computeBounds();

      // Deep ocean gradient
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#08121d");
      bg.addColorStop(1, "#050a10");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Graticule grid
      ctx.strokeStyle = "rgba(56, 189, 248, 0.07)";
      ctx.lineWidth = 1;
      for (let lon = -150; lon <= 180; lon += 15) {
        if (lon < b.minLon || lon > b.maxLon) continue;
        const p = this._project(lon, 0, b);
        ctx.beginPath();
        ctx.moveTo(p.x, 0);
        ctx.lineTo(p.x, h);
        ctx.stroke();
      }
      for (let lat = -60; lat <= 75; lat += 15) {
        if (lat < b.minLat || lat > b.maxLat) continue;
        const p = this._project(0, lat, b);
        ctx.beginPath();
        ctx.moveTo(0, p.y);
        ctx.lineTo(w, p.y);
        ctx.stroke();
      }

      // Landmass polygons
      ctx.fillStyle = "#122130";
      ctx.strokeStyle = "#26415c";
      ctx.lineWidth = 1.2;
      for (const poly of LAND_POLYGONS) {
        ctx.beginPath();
        poly.forEach(([lon, lat], idx) => {
          const p = this._project(lon, lat, b);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      const anchorPt = this._project(this.anchor.lon, this.anchor.lat, b);
      this.screenNodes = [];

      // Draw arcs + animated flowing parcels
      for (let idx = 0; idx < this.nodes.length; idx++) {
        const node = this.nodes[idx];
        const pt = this._project(node.lon, node.lat, b);
        const color = node.is_misc_bucket ? "#f59e0b" : (MODE_COLORS[node.freight_mode] || "#38bdf8");
        const share = Math.max(3, Number(node.share_pct || node.norm_share_pct || 10));

        // Curved control point
        const mx = (pt.x + anchorPt.x) / 2;
        const my = (pt.y + anchorPt.y) / 2;
        const dx = anchorPt.x - pt.x;
        const dy = anchorPt.y - pt.y;
        const dist = Math.hypot(dx, dy) || 1;
        const curveSign = idx % 2 === 0 ? -1 : 1;
        const lift = Math.min(95, dist * 0.24) * curveSign;
        const cx = mx - (dy / dist) * lift;
        const cy = my + (dx / dist) * lift;

        // Arc stroke
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = this.hovered && this.hovered.key === node.key ? 0.95 : 0.42;
        ctx.lineWidth = Math.max(1.5, Math.min(6.5, share / 8.5));
        if (node.is_misc_bucket) ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.quadraticCurveTo(cx, cy, anchorPt.x, anchorPt.y);
        ctx.stroke();
        ctx.restore();

        // Flowing cargo particles (direction-aware!)
        // In Table -> Farm mode, particles rewind from Table back to Origin so you visually see deconstruction;
        // In Farm -> Table mode, particles stream from Origin into the Table hub!
        const pCount = Math.max(1, Math.min(4, Math.ceil(share / 16)));
        for (let k = 0; k < pCount; k++) {
          let u = (this.t * 0.28 + k / pCount + idx * 0.13) % 1.0;
          if (this.direction === "table_to_farm") u = 1.0 - u;
          const inv = 1 - u;
          const px = inv * inv * pt.x + 2 * inv * u * cx + u * u * anchorPt.x;
          const py = inv * inv * pt.y + 2 * inv * u * cy + u * u * anchorPt.y;
          ctx.beginPath();
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = color;
          ctx.shadowBlur = 10;
          ctx.arc(px, py, node.is_misc_bucket ? 3.2 : 3.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }

        // Origin node pin
        const radius = Math.max(6, Math.min(18, 4.5 + Math.sqrt(share) * 1.6));
        this.screenNodes.push({ ...node, x: pt.x, y: pt.y, r: radius + 4, color });

        ctx.save();
        if (node.is_misc_bucket) {
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 2.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, radius + 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.26;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius + 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#08121d";
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Compact label
        const label = node.is_misc_bucket
          ? `Misc (${node.sub_regions_count || node.merged_micro_count || "?"} belts · ${Math.round(share)}%)`
          : `${(node.short_name || node.name).slice(0, 22)} · ${Math.round(share)}%`;
        ctx.font = "600 11px Inter, sans-serif";
        const tw = ctx.measureText(label).width;
        const lx = Math.max(6, Math.min(w - tw - 12, pt.x + radius + 5));
        const ly = Math.max(16, Math.min(h - 10, pt.y + 4));
        ctx.fillStyle = "rgba(8, 15, 24, 0.84)";
        ctx.fillRect(lx - 4, ly - 11, tw + 8, 15);
        ctx.fillStyle = node.is_misc_bucket ? "#fcd34d" : "#e2eef8";
        ctx.fillText(label, lx, ly);
        ctx.restore();
      }

      // Draw Anchor Table Hub (pulsing emerald ring)
      const pulse = 1 + Math.sin(this.t * 3.5) * 0.16;
      ctx.save();
      ctx.strokeStyle = "#10b981";
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(anchorPt.x, anchorPt.y, 17 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = "#10b981";
      ctx.beginPath();
      ctx.arc(anchorPt.x, anchorPt.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#041318";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const aLabel = `🍽️ ${this.anchor.label}`;
      ctx.font = "700 12px Inter, sans-serif";
      const aw = ctx.measureText(aLabel).width;
      const ax = Math.max(8, Math.min(w - aw - 12, anchorPt.x - aw / 2));
      const ay = Math.max(20, anchorPt.y - 16);
      ctx.fillStyle = "rgba(6, 26, 20, 0.92)";
      ctx.fillRect(ax - 6, ay - 13, aw + 12, 18);
      ctx.strokeStyle = "rgba(16, 185, 129, 0.7)";
      ctx.lineWidth = 1;
      ctx.strokeRect(ax - 6, ay - 13, aw + 12, 18);
      ctx.fillStyle = "#6ee7b7";
      ctx.fillText(aLabel, ax, ay);
      ctx.restore();

      // Direction watermark top-left
      ctx.save();
      ctx.fillStyle = "rgba(10, 18, 28, 0.84)";
      ctx.fillRect(10, 10, 232, 24);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.strokeRect(10, 10, 232, 24);
      ctx.font = "600 11px ui-monospace, monospace";
      ctx.fillStyle = this.direction === "table_to_farm" ? "#7dd3fc" : "#6ee7b7";
      ctx.fillText(
        this.direction === "table_to_farm"
          ? "◀ FLOW: TABLE → FARM (DECONSTRUCT)"
          : "▶ FLOW: FARM → TABLE (FORWARD)",
        18,
        26
      );
      ctx.restore();
    }

    _loop() {
      if (!this.paused) this.t += 0.016;
      this._drawFrame();
      requestAnimationFrame(() => this._loop());
    }

    _bindEvents() {
      this.canvas.addEventListener("mousemove", (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const sx = (e.clientX - rect.left) * (this.canvas.width / rect.width);
        const sy = (e.clientY - rect.top) * (this.canvas.height / rect.height);
        let hit = null;
        for (const n of this.screenNodes) {
          if (Math.hypot(sx - n.x, sy - n.y) <= n.r + 5) {
            hit = n;
            break;
          }
        }
        this.hovered = hit;
        if (hit && this.tooltip) {
          const share = Number(hit.norm_share_pct ?? hit.share_pct ?? 0).toFixed(1);
          const miscBlock = hit.is_misc_bucket
            ? `<div style="margin-top:5px;color:#fcd34d;"><strong>Long-Tail Counts:</strong> ${hit.sub_regions_count || hit.merged_micro_count || 0} sub-regions · ${(hit.producer_clusters || 0).toLocaleString()} clusters<br/><span style="color:#cbd5e1;">Examples: ${(hit.named_examples || []).slice(0, 5).join(", ")}</span></div>`
            : "";
          const ingLine = hit.ingredients_supplied
            ? `<div style="margin-top:4px;color:#94a3b8;">Supplies: ${hit.ingredients_supplied.join(", ")}</div>`
            : "";
          this.tooltip.innerHTML = `
            <div style="font-weight:700;color:#fff;margin-bottom:3px;">${hit.freight_icon || "📍"} ${hit.name}</div>
            <div style="font-family:monospace;color:#7dd3fc;">Share: ${share}% · Distance: ${Math.round(hit.distance_km || 0).toLocaleString()} km</div>
            <div style="color:#94a3b8;font-size:11px;">Region: ${hit.meso_region || hit.country} · Mode: ${hit.freight_mode_name || hit.freight_mode}</div>
            ${ingLine}
            ${miscBlock}
          `;
          this.tooltip.classList.remove("hidden");
          const tx = Math.min(rect.width - 280, Math.max(10, e.clientX - rect.left + 14));
          const ty = Math.min(rect.height - 130, Math.max(10, e.clientY - rect.top + 14));
          this.tooltip.style.left = `${tx}px`;
          this.tooltip.style.top = `${ty}px`;
        } else if (this.tooltip) {
          this.tooltip.classList.add("hidden");
        }
      });

      this.canvas.addEventListener("mouseleave", () => {
        this.hovered = null;
        if (this.tooltip) this.tooltip.classList.add("hidden");
      });

      this.canvas.addEventListener("click", () => {
        if (this.hovered && this.onNodeClick) {
          this.onNodeClick(this.hovered);
        }
      });
    }
  }

  window.SupplyMapCanvas = SupplyMapCanvas;
})();
