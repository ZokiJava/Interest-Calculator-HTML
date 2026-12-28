/**
 * 工具 6：跨币种投资方案对比
 * 最多同时对比 3 个不同币种/期限/年化/返现/手续费的存款或理财方案，
 * 自动按实时参考汇率统一折算至目标币种，直观选出真正最划算的方案！
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});
  const U = KB.utils;
  const F = KB.finance;

  const state = {
    baseCurrency: "CNY",
    plans: [
      {
        name: "港币 3个月定存 + 返现",
        currency: "HKD",
        principal: 100000,
        annualRate: 3.8,
        days: 90,
        mode: "simple",
        bonus: 200,
        fee: 0
      },
      {
        name: "美元 3个月定存（含电汇费）",
        currency: "USD",
        principal: 13000,
        annualRate: 4.6,
        days: 90,
        mode: "simple",
        bonus: 0,
        fee: 20
      },
      {
        name: "人民币 90天理财（复利）",
        currency: "CNY",
        principal: 90000,
        annualRate: 2.3,
        days: 90,
        mode: "compound",
        bonus: 0,
        fee: 0
      }
    ]
  };

  function el(id) {
    return document.getElementById(id);
  }

  function evaluatePlan(plan) {
    const daily = F.annualToDaily(plan.annualRate, plan.mode, 365);
    const yieldRes = F.calcYield({
      principal: plan.principal,
      days: plan.days,
      dailyRate: daily,
      mode: plan.mode,
      dayBasis: 365
    });
    const netProfitNative = yieldRes.totalProfit + plan.bonus - plan.fee;
    const fxRate = KB.fx.getRate(plan.currency, state.baseCurrency);
    const principalBase = plan.principal * fxRate;
    const netProfitBase = netProfitNative * fxRate;
    const finalBase = principalBase + netProfitBase;
    const effApr =
      plan.principal > 0 && plan.days > 0
        ? (netProfitNative / plan.principal) * (365 / plan.days) * 100
        : 0;

    return {
      fxRate: fxRate,
      netProfitNative: netProfitNative,
      principalBase: principalBase,
      netProfitBase: netProfitBase,
      finalBase: finalBase,
      effApr: effApr
    };
  }

  function buildCards() {
    const wrap = el("c_plansGrid");
    const currencies = U.getConfig().currencies || [];
    wrap.innerHTML = state.plans
      .map(function (p, i) {
        const curOpts = currencies
          .map(function (c) {
            return (
              '<option value="' + c.code + '"' + (c.code === p.currency ? " selected" : "") + ">" +
              c.flag + " " + c.code + "</option>"
            );
          })
          .join("");
        return (
          '<div class="plan-card" id="c_planCard_' + i + '">' +
          '<div class="plan-card-head">' +
          '<input type="text" class="plan-name-input" data-p-idx="' + i + '" data-p-key="name" value="' + U.escapeHtml(p.name) + '" aria-label="方案名称">' +
          '<span class="badge badge-muted" id="c_planBadge_' + i + '">方案 ' + (i + 1) + "</span>" +
          "</div>" +
          '<div class="form-row-2">' +
          '<div class="field"><span class="field-label">币种</span><select class="select-control" data-p-idx="' + i + '" data-p-key="currency">' + curOpts + "</select></div>" +
          '<div class="field"><span class="field-label">计息方式</span><select class="select-control" data-p-idx="' + i + '" data-p-key="mode"><option value="simple"' + (p.mode === "simple" ? " selected" : "") + '>简单收益</option><option value="compound"' + (p.mode === "compound" ? " selected" : "") + ">每日复利</option></select></div>" +
          "</div>" +
          '<div class="form-row-2">' +
          '<div class="field"><span class="field-label">投入本金</span><input type="number" class="input-control" min="0" step="100" data-p-idx="' + i + '" data-p-key="principal" value="' + p.principal + '"></div>' +
          '<div class="field"><span class="field-label">持有天数</span><input type="number" class="input-control" min="1" step="1" data-p-idx="' + i + '" data-p-key="days" value="' + p.days + '"></div>' +
          "</div>" +
          '<div class="form-row-3">' +
          '<div class="field"><span class="field-label">年化 %</span><input type="number" class="input-control" min="0" step="0.01" data-p-idx="' + i + '" data-p-key="annualRate" value="' + p.annualRate + '"></div>' +
          '<div class="field"><span class="field-label">返现奖励</span><input type="number" class="input-control" min="0" step="10" data-p-idx="' + i + '" data-p-key="bonus" value="' + p.bonus + '"></div>' +
          '<div class="field"><span class="field-label">费用损耗</span><input type="number" class="input-control" min="0" step="5" data-p-idx="' + i + '" data-p-key="fee" value="' + p.fee + '"></div>' +
          "</div>" +
          '<div class="plan-result-strip" id="c_planResult_' + i + '"></div>' +
          "</div>"
        );
      })
      .join("");

    wrap.querySelectorAll("input, select").forEach(function (input) {
      const eventName = input.tagName === "SELECT" ? "change" : "input";
      input.addEventListener(eventName, function () {
        const idx = Number(input.getAttribute("data-p-idx"));
        const key = input.getAttribute("data-p-key");
        if (key === "name" || key === "currency" || key === "mode") {
          state.plans[idx][key] = input.value;
        } else {
          state.plans[idx][key] = Math.max(key === "days" ? 1 : 0, U.parseNum(input.value, 0));
        }
        renderResults();
      });
    });
  }

  function renderResults() {
    const evals = state.plans.map(evaluatePlan);
    let winnerProfitIdx = 0;
    let winnerAprIdx = 0;
    evals.forEach(function (ev, i) {
      if (ev.netProfitBase > evals[winnerProfitIdx].netProfitBase) winnerProfitIdx = i;
      if (ev.effApr > evals[winnerAprIdx].effApr) winnerAprIdx = i;
    });

    const base = state.baseCurrency;
    const colors = ["#2563eb", "#10b981", "#7c3aed"];

    state.plans.forEach(function (p, i) {
      const ev = evals[i];
      const card = el("c_planCard_" + i);
      const badge = el("c_planBadge_" + i);
      const resBox = el("c_planResult_" + i);
      const isWinner = i === winnerProfitIdx;

      card.classList.toggle("is-winner", isWinner);
      if (isWinner) {
        badge.className = "badge badge-amber";
        badge.textContent = "净收益最高";
      } else if (i === winnerAprIdx) {
        badge.className = "badge badge-success";
        badge.textContent = "年化最高";
      } else {
        badge.className = "badge badge-muted";
        badge.textContent = "方案 " + (i + 1);
      }

      const fxHint =
        p.currency !== base
          ? "1 " + p.currency + " = " + U.formatFxRate(ev.fxRate) + " " + base
          : "同对比币种";

      resBox.innerHTML =
        '<div class="plan-result-row"><span>原币净收益</span><strong>' +
        U.escapeHtml(U.formatMoney(ev.netProfitNative, p.currency, { signed: true })) +
        "</strong></div>" +
        '<div class="plan-result-row"><span>折合 ' + base + ' 净收益</span><strong style="color:var(--primary)">' +
        U.escapeHtml(U.formatMoney(ev.netProfitBase, base, { signed: true })) +
        "</strong></div>" +
        '<div class="plan-result-row"><span>含奖扣费综合年化</span><strong style="color:var(--success)">' +
        U.formatPct(ev.effApr, 2) +
        "</strong></div>" +
        '<div class="plan-result-row" style="color:var(--text-faint);font-size:11.5px"><span>换算汇率</span><span>' +
        U.escapeHtml(fxHint) +
        "</span></div>";
    });

    // 总结横幅
    const winPlan = state.plans[winnerProfitIdx];
    const winEv = evals[winnerProfitIdx];
    const minProfit = Math.min.apply(null, evals.map(function (e) { return e.netProfitBase; }));
    const spread = winEv.netProfitBase - minProfit;

    el("c_summaryBanner").innerHTML =
      "<strong>最优净收益方案：</strong>" +
      U.escapeHtml(winPlan.name) +
      "，统一折算为 <strong>" + U.escapeHtml(base) + "</strong> 后净赚 <strong>" +
      U.escapeHtml(U.formatMoney(winEv.netProfitBase, base, { signed: true })) +
      "</strong>（综合年化 <strong>" + U.formatPct(winEv.effApr, 2) + "</strong>），比最低方案多赚 <strong>" +
      U.escapeHtml(U.formatMoney(spread, base)) + "</strong>。";

    // 柱状图对比
    KB.charts.renderBarChart("c_chartProfit", {
      items: state.plans.map(function (p, i) {
        const ev = evals[i];
        return {
          label: p.name + "（" + p.currency + "）",
          value: Math.max(0, ev.netProfitBase),
          valueText: "折合 " + U.formatMoney(ev.netProfitBase, base, { signed: true }),
          subText: "本金折合 " + U.formatMoney(ev.principalBase, base) + " · 综合年化 " + U.formatPct(ev.effApr, 2),
          color: i === winnerProfitIdx ? "#f59e0b" : colors[i]
        };
      })
    });

    KB.charts.renderBarChart("c_chartApr", {
      items: state.plans.map(function (p, i) {
        const ev = evals[i];
        return {
          label: p.name,
          value: Math.max(0, ev.effApr),
          valueText: U.formatPct(ev.effApr, 2),
          subText: "原始年化 " + U.formatPct(p.annualRate, 2) + " · 持有 " + p.days + " 天",
          color: i === winnerAprIdx ? "#10b981" : colors[i]
        };
      })
    });
  }

  function init() {
    U.populateCurrencySelect(el("c_baseCurrency"), state.baseCurrency, true);
    el("c_baseCurrency").addEventListener("change", function (e) {
      state.baseCurrency = e.target.value;
      renderResults();
    });
    buildCards();
    renderResults();
    KB.fx.subscribe(renderResults);
  }

  KB.tools = KB.tools || {};
  KB.tools.compare = {
    init: init,
    render: renderResults
  };
})(window);
