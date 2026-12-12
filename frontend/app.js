/**
 * FarmToTableAtlas — Main Frontend Controller.
 * Orchestrates Geography Packs, Granularity (Macro/Meso/Micro), Currency conversion,
 * Bidirectional Atlas (Table <-> Farm), Pareto 80/20 Observatory, Misc Bucket Inspector,
 * Shock & Margin Stress Lab, Custom Mapper, and Geo Pack Import/Export.
 */

(function () {
  const TOKYO_SAMPLE_PACK = {
    schema_version: "1.0",
    geography: {
      id: "tokyo_metro",
      name: "Tokyo Metro Plate (Sample Pack)",
      subtitle: "Toyosu · Kanto Urban Food Shed (JPY ¥ & USD)",
      anchor_city: "Tokyo",
      anchor_lat: 35.68,
      anchor_lon: 139.77,
      currency_code: "JPY",
      currency_symbol: "¥",
      usd_rate: 152.0,
      map_bounds: { min_lat: 29.0, max_lat: 46.0, min_lon: 127.0, max_lon: 147.0 },
      granularity_labels: {
        macro: "Region / Ocean Basin",
        meso: "Prefecture / Export Nation",
        micro: "Fishing Port / Valley / Auction",
      },
      description: "Demonstrates effortless rebuilding of FarmToTableAtlas for Tokyo: Niigata Koshihikari rice, Toyosu tuna, and Hokkaido kelp/pork broth.",
    },
    sources: [
      {
        id: "jp_koshihikari",
        geo_id: "tokyo_metro",
        name: "Koshihikari Short-Grain Rice",
        category: "Grain & Pulse",
        icon: "🍚",
        unit: "kg",
        farm_gate_usd_per_kg: 1.55,
        perishability_tier: "shelf_stable",
        cold_chain_required: true,
        co2_kg_per_kg: 2.2,
        pointer_note: "Stored chilled at 15°C as brown rice (genmai) and milled right before retail so grains retain sweet moisture.",
        origin_sheds: [
          { region_id: "jp_niigata", name: "Uonuma & Echigo Plain (Niigata)", meso_region: "Niigata Prefecture", macro_region: "Chubu / Sea of Japan", country: "Japan", lat: 37.23, lon: 138.96, share_pct: 52.0, distance_km: 265, freight_mode: "reefer_truck", is_misc_bucket: false },
          { region_id: "jp_akita", name: "Akita & Yamagata Basin", meso_region: "Tohoku", macro_region: "Northern Honshu", country: "Japan", lat: 39.72, lon: 140.10, share_pct: 31.0, distance_km: 520, freight_mode: "rail_freight", is_misc_bucket: false },
          { region_id: "jp_rice_misc", name: "Misc / Prefectural Co-ops (11 prefectures)", meso_region: "Ibaraki, Chiba, Hokkaido & Kyushu", macro_region: "Misc / Multi-Prefecture", country: "Japan", lat: 36.3, lon: 140.4, share_pct: 17.0, distance_km: 340, freight_mode: "ambient_truck", is_misc_bucket: true, misc_counts: { sub_regions: 11, producer_clusters: 940, countries: 1, named_examples: ["Ibaraki", "Chiba", "Asahikawa (Hokkaido)", "Miyagi"], notes: "JA Zen-Noh prefecture pools blend seasonal harvests." } },
        ],
        stage_profile: [
          { stage_id: "S1", active: true, operation_label: "Autumn Paddy Combine Harvest", duration_hours: 18, min_hours: 10, max_hours: 30, value_add_usd_per_kg: 0, margin_usd_per_kg: 0.35, transport_usd_per_kg: 0, loss_pct: 1.0, actor: "JA Co-op Farmer", pointer: "High precision irrigation produces glossy short-grain starch." },
          { stage_id: "S2", active: true, operation_label: "Low-Temp Far-Infrared Grain Drying", duration_hours: 24, min_hours: 16, max_hours: 36, value_add_usd_per_kg: 0.12, margin_usd_per_kg: 0.06, transport_usd_per_kg: 0.04, loss_pct: 0.8, actor: "Country Elevator", pointer: "Slow drying prevents micro-cracking." },
          { stage_id: "S3", active: true, operation_label: "JA Zen-Noh Quality Grading", duration_hours: 24, min_hours: 12, max_hours: 48, value_add_usd_per_kg: 0.08, margin_usd_per_kg: 0.18, transport_usd_per_kg: 0.05, loss_pct: 0.4, actor: "JA Co-op", pointer: "Top Special-A Uonuma grade earns a 40% price premium." },
          { stage_id: "S4", active: true, operation_label: "Just-in-Time Precision Polishing (Seimai)", duration_hours: 8, min_hours: 4, max_hours: 16, value_add_usd_per_kg: 0.24, margin_usd_per_kg: 0.18, transport_usd_per_kg: 0, loss_pct: 1.5, actor: "Urban Rice Mill", pointer: "Milled days before delivery to keep aroma peak." },
          { stage_id: "S5", active: true, operation_label: "15°C Chilled Brown-Rice Silo", duration_hours: 2880, min_hours: 720, max_hours: 5760, value_add_usd_per_kg: 0.14, margin_usd_per_kg: 0.12, transport_usd_per_kg: 0, loss_pct: 0.5, actor: "Chilled Grain Silo", pointer: "4 months average chilled storage preserves 'shinmai' sweetness." },
          { stage_id: "S6", active: true, operation_label: "Kan-Etsu Expressway / JR Freight", duration_hours: 14, min_hours: 8, max_hours: 24, value_add_usd_per_kg: 0, margin_usd_per_kg: 0.06, transport_usd_per_kg: 0.15, loss_pct: 0.2, actor: "Express Carrier", pointer: "Short 265 km alpine tunnel run into Tokyo." },
          { stage_id: "S7", active: true, operation_label: "5kg Nitrogen-Flushed Bag", duration_hours: 8, min_hours: 4, max_hours: 16, value_add_usd_per_kg: 0.18, margin_usd_per_kg: 0.34, transport_usd_per_kg: 0, loss_pct: 0.2, actor: "Rice Brand", pointer: "Clear milling-date stamp drives consumer trust." },
          { stage_id: "S8", active: true, operation_label: "Supermarket / Sushiya Kitchen", duration_hours: 48, min_hours: 18, max_hours: 120, value_add_usd_per_kg: 0.12, margin_usd_per_kg: 0.52, transport_usd_per_kg: 0.10, loss_pct: 0.5, actor: "Retailer / Sushiya", pointer: "Staple turns rapidly across Tokyo." },
        ],
        byproducts: ["Sushi Shari Rice", "Sake Brewing Rice", "Rice Bran Pickling (Nukazuke)"],
      },
      {
        id: "jp_bluefin_tuna",
        geo_id: "tokyo_metro",
        name: "Maguro Tuna (Toyosu Auction)",
        category: "Dairy & Protein",
        icon: "🍣",
        unit: "kg",
        farm_gate_usd_per_kg: 14.5,
        perishability_tier: "ultra_fresh",
        cold_chain_required: true,
        co2_kg_per_kg: 11.2,
        pointer_note: "Super-frozen -60°C ocean longliners & fresh Oma Strait dayboats converge at Toyosu's 5:30 AM tuna bell.",
        origin_sheds: [
          { region_id: "jp_oma", name: "Oma Strait (Aomori) & Sanriku", meso_region: "Northern Japan", macro_region: "North Pacific", country: "Japan", lat: 41.52, lon: 140.91, share_pct: 38.0, distance_km: 740, freight_mode: "reefer_truck", is_misc_bucket: false },
          { region_id: "es_med_tuna", name: "Mediterranean & Atlantic Farms", meso_region: "Spain / Malta / Mexico", macro_region: "Global Maritime", country: "Spain/Malta", lat: 37.6, lon: -0.98, share_pct: 44.0, distance_km: 10900, freight_mode: "air_freight", is_misc_bucket: false },
          { region_id: "jp_tuna_misc", name: "Misc / Pacific Fleet Ports (8 ports)", meso_region: "Shizuoka, Wakayama, Australia & Taiwan", macro_region: "Misc / Indo-Pacific", country: "Multi-Country", lat: 34.86, lon: 138.32, share_pct: 18.0, distance_km: 4800, freight_mode: "ocean_container", is_misc_bucket: true, misc_counts: { sub_regions: 8, producer_clusters: 210, countries: 4, named_examples: ["Yaizu (Shizuoka)", "Katsuura (Wakayama)", "Port Lincoln (AU)", "Kaohsiung (TW)"], notes: "Combines -60°C ultra-cold carrier landings and fresh coastal line-caught lots." } },
        ],
        stage_profile: [
          { stage_id: "S1", active: true, operation_label: "Line Catch & Ikejime Bleeding", duration_hours: 12, min_hours: 4, max_hours: 24, value_add_usd_per_kg: 0, margin_usd_per_kg: 3.2, transport_usd_per_kg: 0, loss_pct: 1.0, actor: "Tuna Vessel", pointer: "Immediate ikejime nerve-spike stops lactic acid buildup." },
          { stage_id: "S2", active: true, operation_label: "-60°C Ultra-Low Flash Freeze / Ice Slurry", duration_hours: 8, min_hours: 4, max_hours: 14, value_add_usd_per_kg: 0.9, margin_usd_per_kg: 0.5, transport_usd_per_kg: 0.2, loss_pct: 0.5, actor: "Vessel / Port Chiller", pointer: "-60°C locks ruby-red myoglobin color without ice crystals." },
          { stage_id: "S3", active: true, operation_label: "Toyosu 5:30 AM Tail-Cut Auction", duration_hours: 6, min_hours: 3, max_hours: 12, value_add_usd_per_kg: 0.6, margin_usd_per_kg: 2.4, transport_usd_per_kg: 0.3, loss_pct: 0.5, actor: "Nakaoroshi Intermediate Wholesaler", pointer: "Brokers inspect fat marbling on a 2cm tail cross-section by flashlight." },
          { stage_id: "S4", active: true, operation_label: "5-Block Saku Breakdown (Otoro/Chutoro/Akami)", duration_hours: 4, min_hours: 2, max_hours: 8, value_add_usd_per_kg: 1.8, margin_usd_per_kg: 1.6, transport_usd_per_kg: 0, loss_pct: 12.0, actor: "Toyosu Specialist Cutter", pointer: "Separates prized belly fat (otoro) from lean akami loin." },
          { stage_id: "S5", active: true, operation_label: "4-Day Controlled Wet-Aging (0°C)", duration_hours: 96, min_hours: 24, max_hours: 192, value_add_usd_per_kg: 0.5, margin_usd_per_kg: 0.8, transport_usd_per_kg: 0, loss_pct: 2.0, actor: "Sushi Aging Cooler", pointer: "Inosinic acid umami peaks 4–7 days post-catch." },
          { stage_id: "S6", active: true, operation_label: "Air Cargo / -60°C Reefer Vessel", duration_hours: 28, min_hours: 14, max_hours: 96, value_add_usd_per_kg: 0, margin_usd_per_kg: 0.9, transport_usd_per_kg: 3.8, loss_pct: 0.8, actor: "Cold-Chain Air/Sea", pointer: "Global air/ultra-cold logistics feed Tokyo daily." },
          { stage_id: "S7", active: true, operation_label: "Precision Saku Wrapping", duration_hours: 3, min_hours: 1, max_hours: 6, value_add_usd_per_kg: 0.6, margin_usd_per_kg: 1.2, transport_usd_per_kg: 0, loss_pct: 1.0, actor: "Toyosu Packer", pointer: "Wrapped in absorbent culinary paper for sushi counters." },
          { stage_id: "S8", active: true, operation_label: "Ginza / Neighborhood Sushi Counter", duration_hours: 16, min_hours: 4, max_hours: 36, value_add_usd_per_kg: 1.2, margin_usd_per_kg: 6.5, transport_usd_per_kg: 0.45, loss_pct: 4.0, actor: "Sushi Chef", pointer: "Knife skill & counter hospitality drive final plate value." },
        ],
        byproducts: ["Otoro & Chutoro Nigiri", "Negitoro Minced Belly", "Tuna Collar (Kama-yaki)"],
      },
    ],
    products: [
      {
        id: "jp_maguro_don",
        geo_id: "tokyo_metro",
        name: "Toyosu Maguro Nigiri & Donburi Set",
        category: "Restaurant Plate",
        icon: "🍣",
        serving_size_g: 310,
        prep_cost_usd: 3.1,
        prep_margin_usd: 5.8,
        prep_time_hours: 0.3,
        description: "Chilled-milled Niigata Koshihikari shari rice topped with aged Toyosu bluefin tuna.",
        fun_fact_pointer: "Pairs 4-month chilled Niigata rice with 6-day wet-aged tuna flown in from the Mediterranean or line-caught off Aomori!",
        ingredients: [
          { source_id: "jp_koshihikari", role: "Primary Base", weight_grams: 195, form_used: "Seasoned Niigata shari rice" },
          { source_id: "jp_bluefin_tuna", role: "Primary Protein", weight_grams: 115, form_used: "Aged Toyosu chutoro & akami slices" },
        ],
      },
    ],
  };

  class FarmAtlasApp {
    constructor() {
      this.meta = null;
      this.overview = null;
      this.activeDetail = null;
      this.paretoDetail = null;
      this.state = {
        geoId: "us_qsr_cities",
        cityId: null,
        granularity: "micro",
        currencyMode: "local", // local | usd
        pointersOn: true,
        activeTab: "sankey",
        direction: "table_to_farm", // table_to_farm | farm_to_table
        selectedProductId: null,
        selectedSourceId: null,
        paretoLens: "mass",
        shockProductId: null,
        sankey: {
          scope: "product", // product | source | origin | geography
          targetId: null,
          weight: "mass", // mass | cost | food_miles
          mode: "physical", // physical | value | age
          history: [],
        },
        shockParams: {
          fuel_multiplier: 1.0,
          cold_chain_failure: 0.0,
          delay_days_longhaul: 0.0,
          farm_yield_shock_pct: 0.0,
          disintermediate_s3_pct: 0.0,
          shift_to_misc_pct: 0.0,
        },
      };
      this.map = null;
      this.sankey = null;
      this.sankeyData = null;
      this.game = new window.SupplyChainGame(this);
    }

    cityQuery() {
      return this.state.cityId ? `&city=${encodeURIComponent(this.state.cityId)}` : "";
    }

    async fetchJson(url) {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }

    async postJson(url, body) {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      return data;
    }

    fmtMoney(usdVal, decimals = 2) {
      const val = Number(usdVal || 0);
      if (this.state.currencyMode === "usd" || !this.overview) {
        return `$${val.toFixed(decimals)}`;
      }
      const g = this.overview.geography;
      const local = val * Number(g.usd_rate || 1);
      const dec = g.usd_rate >= 50 ? (local >= 100 ? 0 : 1) : decimals;
      return `${g.currency_symbol}${local.toFixed(dec)}`;
    }

    async init() {
      this.map = new window.SupplyMapCanvas("supplyMapCanvas", "mapTooltip");
      this.map.onNodeClick = (node) => {
        // Clicking an origin node in Table->Farm lets us flip if it supplies one specific source
        if (this.state.direction === "table_to_farm" && this.activeDetail && node.ingredients_supplied?.length === 1) {
          const match = this.activeDetail.ingredients.find((i) => i.name === node.ingredients_supplied[0]);
          if (match) this.openEntityInAtlas("farm_to_table", match.source_id);
        }
      };

      this.sankey = new window.FluidSankeyCanvas("fluidSankeyCanvas", "sankeyTooltip");
      this.sankey.onNodePivot = (node) => {
        if (!node.pivot_scope) return;
        this._pivotSankey(node.pivot_scope, node.pivot_id, node.label, true);
      };

      this._bindGlobalControls();
      await this._loadMeta();
      await this._loadGeography(this.state.geoId);
    }

    async _loadMeta() {
      this.meta = await this.fetchJson("/api/meta");
      const geoSel = document.getElementById("geoSelect");
      if (!this.meta.geographies.some((g) => g.id === this.state.geoId)) {
        this.state.geoId = this.meta.geographies[0]?.id || "india_metro";
      }
      geoSel.innerHTML = this.meta.geographies
        .map((g) => `<option value="${g.id}" ${g.id === this.state.geoId ? "selected" : ""}>${g.name} (${g.currency_code})</option>`)
        .join("");
      this._renderReferenceTab();
    }

    async _loadGeography(geoId, keepCity = false) {
      this.state.geoId = geoId;
      const geoMeta = this.meta?.geographies?.find((g) => g.id === geoId);
      const anchors = geoMeta?.city_anchors || [];
      const cityGroup = document.getElementById("citySelectGroup");
      const citySel = document.getElementById("citySelect");

      if (anchors.length > 1) {
        cityGroup.classList.remove("hidden");
        if (!keepCity || !anchors.some((c) => c.id === this.state.cityId)) {
          this.state.cityId = anchors[0].id;
        }
        citySel.innerHTML = anchors
          .map((c) => `<option value="${c.id}" ${c.id === this.state.cityId ? "selected" : ""}>🏙️ ${c.name} (${c.region})</option>`)
          .join("");
      } else {
        cityGroup.classList.add("hidden");
        this.state.cityId = null;
      }

      this.overview = await this.fetchJson(
        `/api/overview?geo=${encodeURIComponent(geoId)}&granularity=${this.state.granularity}${this.cityQuery()}`
      );
      const g = this.overview.geography;
      document.getElementById("currLocalBtn").textContent = `${g.currency_code} ${g.currency_symbol}`;

      // Keep valid selections
      const prods = this.overview.products;
      const srcs = this.overview.sources;
      if (!prods.some((p) => p.id === this.state.selectedProductId)) {
        this.state.selectedProductId = prods[0]?.id || null;
      }
      if (!srcs.some((s) => s.id === this.state.selectedSourceId)) {
        this.state.selectedSourceId = srcs[0]?.id || null;
      }
      if (!prods.some((p) => p.id === this.state.shockProductId)) {
        this.state.shockProductId = prods[0]?.id || null;
      }
      // Reset Sankey pivot when switching geography
      if (!keepCity) {
        this.state.sankey.scope = "product";
        this.state.sankey.targetId = this.state.selectedProductId;
        this.state.sankey.history = [];
      }

      this._renderKpiRibbon();
      this._populateBuilderFormSources();
      await this._refreshActiveTab();
    }

    async _refreshActiveTab() {
      if (this.state.activeTab === "sankey") {
        await this._renderSankeyTab();
      } else if (this.state.activeTab === "atlas") {
        await this._renderAtlasTab();
      } else if (this.state.activeTab === "pareto") {
        await this._renderParetoTab();
      } else if (this.state.activeTab === "game") {
        await this.game.render();
      } else if (this.state.activeTab === "shock") {
        await this._renderShockTab();
      } else if (this.state.activeTab === "reference") {
        await this._loadNotes();
      }
    }

    openEntityInAtlas(direction, entityId) {
      this.state.direction = direction;
      if (direction === "table_to_farm") this.state.selectedProductId = entityId;
      else this.state.selectedSourceId = entityId;
      this._switchTab("atlas");
    }

    _switchTab(tabId) {
      this.state.activeTab = tabId;
      document.querySelectorAll("#mainNav .tab-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.tab === tabId);
      });
      document.querySelectorAll(".tab-panel").forEach((p) => {
        p.classList.toggle("active", p.id === `tab-${tabId}`);
      });
      this._refreshActiveTab();
    }

    _bindGlobalControls() {
      document.getElementById("geoSelect").onchange = (e) => this._loadGeography(e.target.value, false);
      document.getElementById("citySelect").onchange = (e) => {
        this.state.cityId = e.target.value;
        this._loadGeography(this.state.geoId, true);
      };

      document.querySelectorAll("#granularityToggle button").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll("#granularityToggle button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.state.granularity = btn.dataset.gran;
          this._loadGeography(this.state.geoId, true);
        };
      });

      // Sankey toolbar controls
      document.querySelectorAll("#sankeyDirToggle button").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll("#sankeyDirToggle button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.state.direction = btn.dataset.dir;
          this.sankey.setDirection(this.state.direction);
        };
      });
      document.querySelectorAll("#sankeyWeightToggle button").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll("#sankeyWeightToggle button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.state.sankey.weight = btn.dataset.weight;
          this._renderSankeyTab();
        };
      });
      document.querySelectorAll("#sankeyModeToggle button").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll("#sankeyModeToggle button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.state.sankey.mode = btn.dataset.mode;
          this._renderSankeyTab();
        };
      });
      document.getElementById("sankeyBackBtn").onclick = () => {
        const prev = this.state.sankey.history.pop();
        if (!prev) return;
        this.state.sankey.scope = prev.scope;
        this.state.sankey.targetId = prev.targetId;
        this._renderSankeyTab();
      };
      document.getElementById("sankeyZoomInBtn").onclick = () => this.sankey.zoomBy(1.18);
      document.getElementById("sankeyZoomOutBtn").onclick = () => this.sankey.zoomBy(0.84);
      document.getElementById("sankeyResetCamBtn").onclick = () => this.sankey.resetCamera();
      document.getElementById("sankeyPauseBtn").onclick = (e) => {
        const paused = this.sankey.togglePause();
        e.target.textContent = paused ? "▶ Resume" : "⏸ Pause";
      };
      document.getElementById("sankeyOpenMapBtn").onclick = () => {
        if (this.state.sankey.scope === "source" && this.state.sankey.targetId) {
          this.openEntityInAtlas("farm_to_table", this.state.sankey.targetId);
        } else if (this.state.sankey.scope === "product" && this.state.sankey.targetId) {
          this.openEntityInAtlas("table_to_farm", this.state.sankey.targetId);
        } else {
          this._switchTab("atlas");
        }
      };

      document.querySelectorAll("#currencyToggle button").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll("#currencyToggle button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.state.currencyMode = btn.dataset.curr;
          this._renderKpiRibbon();
          this._refreshActiveTab();
        };
      });

      document.getElementById("pointersToggle").onclick = (e) => {
        this.state.pointersOn = !this.state.pointersOn;
        document.body.classList.toggle("pointers-off", !this.state.pointersOn);
        e.target.classList.toggle("active", this.state.pointersOn);
        e.target.textContent = `💡 Pointers: ${this.state.pointersOn ? "ON" : "OFF"}`;
      };

      document.querySelectorAll("#mainNav .tab-btn").forEach((btn) => {
        btn.onclick = () => this._switchTab(btn.dataset.tab);
      });

      // Atlas direction controls
      document.getElementById("dirTableToFarm").onclick = () => {
        this.state.direction = "table_to_farm";
        this._renderAtlasTab();
      };
      document.getElementById("dirFarmToTable").onclick = () => {
        this.state.direction = "farm_to_table";
        this._renderAtlasTab();
      };
      document.getElementById("dirFlipBtn").onclick = () => {
        this.state.direction = this.state.direction === "table_to_farm" ? "farm_to_table" : "table_to_farm";
        this._renderAtlasTab();
      };
      document.getElementById("entitySelect").onchange = (e) => {
        if (this.state.direction === "table_to_farm") this.state.selectedProductId = e.target.value;
        else this.state.selectedSourceId = e.target.value;
        this._renderAtlasTab();
      };

      // Map view mode & pause
      document.querySelectorAll("#mapViewMode button").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll("#mapViewMode button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.map.setViewMode(btn.dataset.view);
        };
      });
      document.getElementById("mapPauseBtn").onclick = (e) => {
        const paused = this.map.togglePause();
        e.target.textContent = paused ? "▶ Resume Flow" : "⏸ Pause Flow";
      };

      // Pareto lens & product
      document.querySelectorAll("#paretoLensToggle button").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll("#paretoLensToggle button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.state.paretoLens = btn.dataset.lens;
          this._renderParetoTab();
        };
      });
      document.getElementById("paretoProductSelect").onchange = (e) => {
        this.state.selectedProductId = e.target.value;
        this._renderParetoTab();
      };

      // Game mode switcher
      document.querySelectorAll(".game-tab").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll(".game-tab").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.game.setMode(btn.dataset.gmode);
        };
      });

      // Builder & Geo Pack Studio
      this._bindBuilderEvents();
      this._bindNotesEvent();
    }

    _renderKpiRibbon() {
      const k = this.overview.kpis;
      const g = this.overview.geography;
      const granLabel = g.granularity_labels[this.state.granularity] || this.state.granularity;
      document.getElementById("kpiRibbon").innerHTML = `
        <div class="kpi-tile">
          <div class="k-label">Active Geography</div>
          <div class="k-val" style="font-size:15px;color:#7dd3fc;">${g.anchor_city}</div>
          <div class="k-sub">${granLabel} lens</div>
        </div>
        <div class="kpi-tile">
          <div class="k-label">Mapped Web</div>
          <div class="k-val">${k.product_count} Dishes · ${k.source_count} Crops</div>
          <div class="k-sub">Avg ${k.avg_active_steps} / 8 std steps</div>
        </div>
        <div class="kpi-tile">
          <div class="k-label">Avg Farmer Share</div>
          <div class="k-val" style="color:#6ee7b7;">${k.avg_farmer_share_pct}%</div>
          <div class="k-sub">Of retail ingredient price</div>
        </div>
        <div class="kpi-tile">
          <div class="k-label">Avg Transport Cost</div>
          <div class="k-val" style="color:#fda4af;">${k.avg_transport_share_pct}%</div>
          <div class="k-sub">Mean ${Math.round(k.avg_food_miles_km).toLocaleString()} weighted km</div>
        </div>
        <div class="kpi-tile">
          <div class="k-label">Avg Geographic Variety</div>
          <div class="k-val" style="color:#c084fc;">${k.avg_variety_score} / 100</div>
          <div class="k-sub">Shannon + origin span</div>
        </div>
        <div class="kpi-tile">
          <div class="k-label">Counted Misc Buckets</div>
          <div class="k-val" style="color:#fcd34d;">${k.total_misc_subregions} Belts</div>
          <div class="k-sub">${k.total_misc_clusters.toLocaleString()} long-tail clusters</div>
        </div>
      `;
    }

    async _renderAtlasTab() {
      const isTableToFarm = this.state.direction === "table_to_farm";
      document.getElementById("dirTableToFarm").classList.toggle("active", isTableToFarm);
      document.getElementById("dirFarmToTable").classList.toggle("active", !isTableToFarm);
      document.getElementById("entitySelectLabel").textContent = isTableToFarm
        ? "Final Food Product:"
        : "Raw Food Source:";

      const sel = document.getElementById("entitySelect");
      if (isTableToFarm) {
        sel.innerHTML = this.overview.products
          .map((p) => `<option value="${p.id}" ${p.id === this.state.selectedProductId ? "selected" : ""}>${p.icon} ${p.name}</option>`)
          .join("");
        const data = await this.fetchJson(
          `/api/products/${encodeURIComponent(this.state.selectedProductId)}?granularity=${this.state.granularity}&lens=${this.state.paretoLens}${this.cityQuery()}`
        );
        this.activeDetail = data;
        this._renderTableToFarmView(data);
      } else {
        sel.innerHTML = this.overview.sources
          .map((s) => `<option value="${s.id}" ${s.id === this.state.selectedSourceId ? "selected" : ""}>${s.icon} ${s.name}</option>`)
          .join("");
        const data = await this.fetchJson(
          `/api/sources/${encodeURIComponent(this.state.selectedSourceId)}?granularity=${this.state.granularity}${this.cityQuery()}`
        );
        this.activeDetail = data;
        this._renderFarmToTableView(data);
      }
    }

    _pivotSankey(scope, targetId, label = "", pushHistory = true) {
      if (pushHistory && this.state.sankey.scope) {
        this.state.sankey.history.push({
          scope: this.state.sankey.scope,
          targetId: this.state.sankey.targetId,
          label: this.sankeyData?.title || this.state.sankey.scope,
        });
        if (this.state.sankey.history.length > 10) this.state.sankey.history.shift();
      }
      this.state.sankey.scope = scope;
      this.state.sankey.targetId = targetId;
      if (scope === "product" && targetId) this.state.selectedProductId = targetId;
      if (scope === "source" && targetId) this.state.selectedSourceId = targetId;
      this.sankey.resetCamera();
      this._renderSankeyTab();
    }

    async _renderSankeyTab() {
      if (!this.overview) return;
      const sk = this.state.sankey;
      if (sk.scope === "product" && !sk.targetId) {
        sk.targetId = this.overview.products[0]?.id || null;
      }

      // Render 1-click flagship product chips + Full City Web chip
      const chipsEl = document.getElementById("sankeyQuickChips");
      const prods = this.overview.products || [];
      chipsEl.innerHTML =
        prods
          .map((p) => {
            const active = sk.scope === "product" && sk.targetId === p.id;
            const shortName = p.name.length > 26 ? p.name.slice(0, 25) + "…" : p.name;
            return `<button type="button" class="qchip ${active ? "active" : ""}" data-sk-prod="${p.id}">${p.icon} ${shortName}</button>`;
          })
          .join("") +
        `<button type="button" class="qchip ${sk.scope === "geography" ? "active" : ""}" data-sk-geo="1">🌍 All ${this.overview.geography.anchor_city} Meals</button>`;

      chipsEl.querySelectorAll("[data-sk-prod]").forEach((btn) => {
        btn.onclick = () => this._pivotSankey("product", btn.dataset.skProd, btn.textContent, true);
      });
      const geoBtn = chipsEl.querySelector("[data-sk-geo]");
      if (geoBtn) {
        geoBtn.onclick = () => this._pivotSankey("geography", this.state.geoId, "Full City Web", true);
      }

      const idParam = sk.targetId ? `&id=${encodeURIComponent(sk.targetId)}` : "";
      const url = `/api/sankey?geo=${encodeURIComponent(this.state.geoId)}&scope=${encodeURIComponent(sk.scope)}${idParam}&granularity=${this.state.granularity}&weight=${sk.weight}&mode=${sk.mode}${this.cityQuery()}`;
      const data = await this.fetchJson(url);
      this.sankeyData = data;

      document.getElementById("sankeyTitle").textContent = data.title || "Fluid Supply-Chain Sankey";
      document.getElementById("sankeySubtitle").textContent =
        `${data.subtitle || ""} · Click any node with a white center dot to pivot seamlessly`;
      document.getElementById("sankeyPointerBanner").innerHTML = `<strong>💡 Supply-Chain Pointer:</strong> ${data.pointer || ""}`;

      // Breadcrumbs + Back button
      const backBtn = document.getElementById("sankeyBackBtn");
      backBtn.disabled = sk.history.length === 0;
      const crumbsEl = document.getElementById("sankeyBreadcrumbs");
      const crumbs = [
        `<button type="button" class="crumb-btn" data-crumb-geo="1">🌍 ${this.overview.geography.anchor_city}</button>`,
      ];
      sk.history.slice(-3).forEach((h, idx) => {
        const realIdx = sk.history.length - Math.min(3, sk.history.length) + idx;
        crumbs.push(`<span class="crumb-sep">›</span><button type="button" class="crumb-btn" data-crumb-idx="${realIdx}">${String(h.label).slice(0, 24)}</button>`);
      });
      if (sk.scope !== "geography") {
        crumbs.push(`<span class="crumb-sep">›</span><span style="color:#fff;font-weight:700;">${String(data.title || "").slice(0, 32)}</span>`);
      }
      crumbsEl.innerHTML = crumbs.join("");
      crumbsEl.querySelector("[data-crumb-geo]").onclick = () => {
        this.state.sankey.history = [];
        this._pivotSankey("geography", this.state.geoId, "City Web", false);
      };
      crumbsEl.querySelectorAll("[data-crumb-idx]").forEach((b) => {
        b.onclick = () => {
          const idx = Number(b.dataset.crumbIdx);
          const item = this.state.sankey.history[idx];
          this.state.sankey.history = this.state.sankey.history.slice(0, idx);
          this._pivotSankey(item.scope, item.targetId, item.label, false);
        };
      });

      // Footer legend
      document.getElementById("sankeyFooterLegend").innerHTML = `
        <div class="btn-row">
          <span class="legend-item"><span class="legend-dot" style="background:#10b981;"></span>Fresh / Table (&lt;48h)</span>
          <span class="legend-item"><span class="legend-dot" style="background:#38bdf8;"></span>Chilled / Protein (&lt;15d)</span>
          <span class="legend-item"><span class="legend-dot" style="background:#fb923c;"></span>Processing Hub</span>
          <span class="legend-item"><span class="legend-dot" style="background:#f59e0b;border:1px dashed #fde68a;"></span>🧺 Misc / Long-Tail (Counted)</span>
          <span class="legend-item"><span class="legend-dot" style="background:#c084fc;"></span>Aged / Silo (&gt;90d)</span>
        </div>
        <div class="mono">Ribbon Width: <b>${sk.weight.toUpperCase()}</b> (${data.unit}) · Drag canvas to pan · Scroll to zoom</div>
      `;

      this.sankey.setData(data, this.state.direction);
    }

    _renderMapLegend() {
      const modes = this.meta.freight_modes || [];
      document.getElementById("mapLegend").innerHTML =
        modes
          .map(
            (m) => `<span class="legend-item"><span class="legend-dot" style="background:${m.color};"></span>${m.icon} ${m.name.split(" ")[0]}</span>`
          )
          .join("") +
        `<span class="legend-item"><span class="legend-dot" style="border:2px dashed #f59e0b;background:transparent;"></span>🧺 Misc / Rest Bucket</span>`;
    }

    _renderTableToFarmView(prod) {
      const geo = prod.geography_meta || this.overview.geography;
      const sum = prod.summary;
      document.getElementById("atlasPointerBanner").innerHTML = `
        <strong>💡 Supply-Chain Pointer (${prod.icon} ${prod.name}):</strong> ${prod.fun_fact_pointer}
        <span style="color:#94a3b8;margin-left:8px;">(${prod.description})</span>
      `;

      document.getElementById("mapTitle").textContent = `${prod.icon} ${prod.name} — Reverse Origin Web (Table → Farm)`;
      document.getElementById("mapSubtitle").textContent = `${prod.pareto.origins.pareto_ratio_label} at ${this.state.granularity.toUpperCase()} granularity · Hover any pin for pointer details`;
      this.map.setData({
        anchor: { lat: geo.anchor_lat, lon: geo.anchor_lon, label: `${geo.anchor_city} Table` },
        regionalBounds: geo.map_bounds,
        nodes: prod.pareto.origins.items,
        direction: "table_to_farm",
      });
      this._renderMapLegend();

      // Summary card
      document.getElementById("summaryCardTitle").textContent = "Plate Telemetry";
      document.getElementById("varietyBadge").textContent = `${sum.variety_tier} · ${sum.variety_score}/100`;
      document.getElementById("atlasSummaryMetrics").innerHTML = `
        <div class="metric-grid">
          <div class="metric-box">
            <div class="m-k">Est. Table Plate Price</div>
            <div class="m-v" style="color:#fff;">${this.fmtMoney(sum.final_plate_price_usd)}</div>
            <div class="m-s">Raw inputs: ${this.fmtMoney(sum.raw_ingredients_retail_usd)} (${sum.serving_size_g || prod.serving_size_g}g)</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Farmer Share</div>
            <div class="m-v" style="color:#6ee7b7;">${sum.farmer_share_of_plate_pct}% plate</div>
            <div class="m-s">${sum.farmer_share_of_ingredients_pct}% of grocery inputs (${this.fmtMoney(sum.farmer_total_usd)})</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Weighted Journey Age</div>
            <div class="m-v" style="color:#7dd3fc;">${sum.weighted_age_human}</div>
            <div class="m-s">Spread: ${sum.age_spread_ratio}× (${sum.freshest_ingredient?.human} → ${sum.oldest_ingredient?.human})</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Food-Miles &amp; Freight</div>
            <div class="m-v" style="color:#fda4af;">${Math.round(sum.weighted_distance_km).toLocaleString()} km</div>
            <div class="m-s">Transport: ${this.fmtMoney(sum.transport_total_usd)} (${sum.transport_share_of_plate_pct}%)</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Geographic Span</div>
            <div class="m-v">${sum.unique_origin_nodes} Belts</div>
            <div class="m-s">${sum.unique_countries} countries · H'=${prod.pareto.origins.shannon_h}</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Spoilage &amp; Carbon</div>
            <div class="m-v" style="color:#fcd34d;">${sum.weighted_loss_pct}% loss</div>
            <div class="m-s">${sum.total_co2_kg} kg CO₂e / serving</div>
          </div>
        </div>
      `;

      // Misc callout
      const mb = prod.misc_bucket;
      document.getElementById("atlasMiscCallout").innerHTML = `
        <h4><span>🧺 Miscellaneous / Rest Bucket</span><span class="mono">${mb.mass_share_pct}% mass · ${mb.cost_share_pct}% cost</span></h4>
        <div>Explicitly tracks <b>${mb.sub_regions} minor sub-regions</b> &amp; <b>~${mb.producer_clusters.toLocaleString()} producer clusters</b> across ${mb.source_breakdown.length} ingredients.</div>
        <div class="tag-row">
          ${mb.named_examples.slice(0, 7).map((ex) => `<span class="tag-chip">${ex}</span>`).join("")}
        </div>
      `;

      // 8-Stage Spine
      document.getElementById("activeStepsBadge").textContent = `Avg ${sum.avg_active_steps} / 8 Active Steps`;
      document.getElementById("stageSpineContainer").innerHTML = prod.stages
        .map(
          (st) => `
          <div class="stage-card ${st.active_ingredient_count === 0 ? "bypassed" : ""}" style="--stage-color:${st.color};">
            <div class="stage-head"><span>${st.stage_id}</span><span>${st.active_ingredient_count}/${st.total_ingredients} items</span></div>
            <div class="stage-title">${st.icon} ${st.short_name}</div>
            <div class="stage-stats">
              <div><span style="color:#64748b;">Time</span><br/><b>${st.weighted_human}</b></div>
              <div><span style="color:#64748b;">Loss</span><br/><b style="color:#fda4af;">${st.weighted_loss_pct}%</b></div>
              <div><span style="color:#64748b;">Margin</span><br/><b style="color:#fcd34d;">${this.fmtMoney(st.margin_usd)}</b></div>
              <div><span style="color:#64748b;">Freight</span><br/><b style="color:#7dd3fc;">${this.fmtMoney(st.transport_usd)}</b></div>
            </div>
            <div class="stage-pointer">${st.pointer}</div>
          </div>
        `
        )
        .join("");

      // Left Deep Dive: Age of Every Bite Gantt
      document.getElementById("leftDeepTitle").textContent = "⏱️ Age of Every Bite (Ingredient Journey Chronology)";
      document.getElementById("leftDeepSub").textContent = "Sorted freshest → oldest (log scale) · Click any ingredient to flip Farm → Table!";
      document.getElementById("ageSpreadBadge").textContent = `${sum.age_spread_ratio}× age spread`;

      const maxLog = Math.log1p(Math.max(...prod.ingredients.map((i) => i.journey_hours), 24));
      document.getElementById("leftDeepContent").innerHTML = prod.ingredients
        .map((ing) => {
          const pct = Math.max(10, (Math.log1p(ing.journey_hours) / maxLog) * 100);
          const col =
            ing.journey_hours <= 48
              ? "#10b981"
              : ing.journey_hours <= 360
              ? "#38bdf8"
              : ing.journey_hours <= 2400
              ? "#f59e0b"
              : "#c084fc";
          return `
            <div class="gantt-row" data-flip-src="${ing.source_id}" title="Click to trace ${ing.name} forward (Farm → Table)">
              <div>
                <div class="gantt-name">${ing.icon} ${ing.name}</div>
                <div class="gantt-sub">${ing.weight_grams}g (${ing.mass_share_pct}%) · ${ing.active_stage_count}/8 steps</div>
              </div>
              <div class="gantt-track">
                <div class="gantt-bar" style="width:${pct.toFixed(1)}%;background:${col};">
                  ${ing.dominant_time_stage} · ${Math.round(ing.weighted_distance_km).toLocaleString()} km
                </div>
              </div>
              <div class="gantt-age" style="color:${col};">${ing.journey_human}</div>
            </div>
          `;
        })
        .join("");

      document.querySelectorAll("[data-flip-src]").forEach((el) => {
        el.onclick = () => this.openEntityInAtlas("farm_to_table", el.dataset.flipSrc);
      });

      // Right Deep Dive: Margin & Transport Waterfall
      document.getElementById("rightDeepTitle").textContent = "💰 Margin & Transport Cost Waterfall";
      document.getElementById("rightDeepSub").textContent = `Full reconciliation of ${this.fmtMoney(sum.final_plate_price_usd)} plate price across all tiers`;
      document.getElementById("farmerShareBadge").textContent = `Farmer: ${sum.farmer_share_of_plate_pct}%`;

      document.getElementById("rightDeepContent").innerHTML = `
        <div class="waterfall-bar-stack">
          ${prod.waterfall
            .filter((w) => w.pct > 0)
            .map(
              (w) => `<div class="wf-seg" style="width:${w.pct}%;background:${w.color};" title="${w.label}: ${w.pct}%">${w.pct >= 8 ? w.pct + "%" : ""}</div>`
            )
            .join("")}
        </div>
        <div>
          ${prod.waterfall
            .map(
              (w) => `
              <div class="wf-row">
                <span class="wf-dot" style="background:${w.color};"></span>
                <span>${w.label}</span>
                <span class="wf-amt">${this.fmtMoney(w.usd)}</span>
                <span class="wf-pct">${w.pct}%</span>
              </div>
            `
            )
            .join("")}
          <div class="wf-row" style="border-top:1px solid #344a66;font-weight:700;color:#fff;">
            <span></span>
            <span>Total Consumer Plate Price</span>
            <span class="wf-amt">${this.fmtMoney(sum.final_plate_price_usd)}</span>
            <span class="wf-pct">100.0%</span>
          </div>
        </div>
      `;
    }

    _renderFarmToTableView(src) {
      const geo = src.geography_meta || this.overview.geography;
      const econ = src.economics;
      const j = src.journey;

      document.getElementById("atlasPointerBanner").innerHTML = `
        <strong>💡 Raw Source Pointer (${src.icon} ${src.name}):</strong> ${src.pointer_note}
      `;

      document.getElementById("mapTitle").textContent = `${src.icon} ${src.name} — Origin Sheds Flowing to Table (Farm → Table)`;
      document.getElementById("mapSubtitle").textContent = `${src.geography.pareto.pareto_ratio_label} · Weighted haul: ${Math.round(src.geography.weighted_distance_km).toLocaleString()} km`;
      this.map.setData({
        anchor: { lat: geo.anchor_lat, lon: geo.anchor_lon, label: `${geo.anchor_city} Hub` },
        regionalBounds: geo.map_bounds,
        nodes: src.geography.sheds,
        direction: "farm_to_table",
      });
      this._renderMapLegend();

      // Summary card
      document.getElementById("summaryCardTitle").textContent = "Source Economics (per kg)";
      document.getElementById("varietyBadge").textContent = `${src.perishability_tier.replace("_", " ")} · ${src.active_stage_count}/8 steps`;
      document.getElementById("atlasSummaryMetrics").innerHTML = `
        <div class="metric-grid">
          <div class="metric-box">
            <div class="m-k">Farm-Gate → Retail / kg</div>
            <div class="m-v">${this.fmtMoney(econ.farm_gate_base_usd_per_kg)} → ${this.fmtMoney(econ.delivered_retail_usd_per_kg)}</div>
            <div class="m-s">${(econ.delivered_retail_usd_per_kg / Math.max(0.01, econ.farm_gate_base_usd_per_kg)).toFixed(1)}× farm-to-retail multiplier</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Farmer Share of Retail</div>
            <div class="m-v" style="color:#6ee7b7;">${econ.farmer_share_pct}%</div>
            <div class="m-s">${this.fmtMoney(econ.farmer_total_usd_per_kg)}/kg realized</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Total Journey Age</div>
            <div class="m-v" style="color:#7dd3fc;">${j.human}</div>
            <div class="m-s">Dominant stage: ${j.dominant_stage_name} (${j.storage_share_pct}% in S5)</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Transport Cost / kg</div>
            <div class="m-v" style="color:#fda4af;">${this.fmtMoney(econ.transport_usd_per_kg)}</div>
            <div class="m-s">${econ.transport_share_pct}% of retail · ${Math.round(src.geography.weighted_distance_km).toLocaleString()} km</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Post-Harvest Shrinkage</div>
            <div class="m-v" style="color:#fcd34d;">${econ.total_loss_pct}%</div>
            <div class="m-s">Adds ${this.fmtMoney(econ.spoilage_surcharge_usd_per_kg)}/kg spoilage cost</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Downstream Dishes</div>
            <div class="m-v" style="color:#c084fc;">${src.downstream_products.length} Plates</div>
            <div class="m-s">${src.byproducts.length} co-product streams</div>
          </div>
        </div>
      `;

      const mb = src.geography.misc_bucket;
      document.getElementById("atlasMiscCallout").innerHTML = `
        <h4><span>🧺 Misc / Rest Origin Bucket</span><span class="mono">${mb.share_pct}% share</span></h4>
        <div>Counts <b>${mb.sub_regions} minor sub-regions</b> &amp; <b>~${mb.producer_clusters.toLocaleString()} smallholder/producer clusters</b>.</div>
        <div class="tag-row">${mb.named_examples.map((ex) => `<span class="tag-chip">${ex}</span>`).join("")}</div>
      `;

      // 8-Stage Spine (per kg detail)
      document.getElementById("activeStepsBadge").textContent = `${src.active_stage_count} / 8 Active Steps`;
      document.getElementById("stageSpineContainer").innerHTML = src.stages
        .map(
          (st) => `
          <div class="stage-card ${st.active ? "" : "bypassed"}" style="--stage-color:${st.color};">
            <div class="stage-head"><span>${st.stage_id}</span><span>${st.active ? st.duration_human : "BYPASS"}</span></div>
            <div class="stage-title">${st.icon} ${st.short_name}</div>
            <div class="stage-op">${st.operation_label}</div>
            <div class="stage-stats">
              <div><span style="color:#64748b;">Margin</span><br/><b style="color:#fcd34d;">${this.fmtMoney(st.margin_usd_per_kg)}</b></div>
              <div><span style="color:#64748b;">Freight</span><br/><b style="color:#7dd3fc;">${this.fmtMoney(st.transport_usd_per_kg)}</b></div>
              <div><span style="color:#64748b;">Val-Add</span><br/><b>${this.fmtMoney(st.value_add_usd_per_kg)}</b></div>
              <div><span style="color:#64748b;">Loss</span><br/><b style="color:#fda4af;">${st.loss_pct}%</b></div>
            </div>
            <div class="stage-pointer">${st.pointer}</div>
          </div>
        `
        )
        .join("");

      // Left Deep Dive: Forward Dishes & Co-Products
      document.getElementById("leftDeepTitle").textContent = "🍽️ Forward Fan-Out: Dependent Dishes & Co-Products";
      document.getElementById("leftDeepSub").textContent = "Click any final dish to flip back to Table → Farm deconstruction";
      document.getElementById("ageSpreadBadge").textContent = `${src.downstream_products.length} mapped dishes`;

      document.getElementById("leftDeepContent").innerHTML = `
        ${
          src.downstream_products.length
            ? src.downstream_products
                .map(
                  (dp) => `
              <div class="forward-card" data-flip-prod="${dp.product_id}">
                <div>
                  <div style="font-weight:700;font-size:13.5px;">${dp.icon} ${dp.name}</div>
                  <div style="font-size:11.5px;color:#94a3b8;">Used as: ${dp.form_used} (${dp.weight_grams}g · ${dp.role})</div>
                </div>
                <div class="mono" style="text-align:right;font-size:11.5px;">
                  <div><b style="color:#6ee7b7;">${dp.mass_share_of_dish_pct}%</b> mass · <b style="color:#fcd34d;">${dp.cost_share_of_dish_pct}%</b> input $</div>
                  <div style="color:#7dd3fc;">${dp.food_miles_share_of_dish_pct}% of dish food-miles</div>
                </div>
              </div>
            `
                )
                .join("")
            : `<p style="color:#94a3b8;">Not yet used in a dish—map a custom dish with it in the 🛠️ Builder tab!</p>`
        }
        <h3 class="sub-heading" style="margin-top:14px;">Industrial &amp; Culinary Co-Product Branches</h3>
        <div class="tag-row">
          ${src.byproducts.map((bp) => `<span class="tag-chip" style="color:#e2e8f0;border-color:#38bdf8;">↳ ${bp}</span>`).join("")}
        </div>
      `;

      document.querySelectorAll("[data-flip-prod]").forEach((el) => {
        el.onclick = () => this.openEntityInAtlas("table_to_farm", el.dataset.flipProd);
      });

      // Right Deep Dive: Per-kg Margin Breakdown
      document.getElementById("rightDeepTitle").textContent = "💰 Per-Kilogram Value Stack (Farm → Retail)";
      document.getElementById("rightDeepSub").textContent = `Who captures each slice of ${this.fmtMoney(econ.delivered_retail_usd_per_kg)}/kg`;
      document.getElementById("farmerShareBadge").textContent = `Farmer: ${econ.farmer_share_pct}%`;

      const slices = [
        { label: "Farmer Realization (Farm-Gate + S1)", color: "#10b981", usd: econ.farmer_total_usd_per_kg, pct: econ.farmer_share_pct },
        { label: "Processing, Cooling & Handling + Midstream Margin", color: "#f59e0b", usd: econ.value_add_usd_per_kg + econ.midstream_margin_usd_per_kg, pct: econ.processing_and_midstream_pct },
        { label: "All-Stage Transportation & Freight", color: "#f43f5e", usd: econ.transport_usd_per_kg, pct: econ.transport_share_pct },
        { label: "Retail / Wholesale Margin (S8)", color: "#c084fc", usd: econ.retail_margin_usd_per_kg, pct: econ.retail_share_pct },
        { label: "Spoilage & Shrinkage Cost Buffer", color: "#64748b", usd: econ.spoilage_surcharge_usd_per_kg, pct: econ.spoilage_share_pct },
      ];
      document.getElementById("rightDeepContent").innerHTML = `
        <div class="waterfall-bar-stack">
          ${slices.filter((s) => s.pct > 0).map((s) => `<div class="wf-seg" style="width:${s.pct}%;background:${s.color};">${s.pct >= 9 ? s.pct + "%" : ""}</div>`).join("")}
        </div>
        <div>
          ${slices
            .map(
              (s) => `
            <div class="wf-row">
              <span class="wf-dot" style="background:${s.color};"></span>
              <span>${s.label}</span>
              <span class="wf-amt">${this.fmtMoney(s.usd)}/kg</span>
              <span class="wf-pct">${s.pct}%</span>
            </div>
          `
            )
            .join("")}
        </div>
      `;
    }

    async _renderParetoTab() {
      const sel = document.getElementById("paretoProductSelect");
      sel.innerHTML = this.overview.products
        .map((p) => `<option value="${p.id}" ${p.id === this.state.selectedProductId ? "selected" : ""}>${p.icon} ${p.name}</option>`)
        .join("");

      const prod = await this.fetchJson(
        `/api/products/${encodeURIComponent(this.state.selectedProductId)}?granularity=${this.state.granularity}&lens=${this.state.paretoLens}${this.cityQuery()}`
      );
      this.paretoDetail = prod;

      const po = prod.pareto.origins;
      const gLabels = this.overview.geography.granularity_labels;
      document.getElementById("paretoGranLabel").textContent = `${this.state.granularity.toUpperCase()} (${gLabels[this.state.granularity]})`;

      document.getElementById("paretoKpiRow").innerHTML = `
        <div class="kpi-tile"><div class="k-label">Pareto 80% Core</div><div class="k-val" style="color:#6ee7b7;">${po.count_to_80_pct} of ${po.count_total}</div><div class="k-sub">Origins hit ≥80% (${this.state.paretoLens})</div></div>
        <div class="kpi-tile"><div class="k-label">Top 20% Origin Share</div><div class="k-val" style="color:#7dd3fc;">${po.top_20_pct_share}%</div><div class="k-sub">Classic Pareto benchmark: 80%</div></div>
        <div class="kpi-tile"><div class="k-label">Shannon Variety (H')</div><div class="k-val" style="color:#c084fc;">${po.shannon_h}</div><div class="k-sub">Effective Origins: ${po.effective_count}</div></div>
        <div class="kpi-tile"><div class="k-label">HHI Concentration</div><div class="k-val">${po.hhi}</div><div class="k-sub">&lt;1500 diverse · &gt;2500 concentrated</div></div>
        <div class="kpi-tile"><div class="k-label">Variety Score</div><div class="k-val" style="color:#fcd34d;">${prod.summary.variety_score} / 100</div><div class="k-sub">${prod.summary.variety_tier}</div></div>
      `;

      window.FarmCharts.drawParetoChart("paretoOriginsCanvas", po.items, { coreColor: "#10b981" });
      window.FarmCharts.drawParetoChart(
        "paretoIngredientsCanvas",
        prod.pareto.ingredients_by_cost.items,
        { coreColor: "#38bdf8" }
      );

      // Misc Bucket Deep Inspector
      const mb = prod.misc_bucket;
      document.getElementById("miscTotalBadge").textContent = `${mb.mass_share_pct}% Mass · ${mb.sub_regions} Sub-Regions · ${mb.producer_clusters.toLocaleString()} Clusters`;
      document.getElementById("miscInspectorBody").innerHTML = `
        <div class="misc-grid">
          ${mb.source_breakdown
            .map(
              (item) => `
            <div class="misc-item-card">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${item.source_icon} ${item.source_name}</strong>
                <span class="badge warn">${item.misc_share_of_source_pct}% tail</span>
              </div>
              <div class="mono" style="font-size:11.5px;color:#7dd3fc;margin:5px 0;">
                ${item.sub_regions} minor belts · ${item.producer_clusters.toLocaleString()} clusters · ${item.mass_g}g in dish
              </div>
              <div style="font-size:12px;color:#cbd5e1;">${item.notes}</div>
              <div class="tag-row">${item.named_examples.map((ex) => `<span class="tag-chip">${ex}</span>`).join("")}</div>
            </div>
          `
            )
            .join("")}
        </div>
      `;

      // Cross-Dish Variety Matrix
      document.getElementById("varietyMatrixTable").innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>Final Food Product</th>
              <th>Variety Score</th>
              <th>Tier</th>
              <th>Origin Belts</th>
              <th>Food-Miles</th>
              <th>Weighted Age</th>
              <th>Avg Steps</th>
              <th>Farmer Share</th>
              <th>Transport %</th>
              <th>Misc Bucket Counts</th>
            </tr>
          </thead>
          <tbody>
            ${this.overview.products
              .map(
                (p) => `
              <tr data-open-prod="${p.id}">
                <td><b>${p.icon} ${p.name}</b></td>
                <td class="mono"><b style="color:#c084fc;">${p.summary.variety_score}</b></td>
                <td><span class="badge">${p.summary.variety_tier}</span></td>
                <td class="mono">${p.summary.unique_origin_nodes} (${p.summary.unique_countries} ctry)</td>
                <td class="mono">${Math.round(p.summary.weighted_distance_km).toLocaleString()} km</td>
                <td class="mono">${p.summary.weighted_age_human}</td>
                <td class="mono">${p.summary.avg_active_steps} / 8</td>
                <td class="mono" style="color:#6ee7b7;">${p.summary.farmer_share_of_plate_pct}%</td>
                <td class="mono" style="color:#fda4af;">${p.summary.transport_share_of_plate_pct}%</td>
                <td class="mono" style="color:#fcd34d;">${p.misc_bucket.mass_share_pct}% (${p.misc_bucket.sub_regions} belts · ${p.misc_bucket.producer_clusters.toLocaleString()})</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      `;
      document.querySelectorAll("[data-open-prod]").forEach((tr) => {
        tr.onclick = () => this.openEntityInAtlas("table_to_farm", tr.dataset.openProd);
      });
    }

    async _renderShockTab() {
      const sel = document.getElementById("shockProductSelect");
      sel.innerHTML = this.overview.products
        .map((p) => `<option value="${p.id}" ${p.id === this.state.shockProductId ? "selected" : ""}>${p.icon} ${p.name}</option>`)
        .join("");
      sel.onchange = (e) => {
        this.state.shockProductId = e.target.value;
        this._runShockSimulation();
      };

      const presets = this.meta.shock_presets || [];
      document.getElementById("shockPresetsRow").innerHTML = presets
        .map(
          (pr) => `<button type="button" class="pill-btn" data-shock-preset="${pr.id}" title="${pr.description}">${pr.icon} ${pr.name}</button>`
        )
        .join("");

      document.querySelectorAll("[data-shock-preset]").forEach((btn) => {
        btn.onclick = () => {
          const pr = presets.find((x) => x.id === btn.dataset.shockPreset);
          if (!pr) return;
          this.state.shockParams = { ...pr.params };
          this._renderShockSliders();
          this._runShockSimulation();
        };
      });

      this._renderShockSliders();
      await this._runShockSimulation();
    }

    _renderShockSliders() {
      const p = this.state.shockParams;
      const defs = [
        { k: "fuel_multiplier", lbl: "⛽ Fuel & Freight Cost Multiplier", min: 0.7, max: 2.5, step: 0.05, fmt: (v) => `${v.toFixed(2)}×` },
        { k: "delay_days_longhaul", lbl: "⚓ Long-Haul / Port Delay (Days)", min: -1, max: 21, step: 0.5, fmt: (v) => `${v >= 0 ? "+" : ""}${v}d` },
        { k: "cold_chain_failure", lbl: "❄️ Cold-Chain Stress (-upgrade / +outage)", min: -0.4, max: 1.0, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
        { k: "farm_yield_shock_pct", lbl: "🌦️ Farm Harvest Price Shock (%)", min: -15, max: 75, step: 2.5, fmt: (v) => `${v >= 0 ? "+" : ""}${v}%` },
        { k: "disintermediate_s3_pct", lbl: "🤝 Direct FPO Reform (Cut S3 Broker %)", min: 0, max: 85, step: 5, fmt: (v) => `-${v}%` },
        { k: "shift_to_misc_pct", lbl: "🧺 Reroute Share into Misc Backup Belts", min: 0, max: 35, step: 5, fmt: (v) => `+${v}%` },
      ];
      document.getElementById("shockSlidersBox").innerHTML = defs
        .map(
          (d) => `
        <div class="slider-row">
          <label><span>${d.lbl}</span><span class="mono" id="shv_${d.k}">${d.fmt(p[d.k])}</span></label>
          <input type="range" data-shk="${d.k}" min="${d.min}" max="${d.max}" step="${d.step}" value="${p[d.k]}" />
        </div>
      `
        )
        .join("");

      document.querySelectorAll("[data-shk]").forEach((inp) => {
        inp.oninput = () => {
          const k = inp.dataset.shk;
          this.state.shockParams[k] = Number(inp.value);
          const def = defs.find((x) => x.k === k);
          document.getElementById(`shv_${k}`).textContent = def.fmt(this.state.shockParams[k]);
          this._runShockSimulation();
        };
      });
    }

    async _runShockSimulation() {
      const res = await this.postJson("/api/simulate-shock", {
        product_id: this.state.shockProductId,
        granularity: this.state.granularity,
        lens: this.state.paretoLens,
        city: this.state.cityId,
        shock: this.state.shockParams,
      });
      const b = res.baseline.summary;
      const s = res.shocked.summary;
      const dl = res.deltas;

      const deltaColor = (val, invertGood = false) => {
        if (Math.abs(val) < 0.05) return "#94a3b8";
        const isBad = invertGood ? val < 0 : val > 0;
        return isBad ? "#fda4af" : "#6ee7b7";
      };

      document.getElementById("shockResultsBox").innerHTML = `
        <div class="delta-grid">
          <div class="metric-box">
            <div class="m-k">Plate Price (Shocked)</div>
            <div class="m-v">${this.fmtMoney(s.final_plate_price_usd)}</div>
            <div class="m-s mono" style="color:${deltaColor(dl.plate_price_pct)};">${dl.plate_price_pct >= 0 ? "+" : ""}${dl.plate_price_pct}% vs ${this.fmtMoney(b.final_plate_price_usd)}</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Transport Bill</div>
            <div class="m-v">${this.fmtMoney(s.transport_total_usd)}</div>
            <div class="m-s mono" style="color:${deltaColor(dl.transport_usd)};">${dl.transport_usd >= 0 ? "+" : ""}${this.fmtMoney(dl.transport_usd)}</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Post-Harvest Loss</div>
            <div class="m-v">${s.weighted_loss_pct}%</div>
            <div class="m-s mono" style="color:${deltaColor(dl.loss_pct)};">${dl.loss_pct >= 0 ? "+" : ""}${dl.loss_pct} pp</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Weighted Age</div>
            <div class="m-v">${s.weighted_age_human}</div>
            <div class="m-s mono" style="color:${deltaColor(dl.age_hours)};">${dl.age_hours >= 0 ? "+" : ""}${dl.age_hours}h</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Farmer Share</div>
            <div class="m-v">${s.farmer_share_of_plate_pct}%</div>
            <div class="m-s mono" style="color:${deltaColor(dl.farmer_share_pct, true)};">${dl.farmer_share_pct >= 0 ? "+" : ""}${dl.farmer_share_pct} pp</div>
          </div>
          <div class="metric-box">
            <div class="m-k">Misc Backup Share</div>
            <div class="m-v" style="color:#fcd34d;">${res.shocked.misc_bucket.mass_share_pct}%</div>
            <div class="m-s">Base: ${res.baseline.misc_bucket.mass_share_pct}%</div>
          </div>
        </div>

        <h3 class="sub-heading">Shocked Margin &amp; Cost Waterfall</h3>
        <div class="waterfall-bar-stack">
          ${res.shocked.waterfall
            .filter((w) => w.pct > 0)
            .map((w) => `<div class="wf-seg" style="width:${w.pct}%;background:${w.color};">${w.pct >= 8 ? w.pct + "%" : ""}</div>`)
            .join("")}
        </div>
        <div>
          ${res.shocked.waterfall
            .map((w, i) => {
              const bw = res.baseline.waterfall[i];
              const diff = w.usd - (bw ? bw.usd : 0);
              return `
                <div class="wf-row">
                  <span class="wf-dot" style="background:${w.color};"></span>
                  <span>${w.label}</span>
                  <span class="wf-amt">${this.fmtMoney(w.usd)}</span>
                  <span class="wf-pct" style="color:${deltaColor(diff)};">${diff >= 0 ? "+" : ""}${this.fmtMoney(diff)}</span>
                </div>
              `;
            })
            .join("")}
        </div>
      `;
    }

    _populateBuilderFormSources() {
      const box = document.getElementById("customIngRows");
      if (!box || !this.overview) return;
      box.innerHTML = "";
      this._addIngRow();
      this._addIngRow();
    }

    _addIngRow() {
      const box = document.getElementById("customIngRows");
      const srcs = this.overview?.sources || [];
      if (!box || !srcs.length) return;
      const row = document.createElement("div");
      row.className = "ing-input-row";
      row.innerHTML = `
        <select class="ing-src-sel">
          ${srcs.map((s) => `<option value="${s.id}">${s.icon} ${s.name}</option>`).join("")}
        </select>
        <input type="number" class="ing-wt-inp" value="100" min="1" placeholder="grams" />
        <input type="text" class="ing-role-inp" value="Primary Base" placeholder="Role" />
        <button type="button" class="pill-btn small rm-ing">✕</button>
      `;
      row.querySelector(".rm-ing").onclick = () => row.remove();
      box.appendChild(row);
    }

    _bindBuilderEvents() {
      document.getElementById("addIngRowBtn").onclick = () => this._addIngRow();

      document.getElementById("customProductForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const ingredients = [];
        document.querySelectorAll("#customIngRows .ing-input-row").forEach((r) => {
          ingredients.push({
            source_id: r.querySelector(".ing-src-sel").value,
            weight_grams: Number(r.querySelector(".ing-wt-inp").value || 50),
            role: r.querySelector(".ing-role-inp").value || "Ingredient",
            form_used: r.querySelector(".ing-src-sel").selectedOptions[0].textContent,
          });
        });
        try {
          const created = await this.postJson("/api/products", {
            geo_id: this.state.geoId,
            name: fd.get("name"),
            icon: fd.get("icon") || "🍽️",
            category: fd.get("category") || "Custom Dish",
            prep_cost_usd: Number(fd.get("prep_cost_usd") || 0.5),
            prep_margin_usd: Number(fd.get("prep_margin_usd") || 1.2),
            description: fd.get("description") || "Custom mapped product.",
            fun_fact_pointer: fd.get("description") || "Custom product mapped in FarmToTableAtlas.",
            ingredients,
          });
          document.getElementById("customProdMsg").textContent = `✓ Saved "${created.name}"! Opening in Atlas...`;
          await this._loadGeography(this.state.geoId);
          this.openEntityInAtlas("table_to_farm", created.id);
        } catch (err) {
          document.getElementById("customProdMsg").textContent = `Error: ${err.message}`;
        }
      };

      document.getElementById("customSourceForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const o1Share = Number(fd.get("origin1_share") || 60);
        const miscShare = Number(fd.get("misc_share") || 18);
        const midShare = Math.max(5, 100 - o1Share - miscShare);
        const lat = Number(fd.get("origin1_lat") || this.overview.geography.anchor_lat + 2);
        const lon = Number(fd.get("origin1_lon") || this.overview.geography.anchor_lon + 2);
        const dist = Number(fd.get("origin1_dist") || 500);
        const mode = fd.get("freight_mode") || "ambient_truck";
        const fg = Number(fd.get("farm_gate_usd_per_kg") || 0.5);
        const examples = String(fd.get("misc_examples") || "Regional Belts").split(",").map((x) => x.trim()).filter(Boolean);

        const sheds = [
          {
            region_id: `custom_orig1_${Date.now()}`,
            name: fd.get("origin1_name"),
            meso_region: fd.get("origin1_name"),
            macro_region: "Primary Production Belt",
            country: this.overview.geography.anchor_city,
            lat,
            lon,
            share_pct: o1Share,
            distance_km: dist,
            freight_mode: mode,
            is_misc_bucket: false,
          },
          {
            region_id: `custom_orig2_${Date.now()}`,
            name: `Secondary Regional Corridor`,
            meso_region: "Secondary Belt",
            macro_region: "Regional Swing Belt",
            country: this.overview.geography.anchor_city,
            lat: lat - 1.4,
            lon: lon + 1.8,
            share_pct: midShare,
            distance_km: Math.round(dist * 1.15),
            freight_mode: mode,
            is_misc_bucket: false,
          },
          {
            region_id: `custom_misc_${Date.now()}`,
            name: `Misc / Rest Belts (${fd.get("misc_subregions")} sub-regions)`,
            meso_region: "Rest of Food Shed",
            macro_region: "Misc / Long Tail",
            country: "Multi-Region",
            lat: lat + 1.1,
            lon: lon - 1.4,
            share_pct: miscShare,
            distance_km: Math.round(dist * 1.25),
            freight_mode: mode,
            is_misc_bucket: true,
            misc_counts: {
              sub_regions: Number(fd.get("misc_subregions") || 10),
              producer_clusters: Number(fd.get("misc_clusters") || 250),
              countries: 1,
              named_examples: examples,
              notes: "User-mapped long-tail supply cluster.",
            },
          },
        ];

        const stages = [
          { stage_id: "S1", active: true, operation_label: "Harvest & Field Sort", duration_hours: 12, min_hours: 6, max_hours: 24, value_add_usd_per_kg: 0, margin_usd_per_kg: fg * 0.2, transport_usd_per_kg: 0, loss_pct: 2.0, actor: "Grower", pointer: "Primary harvest." },
          { stage_id: "S2", active: true, operation_label: "Pre-Cooling / Curing", duration_hours: 16, min_hours: 8, max_hours: 36, value_add_usd_per_kg: fg * 0.08, margin_usd_per_kg: fg * 0.05, transport_usd_per_kg: fg * 0.03, loss_pct: 1.5, actor: "Packhouse", pointer: "Conditions crop for transit." },
          { stage_id: "S3", active: true, operation_label: "Mandi / Co-op Auction", duration_hours: 12, min_hours: 6, max_hours: 24, value_add_usd_per_kg: fg * 0.06, margin_usd_per_kg: fg * 0.14, transport_usd_per_kg: fg * 0.04, loss_pct: 1.0, actor: "Aggregator", pointer: "Pools smallholder lots." },
          { stage_id: "S4", active: true, operation_label: "Grading & Primary Prep", duration_hours: 10, min_hours: 4, max_hours: 20, value_add_usd_per_kg: fg * 0.15, margin_usd_per_kg: fg * 0.12, transport_usd_per_kg: 0, loss_pct: 1.5, actor: "Processor", pointer: "Standardizes size & quality." },
          { stage_id: "S5", active: true, operation_label: "Cold / Bulk Buffer", duration_hours: 180, min_hours: 48, max_hours: 720, value_add_usd_per_kg: fg * 0.10, margin_usd_per_kg: fg * 0.10, transport_usd_per_kg: 0, loss_pct: 2.5, actor: "Storage Depot", pointer: "Balances weekly metro demand." },
          { stage_id: "S6", active: true, operation_label: "Trunk Freight Corridor", duration_hours: Math.max(8, Math.round(dist / 42)), min_hours: 6, max_hours: 72, value_add_usd_per_kg: 0, margin_usd_per_kg: fg * 0.08, transport_usd_per_kg: Math.max(0.05, dist * 0.00012), loss_pct: 1.5, actor: "Freight Carrier", pointer: "Connects origin shed to metro hub." },
          { stage_id: "S7", active: true, operation_label: "Retail Packaging", duration_hours: 8, min_hours: 4, max_hours: 18, value_add_usd_per_kg: fg * 0.14, margin_usd_per_kg: fg * 0.22, transport_usd_per_kg: 0, loss_pct: 0.5, actor: "Packer / Brand", pointer: "Prepares consumer units." },
          { stage_id: "S8", active: true, operation_label: "Urban Retail / Kitchen", duration_hours: 36, min_hours: 12, max_hours: 96, value_add_usd_per_kg: fg * 0.08, margin_usd_per_kg: fg * 0.45, transport_usd_per_kg: 0.06, loss_pct: 3.5, actor: "Retailer", pointer: "Last-mile urban delivery." },
        ];

        try {
          const created = await this.postJson("/api/sources", {
            geo_id: this.state.geoId,
            name: fd.get("name"),
            icon: fd.get("icon") || "🌱",
            category: fd.get("category"),
            farm_gate_usd_per_kg: fg,
            perishability_tier: fd.get("perishability_tier"),
            cold_chain_required: mode === "reefer_truck" || mode === "air_freight",
            pointer_note: fd.get("pointer_note") || "Custom mapped agricultural food source.",
            origin_sheds: sheds,
            stage_profile: stages,
            byproducts: [fd.get("name"), `${fd.get("name")} Processed Extract`],
          });
          document.getElementById("customSrcMsg").textContent = `✓ Saved "${created.name}"! Opening forward trace...`;
          await this._loadGeography(this.state.geoId);
          this.openEntityInAtlas("farm_to_table", created.id);
        } catch (err) {
          document.getElementById("customSrcMsg").textContent = `Error: ${err.message}`;
        }
      };

      // Geo Pack Export / Sample / Import
      document.getElementById("exportGeoBtn").onclick = async () => {
        const pack = await this.fetchJson(`/api/export-geo/${encodeURIComponent(this.state.geoId)}`);
        document.getElementById("geoPackJsonBox").value = JSON.stringify(pack, null, 2);
        document.getElementById("importGeoMsg").textContent = `Exported ${pack.geography.name} (${pack.sources.length} sources, ${pack.products.length} products).`;
      };

      document.getElementById("loadTokyoSampleBtn").onclick = () => {
        document.getElementById("geoPackJsonBox").value = JSON.stringify(TOKYO_SAMPLE_PACK, null, 2);
        document.getElementById("importGeoMsg").textContent = "Loaded ready-to-import Tokyo Metro Pack JSON. Click 'Import Geography Pack' to add it live!";
      };

      document.getElementById("importGeoBtn").onclick = async () => {
        try {
          const parsed = JSON.parse(document.getElementById("geoPackJsonBox").value);
          const res = await this.postJson("/api/import-geo", parsed);
          document.getElementById("importGeoMsg").textContent = `✓ Imported "${res.imported_geo_id}" (${res.sources_imported} sources, ${res.products_imported} products)! Switching now...`;
          await this._loadMeta();
          document.getElementById("geoSelect").value = res.imported_geo_id;
          await this._loadGeography(res.imported_geo_id);
          this._switchTab("atlas");
        } catch (err) {
          document.getElementById("importGeoMsg").textContent = `Import error: ${err.message}`;
        }
      };
    }

    _renderReferenceTab() {
      document.getElementById("referenceStagesGrid").innerHTML = (this.meta.stages || [])
        .map(
          (s) => `
        <div class="stage-card" style="--stage-color:${s.color};">
          <div class="stage-head"><span>${s.id}</span><span>Stage ${s.order}</span></div>
          <div class="stage-title">${s.icon} ${s.name}</div>
          <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">${s.description}</div>
          <div style="font-size:11px;color:#94a3b8;margin-top:4px;"><b>Actors:</b> ${s.typical_actors}</div>
          <div style="font-size:11px;color:#fda4af;margin-top:3px;"><b>Loss driver:</b> ${s.spoilage_driver}</div>
          <div class="stage-pointer">${s.pointer}</div>
        </div>
      `
        )
        .join("");

      document.getElementById("referenceFreightGrid").innerHTML = (this.meta.freight_modes || [])
        .map(
          (m) => `
        <div class="metric-box" style="border-top:3px solid ${m.color};">
          <div style="font-weight:700;font-size:13.5px;">${m.icon} ${m.name}</div>
          <div class="mono" style="font-size:12px;margin-top:6px;color:#cbd5e1;">
            Cost: <b>$${m.cost_usd_per_tkm}/t·km</b><br/>
            Speed: <b>${m.speed_kmh} km/h</b><br/>
            CO₂: <b>${m.co2_g_per_tkm} g/t·km</b><br/>
            Cold-Chain: <b>${m.cold_capable ? "Yes ❄️" : "Ambient"}</b>
          </div>
        </div>
      `
        )
        .join("");
    }

    async _loadNotes() {
      const data = await this.fetchJson(`/api/notes`);
      const list = data.notes || [];
      document.getElementById("notesList").innerHTML = list.length
        ? list
            .map(
              (n) => `
            <div class="note-card">
              <div style="display:flex;justify-content:space-between;">
                <strong>${n.title}</strong>
                <span class="mono" style="font-size:11px;color:#94a3b8;">${n.geo_id} · ${(n.created_at || "").slice(0, 16)}</span>
              </div>
              <div style="font-size:12.5px;color:#cbd5e1;margin-top:4px;">${n.body}</div>
            </div>
          `
            )
            .join("")
        : `<p style="color:#94a3b8;">No notes saved yet. Add a research note or geography idea above!</p>`;
    }

    _bindNotesEvent() {
      document.getElementById("noteForm").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await this.postJson("/api/notes", {
          geo_id: this.state.geoId,
          title: fd.get("title"),
          body: fd.get("body"),
        });
        e.target.reset();
        await this._loadNotes();
      };
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    const app = new FarmAtlasApp();
    window.farmAtlasApp = app;
    app.init().catch((err) => console.error("Init failed:", err));
  });
})();
