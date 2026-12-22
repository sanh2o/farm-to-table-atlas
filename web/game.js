/**
 * Interactive Visual Supply-Chain Game Studio for FarmToTableAtlas.
 *
 * 3 Modes:
 * 1. Route & Step Builder (Bidirectional Farm -> Table OR Table -> Farm puzzle with 60fps dispatch animation)
 * 2. Margin & Age Detective (3-Round challenge: Slice the Plate Margins, Rank Freshest->Oldest Bites, Pareto 80% Hunt)
 * 3. High Scores & Run Log (Persistent SQLite leaderboard)
 */

(function () {
  class SupplyChainGame {
    constructor(app) {
      this.app = app;
      this.mode = "route_builder";
      this.direction = "farm_to_table";
      this.selectedSourceId = null;
      this.selectedProductId = null;
      this.animFrame = null;
      this.animState = null;

      // Mode 1 state
      this.pickedStages = new Set(["S1", "S2", "S3", "S6", "S8"]);
      this.pickedFreight = "ambient_truck";
      this.pickedOriginId = "";
      this.pickedMiscGuess = 12;

      // Mode 2 state
      this.detective = {
        farmerPct: 22,
        midstreamPct: 30,
        transportPct: 12,
        retailTablePct: 36,
        orderIds: [],
        paretoCountGuess: 3,
        miscCountGuess: 15,
        revealed: false,
      };
    }

    setMode(mode) {
      this.mode = mode;
      if (this.animFrame) {
        cancelAnimationFrame(this.animFrame);
        this.animFrame = null;
      }
      this.render();
    }

    async render() {
      const root = document.getElementById("gameWorkspace");
      if (!root || !this.app.overview) return;

      if (this.mode === "route_builder") {
        await this._renderRouteBuilder(root);
      } else if (this.mode === "margin_detective") {
        await this._renderMarginDetective(root);
      } else {
        await this._renderLeaderboard(root);
      }
    }

    async _renderRouteBuilder(root) {
      const sources = this.app.overview.sources || [];
      if (!sources.length) {
        root.innerHTML = `<div class="card">No sources in active geography.</div>`;
        return;
      }
      if (!this.selectedSourceId || !sources.some((s) => s.id === this.selectedSourceId)) {
        this.selectedSourceId = sources[0].id;
      }

      const srcDetail = await this.app.fetchJson(
        `/api/sources/${encodeURIComponent(this.selectedSourceId)}?granularity=micro`
      );
      const stagesMeta = this.app.meta.stages || [];
      const freightModes = this.app.meta.freight_modes || [];
      const sheds = srcDetail.geography.sheds || [];
      if (!this.pickedOriginId || !sheds.some((s) => s.region_id === this.pickedOriginId)) {
        this.pickedOriginId = sheds[sheds.length - 1]?.region_id || "";
      }

      root.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2>🚚 Mode 1: Bidirectional Route &amp; Step Builder</h2>
              <p class="card-sub">Design the standardized supply chain for a real crop—choose which of the 8 stages to activate, pick the freight mode, spot the #1 Pareto origin, then dispatch the animated shipment!</p>
            </div>
            <div class="btn-row">
              <select id="gameSourceSelect" class="ctrl-select">
                ${sources.map((s) => `<option value="${s.id}" ${s.id === this.selectedSourceId ? "selected" : ""}>${s.icon} ${s.name}</option>`).join("")}
              </select>
              <div class="segmented small" id="gameDirToggle">
                <button data-dir="farm_to_table" class="${this.direction === "farm_to_table" ? "active" : ""}">🌾 → 🍽️ Farm to Table</button>
                <button data-dir="table_to_farm" class="${this.direction === "table_to_farm" ? "active" : ""}">🍽️ → 🌾 Table to Farm</button>
              </div>
            </div>
          </div>

          <div class="pointer-banner">
            <strong>Mission Brief (${srcDetail.icon} ${srcDetail.name}):</strong>
            Category: <b>${srcDetail.category}</b> · Perishability: <b>${srcDetail.perishability_tier.replace("_", " ")}</b> ·
            Cold Chain Required: <b>${srcDetail.cold_chain_required ? "YES ❄️" : "Ambient OK"}</b> ·
            Farm-Gate Base: <b>${this.app.fmtMoney(srcDetail.economics.farm_gate_base_usd_per_kg)}/kg</b>.
            Watch out: skipping Pre-Cooling (S2) on chilled/fresh cargo triggers live spoilage penalties during dispatch!
          </div>

          <h3 class="sub-heading">Step 1 — Toggle Active Standardized Stages (S1–S8)</h3>
          <div class="game-stage-toggles" id="gameStageToggles">
            ${stagesMeta
              .map(
                (st) => `
              <button type="button" class="stage-toggle-btn ${this.pickedStages.has(st.id) ? "selected" : ""}" data-sid="${st.id}">
                <div style="display:flex;justify-content:space-between;font-family:monospace;font-size:11px;">
                  <span>${st.id}</span>
                  <span>${this.pickedStages.has(st.id) ? "✓ ACTIVE" : "BYPASS"}</span>
                </div>
                <div style="font-weight:700;margin-top:3px;">${st.icon} ${st.short_name}</div>
              </button>
            `
              )
              .join("")}
          </div>

          <div class="two-col-grid" style="margin-top:12px;">
            <div class="metric-box">
              <label style="display:block;font-size:12px;color:#92a6bc;margin-bottom:6px;font-weight:600;">
                Step 2 — Select Primary Trunk Freight Mode
              </label>
              <select id="gameFreightSelect" class="ctrl-select" style="width:100%;">
                ${freightModes
                  .map(
                    (m) =>
                      `<option value="${m.id}" ${m.id === this.pickedFreight ? "selected" : ""}>${m.icon} ${m.name} ($${m.cost_usd_per_tkm}/t·km · ${m.cold_capable ? "Cold OK" : "Ambient"})</option>`
                  )
                  .join("")}
              </select>
            </div>

            <div class="metric-box">
              <label style="display:block;font-size:12px;color:#92a6bc;margin-bottom:6px;font-weight:600;">
                Step 3 — Identify #1 Pareto Origin &amp; Estimate Misc Bucket Share (<span id="gameMiscVal">${this.pickedMiscGuess}%</span>)
              </label>
              <div style="display:flex;gap:8px;align-items:center;">
                <select id="gameOriginSelect" class="ctrl-select" style="flex:1;">
                  ${sheds
                    .filter((s) => !s.is_misc_bucket)
                    .map(
                      (s) =>
                        `<option value="${s.region_id}" ${s.region_id === this.pickedOriginId ? "selected" : ""}>${s.name} (${Math.round(s.distance_km)} km)</option>`
                    )
                    .join("")}
                </select>
                <input type="range" id="gameMiscSlider" min="0" max="40" value="${this.pickedMiscGuess}" style="width:120px;accent-color:#f59e0b;" />
              </div>
            </div>
          </div>

          <div class="btn-row" style="margin-top:12px;">
            <button id="dispatchRunBtn" class="primary-btn">🚀 Dispatch &amp; Animate Shipment</button>
            <button id="resetPuzzleBtn" class="pill-btn">↺ Reset</button>
          </div>

          <div class="game-canvas-box">
            <canvas id="gameDispatchCanvas" width="960" height="235"></canvas>
          </div>

          <div id="gameResultPanel"></div>
        </div>
      `;

      document.getElementById("gameSourceSelect").onchange = (e) => {
        this.selectedSourceId = e.target.value;
        this.pickedOriginId = "";
        this.render();
      };
      document.querySelectorAll("#gameDirToggle button").forEach((btn) => {
        btn.onclick = () => {
          this.direction = btn.dataset.dir;
          this.render();
        };
      });
      document.querySelectorAll("#gameStageToggles button").forEach((btn) => {
        btn.onclick = () => {
          const sid = btn.dataset.sid;
          if (sid === "S1" || sid === "S8") return; // Farm and Table always anchor
          if (this.pickedStages.has(sid)) this.pickedStages.delete(sid);
          else this.pickedStages.add(sid);
          btn.classList.toggle("selected");
          btn.querySelector("span:last-child").textContent = this.pickedStages.has(sid) ? "✓ ACTIVE" : "BYPASS";
        };
      });
      document.getElementById("gameFreightSelect").onchange = (e) => (this.pickedFreight = e.target.value);
      document.getElementById("gameOriginSelect").onchange = (e) => (this.pickedOriginId = e.target.value);
      document.getElementById("gameMiscSlider").oninput = (e) => {
        this.pickedMiscGuess = Number(e.target.value);
        document.getElementById("gameMiscVal").textContent = `${this.pickedMiscGuess}%`;
      };
      document.getElementById("resetPuzzleBtn").onclick = () => {
        this.pickedStages = new Set(["S1", "S2", "S3", "S6", "S8"]);
        this.render();
      };

      this._drawDispatchStatic(srcDetail);
      document.getElementById("dispatchRunBtn").onclick = () => this._runDispatchSimulation(srcDetail);
    }

    _drawDispatchStatic(srcDetail, progress = 0, spoilageLive = 0, alerts = []) {
      const canvas = document.getElementById("gameDispatchCanvas");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = "#070d14";
      ctx.fillRect(0, 0, w, h);

      const stages = this.app.meta.stages || [];
      const order = this.direction === "table_to_farm" ? [...stages].reverse() : stages;
      const padX = 56;
      const stepX = (w - padX * 2) / (order.length - 1);
      const trackY = 112;

      // Track line
      ctx.strokeStyle = "#223247";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(padX, trackY);
      ctx.lineTo(w - padX, trackY);
      ctx.stroke();

      // Active progress beam
      const progX = padX + (w - padX * 2) * progress;
      const beamGrad = ctx.createLinearGradient(padX, 0, progX, 0);
      beamGrad.addColorStop(0, "#10b981");
      beamGrad.addColorStop(1, spoilageLive > 18 ? "#f43f5e" : "#38bdf8");
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(padX, trackY);
      ctx.lineTo(progX, trackY);
      ctx.stroke();

      // Nodes
      order.forEach((st, i) => {
        const x = padX + stepX * i;
        const isPicked = this.pickedStages.has(st.id);
        const reached = progress >= i / (order.length - 1) - 0.01;
        const realStage = srcDetail.stages.find((s) => s.stage_id === st.id);
        const realActive = realStage ? realStage.active : false;

        ctx.beginPath();
        ctx.arc(x, trackY, isPicked ? 18 : 13, 0, Math.PI * 2);
        ctx.fillStyle = isPicked ? (reached ? st.color : "#182433") : "#0c131d";
        ctx.fill();
        ctx.strokeStyle = isPicked ? st.color : "#334155";
        ctx.lineWidth = isPicked ? 2.5 : 1.5;
        if (!isPicked) ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.font = "15px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff";
        ctx.fillText(st.icon, x, trackY + 5);

        ctx.font = "700 11px ui-monospace, monospace";
        ctx.fillStyle = isPicked ? "#e2e8f0" : "#64748b";
        ctx.fillText(st.id, x, trackY - 26);
        ctx.font = "600 10.5px Inter, sans-serif";
        ctx.fillText(st.short_name, x, trackY + 34);

        if (progress >= 0.99) {
          const match = isPicked === realActive;
          ctx.font = "700 10px ui-monospace, monospace";
          ctx.fillStyle = match ? "#6ee7b7" : "#fda4af";
          ctx.fillText(match ? "✓ MATCH" : (realActive ? "MISSED" : "EXTRA"), x, trackY + 50);
        }
      });

      // Moving cargo vehicle
      if (progress > 0) {
        const freightObj = (this.app.meta.freight_modes || []).find((m) => m.id === this.pickedFreight);
        const vehIcon = freightObj ? freightObj.icon : "🚚";
        ctx.save();
        ctx.font = "26px sans-serif";
        ctx.textAlign = "center";
        ctx.shadowColor = spoilageLive > 18 ? "#f43f5e" : "#38bdf8";
        ctx.shadowBlur = 14;
        ctx.fillText(vehIcon, progX, trackY - 40);
        ctx.restore();
      }

      // Live HUD bar top
      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 11.5px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillText(
        `DIRECTION: ${this.direction === "farm_to_table" ? "FARM → TABLE" : "TABLE → FARM"}  |  CARGO: ${srcDetail.name.toUpperCase()}`,
        18,
        24
      );
      ctx.textAlign = "right";
      ctx.fillStyle = spoilageLive > 18 ? "#fb7185" : "#6ee7b7";
      ctx.fillText(`ESTIMATED SPOILAGE: ${spoilageLive.toFixed(1)}%`, w - 18, 24);

      if (alerts.length) {
        ctx.textAlign = "center";
        ctx.fillStyle = "#fda4af";
        ctx.font = "600 12px Inter, sans-serif";
        ctx.fillText(`⚠️ ${alerts[0]}`, w / 2, h - 16);
      }
    }

    async _runDispatchSimulation(srcDetail) {
      if (this.animFrame) cancelAnimationFrame(this.animFrame);

      // Evaluate player choices against true supply chain
      const realActive = new Set(srcDetail.stages.filter((s) => s.active).map((s) => s.stage_id));
      let stageMatches = 0;
      ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"].forEach((sid) => {
        if (this.pickedStages.has(sid) === realActive.has(sid)) stageMatches += 1;
      });
      const stageScore = Math.round((stageMatches / 8) * 45);

      const topOrigin = srcDetail.geography.sheds.find((s) => !s.is_misc_bucket);
      const trueFreight = topOrigin ? topOrigin.freight_mode : "ambient_truck";
      const freightObj = (this.app.meta.freight_modes || []).find((m) => m.id === this.pickedFreight);

      let freightScore = 0;
      const alerts = [];
      let simSpoilage = srcDetail.economics.total_loss_pct;
      if (this.pickedFreight === trueFreight) {
        freightScore = 25;
      } else if (srcDetail.cold_chain_required && freightObj && !freightObj.cold_capable) {
        freightScore = 4;
        simSpoilage += 22.0;
        alerts.push("Cold-chain broken! Ambient freight caused severe spoilage spike.");
      } else {
        freightScore = 14;
      }

      if (realActive.has("S2") && !this.pickedStages.has("S2") && srcDetail.perishability_tier !== "shelf_stable") {
        simSpoilage += 14.5;
        alerts.push("Skipped S2 Pre-Cooling! Field heat cut shelf life sharply.");
      }

      const originScore = topOrigin && this.pickedOriginId === topOrigin.region_id ? 18 : 6;
      const trueMisc = srcDetail.geography.misc_bucket.share_pct || 0;
      const miscDiff = Math.abs(this.pickedMiscGuess - trueMisc);
      const miscScore = Math.max(0, Math.round(12 - miscDiff * 0.6));

      const totalScore = Math.min(100, stageScore + freightScore + originScore + miscScore);
      const stars = totalScore >= 82 ? 3 : totalScore >= 60 ? 2 : 1;

      const start = performance.now();
      const durationMs = 2100;
      const step = (now) => {
        const p = Math.min(1, (now - start) / durationMs);
        this._drawDispatchStatic(srcDetail, p, simSpoilage * p, p > 0.35 ? alerts : []);
        if (p < 1) {
          this.animFrame = requestAnimationFrame(step);
        } else {
          this._showDispatchResult(srcDetail, {
            totalScore,
            stars,
            stageScore,
            stageMatches,
            freightScore,
            trueFreight,
            originScore,
            topOrigin,
            miscScore,
            trueMisc,
            simSpoilage,
            alerts,
          });
        }
      };
      this.animFrame = requestAnimationFrame(step);
    }

    async _showDispatchResult(srcDetail, res) {
      const panel = document.getElementById("gameResultPanel");
      if (!panel) return;
      const starStr = "⭐".repeat(res.stars) + "☆".repeat(3 - res.stars);
      panel.innerHTML = `
        <div class="score-banner">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <div style="font-size:19px;font-weight:800;">${starStr} Dispatch Score: ${res.totalScore} / 100</div>
              <div style="color:#cbd5e1;font-size:12.5px;margin-top:3px;">
                Stage Spine Accuracy: <b>${res.stageMatches}/8</b> (${res.stageScore}/45) ·
                Freight Mode: <b>${res.freightScore}/25</b> (Real: ${res.trueFreight.replace("_", " ")}) ·
                Top Pareto Origin: <b>${res.originScore}/18</b> (${res.topOrigin?.name || "—"}) ·
                Misc Bucket Guess: <b>${res.miscScore}/12</b> (Real: ${res.trueMisc}% across ${srcDetail.geography.misc_bucket.sub_regions} sub-regions)
              </div>
            </div>
            <button id="flipToAtlasFromGame" class="pill-btn accent">🗺️ Inspect Full Economics in Atlas</button>
          </div>
          ${res.alerts.length ? `<div style="margin-top:8px;color:#fda4af;font-size:12.5px;"><b>Logistics Penalties:</b> ${res.alerts.join(" · ")}</div>` : ""}
          <div style="margin-top:8px;color:#fde68a;font-size:12.5px;">💡 <b>Real-World Pointer:</b> ${srcDetail.pointer_note}</div>
        </div>
      `;

      document.getElementById("flipToAtlasFromGame").onclick = () => {
        this.app.openEntityInAtlas("farm_to_table", srcDetail.id);
      };

      await this.app.postJson("/api/game/scores", {
        mode: "route_builder",
        geo_id: this.app.state.geoId,
        subject_id: srcDetail.id,
        subject_name: srcDetail.name,
        direction: this.direction,
        score: res.totalScore,
        stars: res.stars,
        details: { stageMatches: res.stageMatches, simSpoilage: Number(res.simSpoilage.toFixed(1)) },
      });
    }

    async _renderMarginDetective(root) {
      const products = this.app.overview.products || [];
      if (!products.length) return;
      if (!this.selectedProductId || !products.some((p) => p.id === this.selectedProductId)) {
        this.selectedProductId = products[0].id;
      }

      const prod = await this.app.fetchJson(
        `/api/products/${encodeURIComponent(this.selectedProductId)}?granularity=micro&lens=mass`
      );
      const ings = prod.ingredients.slice(0, 5);
      if (
        !this.detective.orderIds.length ||
        this.detective.orderIds.length !== ings.length ||
        !ings.every((i) => this.detective.orderIds.includes(i.source_id))
      ) {
        // Scramble initial ingredient order deterministically
        this.detective.orderIds = [...ings]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((i) => i.source_id);
        this.detective.revealed = false;
      }

      const d = this.detective;
      const sumPct = d.farmerPct + d.midstreamPct + d.transportPct + d.retailTablePct;

      root.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2>🎯 Mode 2: Margin, Journey-Age &amp; Pareto Detective</h2>
              <p class="card-sub">Test your supply-chain intuition on a real dish: slice the consumer price, rank bites from freshest to oldest, and estimate the Pareto 80% core!</p>
            </div>
            <select id="detProductSelect" class="ctrl-select">
              ${products.map((p) => `<option value="${p.id}" ${p.id === this.selectedProductId ? "selected" : ""}>${p.icon} ${p.name}</option>`).join("")}
            </select>
          </div>

          <div class="two-col-grid">
            <!-- Round 1: Margin Sliders -->
            <div class="metric-box">
              <h3 class="sub-heading" style="margin-top:0;">Round 1 — Who Gets the ${this.app.fmtMoney(prod.summary.final_plate_price_usd)} Plate?</h3>
              <p style="font-size:12px;color:#94a3b8;margin-top:0;">Adjust shares (current sum: <b id="detSumSpan" style="color:${Math.abs(sumPct - 100) <= 5 ? "#6ee7b7" : "#fcd34d"}">${sumPct}%</b> — aim for 100%):</p>

              <div class="slider-row">
                <label><span>🌾 Farmers (Farm-Gate + S1)</span><span id="detFarmVal">${d.farmerPct}%</span></label>
                <input type="range" id="detFarm" min="2" max="65" value="${d.farmerPct}" />
              </div>
              <div class="slider-row">
                <label><span>⚙️ Cooling, Processing &amp; Midstream</span><span id="detMidVal">${d.midstreamPct}%</span></label>
                <input type="range" id="detMid" min="5" max="65" value="${d.midstreamPct}" />
              </div>
              <div class="slider-row">
                <label><span>🚚 All-Stage Transportation</span><span id="detTrVal">${d.transportPct}%</span></label>
                <input type="range" id="detTr" min="1" max="45" value="${d.transportPct}" />
              </div>
              <div class="slider-row">
                <label><span>🍽️ Retail + Spoilage + Kitchen Table</span><span id="detRetVal">${d.retailTablePct}%</span></label>
                <input type="range" id="detRet" min="10" max="85" value="${d.retailTablePct}" />
              </div>
            </div>

            <!-- Round 2 & 3 -->
            <div class="metric-box">
              <h3 class="sub-heading" style="margin-top:0;">Round 2 — Rank Bites: Freshest (Top) → Oldest (Bottom)</h3>
              <div id="detRankList">
                ${d.orderIds
                  .map((sid, idx) => {
                    const ing = ings.find((i) => i.source_id === sid);
                    return `
                      <div class="rank-item">
                        <span><b>#${idx + 1}</b> ${ing.icon} ${ing.name} <small style="color:#94a3b8;">(${ing.weight_grams}g)</small></span>
                        <div class="btn-row">
                          <button type="button" class="pill-btn small move-up" data-idx="${idx}" ${idx === 0 ? "disabled" : ""}>▲</button>
                          <button type="button" class="pill-btn small move-dn" data-idx="${idx}" ${idx === d.orderIds.length - 1 ? "disabled" : ""}>▼</button>
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>

              <h3 class="sub-heading" style="margin-top:14px;">Round 3 — Pareto 80% &amp; Misc Long-Tail Guess</h3>
              <div class="form-row">
                <label style="font-size:12px;color:#92a6bc;">Origins needed to hit 80% mass:
                  <input type="number" id="detParetoInput" min="1" max="20" value="${d.paretoCountGuess}" style="margin-top:4px;background:#0f161f;color:#fff;border:1px solid #344a66;border-radius:6px;padding:6px;" />
                </label>
                <label style="font-size:12px;color:#92a6bc;">Minor sub-regions inside Misc bucket:
                  <input type="number" id="detMiscInput" min="1" max="200" value="${d.miscCountGuess}" style="margin-top:4px;background:#0f161f;color:#fff;border:1px solid #344a66;border-radius:6px;padding:6px;" />
                </label>
              </div>
            </div>
          </div>

          <div class="btn-row" style="margin-top:12px;">
            <button id="detRevealBtn" class="primary-btn">🔍 Reveal Truth &amp; Score My Intuition</button>
          </div>
          <div id="detRevealBox"></div>
        </div>
      `;

      document.getElementById("detProductSelect").onchange = (e) => {
        this.selectedProductId = e.target.value;
        this.detective.orderIds = [];
        this.render();
      };

      const bindSlider = (id, key, lblId) => {
        document.getElementById(id).oninput = (e) => {
          this.detective[key] = Number(e.target.value);
          document.getElementById(lblId).textContent = `${this.detective[key]}%`;
          const s =
            this.detective.farmerPct +
            this.detective.midstreamPct +
            this.detective.transportPct +
            this.detective.retailTablePct;
          const sp = document.getElementById("detSumSpan");
          sp.textContent = `${s}%`;
          sp.style.color = Math.abs(s - 100) <= 5 ? "#6ee7b7" : "#fcd34d";
        };
      };
      bindSlider("detFarm", "farmerPct", "detFarmVal");
      bindSlider("detMid", "midstreamPct", "detMidVal");
      bindSlider("detTr", "transportPct", "detTrVal");
      bindSlider("detRet", "retailTablePct", "detRetVal");

      document.querySelectorAll(".move-up").forEach((b) => {
        b.onclick = () => {
          const i = Number(b.dataset.idx);
          [this.detective.orderIds[i - 1], this.detective.orderIds[i]] = [
            this.detective.orderIds[i],
            this.detective.orderIds[i - 1],
          ];
          this.render();
        };
      });
      document.querySelectorAll(".move-dn").forEach((b) => {
        b.onclick = () => {
          const i = Number(b.dataset.idx);
          [this.detective.orderIds[i + 1], this.detective.orderIds[i]] = [
            this.detective.orderIds[i],
            this.detective.orderIds[i + 1],
          ];
          this.render();
        };
      });

      document.getElementById("detParetoInput").oninput = (e) => (this.detective.paretoCountGuess = Number(e.target.value));
      document.getElementById("detMiscInput").oninput = (e) => (this.detective.miscCountGuess = Number(e.target.value));

      document.getElementById("detRevealBtn").onclick = async () => {
        // True margin breakdown from waterfall
        const wf = Object.fromEntries(prod.waterfall.map((x) => [x.id, x.pct]));
        const trueFarm = wf.farm_gate || 0;
        const trueMid = (wf.processing_handling || 0) + (wf.midstream_margin || 0);
        const trueTr = wf.transport || 0;
        const trueRet = (wf.retail_and_spoilage || 0) + (wf.table_prep || 0);

        const normTotal = Math.max(1, d.farmerPct + d.midstreamPct + d.transportPct + d.retailTablePct);
        const gFarm = (d.farmerPct / normTotal) * 100;
        const gMid = (d.midstreamPct / normTotal) * 100;
        const gTr = (d.transportPct / normTotal) * 100;
        const gRet = (d.retailTablePct / normTotal) * 100;
        const mae = (Math.abs(gFarm - trueFarm) + Math.abs(gMid - trueMid) + Math.abs(gTr - trueTr) + Math.abs(gRet - trueRet)) / 4;
        const marginScore = Math.max(0, Math.round(45 - mae * 1.4));

        // Age ordering accuracy (exact position + pairwise concordance)
        const trueOrder = [...ings].sort((a, b) => a.journey_hours - b.journey_hours).map((i) => i.source_id);
        let concordant = 0;
        let pairs = 0;
        for (let i = 0; i < d.orderIds.length; i++) {
          for (let j = i + 1; j < d.orderIds.length; j++) {
            pairs += 1;
            if (trueOrder.indexOf(d.orderIds[i]) < trueOrder.indexOf(d.orderIds[j])) concordant += 1;
          }
        }
        const ageScore = Math.round((concordant / Math.max(1, pairs)) * 35);

        const truePareto = prod.pareto.origins.count_to_80_pct;
        const trueMiscSubs = prod.misc_bucket.sub_regions;
        const pScore = Math.max(0, 10 - Math.abs(d.paretoCountGuess - truePareto) * 2.5);
        const mScore = Math.max(0, 10 - Math.min(10, Math.abs(d.miscCountGuess - trueMiscSubs) / Math.max(3, trueMiscSubs * 0.15)));
        const total = Math.min(100, Math.round(marginScore + ageScore + pScore + mScore));
        const stars = total >= 80 ? 3 : total >= 58 ? 2 : 1;

        document.getElementById("detRevealBox").innerHTML = `
          <div class="score-banner">
            <div style="font-size:19px;font-weight:800;">${"⭐".repeat(stars)}${"☆".repeat(3 - stars)} Detective Score: ${total} / 100</div>
            <div class="two-col-grid" style="margin-top:10px;">
              <div>
                <strong>Margin Reality vs Your Guess (${marginScore}/45):</strong>
                <div class="mono" style="font-size:12px;margin-top:4px;line-height:1.7;">
                  🌾 Farmers: <b>${trueFarm.toFixed(1)}%</b> (You: ${gFarm.toFixed(0)}%)<br/>
                  ⚙️ Processing/Midstream: <b>${trueMid.toFixed(1)}%</b> (You: ${gMid.toFixed(0)}%)<br/>
                  🚚 Transport: <b>${trueTr.toFixed(1)}%</b> (You: ${gTr.toFixed(0)}%)<br/>
                  🍽️ Retail + Table Prep: <b>${trueRet.toFixed(1)}%</b> (You: ${gRet.toFixed(0)}%)
                </div>
              </div>
              <div>
                <strong>True Freshest → Oldest Order (${ageScore}/35):</strong>
                <div class="mono" style="font-size:12px;margin-top:4px;line-height:1.7;">
                  ${trueOrder
                    .map((sid, i) => {
                      const ing = ings.find((x) => x.source_id === sid);
                      return `${i + 1}. ${ing.icon} ${ing.name} — <b>${ing.journey_human}</b>`;
                    })
                    .join("<br/>")}
                </div>
              </div>
            </div>
            <div style="margin-top:8px;font-size:12.5px;color:#fde68a;">
              📊 <b>Pareto &amp; Misc Reality (${Math.round(pScore + mScore)}/20):</b>
              Top <b>${truePareto}</b> of ${prod.pareto.origins.count_total} origins supply ≥80% mass; the Misc bucket holds <b>${trueMiscSubs}</b> minor sub-regions (~${prod.misc_bucket.producer_clusters.toLocaleString()} producer clusters).<br/>
              💡 ${prod.fun_fact_pointer}
            </div>
          </div>
        `;

        await this.app.postJson("/api/game/scores", {
          mode: "margin_detective",
          geo_id: this.app.state.geoId,
          subject_id: prod.id,
          subject_name: prod.name,
          direction: "table_to_farm",
          score: total,
          stars,
          details: { marginScore, ageScore },
        });
      };
    }

    async _renderLeaderboard(root) {
      const data = await this.app.fetchJson(`/api/game/scores`);
      const scores = data.scores || [];
      root.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2>🏆 Persistent Logistics Game Leaderboard</h2>
              <p class="card-sub">All Route Builder &amp; Margin Detective runs saved in SQLite across all geography packs</p>
            </div>
          </div>
          ${
            scores.length
              ? `<div class="table-wrap"><table class="data-table">
                  <thead><tr><th>Rank</th><th>Mode</th><th>Geography</th><th>Dish / Crop</th><th>Direction</th><th>Score</th><th>Stars</th><th>Logged</th></tr></thead>
                  <tbody>
                    ${scores
                      .map(
                        (s, idx) => `
                      <tr>
                        <td class="mono">#${idx + 1}</td>
                        <td>${s.mode === "route_builder" ? "🚚 Route Builder" : "🎯 Margin Detective"}</td>
                        <td class="mono">${s.geo_id}</td>
                        <td><b>${s.subject_name}</b></td>
                        <td class="mono">${s.direction === "farm_to_table" ? "🌾→🍽️" : "🍽️→🌾"}</td>
                        <td class="mono"><b>${s.score}/100</b></td>
                        <td>${"⭐".repeat(s.stars)}</td>
                        <td class="mono" style="color:#94a3b8;">${(s.created_at || "").slice(0, 16)}</td>
                      </tr>
                    `
                      )
                      .join("")}
                  </tbody>
                </table></div>`
              : `<p style="color:#94a3b8;">No game runs recorded yet—dispatch your first shipment in Mode 1 or test your intuition in Mode 2!</p>`
          }
        </div>
      `;
    }
  }

  window.SupplyChainGame = SupplyChainGame;
})();
