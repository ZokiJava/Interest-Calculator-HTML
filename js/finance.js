/**
 * 纯金融计算引擎（无 DOM 依赖，便于测试与多工具复用）
 */
(function (root) {
  const KB = (root.KBTools = root.KBTools || {});

  /* ========================================================================
     1. 本金收益 / 年化与日收益率双向换算
     ======================================================================== */
  function annualToDaily(annualPct, mode, dayBasis) {
    dayBasis = dayBasis === 360 ? 360 : 365;
    if (!Number.isFinite(annualPct)) return 0;
    if (mode === "compound") {
      if (1 + annualPct / 100 <= 0) return -100;
      return (Math.pow(1 + annualPct / 100, 1 / dayBasis) - 1) * 100;
    }
    return annualPct / dayBasis;
  }

  function dailyToAnnual(dailyPct, mode, dayBasis) {
    dayBasis = dayBasis === 360 ? 360 : 365;
    if (!Number.isFinite(dailyPct)) return 0;
    if (mode === "compound") {
      if (1 + dailyPct / 100 <= 0) return -100;
      return (Math.pow(1 + dailyPct / 100, dayBasis) - 1) * 100;
    }
    return dailyPct * dayBasis;
  }

  function amountAtDay(principal, dailyPct, day, mode) {
    if (mode === "compound") {
      return principal * Math.pow(1 + dailyPct / 100, day);
    }
    return principal * (1 + (dailyPct / 100) * day);
  }

  function calcYield(params) {
    const principal = Math.max(0, Number(params.principal) || 0);
    const days = Math.max(0, Math.round(Number(params.days) || 0));
    const dailyRate = Math.max(0, Number(params.dailyRate) || 0);
    const mode = params.mode === "compound" ? "compound" : "simple";
    const dayBasis = params.dayBasis === 360 ? 360 : 365;

    const finalAmount = amountAtDay(principal, dailyRate, days, mode);
    const totalProfit = finalAmount - principal;

    // 对照模式（同日利率，用于图表对比单利与复利差额）
    const otherMode = mode === "compound" ? "simple" : "compound";
    const compareFinalAmount = amountAtDay(principal, dailyRate, days, otherMode);
    const compareTotalProfit = compareFinalAmount - principal;

    // 首日收益、日均收益、每万元日收益（万份收益）
    const firstDayProfit = principal * (dailyRate / 100);
    const avgDailyProfit = days > 0 ? totalProfit / days : 0;
    const per10kDaily = 10000 * (dailyRate / 100);

    // 30天与1基准年预期收益
    const monthlyProfit = amountAtDay(principal, dailyRate, 30, mode) - principal;
    const yearProfit = amountAtDay(principal, dailyRate, dayBasis, mode) - principal;

    // 有效年化 APY（按复利折算）及简单年化 APR
    const effectiveApy = (Math.pow(1 + dailyRate / 100, dayBasis) - 1) * 100;
    const simpleApr = dailyRate * dayBasis;

    return {
      principal: principal,
      days: days,
      dailyRate: dailyRate,
      mode: mode,
      dayBasis: dayBasis,
      finalAmount: finalAmount,
      totalProfit: totalProfit,
      compareMode: otherMode,
      compareFinalAmount: compareFinalAmount,
      compareTotalProfit: compareTotalProfit,
      compoundBonus: Math.abs(finalAmount - compareFinalAmount),
      firstDayProfit: firstDayProfit,
      avgDailyProfit: avgDailyProfit,
      per10kDaily: per10kDaily,
      monthlyProfit: monthlyProfit,
      yearProfit: yearProfit,
      effectiveApy: effectiveApy,
      simpleApr: simpleApr,
      returnPct: principal > 0 ? (totalProfit / principal) * 100 : 0
    };
  }

  /* ========================================================================
     2. 加息券与迎新综合年化
     ======================================================================== */
  function calcBonus(params) {
    const principal = Math.max(0, Number(params.principal) || 0);
    const holdDays = Math.max(1, Math.round(Number(params.holdDays) || 1));
    const baseRate = Number(params.baseRate) || 0;
    const boostRate = Math.max(0, Number(params.boostRate) || 0);
    const boostCapRaw = Number(params.boostCap) || 0;
    const boostDaysRaw = Math.round(Number(params.boostDays) || 0);
    const cashBonus = Math.max(0, Number(params.cashBonus) || 0);
    const fee = Math.max(0, Number(params.fee) || 0);
    const dayBasis = params.dayBasis === 360 ? 360 : 365;

    const effectiveBoostPrincipal =
      boostCapRaw > 0 ? Math.min(principal, boostCapRaw) : principal;
    const effectiveBoostDays =
      boostDaysRaw > 0 ? Math.min(holdDays, boostDaysRaw) : holdDays;

    const baseInterest = principal * (baseRate / 100) * (holdDays / dayBasis);
    const boostInterest =
      effectiveBoostPrincipal *
      (boostRate / 100) *
      (effectiveBoostDays / dayBasis);
    const grossProfit = baseInterest + boostInterest + cashBonus;
    const netProfit = grossProfit - fee;
    const finalAmount = principal + netProfit;

    const periodReturnPct = principal > 0 ? (netProfit / principal) * 100 : 0;
    const effectiveAnnualApr =
      principal > 0 ? (netProfit / principal) * (dayBasis / holdDays) * 100 : 0;
    const effectiveAnnualApy =
      principal > 0 && 1 + netProfit / principal > 0
        ? (Math.pow(1 + netProfit / principal, dayBasis / holdDays) - 1) * 100
        : 0;
    const extraProfit = netProfit - baseInterest;
    const extraApr = effectiveAnnualApr - baseRate;

    return {
      principal: principal,
      holdDays: holdDays,
      dayBasis: dayBasis,
      effectiveBoostPrincipal: effectiveBoostPrincipal,
      effectiveBoostDays: effectiveBoostDays,
      baseInterest: baseInterest,
      boostInterest: boostInterest,
      cashBonus: cashBonus,
      fee: fee,
      grossProfit: grossProfit,
      netProfit: netProfit,
      finalAmount: finalAmount,
      periodReturnPct: periodReturnPct,
      effectiveAnnualApr: effectiveAnnualApr,
      effectiveAnnualApy: effectiveAnnualApy,
      extraProfit: extraProfit,
      extraApr: extraApr
    };
  }

  /* ========================================================================
     3. 定投复利计算器 (DCA)
     ======================================================================== */
  function calcDca(params) {
    const initial = Math.max(0, Number(params.initial) || 0);
    const contribution = Math.max(0, Number(params.contribution) || 0);
    const freq = Math.max(1, Math.round(Number(params.periodsPerYear) || 12));
    const years = Math.max(1, Math.min(80, Math.round(Number(params.years) || 1)));
    const annualRate = Number(params.annualRate) || 0;
    const feeRate = Math.max(0, Number(params.feeRate) || 0);
    const inflationRate = Math.max(0, Number(params.inflationRate) || 0);
    const timing = params.timing === "start" ? "start" : "end";

    const netAnnualRate = annualRate - feeRate;
    const periodRate = Math.pow(1 + netAnnualRate / 100, 1 / freq) - 1;
    const totalPeriods = years * freq;

    let balance = initial;
    let totalInvested = initial;
    const yearly = [];

    for (let y = 1; y <= years; y++) {
      let yearStartBalance = balance;
      let yearContrib = 0;
      for (let p = 0; p < freq; p++) {
        if (timing === "start") {
          balance += contribution;
          totalInvested += contribution;
          yearContrib += contribution;
          balance *= 1 + periodRate;
        } else {
          balance *= 1 + periodRate;
          balance += contribution;
          totalInvested += contribution;
          yearContrib += contribution;
        }
      }
      const realValue = balance / Math.pow(1 + inflationRate / 100, y);
      yearly.push({
        year: y,
        startBalance: yearStartBalance,
        yearContrib: yearContrib,
        yearProfit: balance - yearStartBalance - yearContrib,
        totalInvested: totalInvested,
        balance: balance,
        totalProfit: balance - totalInvested,
        realValue: realValue
      });
    }

    const totalProfit = balance - totalInvested;
    const totalReturnPct = totalInvested > 0 ? (totalProfit / totalInvested) * 100 : 0;
    const realBalance = balance / Math.pow(1 + inflationRate / 100, years);
    const profitSharePct = balance > 0 ? (Math.max(0, totalProfit) / balance) * 100 : 0;

    return {
      initial: initial,
      contribution: contribution,
      periodsPerYear: freq,
      totalPeriods: totalPeriods,
      years: years,
      netAnnualRate: netAnnualRate,
      totalInvested: totalInvested,
      balance: balance,
      totalProfit: totalProfit,
      totalReturnPct: totalReturnPct,
      realBalance: realBalance,
      profitSharePct: profitSharePct,
      yearly: yearly
    };
  }

  /* ========================================================================
     4. 目标反推计算器 (Goal Solver)
     ======================================================================== */
  function fvWithMonthly(initial, monthly, years, annualPct) {
    const months = Math.max(1, Math.round(years * 12));
    const r = Math.pow(1 + annualPct / 100, 1 / 12) - 1;
    let bal = initial;
    for (let m = 0; m < months; m++) {
      bal = bal * (1 + r) + monthly;
    }
    return bal;
  }

  function solveGoal(params) {
    const subMode = params.subMode || "monthly"; // monthly | years | rate
    const target = Math.max(1, Number(params.target) || 1000000);
    const initial = Math.max(0, Number(params.initial) || 0);
    const monthly = Math.max(0, Number(params.monthly) || 0);
    const years = Math.max(0.5, Math.min(80, Number(params.years) || 10));
    const annualRate = Number(params.annualRate) || 0;

    if (subMode === "monthly") {
      const months = Math.max(1, Math.round(years * 12));
      const r = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
      const fvInitial = initial * Math.pow(1 + r, months);
      const remaining = target - fvInitial;
      let requiredMonthly = 0;
      if (remaining > 0) {
        if (Math.abs(r) < 1e-10) {
          requiredMonthly = remaining / months;
        } else {
          requiredMonthly = (remaining * r) / (Math.pow(1 + r, months) - 1);
        }
      }
      const sim = calcDca({
        initial: initial,
        contribution: Math.max(0, requiredMonthly),
        periodsPerYear: 12,
        years: Math.max(1, Math.round(years)),
        annualRate: annualRate
      });
      return {
        subMode: "monthly",
        target: target,
        initial: initial,
        years: years,
        annualRate: annualRate,
        requiredMonthly: Math.max(0, requiredMonthly),
        alreadyReached: remaining <= 0,
        projectedFinal: fvInitial + Math.max(0, remaining),
        totalInvested: initial + Math.max(0, requiredMonthly) * months,
        totalProfit:
          fvInitial +
          Math.max(0, remaining) -
          (initial + Math.max(0, requiredMonthly) * months),
        yearly: sim.yearly
      };
    }

    if (subMode === "years") {
      const r = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
      const maxMonths = 12 * 100;
      let bal = initial;
      let month = 0;
      const yearly = [];
      if (bal < target) {
        for (month = 1; month <= maxMonths; month++) {
          bal = bal * (1 + r) + monthly;
          if (month % 12 === 0 || bal >= target) {
            const totalInv = initial + monthly * month;
            yearly.push({
              year: Number((month / 12).toFixed(1)),
              totalInvested: totalInv,
              balance: bal,
              totalProfit: bal - totalInv
            });
          }
          if (bal >= target) break;
        }
      }
      const reached = bal >= target;
      const neededMonths = bal >= target && initial >= target ? 0 : month;
      const totalInvested = initial + monthly * neededMonths;
      return {
        subMode: "years",
        target: target,
        initial: initial,
        monthly: monthly,
        annualRate: annualRate,
        reached: reached,
        neededMonths: neededMonths,
        neededYears: neededMonths / 12,
        projectedFinal: bal,
        totalInvested: totalInvested,
        totalProfit: bal - totalInvested,
        rule72: annualRate > 0 ? 72 / annualRate : null,
        yearly: yearly
      };
    }

    // subMode === "rate" (二分法反推所需年化)
    const totalInvested = initial + monthly * Math.round(years * 12);
    let lo = -50;
    let hi = 200;
    let requiredRate = 0;
    let solvable = true;

    if (totalInvested >= target) {
      requiredRate = 0;
    } else if (fvWithMonthly(initial, monthly, years, hi) < target) {
      requiredRate = hi;
      solvable = false;
    } else {
      for (let iter = 0; iter < 80; iter++) {
        const mid = (lo + hi) / 2;
        if (fvWithMonthly(initial, monthly, years, mid) >= target) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      requiredRate = (lo + hi) / 2;
    }

    const sim = calcDca({
      initial: initial,
      contribution: monthly,
      periodsPerYear: 12,
      years: Math.max(1, Math.round(years)),
      annualRate: Math.max(-49, requiredRate)
    });

    return {
      subMode: "rate",
      target: target,
      initial: initial,
      monthly: monthly,
      years: years,
      requiredRate: requiredRate,
      solvable: solvable,
      totalInvested: totalInvested,
      totalProfit: target - totalInvested,
      rule72: requiredRate > 0 ? 72 / requiredRate : null,
      yearly: sim.yearly
    };
  }

  /* ========================================================================
     5. 真实收益率 / CAGR / 盈亏平衡点
     ======================================================================== */
  function calcRoi(params) {
    const cost = Math.max(0.01, Number(params.cost) || 0);
    const value = Math.max(0, Number(params.value) || 0);
    const extraIncome = Number(params.extraIncome) || 0; // 分红/返现
    const fees = Math.max(0, Number(params.fees) || 0);
    const days = Math.max(1, Math.round(Number(params.days) || 1));

    const netEnd = value + extraIncome - fees;
    const profit = netEnd - cost;
    const totalReturnPct = (profit / cost) * 100;
    const simpleAnnualPct = totalReturnPct * (365 / days);
    const cagrPct =
      netEnd > 0 ? (Math.pow(netEnd / cost, 365 / days) - 1) * 100 : -100;

    // 回本所需涨幅（亏损时）
    const recoverGainPct =
      profit < 0 && netEnd > 0 ? ((cost - netEnd) / netEnd) * 100 : 0;
    // 当前盈利承受的最大跌幅不亏本
    const maxDrawdownToEvenPct =
      profit > 0 && netEnd > 0 ? ((netEnd - cost) / netEnd) * 100 : 0;

    return {
      cost: cost,
      value: value,
      extraIncome: extraIncome,
      fees: fees,
      days: days,
      netEnd: netEnd,
      profit: profit,
      totalReturnPct: totalReturnPct,
      simpleAnnualPct: simpleAnnualPct,
      cagrPct: cagrPct,
      recoverGainPct: recoverGainPct,
      maxDrawdownToEvenPct: maxDrawdownToEvenPct,
      rule72Years: cagrPct > 0 ? 72 / cagrPct : null
    };
  }

  /* ========================================================================
     6. 股息税后测算
     ======================================================================== */
  function calcDividend(params) {
    const holdingValue = Math.max(0, Number(params.holdingValue) || 0);
    const yieldPct = Math.max(0, Number(params.yieldPct) || 0);
    const taxPct = Math.max(0, Math.min(100, Number(params.taxPct) || 0));
    const feePerYear = Math.max(0, Number(params.feePerYear) || 0);
    const freq = Math.max(1, Math.round(Number(params.freq) || 4));

    const annualGross = holdingValue * (yieldPct / 100);
    const annualTax = annualGross * (taxPct / 100);
    const annualNet = Math.max(0, annualGross - annualTax - feePerYear);
    const perPayoutNet = annualNet / freq;
    const monthlyEquivalent = annualNet / 12;
    const afterTaxYieldPct = holdingValue > 0 ? (annualNet / holdingValue) * 100 : 0;

    return {
      holdingValue: holdingValue,
      yieldPct: yieldPct,
      taxPct: taxPct,
      feePerYear: feePerYear,
      freq: freq,
      annualGross: annualGross,
      annualTax: annualTax,
      annualNet: annualNet,
      perPayoutNet: perPayoutNet,
      monthlyEquivalent: monthlyEquivalent,
      afterTaxYieldPct: afterTaxYieldPct
    };
  }

  KB.finance = {
    annualToDaily: annualToDaily,
    dailyToAnnual: dailyToAnnual,
    amountAtDay: amountAtDay,
    calcYield: calcYield,
    calcBonus: calcBonus,
    calcDca: calcDca,
    solveGoal: solveGoal,
    calcRoi: calcRoi,
    calcDividend: calcDividend
  };
})(window);
