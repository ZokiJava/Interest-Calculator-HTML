/**
 * 工具 8：跨境支付通 · 内地银行换港币/美元汇率对比排行榜
 * - 自动请求 EdgeOne Edge Function (/api/bank-fx) 实时聚合工/农/中/建/交/招 6 大首批参与银行官方外汇牌价
 * - 纯静态本地预览或接口不可用时，平滑降级至最新验证的官方快照参考值（可手动录入 App 实际成交汇率覆盖）
 * - 支持双向测算：按「到账港币金额」算最少人民币支出 / 按「手头人民币预算」算最多到账港币
 * - 一键导出 CSV、一键带入「汇率换算」工具精算汇差损耗
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});
  const U = KB.utils;

  const state = {
    currency: "HKD", // HKD | USD
    calcMode: "buyForeign", // buyForeign (我想汇 X 港币/美元到香港) | spendCny (我有 X 人民币想换汇)
    amount: 10000,
    dataStatus: "loading", // live | snapshot | cache
    fetchedAt: null,
    banks: [],
    overrides: {}, // { [bankCode_currency]: sellRatePer100 }
    customBanks: [] // 用户自添加的其他扩容银行（如兴业/平安/中信/浦发/宁波）
  };

  function el(id) {
    return document.getElementById(id);
  }

  function getSnapshotConfig() {
    return (U.getConfig().payConnect) || {};
  }

  function loadOverrides() {
    try {
      const raw = root.localStorage.getItem("kb_pc_overrides_v1");
      if (raw) state.overrides = JSON.parse(raw) || {};
      const custom = root.localStorage.getItem("kb_pc_custom_banks_v1");
      if (custom) state.customBanks = JSON.parse(custom) || [];
    } catch (e) {}
  }

  function saveOverrides() {
    try {
      root.localStorage.setItem("kb_pc_overrides_v1", JSON.stringify(state.overrides));
      root.localStorage.setItem("kb_pc_custom_banks_v1", JSON.stringify(state.customBanks));
    } catch (e) {}
  }

  function getSnapshotBanks(currency) {
    const cfg = getSnapshotConfig();
    const list = (cfg.snapshots && cfg.snapshots[currency]) || [];
    return list.map(function (b) {
      return Object.assign({}, b);
    });
  }

  function cacheKey(currency) {
    return "kb_bank_fx_" + currency + "_v1";
  }

  function loadCache(currency) {
    try {
      const raw = root.localStorage.getItem(cacheKey(currency));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.banks) && parsed.banks.length > 0) {
        return parsed;
      }
    } catch (e) {}
    return null;
  }

  function saveCache(currency, payload) {
    try {
      root.localStorage.setItem(
        cacheKey(currency),
        JSON.stringify({
          banks: payload.banks,
          fetchedAt: payload.fetchedAt,
          savedAt: Date.now()
        })
      );
    } catch (e) {}
  }

  async function fetchLiveRates(force) {
    const currency = state.currency;
    const cfg = getSnapshotConfig();
    const apiBase = cfg.apiEndpoint || "/api/bank-fx";

    // 若非强制刷新且本地缓存 3 分钟内有效，先展示缓存
    const cached = loadCache(currency);
    if (!force && cached && cached.savedAt && Date.now() - cached.savedAt < 3 * 60 * 1000) {
      state.banks = cached.banks;
      state.fetchedAt = cached.fetchedAt || cached.savedAt;
      state.dataStatus = "cache";
      render();
      return;
    }

    // 只有 http/https 协议才尝试调用 /api/bank-fx（避免 file:// 报错）
    if (!/^https?:$/i.test(root.location.protocol)) {
      state.banks = getSnapshotBanks(currency);
      state.fetchedAt = cfg.snapshotUpdatedAt || null;
      state.dataStatus = "snapshot";
      render();
      return;
    }

    state.dataStatus = "loading";
    renderStatus();

    const url = apiBase + (apiBase.indexOf("?") >= 0 ? "&" : "?") + "currency=" + encodeURIComponent(currency);
    try {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(function () { controller.abort(); }, 9500) : null;
      const res = await fetch(url, controller ? { signal: controller.signal } : {});
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const json = await res.json();
      if (json && json.ok && Array.isArray(json.banks) && json.liveCount > 0) {
        state.banks = json.banks;
        state.fetchedAt = json.fetchedAt || Date.now();
        state.dataStatus = "live";
        saveCache(currency, json);
        render();
        if (force) {
          U.toast("已刷新 " + json.liveCount + " 家银行官方牌价");
        }
        return;
      }
      throw new Error("无可用实时牌价");
    } catch (err) {
      if (cached && cached.banks) {
        state.banks = cached.banks;
        state.fetchedAt = cached.fetchedAt || cached.savedAt;
        state.dataStatus = "cache";
      } else {
        state.banks = getSnapshotBanks(currency);
        state.fetchedAt = cfg.snapshotUpdatedAt || null;
        state.dataStatus = "snapshot";
      }
      render();
      if (force) {
        U.toast("实时代理接口暂不可达，已展示最近官方快照");
      }
    }
  }

  function buildRankedList() {
    const cur = state.currency;
    const base = state.banks.length ? state.banks : getSnapshotBanks(cur);
    const merged = base.map(function (b) {
      const ovKey = b.code + "_" + cur;
      const ovVal = parseFloat(state.overrides[ovKey]);
      const hasOverride = Number.isFinite(ovVal) && ovVal > 0;
      const sellRatePer100 = hasOverride ? ovVal : b.sellRatePer100;
      return Object.assign({}, b, {
        sellRatePer100: sellRatePer100,
        hasOverride: hasOverride,
        effectiveStatus: hasOverride ? "manual" : b.status
      });
    });

    // 追加用户自定义的扩容银行
    state.customBanks
      .filter(function (cb) {
        return cb.currency === cur;
      })
      .forEach(function (cb) {
        merged.push({
          code: cb.id,
          name: cb.name,
          shortName: cb.name,
          batch: "自定义扩容行",
          officialUrl: "",
          feeNote: cb.note || "手机银行 App 实时录入",
          sellRatePer100: cb.sellRatePer100,
          buyRatePer100: null,
          cashBuyPer100: null,
          midRatePer100: null,
          updatedAt: cb.updatedAt || "",
          status: "manual",
          effectiveStatus: "manual",
          isCustom: true,
          source: "手动录入"
        });
      });

    // 按现汇卖出价从低到高排序（买外币越低越划算）
    merged.sort(function (a, b) {
      const va = Number.isFinite(a.sellRatePer100) && a.sellRatePer100 > 0 ? a.sellRatePer100 : Infinity;
      const vb = Number.isFinite(b.sellRatePer100) && b.sellRatePer100 > 0 ? b.sellRatePer100 : Infinity;
      if (va !== vb) return va - vb;
      return 0;
    });

    return merged;
  }

  function renderStatus() {
    const dot = el("pc_statusDot");
    const badge = el("pc_statusBadge");
    const text = el("pc_statusText");
    const btn = el("pc_refreshBtn");

    dot.className = "fx-dot";
    if (state.dataStatus === "live") {
      dot.classList.add("is-live");
      badge.className = "badge badge-success";
      badge.textContent = "银行官方实时牌价";
    } else if (state.dataStatus === "cache") {
      dot.classList.add("is-cache");
      badge.className = "badge badge-primary";
      badge.textContent = "本地缓存牌价";
    } else if (state.dataStatus === "loading") {
      badge.className = "badge badge-muted";
      badge.textContent = "正在拉取各行牌价...";
    } else {
      dot.classList.add("is-fallback");
      badge.className = "badge badge-amber";
      badge.textContent = "官方快照参考";
    }

    if (state.dataStatus === "snapshot") {
      text.textContent =
        "快照时间：" + (state.fetchedAt || "未知") + "（部署至 EdgeOne Pages 后自动实时抓取各行牌价，也可手动填入 App 实际汇率）";
    } else {
      text.textContent =
        "抓取时间：" + (state.fetchedAt ? U.formatDateTime(state.fetchedAt) : "--") +
        " · 比较口径：现汇卖出价（每 100 " + state.currency + " 所需人民币，越低越划算）";
    }
    if (btn) btn.disabled = state.dataStatus === "loading";
  }

  function render() {
    renderStatus();

    const cur = state.currency;
    const curName = cur === "HKD" ? "港币" : "美元";
    const curSym = cur === "HKD" ? "HK$" : "$";

    el("pc_curHkdBtn").classList.toggle("active", cur === "HKD");
    el("pc_curUsdBtn").classList.toggle("active", cur === "USD");
    el("pc_modeBuyBtn").classList.toggle("active", state.calcMode === "buyForeign");
    el("pc_modeSpendBtn").classList.toggle("active", state.calcMode === "spendCny");

    el("pc_amountLabel").textContent =
      state.calcMode === "buyForeign" ? "目标到账" + curName + "金额" : "计划支出人民币金额";
    el("pc_amountPrefix").textContent = state.calcMode === "buyForeign" ? curSym : "¥";

    el("pc_thResult").textContent =
      state.calcMode === "buyForeign" ? "需付人民币" : "预计到手" + curName;

    const list = buildRankedList();
    const validList = list.filter(function (b) {
      return Number.isFinite(b.sellRatePer100) && b.sellRatePer100 > 0;
    });

    const best = validList[0] || null;
    const worst = validList[validList.length - 1] || null;
    const midRefRate = KB.fx.getRate(cur, "CNY"); // 1 外币 = X CNY
    const amt = Math.max(0, state.amount);

    if (best) {
      const bestUnitRate = best.sellRatePer100 / 100;
      const worstUnitRate = worst ? worst.sellRatePer100 / 100 : bestUnitRate;

      el("pc_bestBankName").textContent = best.name;
      el("pc_bestBankRate").textContent =
        "现汇卖出价 " + best.sellRatePer100.toFixed(3) + " / 100" + cur +
        "（1 " + cur + " ≈ " + bestUnitRate.toFixed(5) + " CNY）";

      if (state.calcMode === "buyForeign") {
        const bestCost = amt * bestUnitRate;
        const worstCost = amt * worstUnitRate;
        const save = Math.max(0, worstCost - bestCost);
        el("pc_bestOutcomeLabel").textContent = "换 " + U.formatMoney(amt, cur, { decimals: 0 }) + " 最少支付";
        el("pc_bestOutcomeVal").textContent = U.formatMoney(bestCost, "CNY");
        el("pc_bestOutcomeSub").textContent =
          "比最贵行（" + worst.shortName + "）省 " + U.formatMoney(save, "CNY");

        const midCost = amt * midRefRate;
        const bestSpread = bestCost - midCost;
        el("pc_spreadVsMid").textContent =
          (bestSpread >= 0 ? "+" : "") + U.formatMoney(bestSpread, "CNY");
        el("pc_spreadVsMidSub").textContent =
          "国际中间价参考 " + (midRefRate * 100).toFixed(3) + " / 100" + cur;
      } else {
        const bestGot = amt / bestUnitRate;
        const worstGot = amt / worstUnitRate;
        const extra = Math.max(0, bestGot - worstGot);
        el("pc_bestOutcomeLabel").textContent = "花 " + U.formatMoney(amt, "CNY", { decimals: 0 }) + " 最多到账";
        el("pc_bestOutcomeVal").textContent = U.formatMoney(bestGot, cur);
        el("pc_bestOutcomeSub").textContent =
          "比最贵行（" + worst.shortName + "）多拿 " + U.formatMoney(extra, cur);

        const midGot = midRefRate > 0 ? amt / midRefRate : 0;
        el("pc_spreadVsMid").textContent = U.formatMoney(bestGot - midGot, cur, { signed: true });
        el("pc_spreadVsMidSub").textContent =
          "国际中间价参考 " + (midRefRate * 100).toFixed(3) + " / 100" + cur;
      }
      el("pc_spreadBps").textContent =
        validList.length >= 2
          ? ((worst.sellRatePer100 - best.sellRatePer100) * 10).toFixed(1) + " bp"
          : "--";
      el("pc_spreadBpsSub").textContent =
        "首尾价差 " + (worst.sellRatePer100 - best.sellRatePer100).toFixed(3) + " / 100" + cur;
    }

    // 渲染排行榜表格
    const tbody = el("pc_tableBody");
    let rankCounter = 0;
    tbody.innerHTML = list
      .map(function (b) {
        const valid = Number.isFinite(b.sellRatePer100) && b.sellRatePer100 > 0;
        if (valid) rankCounter++;
        const rank = valid ? rankCounter : null;
        const isBest = rank === 1;
        const unitRate = valid ? b.sellRatePer100 / 100 : 0;

        let resultCell = "—";
        let diffCell = "—";
        let spreadCell = "—";
        if (valid && best) {
          const bpDiff = (b.sellRatePer100 - best.sellRatePer100) * 10;
          if (state.calcMode === "buyForeign") {
            const cost = amt * unitRate;
            const extra = cost - amt * (best.sellRatePer100 / 100);
            resultCell = "<strong>" + U.escapeHtml(U.formatMoney(cost, "CNY")) + "</strong>";
            diffCell = isBest
              ? '<span class="badge badge-amber">最优价</span>'
              : '<span style="color:var(--danger)">+' + U.escapeHtml(U.formatMoney(extra, "CNY")) + "</span>";
          } else {
            const got = amt / unitRate;
            const less = amt / (best.sellRatePer100 / 100) - got;
            resultCell = "<strong>" + U.escapeHtml(U.formatMoney(got, cur)) + "</strong>";
            diffCell = isBest
              ? '<span class="badge badge-amber">最优价</span>'
              : '<span style="color:var(--danger)">-' + U.escapeHtml(U.formatMoney(less, cur)) + "</span>";
          }
          const midSpreadPct = midRefRate > 0 ? ((unitRate - midRefRate) / midRefRate) * 100 : 0;
          spreadCell =
            (isBest ? "0.0" : "+" + bpDiff.toFixed(1)) + " bp" +
            '<div style="font-size:11px;color:var(--text-faint)">较中间价 ' +
            (midSpreadPct >= 0 ? "+" : "") + midSpreadPct.toFixed(2) + "%</div>";
        }

        const statusBadge =
          b.effectiveStatus === "live"
            ? '<span class="badge badge-success">实时</span>'
            : b.effectiveStatus === "manual"
            ? '<span class="badge badge-primary">App实填</span>'
            : b.effectiveStatus === "unavailable"
            ? '<span class="badge badge-muted">待手动填入</span>'
            : '<span class="badge badge-amber">快照</span>';

        const rankBadge =
          rank === 1
            ? '<span class="pc-rank pc-rank-1">1</span>'
            : rank === 2
            ? '<span class="pc-rank pc-rank-2">2</span>'
            : rank === 3
            ? '<span class="pc-rank pc-rank-3">3</span>'
            : rank
            ? '<span class="pc-rank">' + rank + "</span>"
            : '<span class="pc-rank">—</span>';

        const officialLink = b.officialUrl
          ? '<a href="' + U.escapeHtml(b.officialUrl) + '" target="_blank" rel="noopener" style="font-size:11.5px">官方牌价 ↗</a>'
          : "";

        return (
          '<tr class="' + (isBest ? "is-highlight" : "") + '">' +
          "<td>" +
          '<div style="display:flex;align-items:center;gap:10px">' +
          rankBadge +
          '<div>' +
          '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
          "<strong>" + U.escapeHtml(b.name) + "</strong> " + statusBadge +
          "</div>" +
          '<div style="font-size:11.5px;color:var(--text-muted);display:flex;gap:8px;flex-wrap:wrap">' +
          "<span>" + U.escapeHtml(b.batch || "跨境支付通") + "</span>" +
          (b.updatedAt ? "<span>" + U.escapeHtml(b.updatedAt) + "</span>" : "") +
          officialLink +
          "</div>" +
          "</div>" +
          "</div>" +
          "</td>" +
          "<td>" +
          '<div class="pc-rate-edit-wrap">' +
          '<input type="number" class="pc-rate-input" step="0.001" min="0" placeholder="填App价" ' +
          'data-pc-override="' + U.escapeHtml(b.code) + '" ' +
          (b.isCustom ? 'data-pc-custom="1" ' : "") +
          'value="' + (valid ? b.sellRatePer100.toFixed(3) : "") + '" aria-label="' + U.escapeHtml(b.name) + ' 现汇卖出价">' +
          (valid ? '<div style="font-size:11px;color:var(--text-faint)">1 ' + cur + " = " + unitRate.toFixed(5) + "</div>" : "") +
          "</div>" +
          "</td>" +
          "<td>" + (b.buyRatePer100 ? b.buyRatePer100.toFixed(3) : "—") + "</td>" +
          "<td>" + resultCell + "</td>" +
          "<td>" + diffCell + "</td>" +
          "<td>" + spreadCell + "</td>" +
          "<td>" +
          '<div style="display:flex;gap:6px;justify-content:flex-end">' +
          (valid
            ? '<button type="button" class="btn btn-sm" data-pc-use="' + U.escapeHtml(b.code) + '" data-pc-rate="' + unitRate.toFixed(6) + '">算汇差</button>'
            : "") +
          (b.isCustom
            ? '<button type="button" class="btn btn-sm" data-pc-del="' + U.escapeHtml(b.code) + '">删除</button>'
            : b.hasOverride
            ? '<button type="button" class="btn btn-sm" data-pc-reset="' + U.escapeHtml(b.code) + '">还原</button>'
            : "") +
          "</div>" +
          "</td>" +
          "</tr>"
        );
      })
      .join("");

    // 绑定表内操作
    tbody.querySelectorAll("[data-pc-override]").forEach(function (inp) {
      inp.addEventListener("change", function () {
        const code = inp.getAttribute("data-pc-override");
        const val = parseFloat(inp.value);
        if (inp.getAttribute("data-pc-custom") === "1") {
          const idx = state.customBanks.findIndex(function (c) { return c.id === code; });
          if (idx >= 0 && Number.isFinite(val) && val > 0) {
            state.customBanks[idx].sellRatePer100 = val;
            saveOverrides();
          }
        } else {
          const key = code + "_" + cur;
          if (Number.isFinite(val) && val > 0) {
            state.overrides[key] = val;
          } else {
            delete state.overrides[key];
          }
          saveOverrides();
        }
        render();
      });
    });

    tbody.querySelectorAll("[data-pc-reset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const code = btn.getAttribute("data-pc-reset");
        delete state.overrides[code + "_" + cur];
        saveOverrides();
        render();
      });
    });

    tbody.querySelectorAll("[data-pc-del]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-pc-del");
        state.customBanks = state.customBanks.filter(function (c) { return c.id !== id; });
        saveOverrides();
        render();
      });
    });

    tbody.querySelectorAll("[data-pc-use]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const rate = parseFloat(btn.getAttribute("data-pc-rate"));
        if (!Number.isFinite(rate) || rate <= 0) return;
        // 跳转到汇率换算工具，并带入 1 CNY -> 外币 的银行实际成交价
        const cnyToFx = 1 / rate;
        const fxTab = document.querySelector('.tool-tab[data-tool="fx"]');
        if (fxTab) fxTab.click();
        requestAnimationFrame(function () {
          const fromSel = el("fx_fromCurrency");
          const toSel = el("fx_toCurrency");
          const amtInp = el("fx_fromAmount");
          const customInp = el("fx_customRate");
          if (fromSel && toSel && customInp) {
            fromSel.value = "CNY";
            fromSel.dispatchEvent(new Event("change"));
            toSel.value = cur;
            toSel.dispatchEvent(new Event("change"));
            if (amtInp) {
              amtInp.value = state.calcMode === "spendCny" ? String(amt) : String(Math.round(amt * rate));
              amtInp.dispatchEvent(new Event("input"));
            }
            customInp.value = cnyToFx.toFixed(6);
            customInp.dispatchEvent(new Event("input"));
          }
        });
        U.toast("已将此银行汇率带入汇差损耗测算");
      });
    });

    // 渲染直观对比柱状图（突出放大各行之间微小价差！）
    if (validList.length > 0) {
      const minVal = validList[0].sellRatePer100;
      const maxVal = validList[validList.length - 1].sellRatePer100;
      const spread = Math.max(0.02, maxVal - minVal);
      KB.charts.renderBarChart("pc_chart", {
        maxVal: spread * 1.18,
        items: validList.map(function (b, idx) {
          const gap = b.sellRatePer100 - minVal;
          const cost = state.calcMode === "buyForeign" ? amt * (b.sellRatePer100 / 100) : amt / (b.sellRatePer100 / 100);
          const displayVal = state.calcMode === "buyForeign"
            ? "需 " + U.formatMoney(cost, "CNY")
            : "得 " + U.formatMoney(cost, cur);
          return {
            label: (idx + 1) + ". " + b.name + (idx === 0 ? "（最优）" : ""),
            value: Math.max(spread * 0.08, maxVal + spread * 0.12 - b.sellRatePer100),
            valueText: b.sellRatePer100.toFixed(3) + " / 100" + cur + " · " + displayVal,
            subText: idx === 0
              ? "价格最低，比最高行省 " + (maxVal - minVal).toFixed(3) + " 元/100" + cur
              : "高于最优行 +" + gap.toFixed(3) + " 元/100" + cur + " (+" + (gap * 10).toFixed(1) + " bp)",
            color: idx === 0 ? "#10b981" : idx === 1 ? "#2563eb" : "#94a3b8"
          };
        })
      });
    }
  }

  function exportTableCsv() {
    const cur = state.currency;
    const list = buildRankedList();
    const headers = [
      "排名",
      "银行名称",
      "状态",
      "现汇卖出价(每100" + cur + ")",
      "现汇买入价(每100" + cur + ")",
      "1" + cur + "折合CNY",
      state.calcMode === "buyForeign" ? "换" + state.amount + cur + "需付CNY" : "花" + state.amount + "CNY可得" + cur,
      "更新时间"
    ];
    let r = 0;
    const rows = list.map(function (b) {
      const valid = Number.isFinite(b.sellRatePer100) && b.sellRatePer100 > 0;
      if (valid) r++;
      const unit = valid ? b.sellRatePer100 / 100 : 0;
      const result = valid
        ? (state.calcMode === "buyForeign" ? state.amount * unit : state.amount / unit).toFixed(2)
        : "";
      return [
        valid ? r : "-",
        b.name,
        b.effectiveStatus,
        valid ? b.sellRatePer100.toFixed(3) : "",
        b.buyRatePer100 ? b.buyRatePer100.toFixed(3) : "",
        valid ? unit.toFixed(5) : "",
        result,
        b.updatedAt || ""
      ];
    });
    U.exportCsv("跨境支付通_内地银行" + cur + "汇率对比.csv", headers, rows);
  }

  function init(queryParams) {
    loadOverrides();
    if (queryParams && queryParams.currency === "USD") state.currency = "USD";
    if (queryParams && queryParams.amount) state.amount = Math.max(0, U.parseNum(queryParams.amount, 10000));
    el("pc_amount").value = state.amount;

    el("pc_curHkdBtn").addEventListener("click", function () {
      state.currency = "HKD";
      fetchLiveRates(false);
    });
    el("pc_curUsdBtn").addEventListener("click", function () {
      state.currency = "USD";
      fetchLiveRates(false);
    });
    el("pc_modeBuyBtn").addEventListener("click", function () {
      state.calcMode = "buyForeign";
      render();
    });
    el("pc_modeSpendBtn").addEventListener("click", function () {
      state.calcMode = "spendCny";
      render();
    });
    el("pc_amount").addEventListener("input", function (e) {
      state.amount = Math.max(0, U.parseNum(e.target.value, 0));
      render();
    });

    document.querySelectorAll("[data-pc-amount]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.amount = Number(btn.getAttribute("data-pc-amount"));
        el("pc_amount").value = state.amount;
        render();
      });
    });

    el("pc_refreshBtn").addEventListener("click", function () {
      fetchLiveRates(true);
    });
    el("pc_exportCsv").addEventListener("click", exportTableCsv);

    // 添加自定义扩容银行（如兴业/平安/中信/浦发/宁波）
    el("pc_addBankBtn").addEventListener("click", function () {
      const name = (el("pc_customBankName").value || "").trim();
      const rate = parseFloat(el("pc_customBankRate").value);
      if (!name || !Number.isFinite(rate) || rate <= 0) {
        U.toast("请填写银行名称及有效的每 100 " + state.currency + " 卖出价");
        return;
      }
      state.customBanks.push({
        id: "CUSTOM_" + Date.now(),
        name: name,
        currency: state.currency,
        sellRatePer100: rate,
        updatedAt: U.formatDateTime(Date.now())
      });
      saveOverrides();
      el("pc_customBankName").value = "";
      el("pc_customBankRate").value = "";
      U.toast("已加入对比排行榜");
      render();
    });

    // 初始加载快照（立刻可见），再异步拉取实时代理接口
    state.banks = getSnapshotBanks(state.currency);
    state.fetchedAt = getSnapshotConfig().snapshotUpdatedAt || null;
    state.dataStatus = "snapshot";
    render();
    fetchLiveRates(false);

    KB.fx.subscribe(render);
  }

  KB.tools = KB.tools || {};
  KB.tools.payconnect = {
    init: init,
    render: render,
    getShareParams: function () {
      return {
        currency: state.currency,
        amount: state.amount
      };
    }
  };
})(window);
