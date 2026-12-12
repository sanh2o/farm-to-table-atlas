/**
 * Fluid 60fps Interactive Sankey Flow Canvas for FarmToTableAtlas.
 *
 * Features:
 * - True multi-column proportional Sankey layout with smooth animated spring/lerp transitions
 * - Luminous translucent cubic-Bézier ribbons + animated directional flow droplets
 * - Full upstream + downstream connected-path highlighting on hover (dims unrelated flows smoothly)
 * - Click ANY node to pivot fluidly (Product <-> Ingredient <-> Origin Belt <-> Full City Web)
 * - Smooth drag-pan & scroll-zoom with 1-click Reset View
 * - Supports instant visual direction reversal (Table -> Farm OR Farm -> Table)
 */

(function () {
  class FluidSankeyCanvas {
    constructor(canvasId, tooltipId) {
      this.canvas = document.getElementById(canvasId);
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.tooltip = document.getElementById(tooltipId);
      this.data = null;
      this.direction = "table_to_farm"; // flows left->right in graph order; reversing flips visual columns smoothly
      this.paused = false;
      this.t = 0;

      // Layout state (animated interpolation!)
      this.targetNodes = new Map();
      this.curNodes = new Map();
      this.layoutLinks = [];
      this.colTitles = [];
      this.colCenters = [];

      // Camera (pan + zoom)
      this.cam = { x: 0, y: 0, zoom: 1.0, tx: 0, ty: 0, tzoom: 1.0 };
      this.dragging = false;
      this.dragStart = { x: 0, y: 0, cx: 0, cy: 0 };
      this.movedDuringDrag = false;

      // Hover state
      this.hoveredNode = null;
      this.hoveredLink = null;
      this.connectedNodeIds = new Set();
      this.connectedLinkIdxs = new Set();
      this.onNodePivot = null;

      if (this.canvas) {
        this._bindEvents();
        this._loop();
      }
    }

    setData(graphData, direction = null) {
      this.data = graphData;
      if (direction) this.direction = direction;
      this._computeLayout();
    }

    setDirection(dir) {
      this.direction = dir;
      if (this.data) this._computeLayout();
    }

    togglePause() {
      this.paused = !this.paused;
      return this.paused;
    }

    resetCamera() {
      this.cam.tx = 0;
      this.cam.ty = 0;
      this.cam.tzoom = 1.0;
    }

    zoomBy(factor) {
      this.cam.tzoom = Math.max(0.65, Math.min(2.4, this.cam.tzoom * factor));
    }

    _computeLayout() {
      if (!this.data || !this.canvas) return;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const rawNodes = this.data.nodes || [];
      const rawLinks = this.data.links || [];
      if (!rawNodes.length) {
        this.targetNodes.clear();
        this.layoutLinks = [];
        return;
      }

      const maxCol = Math.max(...rawNodes.map((n) => n.col));
      const numCols = maxCol + 1;

      // Visual column flip when in Farm -> Table mode on a Product Sankey (or Table -> Farm on a Source/Origin/Geo Sankey)
      const shouldReverseCols =
        (this.data.scope === "product" && this.direction === "farm_to_table") ||
        (this.data.scope !== "product" && this.direction === "table_to_farm");

      const rawTitles = this.data.columns || [];
      this.colTitles = shouldReverseCols ? [...rawTitles].reverse() : [...rawTitles];

      const pad = { top: 56, bottom: 26, left: 32, right: 32 };
      const nodeW = 20;
      const usableW = w - pad.left - pad.right - nodeW;
      const usableH = h - pad.top - pad.bottom;

      // Compute node totals = max(sum_in, sum_out)
      const inSum = new Map();
      const outSum = new Map();
      rawLinks.forEach((lk) => {
        outSum.set(lk.source, (outSum.get(lk.source) || 0) + lk.value);
        inSum.set(lk.target, (inSum.get(lk.target) || 0) + lk.value);
      });

      const cols = Array.from({ length: numCols }, () => []);
      rawNodes.forEach((n) => {
        const vcol = shouldReverseCols ? maxCol - n.col : n.col;
        const val = Math.max(0.01, inSum.get(n.id) || 0, outSum.get(n.id) || 0);
        cols[vcol].push({ ...n, vcol, value: val });
      });

      // Sort each column by descending value (keeping misc bucket neatly at the bottom of its column)
      cols.forEach((arr) => {
        arr.sort((a, b) => {
          if (Boolean(a.is_misc_bucket) !== Boolean(b.is_misc_bucket)) {
            return a.is_misc_bucket ? 1 : -1;
          }
          return b.value - a.value;
        });
      });

      // Determine uniform vertical scale across columns so ribbon thickness is visually consistent
      let globalScale = Infinity;
      const nodeGap = 13;
      cols.forEach((arr) => {
        const totalV = arr.reduce((s, n) => s + n.value, 0) || 1;
        const availH = Math.max(80, usableH - nodeGap * Math.max(0, arr.length - 1));
        globalScale = Math.min(globalScale, availH / totalV);
      });

      this.colCenters = [];
      const nextTargets = new Map();

      cols.forEach((arr, cIdx) => {
        const x = pad.left + (numCols > 1 ? (usableW * cIdx) / (numCols - 1) : usableW / 2);
        this.colCenters.push(x + nodeW / 2);

        // Compute heights with clean minimum visibility
        const rawHeights = arr.map((n) => Math.max(14, n.value * globalScale));
        const totalBlockH = rawHeights.reduce((a, b) => a + b, 0) + nodeGap * Math.max(0, arr.length - 1);
        const fitRatio = totalBlockH > usableH ? usableH / totalBlockH : 1.0;

        const finalHeights = rawHeights.map((rh) => Math.max(11, rh * fitRatio));
        const finalGap = nodeGap * fitRatio;
        const usedH = finalHeights.reduce((a, b) => a + b, 0) + finalGap * Math.max(0, arr.length - 1);
        let y = pad.top + Math.max(0, (usableH - usedH) / 2);

        arr.forEach((n, i) => {
          const nh = finalHeights[i];
          const obj = {
            ...n,
            x,
            y,
            w: nodeW,
            h: nh,
          };
          nextTargets.set(n.id, obj);
          if (!this.curNodes.has(n.id)) {
            // Smooth entry from nearby center
            this.curNodes.set(n.id, { ...obj, y: pad.top + usableH * 0.45, h: Math.max(6, nh * 0.5) });
          } else {
            // Update metadata while keeping current animated coordinates
            const prev = this.curNodes.get(n.id);
            this.curNodes.set(n.id, { ...obj, x: prev.x, y: prev.y, h: prev.h });
          }
          y += nh + finalGap;
        });
      });

      // Remove stale nodes
      for (const k of Array.from(this.curNodes.keys())) {
        if (!nextTargets.has(k)) this.curNodes.delete(k);
      }
      this.targetNodes = nextTargets;

      // Orient links left-to-right based on visual columns
      this.layoutLinks = rawLinks
        .map((lk, idx) => {
          const s = nextTargets.get(lk.source);
          const t = nextTargets.get(lk.target);
          if (!s || !t) return null;
          const swapped = s.vcol > t.vcol;
          return {
            idx,
            rawSource: lk.source,
            rawTarget: lk.target,
            leftId: swapped ? lk.target : lk.source,
            rightId: swapped ? lk.source : lk.target,
            value: lk.value,
            color: lk.color || s.color || "#38bdf8",
            detail: lk.detail || "",
            swapped,
          };
        })
        .filter(Boolean);
    }

    _updateTraceSet() {
      this.connectedNodeIds.clear();
      this.connectedLinkIdxs.clear();

      if (this.hoveredLink) {
        this.connectedLinkIdxs.add(this.hoveredLink.idx);
        this.connectedNodeIds.add(this.hoveredLink.leftId);
        this.connectedNodeIds.add(this.hoveredLink.rightId);
        this._traceWalk(this.hoveredLink.leftId, "left");
        this._traceWalk(this.hoveredLink.rightId, "right");
        return;
      }

      if (this.hoveredNode) {
        this.connectedNodeIds.add(this.hoveredNode.id);
        this._traceWalk(this.hoveredNode.id, "left");
        this._traceWalk(this.hoveredNode.id, "right");
      }
    }

    _traceWalk(startId, dir) {
      const queue = [startId];
      const visited = new Set([startId]);
      while (queue.length) {
        const cur = queue.shift();
        for (const lk of this.layoutLinks) {
          if (dir === "right" && lk.leftId === cur) {
            this.connectedLinkIdxs.add(lk.idx);
            this.connectedNodeIds.add(lk.rightId);
            if (!visited.has(lk.rightId)) {
              visited.add(lk.rightId);
              queue.push(lk.rightId);
            }
          } else if (dir === "left" && lk.rightId === cur) {
            this.connectedLinkIdxs.add(lk.idx);
            this.connectedNodeIds.add(lk.leftId);
            if (!visited.has(lk.leftId)) {
              visited.add(lk.leftId);
              queue.push(lk.leftId);
            }
          }
        }
      }
    }

    _drawFrame() {
      const ctx = this.ctx;
      if (!ctx) return;
      const w = this.canvas.width;
      const h = this.canvas.height;

      // Smooth spring lerp for camera & nodes
      const ease = 0.14;
      this.cam.x += (this.cam.tx - this.cam.x) * ease;
      this.cam.y += (this.cam.ty - this.cam.y) * ease;
      this.cam.zoom += (this.cam.tzoom - this.cam.zoom) * ease;

      for (const [id, tgt] of this.targetNodes.entries()) {
        const cur = this.curNodes.get(id);
        if (!cur) continue;
        cur.x += (tgt.x - cur.x) * ease;
        cur.y += (tgt.y - cur.y) * ease;
        cur.h += (tgt.h - cur.h) * ease;
      }

      // Rich deep-slate canvas background
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#081018");
      bg.addColorStop(0.5, "#0b1420");
      bg.addColorStop(1, "#081017");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural dot grid
      ctx.fillStyle = "rgba(148, 163, 184, 0.08)";
      for (let gx = 24; gx < w; gx += 32) {
        for (let gy = 48; gy < h; gy += 32) {
          ctx.fillRect(gx, gy, 1.2, 1.2);
        }
      }

      ctx.save();
      ctx.translate(w / 2 + this.cam.x, h / 2 + this.cam.y);
      ctx.scale(this.cam.zoom, this.cam.zoom);
      ctx.translate(-w / 2, -h / 2);

      // Column header pills
      this.colTitles.forEach((title, idx) => {
        const cx = this.colCenters[idx];
        if (cx === undefined) return;
        ctx.font = "700 11px ui-monospace, monospace";
        const tw = ctx.measureText(title.toUpperCase()).width;
        const px = Math.max(8, Math.min(w - tw - 16, cx - tw / 2));
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.beginPath();
        ctx.roundRect(px - 8, 12, tw + 16, 22, 6);
        ctx.fill();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.3)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#7dd3fc";
        ctx.textAlign = "left";
        ctx.fillText(title.toUpperCase(), px, 27);
      });

      // Compute stacked vertical offsets on each node's right and left faces
      const rightOff = new Map();
      const leftOff = new Map();
      const rightTotals = new Map();
      const leftTotals = new Map();

      this.layoutLinks.forEach((lk) => {
        rightTotals.set(lk.leftId, (rightTotals.get(lk.leftId) || 0) + lk.value);
        leftTotals.set(lk.rightId, (leftTotals.get(lk.rightId) || 0) + lk.value);
      });

      // Sort links cleanly by target Y then source Y to minimize ribbon crossings
      const orderedLinks = [...this.layoutLinks].sort((a, b) => {
        const sa = this.curNodes.get(a.leftId);
        const sb = this.curNodes.get(b.leftId);
        const ta = this.curNodes.get(a.rightId);
        const tb = this.curNodes.get(b.rightId);
        if (!sa || !sb || !ta || !tb) return 0;
        if (Math.abs(sa.y - sb.y) > 2) return sa.y - sb.y;
        return ta.y - tb.y;
      });

      const hasHover = Boolean(this.hoveredNode || this.hoveredLink);
      this._renderedRibbons = [];

      // Draw curved gradient Sankey ribbons
      orderedLinks.forEach((lk) => {
        const s = this.curNodes.get(lk.leftId);
        const t = this.curNodes.get(lk.rightId);
        if (!s || !t) return;

        const rTot = rightTotals.get(lk.leftId) || 1;
        const lTot = leftTotals.get(lk.rightId) || 1;
        const h1 = Math.max(2.2, (lk.value / rTot) * s.h);
        const h2 = Math.max(2.2, (lk.value / lTot) * t.h);

        const y1Top = s.y + (rightOff.get(lk.leftId) || 0);
        const y2Top = t.y + (leftOff.get(lk.rightId) || 0);
        rightOff.set(lk.leftId, (rightOff.get(lk.leftId) || 0) + h1);
        leftOff.set(lk.rightId, (leftOff.get(lk.rightId) || 0) + h2);

        const x1 = s.x + s.w;
        const x2 = t.x;
        const cx1 = x1 + (x2 - x1) * 0.48;
        const cx2 = x2 - (x2 - x1) * 0.48;

        const isHighlighted = !hasHover || this.connectedLinkIdxs.has(lk.idx);

        // Filled ribbon band (top edge -> right -> bottom edge -> left)
        const grad = ctx.createLinearGradient(x1, y1Top, x2, y2Top);
        grad.addColorStop(0, s.color || lk.color);
        grad.addColorStop(1, t.color || lk.color);

        ctx.save();
        ctx.globalAlpha = isHighlighted ? (hasHover ? 0.54 : 0.30) : 0.05;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x1, y1Top);
        ctx.bezierCurveTo(cx1, y1Top, cx2, y2Top, x2, y2Top);
        ctx.lineTo(x2, y2Top + h2);
        ctx.bezierCurveTo(cx2, y2Top + h2, cx1, y1Top + h1, x1, y1Top + h1);
        ctx.closePath();
        ctx.fill();

        // Crisp luminous top filament when highlighted
        if (isHighlighted && hasHover) {
          ctx.globalAlpha = 0.82;
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x1, y1Top + h1 / 2);
          ctx.bezierCurveTo(cx1, y1Top + h1 / 2, cx2, y2Top + h2 / 2, x2, y2Top + h2 / 2);
          ctx.stroke();
        }

        // Animated luminous droplets gliding along active flow direction
        if (isHighlighted && h1 >= 3.2) {
          const ym1 = y1Top + h1 * 0.5;
          const ym2 = y2Top + h2 * 0.5;
          const count = hasHover ? 2 : 1;
          for (let p = 0; p < count; p++) {
            let u = (this.t * 0.22 + lk.idx * 0.17 + p * 0.5) % 1.0;
            // Flow direction: always glides left->right along the active reading direction!
            const inv = 1 - u;
            const px = inv * inv * inv * x1 + 3 * inv * inv * u * cx1 + 3 * inv * u * u * cx2 + u * u * u * x2;
            const py = inv * inv * inv * ym1 + 3 * inv * inv * u * ym1 + 3 * inv * u * u * ym2 + u * u * u * ym2;
            ctx.globalAlpha = hasHover ? 0.95 : 0.6;
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(px, py, hasHover ? 2.7 : 2.0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        this._renderedRibbons.push({
          lk,
          x1,
          x2,
          cx1,
          cx2,
          ym1: y1Top + h1 * 0.5,
          ym2: y2Top + h2 * 0.5,
          thickness: Math.max(6, (h1 + h2) * 0.5),
          sLabel: s.label,
          tLabel: t.label,
        });
      });

      // Draw Nodes & crisp labels
      const maxVCol = this.colTitles.length - 1;
      for (const n of this.curNodes.values()) {
        const isHighlighted = !hasHover || this.connectedNodeIds.has(n.id);
        const isSelf = this.hoveredNode && this.hoveredNode.id === n.id;

        ctx.save();
        ctx.globalAlpha = isHighlighted ? 1.0 : 0.24;

        // Node pill body
        ctx.fillStyle = n.color || "#38bdf8";
        ctx.beginPath();
        ctx.roundRect(n.x, n.y, n.w, n.h, 5);
        ctx.fill();

        if (n.is_misc_bucket) {
          ctx.strokeStyle = "#fde68a";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (isSelf || (isHighlighted && hasHover)) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = isSelf ? 2.2 : 1.2;
          ctx.stroke();
        }

        // Clickable indicator glow dot if node pivots!
        if (n.pivot_scope && n.h >= 16) {
          ctx.fillStyle = "rgba(8, 16, 24, 0.72)";
          ctx.beginPath();
          ctx.arc(n.x + n.w / 2, n.y + n.h / 2, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(n.x + n.w / 2, n.y + n.h / 2, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Label placement: left-most column places label right; right-most places label left; middle columns place right with dark backing chip
        const placeLeft = n.vcol === maxVCol && maxVCol > 0;
        const lblText = n.label.length > 34 ? n.label.slice(0, 33) + "…" : n.label;
        const subText = n.h >= 28 && n.subtitle ? (n.subtitle.length > 38 ? n.subtitle.slice(0, 37) + "…" : n.subtitle) : "";

        ctx.font = isSelf ? "700 12px Inter, sans-serif" : "600 11.5px Inter, sans-serif";
        const tw = ctx.measureText(lblText).width;
        ctx.font = "500 10px ui-monospace, monospace";
        const sw = subText ? ctx.measureText(subText).width : 0;
        const boxW = Math.max(tw, sw) + 12;
        const boxH = subText ? 30 : 18;
        const bx = placeLeft ? n.x - boxW - 7 : n.x + n.w + 7;
        const by = n.y + n.h / 2 - boxH / 2;

        ctx.fillStyle = isSelf ? "rgba(15, 28, 44, 0.96)" : "rgba(8, 15, 23, 0.80)";
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 5);
        ctx.fill();
        if (isSelf) {
          ctx.strokeStyle = n.color || "#38bdf8";
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        ctx.textAlign = "left";
        ctx.font = isSelf ? "700 12px Inter, sans-serif" : "600 11.5px Inter, sans-serif";
        ctx.fillStyle = n.is_misc_bucket ? "#fcd34d" : "#f1f5f9";
        ctx.fillText(lblText, bx + 6, by + 13);

        if (subText) {
          ctx.font = "500 10px ui-monospace, monospace";
          ctx.fillStyle = "#94a3b8";
          ctx.fillText(subText, bx + 6, by + 25);
        }

        ctx.restore();
      }

      ctx.restore();
    }

    _screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = (clientX - rect.left) * (this.canvas.width / rect.width);
      const sy = (clientY - rect.top) * (this.canvas.height / rect.height);
      const w = this.canvas.width;
      const h = this.canvas.height;
      const wx = (sx - w / 2 - this.cam.x) / this.cam.zoom + w / 2;
      const wy = (sy - h / 2 - this.cam.y) / this.cam.zoom + h / 2;
      return { wx, wy, rect };
    }

    _hitTest(wx, wy) {
      // 1. Check nodes (including generous hit box around label edge)
      for (const n of this.curNodes.values()) {
        if (wx >= n.x - 10 && wx <= n.x + n.w + 10 && wy >= n.y - 3 && wy <= n.y + n.h + 3) {
          return { node: n, link: null };
        }
      }
      // 2. Check ribbons by sampling Bezier centerline
      for (const rb of this._renderedRibbons || []) {
        if (wx < rb.x1 || wx > rb.x2) continue;
        const u = (wx - rb.x1) / Math.max(1, rb.x2 - rb.x1);
        const inv = 1 - u;
        const cy =
          inv * inv * inv * rb.ym1 +
          3 * inv * inv * u * rb.ym1 +
          3 * inv * u * u * rb.ym2 +
          u * u * u * rb.ym2;
        if (Math.abs(wy - cy) <= Math.max(7, rb.thickness * 0.65)) {
          return { node: null, link: rb };
        }
      }
      return { node: null, link: null };
    }

    _loop() {
      if (!this.paused) this.t += 0.016;
      this._drawFrame();
      requestAnimationFrame(() => this._loop());
    }

    _bindEvents() {
      this.canvas.addEventListener("mousedown", (e) => {
        this.dragging = true;
        this.movedDuringDrag = false;
        this.dragStart = { x: e.clientX, y: e.clientY, cx: this.cam.tx, cy: this.cam.ty };
      });

      window.addEventListener("mouseup", () => {
        this.dragging = false;
      });

      this.canvas.addEventListener("mousemove", (e) => {
        if (this.dragging) {
          const dx = e.clientX - this.dragStart.x;
          const dy = e.clientY - this.dragStart.y;
          if (Math.hypot(dx, dy) > 4) this.movedDuringDrag = true;
          this.cam.tx = this.dragStart.cx + dx;
          this.cam.ty = this.dragStart.cy + dy;
          if (this.tooltip) this.tooltip.classList.add("hidden");
          return;
        }

        const { wx, wy, rect } = this._screenToWorld(e.clientX, e.clientY);
        const { node, link } = this._hitTest(wx, wy);

        const changed = node !== this.hoveredNode || (link && link.lk) !== this.hoveredLink;
        this.hoveredNode = node;
        this.hoveredLink = link ? link.lk : null;
        if (changed) this._updateTraceSet();

        this.canvas.style.cursor = node && node.pivot_scope ? "pointer" : this.dragging ? "grabbing" : "grab";

        if ((node || link) && this.tooltip) {
          if (node) {
            const pivotHint = node.pivot_scope
              ? `<div style="margin-top:6px;color:#6ee7b7;font-weight:700;">↗ Click to glide fluidly into this ${node.kind}</div>`
              : "";
            this.tooltip.innerHTML = `
              <div style="font-weight:700;color:#fff;margin-bottom:3px;">${node.label}</div>
              ${node.subtitle ? `<div style="font-family:monospace;color:#7dd3fc;font-size:11px;">${node.subtitle}</div>` : ""}
              ${node.pointer ? `<div style="margin-top:5px;color:#fde68a;font-size:11.5px;">💡 ${node.pointer}</div>` : ""}
              ${pivotHint}
            `;
          } else if (link) {
            this.tooltip.innerHTML = `
              <div style="font-weight:700;color:#fff;margin-bottom:3px;">${link.sLabel} → ${link.tLabel}</div>
              <div style="font-family:monospace;color:#7dd3fc;font-size:11.5px;">Flow: ${Number(link.lk.value).toFixed(1)} ${this.data?.unit || ""}</div>
              ${link.lk.detail ? `<div style="margin-top:4px;color:#cbd5e1;font-size:11.5px;">${link.lk.detail}</div>` : ""}
            `;
          }
          this.tooltip.classList.remove("hidden");
          const tx = Math.min(rect.width - 300, Math.max(10, e.clientX - rect.left + 16));
          const ty = Math.min(rect.height - 140, Math.max(10, e.clientY - rect.top + 16));
          this.tooltip.style.left = `${tx}px`;
          this.tooltip.style.top = `${ty}px`;
        } else if (this.tooltip) {
          this.tooltip.classList.add("hidden");
        }
      });

      this.canvas.addEventListener("mouseleave", () => {
        this.hoveredNode = null;
        this.hoveredLink = null;
        this._updateTraceSet();
        if (this.tooltip) this.tooltip.classList.add("hidden");
      });

      this.canvas.addEventListener("click", (e) => {
        if (this.movedDuringDrag) return;
        const { wx, wy } = this._screenToWorld(e.clientX, e.clientY);
        const { node } = this._hitTest(wx, wy);
        if (node && node.pivot_scope && this.onNodePivot) {
          this.onNodePivot(node);
        }
      });

      this.canvas.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.12 : 0.89;
          this.zoomBy(factor);
        },
        { passive: false }
      );
    }
  }

  window.FluidSankeyCanvas = FluidSankeyCanvas;
})();
