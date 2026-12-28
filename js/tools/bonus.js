/**
 * 工具 3：加息券与迎新综合年化计算器（KirinBonus 特色工具）
 * 专门用于评估银行/券商“限额、限时加息券 + 现金返现奖励 - 电汇手续费”的真实年化回报
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});
  const U = KB.utils;
  const F = KB.finance;

  const state = {
    currency: "HKD",
    convertTo: "CNY",
    principal: 50000,
    holdDays: 30,
    baseRate: 2.5,
    boostRate: 17.5,
    boostCap: 10000,
    boostDays: 7,
    cashBonus: 0,
    fee: 0,
    dayBasis: 365
  };

  function el(id) {
    return document.getElementById(id);
  }

  function render() {
    const sym = U.getCurrencyMeta(state.currency).symbol;
    document.querySelectorAll(".b-cur-sym").forEach(function (node) {
      node.textContent = sym;
    });

    el("b_basis365").classList.toggle("active", state.dayBasis === 365);
    el("b_basis360").classList.toggle("active", state.dayBasis === 360);

    const r = F.calcBonus(state);
    const cur = state.currency;
    const showFx = cur !== state.convertTo;
    const fxRate = KB.fx.getRate(cur, state.convertTo);

    el("b_effectiveApr").textContent = U.formatPct(r.effectiveAnnualApr, 2);
    el("b_effectiveApySub").textContent =
      "复利折算 APY " + U.formatPct(r.effectiveAnnualApy, 2) +
      " · 较基础利率 +" + U.formatPct(r.extraApr, 2);

    el("b_netProfit").textContent = U.formatMoney(r.netProfit, cur, { signed: true });
    el("b_netProfitSub").textContent = showFx
      ? "≈ " + U.formatMoney(r.netProfit * fxRate, state.convertTo, { signed: true }) + " " + state.convertTo
      : "区间收益率 " + U.formatPct(r.periodReturnPct, 3);

    el("b_baseInterest").textContent = U.formatMoney(r.baseInterest, cur);
    el("b_baseInterestSub").textContent = state.holdDays + " 天 · 年化 " + U.formatRate(state.baseRate, 4) + "%";

    el("b_boostInterest").textContent = U.formatMoney(r.boostInterest, cur);
    el("b_boostInterestSub").textContent =
      "生效 " + U.formatCompactMoney(r.effectiveBoostPrincipal, cur) + " × " + r.effectiveBoostDays + "天";

    el("b_cashBonusVal").textContent = U.formatMoney(r.cashBonus, cur);
    el("b_cashBonusSub").textContent = r.fee > 0 ? "扣除费用 " + U.formatMoney(r.fee, cur) : "无额外扣费";

    el("b_finalAmount").textContent = U.formatMoney(r.finalAmount, cur);
    el("b_finalAmountSub").textContent = showFx
      ? "≈ " + U.formatMoney(r.finalAmount * fxRate, state.convertTo) + " " + state.convertTo
      : "实际总到账";

    // 收益构成堆叠条
    const totalPos = Math.max(0.0001, r.baseInterest + r.boostInterest + r.cashBonus);
    el("b_segBase").style.width = ((r.baseInterest / totalPos) * 100).toFixed(2) + "%";
    el("b_segBoost").style.width = ((r.boostInterest / totalPos) * 100).toFixed(2) + "%";
    el("b_segCash").style.width = ((r.cashBonus / totalPos) * 100).toFixed(2) + "%";

    el("b_legBase").textContent =
      "基础利息 " + U.formatMoney(r.baseInterest, cur) + " (" + ((r.baseInterest / totalPos) * 100).toFixed(1) + "%)";
    el("b_legBoost").textContent =
      "加息券收益 " + U.formatMoney(r.boostInterest, cur) + " (" + ((r.boostInterest / totalPos) * 100).toFixed(1) + "%)";
    el("b_legCash").textContent =
      "现金返现 " + U.formatMoney(r.cashBonus, cur) + " (" + ((r.cashBonus / totalPos) * 100).toFixed(1) + "%)";

    // 智能评价提示
    const callout = el("b_insightCallout");
    if (state.boostCap > 0 && state.principal > state.boostCap) {
      const overflow = state.principal - state.boostCap;
      callout.className = "callout callout-amber";
      callout.innerHTML =
        "<strong>资金利用率提示：</strong>本金超出加息上限 <strong>" +
        U.escapeHtml(U.formatMoney(overflow, cur)) +
        "</strong>，超出部分仅享受基础年化 " + U.formatRate(state.baseRate, 4) +
        "%。若仅存入上限金额 " + U.escapeHtml(U.formatMoney(state.boostCap, cur)) +
        "，综合年化可达 <strong>" +
        U.formatPct(
          F.calcBonus(Object.assign({}, state, { principal: state.boostCap })).effectiveAnnualApr,
          2
        ) +
        "</strong>。";
    } else if (r.extraProfit > 0) {
      callout.className = "callout callout-success";
      callout.innerHTML =
        "<strong>加息/迎新测算结论：</strong>相比纯基础利率，本方案额外净赚 <strong>" +
        U.escapeHtml(U.formatMoney(r.extraProfit, cur)) +
        "</strong>" +
        (showFx
          ? "（≈ " + U.escapeHtml(U.formatMoney(r.extraProfit * fxRate, state.convertTo)) + "）"
          : "") +
        "，实际综合年化提升至 <strong>" + U.formatPct(r.effectiveAnnualApr, 2) + "</strong>。";
    } else {
      callout.className = "callout";
      callout.textContent = "输入加息券幅度、上限金额、有效天数或迎新返现，即可立即查看稀释后的真实年化收益率。";
    }

    // 不同本金档位对比柱状图（帮助判断“存多少最划算”）
    const testAmounts = state.boostCap > 0
      ? [
          state.boostCap,
          Math.max(state.principal, state.boostCap * 2),
          state.boostCap * 5
        ]
      : [
          state.principal * 0.5,
          state.principal,
          state.principal * 2
        ];
    const uniqueAmounts = Array.from(
      new Set(
        testAmounts
          .map(function (n) { return Math.max(100, Math.round(n)); })
          .sort(function (a, b) { return a - b; })
      )
    );
    const maxApr = Math.max.apply(
      null,
      uniqueAmounts.map(function (amt) {
        return Math.max(0, F.calcBonus(Object.assign({}, state, { principal: amt })).effectiveAnnualApr);
      }).concat([1])
    );

    KB.charts.renderBarChart("b_chart", {
      maxVal: maxApr * 1.05,
      items: uniqueAmounts.map(function (amt, i) {
        const res = F.calcBonus(Object.assign({}, state, { principal: amt }));
        const isCurrent = Math.abs(amt - state.principal) < 1;
        return {
          label: "存入 " + U.formatCompactMoney(amt, cur) + (isCurrent ? "（当前）" : ""),
          value: Math.max(0, res.effectiveAnnualApr),
          valueText: "综合年化 " + U.formatPct(res.effectiveAnnualApr, 2),
          subText: "净收益 " + U.formatMoney(res.netProfit, cur) + (showFx ? " ≈ " + U.formatMoney(res.netProfit * fxRate, state.convertTo) : ""),
          color: isCurrent ? "#f59e0b" : i === 0 ? "#10b981" : "#2563eb"
        };
      })
    });
  }

  function renderPresets() {
    const wrap = el("b_presets");
    if (!wrap) return;
    const presets = U.getConfig().bonusPresets || [];
    wrap.innerHTML = presets
      .map(function (p, i) {
        return '<button type="button" class="preset-chip" data-b-preset="' + i + '">' + U.escapeHtml(p.label) + "</button>";
      })
      .join("");
    wrap.querySelectorAll("button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const p = presets[Number(btn.getAttribute("data-b-preset"))];
        if (!p) return;
        Object.assign(state, p);
        syncInputs();
        render();
      });
    });
  }

  function syncInputs() {
    el("b_currency").value = state.currency;
    el("b_convertTo").value = state.convertTo;
    el("b_principal").value = state.principal;
    el("b_holdDays").value = state.holdDays;
    el("b_baseRate").value = state.baseRate;
    el("b_boostRate").value = state.boostRate;
    el("b_boostCap").value = state.boostCap;
    el("b_boostDays").value = state.boostDays;
    el("b_cashBonus").value = state.cashBonus;
    el("b_fee").value = state.fee;
  }

  function init() {
    U.populateCurrencySelect(el("b_currency"), state.currency, true);
    U.populateCurrencySelect(el("b_convertTo"), state.convertTo, false);
    syncInputs();
    renderPresets();

    const bindNum = function (id, key, minVal) {
      el(id).addEventListener("input", function (e) {
        state[key] = Math.max(minVal, U.parseNum(e.target.value, 0));
        render();
      });
    };

    el("b_currency").addEventListener("change", function (e) { state.currency = e.target.value; render(); });
    el("b_convertTo").addEventListener("change", function (e) { state.convertTo = e.target.value; render(); });
    bindNum("b_principal", "principal", 0);
    bindNum("b_holdDays", "holdDays", 1);
    bindNum("b_baseRate", "baseRate", 0);
    bindNum("b_boostRate", "boostRate", 0);
    bindNum("b_boostCap", "boostCap", 0);
    bindNum("b_boostDays", "boostDays", 0);
    bindNum("b_cashBonus", "cashBonus", 0);
    bindNum("b_fee", "fee", 0);

    el("b_basis365").addEventListener("click", function () { state.dayBasis = 365; render(); });
    el("b_basis360").addEventListener("click", function () { state.dayBasis = 360; render(); });

    KB.fx.subscribe(render);
    render();
  }

  KB.tools = KB.tools || {};
  KB.tools.bonus = {
    init: init,
    render: render
  };
})(window);
