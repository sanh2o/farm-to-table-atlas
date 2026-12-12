/**
 * Crisp HTML5 Canvas charts for FarmToTableAtlas:
 * - Dual-axis Pareto 80/20 chart (bars + cumulative % curve + 80% threshold line)
 * - Ingredient Cost vs Mass Pareto comparison
 */

(function () {
  function drawParetoChart(canvasId, items, options = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = "#0a1017";
    ctx.fillRect(0, 0, w, h);

    const list = (items || []).slice(0, 10);
    if (!list.length) {
      ctx.fillStyle = "#64748b";
      ctx.font = "13px Inter, sans-serif";
      ctx.fillText("No data available", 24, 40);
      return;
    }

    const pad = { top: 28, right: 48, bottom: 72, left: 46 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    // Gridlines (0, 20, 40, 60, 80, 100%)
    ctx.font = "10.5px ui-monospace, monospace";
    for (let pct = 0; pct <= 100; pct += 20) {
      const y = pad.top + plotH * (1 - pct / 100);
      ctx.strokeStyle = pct === 80 ? "rgba(245, 158, 11, 0.55)" : "rgba(148, 163, 184, 0.12)";
      ctx.lineWidth = pct === 80 ? 1.5 : 1;
      if (pct === 80) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = pct === 80 ? "#fcd34d" : "#64748b";
      ctx.textAlign = "right";
      ctx.fillText(`${pct}%`, pad.left - 6, y + 3);
      ctx.textAlign = "left";
      ctx.fillText(`${pct}%`, w - pad.right + 6, y + 3);
    }

    // 80% Pareto callout
    const y80 = pad.top + plotH * 0.2;
    ctx.fillStyle = "rgba(245, 158, 11, 0.9)";
    ctx.font = "700 10px ui-monospace, monospace";
    ctx.textAlign = "right";
    ctx.fillText("PARETO 80% LINE", w - pad.right - 6, y80 - 5);

    const slotW = plotW / list.length;
    const barW = Math.max(14, Math.min(44, slotW * 0.62));
    const maxShare = Math.max(40, ...list.map((d) => Number(d.norm_share_pct || 0))) * 1.15;

    const linePts = [];

    list.forEach((d, idx) => {
      const share = Number(d.norm_share_pct || 0);
      const cum = Number(d.cum_share_pct || 0);
      const cx = pad.left + slotW * idx + slotW / 2;
      const barH = (share / maxShare) * plotH;
      const bx = cx - barW / 2;
      const by = pad.top + plotH - barH;

      // Color coding: Misc bucket = amber striped, Pareto Core = emerald/cyan, Tail = slate-indigo
      let fill = "#475569";
      if (d.is_misc_bucket) {
        fill = "#f59e0b";
      } else if (d.in_pareto_core) {
        fill = options.coreColor || "#10b981";
      } else {
        fill = "#6366f1";
      }

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, barH, [4, 4, 0, 0]);
      ctx.fill();

      // Bar value label
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 10px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${share.toFixed(0)}%`, cx, by - 5);

      // X-axis rotated label
      const rawName = d.is_misc_bucket ? "Misc/Rest" : (d.short_name || d.name || "");
      const label = rawName.length > 16 ? rawName.slice(0, 15) + "…" : rawName;
      ctx.save();
      ctx.translate(cx, pad.top + plotH + 10);
      ctx.rotate(-0.42);
      ctx.fillStyle = d.is_misc_bucket ? "#fcd34d" : "#94a3b8";
      ctx.font = "600 10.5px Inter, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(label, 0, 4);
      ctx.restore();

      const cy = pad.top + plotH * (1 - cum / 100);
      linePts.push({ x: cx, y: cy, cum });
    });

    // Cumulative Pareto Line
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    linePts.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();

    linePts.forEach((pt) => {
      ctx.fillStyle = "#0a1017";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Legend top-left
    ctx.textAlign = "left";
    ctx.font = "600 10.5px Inter, sans-serif";
    const itemsLeg = [
      { c: options.coreColor || "#10b981", t: "Pareto Core (≤80%)" },
      { c: "#6366f1", t: "Long-Tail Named" },
      { c: "#f59e0b", t: "Misc / Rest Bucket" },
      { c: "#38bdf8", t: "Cumulative %" },
    ];
    let lx = pad.left;
    itemsLeg.forEach((lg) => {
      ctx.fillStyle = lg.c;
      ctx.fillRect(lx, 8, 9, 9);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(lg.t, lx + 13, 16);
      lx += ctx.measureText(lg.t).width + 26;
    });
  }

  window.FarmCharts = { drawParetoChart };
})();
