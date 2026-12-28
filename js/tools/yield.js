/**
 * 工具 1：本金收益计算器（升级版）
 * - 年化收益率 ↔ 每日收益率 实时双向换算
 * - 简单收益 / 每日复利 双模式对比曲线
 * - 365天 / 360天 计息基准切换
 * - 多币种支持 + 实时折算参考币种（显示币种汇率换算）
 * - 按日 / 按月 / 按年 明细表 + CSV 导出
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});
  const U = KB.utils;
  const F = KB.finance;

  const state = {
    principal: 10000,
    days: 7,
    annualRate: 20,
    dailyRate: 0.05479452,
    mode: "simple",
    currency: "HKD",
    convertTo: "CNY",
    dayBasis: 365,
    tableView: "auto", // auto | day | month | year
    changingRate: false,
    lastRows: []
  };

  function el(id) {
    return document.getElementById(id);
  }

  function resolveTableView() {
    if (state.tableView !== "auto") return state.tableView;
    if (state.days <= 31) return "day";
    if (state.days <= 730) return "month";
    return "year";
  }

  function syncDailyFromAnnual() {
    if (state.changingRate) return;
    state.changingRate = true;
    state.dailyRate = F.annualToDaily(state.annualRate, state.mode, state.dayBasis);
    const input = el("y_dailyRate");
    if (input) input.value = U.formatRate(state.dailyRate, 8);
    state.changingRate = false;
  }

  function syncAnnualFromDaily() {
    if (state.changingRate) return;
    state.changingRate = true;
    state.annualRate = F.dailyToAnnual(state.dailyRate, state.mode, state.dayBasis);
    const input = el("y_annualRate");
    if (input) input.value = U.formatRate(state.annualRate, 6);
    state.changingRate = false;
  }

  function syncModeButtons() {
    el("y_simpleBtn").classList.toggle("active", state.mode === "simple");
    el("y_compoundBtn").classList.toggle("active", state.mode === "compound");
    el("y_basis365Btn").classList.toggle("active", state.dayBasis === 365);
    el("y_basis360Btn").classList.toggle("active", state.dayBasis === 360);
    const prefix = el("y_principalPrefix");
    if (prefix) prefix.textContent = U.getCurrencyMeta(state.currency).symbol;
    const rateFormulaTip = el("y_rateFormulaTip");
    if (rateFormulaTip) {
      rateFormulaTip.textContent =
        state.mode === "compound"
          ? "当前复利换算：日利率 = (1 + 年化)^(1/" + state.dayBasis + ") - 1"
          : "当前简单换算：日利率 = 年化 ÷ " + state.dayBasis;
    }
  }

  function syncTableToggleButtons() {
    const view = resolveTableView();
    el("y_tblDay").classList.toggle("active", view === "day");
    el("y_tblMonth").classList.toggle("active", view === "month");
    el("y_tblYear").classList.toggle("active", view === "year");
  }

  function buildFxText(amount) {
    if (state.currency === state.convertTo) return "";
    const rate = KB.fx.getRate(state.currency, state.convertTo);
    const converted = amount * rate;
    return "≈ " + U.formatMoney(converted, state.convertTo);
  }

  function render() {
    syncModeButtons();
    syncTableToggleButtons();

    const r = F.calcYield({
      principal: state.principal,
      days: state.days,
      dailyRate: state.dailyRate,
      mode: state.mode,
      dayBasis: state.dayBasis
    });

    const cur = state.currency;
    const showFx = cur !== state.convertTo;
    const fxRate = KB.fx.getRate(cur, state.convertTo);

    // Hero 区域
    el("y_totalProfit").textContent = U.formatMoney(r.totalProfit, cur, { signed: true });
    el("y_finalAmount").textContent = U.formatMoney(r.finalAmount, cur);
    el("y_totalReturnBadge").textContent = "区间回报 " + U.formatPct(r.returnPct, 3);

    const profitFxEl = el("y_totalProfitFx");
    const finalFxEl = el("y_finalAmountFx");
    const fxBarEl = el("y_fxConvertBar");
    if (showFx) {
      profitFxEl.style.display = "inline-flex";
      profitFxEl.textContent =
        "≈ " + U.formatMoney(r.totalProfit * fxRate, state.convertTo, { signed: true }) + " " + state.convertTo;
      finalFxEl.style.display = "inline-flex";
      finalFxEl.textContent =
        "≈ " + U.formatMoney(r.finalAmount * fxRate, state.convertTo) + " " + state.convertTo;
      fxBarEl.style.display = "flex";
      el("y_fxBarRate").textContent =
        "1 " + cur + " = " + U.formatFxRate(fxRate) + " " + state.convertTo;
      el("y_fxBarPrincipal").textContent =
        "本金折合 " + U.formatMoney(state.principal * fxRate, state.convertTo);
    } else {
      profitFxEl.style.display = "none";
      finalFxEl.style.display = "none";
      fxBarEl.style.display = "none";
    }

    // KPI 卡片
    el("y_dailyProfit").textContent = U.formatMoney(r.firstDayProfit, cur);
    el("y_dailyProfitSub").textContent =
      state.mode === "compound"
        ? "日均 " + U.formatMoney(r.avgDailyProfit, cur)
        : showFx
        ? buildFxText(r.firstDayProfit)
        : "每天按初始本金计息";

    el("y_monthlyProfit").textContent = U.formatMoney(r.monthlyProfit, cur);
    el("y_monthlyProfitSub").textContent = showFx
      ? buildFxText(r.monthlyProfit)
      : "按 30 天估算";

    el("y_yearProfit").textContent = U.formatMoney(r.yearProfit, cur);
    el("y_yearProfitSub").textContent = showFx
      ? buildFxText(r.yearProfit)
      : "按 " + state.dayBasis + " 天估算";

    el("y_per10kDaily").textContent = U.formatMoney(r.per10kDaily, cur, { decimals: 4 });
    el("y_apySub").textContent =
      state.mode === "compound"
        ? "简单 APR " + U.formatPct(r.simpleApr, 2)
        : "复利 APY " + U.formatPct(r.effectiveApy, 2);

    // 单利 vs 复利差额提示
    const diffTip = el("y_diffCallout");
    if (state.days > 1 && r.compoundBonus >= 0.01) {
      diffTip.style.display = "block";
      const diffFx = showFx ? "（" + buildFxText(r.compoundBonus) + "）" : "";
      if (state.mode === "compound") {
        diffTip.innerHTML =
          "<strong>复利增值效应：</strong>同日利率下，每日复利比简单计息多赚 <strong>" +
          U.escapeHtml(U.formatMoney(r.compoundBonus, cur)) +
          "</strong>" +
          U.escapeHtml(diffFx) +
          "。";
      } else {
        diffTip.innerHTML =
          "<strong>计息方式对比：</strong>若改用每日复利（保持当前日利率），" +
          state.days +
          " 天可多赚 <strong>" +
          U.escapeHtml(U.formatMoney(r.compoundBonus, cur)) +
          "</strong>" +
          U.escapeHtml(diffFx) +
          "。";
      }
    } else {
      diffTip.style.display = "none";
    }

    renderChart(r);
    renderTable(r);
  }

  function renderChart() {
    const days = Math.max(0, Math.round(state.days));
    if (days <= 0) return;

    const maxPoints = 60;
    const step = Math.max(1, Math.ceil(days / maxPoints));
    const dayPoints = [];
    for (let d = 0; d <= days; d += step) {
      dayPoints.push(d);
    }
    if (dayPoints[dayPoints.length - 1] !== days) {
      dayPoints.push(days);
    }

    const labels = dayPoints.map(function (d) {
      return d + "天";
    });
    const currentVals = dayPoints.map(function (d) {
      return F.amountAtDay(state.principal, state.dailyRate, d, state.mode);
    });
    const otherMode = state.mode === "compound" ? "simple" : "compound";
    const compareVals = dayPoints.map(function (d) {
      return F.amountAtDay(state.principal, state.dailyRate, d, otherMode);
    });
    const principalVals = dayPoints.map(function () {
      return state.principal;
    });

    const cur = state.currency;
    const showFx = cur !== state.convertTo;
    const fxRate = KB.fx.getRate(cur, state.convertTo);

    KB.charts.renderLineChart("y_chart", {
      labels: labels,
      series: [
        {
          name: state.mode === "compound" ? "每日复利（当前）" : "简单收益（当前）",
          values: currentVals,
          color: "#2563eb",
          fillAlpha: 0.16,
          width: 2.8
        },
        {
          name: otherMode === "compound" ? "每日复利（对照）" : "简单收益（对照）",
          values: compareVals,
          color: "#f59e0b",
          dashed: true,
          width: 1.8
        },
        {
          name: "初始本金",
          values: principalVals,
          color: "#94a3b8",
          dashed: true,
          width: 1.4
        }
      ],
      formatY: function (v, span) {
        if (Math.abs(v) >= 10000 && (!span || span / Math.abs(v) >= 0.05)) {
          return U.formatCompactMoney(v, cur);
        }
        return U.formatMoney(v, cur, { decimals: span && span < 10 ? 2 : 0 });
      },
      formatTooltipTitle: function (idx, label) {
        return "第 " + label;
      },
      formatTooltipValue: function (val) {
        const base = U.formatMoney(val, cur);
        if (showFx) {
          return base + " (≈" + U.formatMoney(val * fxRate, state.convertTo) + ")";
        }
        return base;
      }
    });
  }

  function renderTable() {
    const tbody = el("y_detailTable");
    const days = Math.max(0, Math.round(state.days));
    const cur = state.currency;
    const view = resolveTableView();
    const showFx = cur !== state.convertTo;
    const fxRate = KB.fx.getRate(cur, state.convertTo);

    const periodStep = view === "day" ? 1 : view === "month" ? 30 : state.dayBasis;
    const maxRows = 120;
    const totalSteps = Math.max(1, Math.ceil(days / periodStep));
    const actualRows = Math.min(totalSteps, maxRows);

    const rows = [];
    let prevAmount = state.principal;
    for (let i = 1; i <= actualRows; i++) {
      const currentDay = Math.min(
        i === actualRows && totalSteps > maxRows ? days : i * periodStep,
        days
      );
      const amount = F.amountAtDay(
        state.principal,
        state.dailyRate,
        currentDay,
        state.mode
      );
      const periodProfit = amount - prevAmount;
      const cumulative = amount - state.principal;
      const unitLabel =
        view === "day"
          ? "第 " + currentDay + " 天"
          : view === "month"
          ? "第 " + i + " 月（" + currentDay + "天）"
          : "第 " + i + " 年（" + currentDay + "天）";

      rows.push({
        label: unitLabel,
        start: prevAmount,
        profit: periodProfit,
        cumulative: cumulative,
        end: amount,
        endFx: showFx ? amount * fxRate : null
      });
      prevAmount = amount;
      if (currentDay >= days) break;
    }

    state.lastRows = rows;

    const fxHead = el("y_thFx");
    if (fxHead) {
      fxHead.style.display = showFx ? "" : "none";
      fxHead.textContent = "折合 " + state.convertTo;
    }

    tbody.innerHTML = rows
      .map(function (row) {
        return (
          "<tr>" +
          "<td>" + U.escapeHtml(row.label) + "</td>" +
          "<td>" + U.escapeHtml(U.formatMoney(row.start, cur)) + "</td>" +
          '<td style="color:var(--success)">+' + U.escapeHtml(U.formatMoney(row.profit, cur)) + "</td>" +
          '<td style="color:var(--primary)">+' + U.escapeHtml(U.formatMoney(row.cumulative, cur)) + "</td>" +
          "<td><strong>" + U.escapeHtml(U.formatMoney(row.end, cur)) + "</strong></td>" +
          (showFx
            ? '<td style="color:var(--text-muted)">' +
              U.escapeHtml(U.formatMoney(row.endFx, state.convertTo)) +
              "</td>"
            : "") +
          "</tr>"
        );
      })
      .join("");

    const noteEl = el("y_tableNote");
    if (noteEl) {
      noteEl.textContent =
        totalSteps > maxRows
          ? "明细已精简展示前 " + maxRows + " 行（最后一行显示到期汇总），可导出 CSV 查看或切换按月/按年。"
          : "共 " + rows.length + " 条明细记录";
    }
  }

  function applyPreset(preset) {
    state.principal = preset.principal;
    state.days = preset.days;
    state.annualRate = preset.annualRate;
    state.mode = preset.mode;
    state.currency = preset.currency;
    state.dayBasis = preset.dayBasis || 365;
    state.tableView = "auto";

    el("y_principal").value = state.principal;
    el("y_days").value = state.days;
    el("y_annualRate").value = state.annualRate;
    el("y_currency").value = state.currency;
    syncDailyFromAnnual();
    render();
  }

  function renderPresets() {
    const wrap = el("y_presets");
    if (!wrap) return;
    const presets = (U.getConfig().yieldPresets || []);
    wrap.innerHTML = presets
      .map(function (p, i) {
        return (
          '<button type="button" class="preset-chip" data-idx="' +
          i +
          '">' +
          U.escapeHtml(p.label) +
          "</button>"
        );
      })
      .join("");
    wrap.querySelectorAll("button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const idx = Number(btn.getAttribute("data-idx"));
        if (presets[idx]) applyPreset(presets[idx]);
      });
    });
  }

  function exportShareParams() {
    return {
      currency: state.currency,
      to: state.convertTo,
      principal: state.principal,
      days: state.days,
      annual: U.formatRate(state.annualRate, 6),
      mode: state.mode,
      basis: state.dayBasis
    };
  }

  function init(queryParams) {
    const cfg = U.getConfig();
    const initVals = cfg.initialValues || {};

    state.principal = U.parseNum(queryParams.principal, initVals.principal ?? 10000);
    state.days = Math.max(1, Math.round(U.parseNum(queryParams.days, initVals.days ?? 7)));
    state.annualRate = U.parseNum(queryParams.annual, initVals.annualRate ?? 20);
    state.mode = (queryParams.mode || initVals.mode) === "compound" ? "compound" : "simple";
    state.dayBasis = Number(queryParams.basis || initVals.dayBasis) === 360 ? 360 : 365;
    state.currency = (queryParams.currency || initVals.currency || "HKD").toUpperCase();
    state.convertTo = (queryParams.to || initVals.convertTo || "CNY").toUpperCase();

    U.populateCurrencySelect(el("y_currency"), state.currency, true);
    U.populateCurrencySelect(el("y_convertTo"), state.convertTo, false);

    el("y_principal").value = state.principal;
    el("y_days").value = state.days;
    el("y_annualRate").value = state.annualRate;
    syncDailyFromAnnual();
    renderPresets();

    // 事件绑定
    el("y_principal").addEventListener("input", function (e) {
      state.principal = Math.max(0, U.parseNum(e.target.value, 0));
      render();
    });
    el("y_days").addEventListener("input", function (e) {
      state.days = Math.max(1, Math.min(36500, Math.round(U.parseNum(e.target.value, 1))));
      render();
    });
    el("y_annualRate").addEventListener("input", function (e) {
      state.annualRate = Math.max(0, U.parseNum(e.target.value, 0));
      if (!state.changingRate) syncDailyFromAnnual();
      render();
    });
    el("y_dailyRate").addEventListener("input", function (e) {
      state.dailyRate = Math.max(0, U.parseNum(e.target.value, 0));
      if (!state.changingRate) syncAnnualFromDaily();
      render();
    });
    el("y_currency").addEventListener("change", function (e) {
      state.currency = e.target.value;
      render();
    });
    el("y_convertTo").addEventListener("change", function (e) {
      state.convertTo = e.target.value;
      render();
    });

    el("y_simpleBtn").addEventListener("click", function () {
      state.mode = "simple";
      syncDailyFromAnnual();
      render();
    });
    el("y_compoundBtn").addEventListener("click", function () {
      state.mode = "compound";
      syncDailyFromAnnual();
      render();
    });
    el("y_basis365Btn").addEventListener("click", function () {
      state.dayBasis = 365;
      syncDailyFromAnnual();
      render();
    });
    el("y_basis360Btn").addEventListener("click", function () {
      state.dayBasis = 360;
      syncDailyFromAnnual();
      render();
    });

    // 快捷本金与天数
    document.querySelectorAll("[data-y-principal]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.principal = Number(btn.getAttribute("data-y-principal"));
        el("y_principal").value = state.principal;
        render();
      });
    });
    document.querySelectorAll("[data-y-days]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.days = Number(btn.getAttribute("data-y-days"));
        el("y_days").value = state.days;
        state.tableView = "auto";
        render();
      });
    });

    // 明细视图切换 & 导出
    el("y_tblDay").addEventListener("click", function () {
      state.tableView = "day";
      renderTable();
      syncTableToggleButtons();
    });
    el("y_tblMonth").addEventListener("click", function () {
      state.tableView = "month";
      renderTable();
      syncTableToggleButtons();
    });
    el("y_tblYear").addEventListener("click", function () {
      state.tableView = "year";
      renderTable();
      syncTableToggleButtons();
    });
    el("y_exportCsv").addEventListener("click", function () {
      const headers = ["时间", "期初本金(" + state.currency + ")", "本期收益", "累计收益", "本息合计"];
      const showFx = state.currency !== state.convertTo;
      if (showFx) headers.push("折合(" + state.convertTo + ")");
      const rows = state.lastRows.map(function (r) {
        const base = [r.label, r.start.toFixed(2), r.profit.toFixed(2), r.cumulative.toFixed(2), r.end.toFixed(2)];
        if (showFx) base.push((r.endFx || 0).toFixed(2));
        return base;
      });
      U.exportCsv("本金收益明细_" + state.currency + "_" + state.days + "天.csv", headers, rows);
    });

    // 复制结果摘要
    el("y_copySummary").addEventListener("click", function () {
      const r = F.calcYield({
        principal: state.principal,
        days: state.days,
        dailyRate: state.dailyRate,
        mode: state.mode,
        dayBasis: state.dayBasis
      });
      const fxNote =
        state.currency !== state.convertTo
          ? "（折合 " + U.formatMoney(r.totalProfit * KB.fx.getRate(state.currency, state.convertTo), state.convertTo) + "）"
          : "";
      const text =
        "【本金收益测算】" +
        U.formatMoney(state.principal, state.currency) +
        "，持有 " + state.days + " 天，年化 " + U.formatRate(state.annualRate, 4) + "%（" +
        (state.mode === "compound" ? "每日复利" : "简单收益") + "/" + state.dayBasis + "天基准）\n" +
        "预计收益：" + U.formatMoney(r.totalProfit, state.currency, { signed: true }) + fxNote + "\n" +
        "最终本息：" + U.formatMoney(r.finalAmount, state.currency) + "\n" +
        "测算工具：KirinBonus 投资工具箱";
      U.copyText(text, "已复制收益测算摘要");
    });

    KB.fx.subscribe(render);
    render();
  }

  KB.tools = KB.tools || {};
  KB.tools.yield = {
    init: init,
    render: render,
    getShareParams: exportShareParams
  };
})(window);
