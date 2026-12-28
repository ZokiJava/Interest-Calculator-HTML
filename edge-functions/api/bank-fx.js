/**
 * EdgeOne Pages Edge Function: GET /api/bank-fx
 * 并行拉取「跨境支付通」内地参与银行官方外汇牌价（HKD / USD 对 CNY），统一为“每 100 外币折合人民币”口径。
 * 零外部依赖，兼容 EdgeOne Edge Functions 运行时（标准 Web Fetch API）。
 *
 * 查询参数：
 *   ?currency=HKD (默认) 或 USD
 */

const BANK_META = {
  ABC: {
    code: "ABC",
    name: "中国农业银行",
    shortName: "农业银行",
    batch: "首批上线",
    officialUrl: "https://ewealth.abchina.com/ForeignExchange/ListPrice/",
    feeNote: "试点期通常免汇款手续费"
  },
  CMB: {
    code: "CMB",
    name: "招商银行",
    shortName: "招商银行",
    batch: "首批上线",
    officialUrl: "https://fx.cmbchina.com/Hq/",
    feeNote: "试点期通常免汇款手续费"
  },
  BOC: {
    code: "BOC",
    name: "中国银行",
    shortName: "中国银行",
    batch: "首批上线",
    officialUrl: "https://www.boc.cn/sourcedb/whpj/",
    feeNote: "试点期通常免汇款手续费"
  },
  CCB: {
    code: "CCB",
    name: "中国建设银行",
    shortName: "建设银行",
    batch: "首批上线",
    officialUrl: "https://forex1.ccb.com/cn/forex/index.html",
    feeNote: "试点期通常免汇款手续费"
  },
  ICBC: {
    code: "ICBC",
    name: "中国工商银行",
    shortName: "工商银行",
    batch: "首批上线",
    officialUrl: "https://www.icbc.com.cn/column/1438058341489590354.html",
    feeNote: "试点期通常免汇款手续费"
  },
  BOCOM: {
    code: "BOCOM",
    name: "交通银行",
    shortName: "交通银行",
    batch: "首批上线",
    officialUrl: "https://www.bankcomm.com/BankCommSite/zonghang/cn/newWhpj/foreignExchangeSearch_Cn.html",
    feeNote: "试点期通常免汇款手续费"
  }
};

const CURRENCY_SPEC = {
  HKD: { code: "HKD", cnNames: ["港币", "港元"], isoNum: "344" },
  USD: { code: "USD", cnNames: ["美元"], isoNum: "840" }
};

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function num(v) {
  const n = parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function findArrayMatching(obj, predicate, depth) {
  if (!obj || depth > 5) return null;
  if (Array.isArray(obj)) {
    const hit = obj.find(predicate);
    if (hit) return hit;
    for (let i = 0; i < obj.length; i++) {
      const sub = findArrayMatching(obj[i], predicate, depth + 1);
      if (sub) return sub;
    }
    return null;
  }
  if (typeof obj === "object") {
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const sub = findArrayMatching(obj[keys[i]], predicate, depth + 1);
      if (sub) return sub;
    }
  }
  return null;
}

async function fetchText(url, timeoutMs, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: Object.assign({ "User-Agent": UA }, headers || {})
    });
    if (!res.ok) {
      throw new Error("HTTP " + res.status);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithFallback(urls, timeoutMs, headers) {
  let lastErr = null;
  for (let i = 0; i < urls.length; i++) {
    try {
      return await fetchText(urls[i], timeoutMs, headers);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Fetch failed");
}

function normalizeTime(raw) {
  if (!raw) return "";
  return String(raw)
    .replace("T", " ")
    .replace(/\+08:00$/, "")
    .replace(/(\d{4})年(\d{1,2})月(\d{1,2})日\s*/, (_, y, m, d) => {
      return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0") + " ";
    })
    .replace(/\//g, "-")
    .trim();
}

async function fetchABC(spec) {
  const text = await fetchWithFallback(
    [
      "http://ewealth.abchina.com/app/data/api/DataService/ExchangeRateV2",
      "https://ewealth.abchina.com/app/data/api/DataService/ExchangeRateV2"
    ],
    6000,
    { Accept: "application/json" }
  );
  const json = JSON.parse(text);
  const row = findArrayMatching(
    json,
    (it) =>
      it &&
      typeof it === "object" &&
      it.CurrName &&
      String(it.CurrName).includes(spec.code),
    0
  );
  if (!row) throw new Error("未匹配到 " + spec.code);
  const sell = num(row.SellPrice);
  const buy = num(row.BuyingPrice);
  const mid = num(row.BenchMarkPrice);
  if (!sell) throw new Error("卖出价无效");
  return Object.assign({}, BANK_META.ABC, {
    status: "live",
    sellRatePer100: Number(sell.toFixed(4)),
    buyRatePer100: buy ? Number(buy.toFixed(4)) : null,
    cashBuyPer100: num(row.CashBuyingPrice) ? Number(num(row.CashBuyingPrice).toFixed(4)) : null,
    midRatePer100: mid ? Number(mid.toFixed(4)) : null,
    updatedAt: normalizeTime(row.PublishTime),
    source: "农行官网 API"
  });
}

async function fetchCMB(spec) {
  const text = await fetchText("https://fx.cmbchina.com/api/v1/fx/rate", 6000, {
    Accept: "application/json"
  });
  const json = JSON.parse(text);
  const list = Array.isArray(json.body) ? json.body : [];
  const row = list.find(
    (it) =>
      it &&
      ((it.ccyNbrEng && String(it.ccyNbrEng).includes(spec.code)) ||
        spec.cnNames.includes(it.ccyNbr))
  );
  if (!row) throw new Error("未匹配到 " + spec.code);
  const sell = num(row.rthOfr);
  const buy = num(row.rthBid);
  const mid = num(row.rtbBid);
  if (!sell) throw new Error("卖出价无效");
  return Object.assign({}, BANK_META.CMB, {
    status: "live",
    sellRatePer100: Number(sell.toFixed(4)),
    buyRatePer100: buy ? Number(buy.toFixed(4)) : null,
    cashBuyPer100: num(row.rtcBid) ? Number(num(row.rtcBid).toFixed(4)) : null,
    midRatePer100: mid ? Number(mid.toFixed(4)) : null,
    updatedAt: normalizeTime((row.ratDat || "") + " " + (row.ratTim || "")),
    source: "招行官网 API"
  });
}

async function fetchBOC(spec) {
  const html = await fetchText("https://www.boc.cn/sourcedb/whpj/index.html", 6500, {
    Accept: "text/html"
  });
  let trMatch = null;
  for (let i = 0; i < spec.cnNames.length; i++) {
    const cn = spec.cnNames[i];
    const re = new RegExp(
      "<tr[^>]*data-currency=['\"]" + cn + "['\"][^>]*>([\\s\\S]*?)<\\/tr>",
      "i"
    );
    trMatch = html.match(re);
    if (trMatch) break;
  }
  if (!trMatch) {
    // 备用：按首列文本匹配
    const re2 = new RegExp(
      "<tr[^>]*>\\s*<td[^>]*>\\s*(?:" + spec.cnNames.join("|") + ")\\s*<\\/td>([\\s\\S]*?)<\\/tr>",
      "i"
    );
    const m2 = html.match(re2);
    if (m2) trMatch = ["", "<td>" + spec.cnNames[0] + "</td>" + m2[1]];
  }
  if (!trMatch) throw new Error("未匹配到 " + spec.code);

  const cells = [];
  const tdRe = /<td[^>]*>([\s\S]*?)<\/td>/gi;
  let td;
  while ((td = tdRe.exec(trMatch[1])) !== null) {
    cells.push(td[1].replace(/<[^>]+>/g, "").trim());
  }
  // [名称, 现汇买入, 现钞买入, 现汇卖出, 现钞卖出, 中行折算价, 发布日期]
  const buy = num(cells[1]);
  const cashBuy = num(cells[2]);
  const sell = num(cells[3]);
  const mid = num(cells[5]);
  if (!sell) throw new Error("卖出价无效");
  return Object.assign({}, BANK_META.BOC, {
    status: "live",
    sellRatePer100: Number(sell.toFixed(4)),
    buyRatePer100: buy ? Number(buy.toFixed(4)) : null,
    cashBuyPer100: cashBuy ? Number(cashBuy.toFixed(4)) : null,
    midRatePer100: mid ? Number(mid.toFixed(4)) : null,
    updatedAt: normalizeTime(cells[6] || ""),
    source: "中行外汇牌价页"
  });
}

async function fetchCCB(spec) {
  const xml = await fetchWithFallback(
    [
      "http://www2.ccb.com/cn/home/news/jshckpj_new.xml",
      "https://www2.ccb.com/cn/home/news/jshckpj_new.xml"
    ],
    6000,
    { Accept: "application/xml, text/xml" }
  );
  const blocks = xml.match(/<ReferencePriceSettlement[^>]*>[\s\S]*?<\/ReferencePriceSettlement>/gi) || [];
  const target = blocks.find((b) =>
    b.includes("<Ofrd_Ccy_CcyCd>" + spec.isoNum + "</Ofrd_Ccy_CcyCd>")
  );
  if (!target) throw new Error("未匹配到 " + spec.code);

  const tag = (name) => {
    const m = target.match(new RegExp("<" + name + ">([^<]+)</" + name + ">", "i"));
    return m ? m[1].trim() : "";
  };

  const sellUnit = num(tag("OfrRateOfCcy"));
  const buyUnit = num(tag("BidRateOfCcy"));
  const cashBuyUnit = num(tag("BidRateOfCash"));
  const midUnit = num(tag("Mdl_ExRt_Prc"));
  if (!sellUnit) throw new Error("卖出价无效");

  const d = tag("LstPr_Dt");
  const t = tag("LstPr_Tm");
  const updatedAt =
    d.length === 8 && t.length === 6
      ? d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8) + " " + t.slice(0, 2) + ":" + t.slice(2, 4) + ":" + t.slice(4, 6)
      : "";

  return Object.assign({}, BANK_META.CCB, {
    status: "live",
    sellRatePer100: Number((sellUnit * 100).toFixed(4)),
    buyRatePer100: buyUnit ? Number((buyUnit * 100).toFixed(4)) : null,
    cashBuyPer100: cashBuyUnit ? Number((cashBuyUnit * 100).toFixed(4)) : null,
    midRatePer100: midUnit ? Number((midUnit * 100).toFixed(4)) : null,
    updatedAt: updatedAt,
    source: "建行官网 XML"
  });
}

async function fetchICBC(spec) {
  const text = await fetchWithFallback(
    [
      "http://papi.icbc.com.cn/exchanges/ns/getLatest",
      "https://papi.icbc.com.cn/exchanges/ns/getLatest"
    ],
    6000,
    { Accept: "application/json", Referer: "https://www.icbc.com.cn/" }
  );
  const json = JSON.parse(text);
  const row = findArrayMatching(
    json,
    (it) =>
      it &&
      typeof it === "object" &&
      String(it.currencyENName || "").toUpperCase() === spec.code,
    0
  );
  if (!row) throw new Error("未匹配到 " + spec.code);
  const sell = num(row.foreignSell);
  const buy = num(row.foreignBuy);
  const cashBuy = num(row.cashBuy);
  const mid = num(row.reference);
  if (!sell) throw new Error("卖出价无效");
  return Object.assign({}, BANK_META.ICBC, {
    status: "live",
    sellRatePer100: Number(sell.toFixed(4)),
    buyRatePer100: buy ? Number(buy.toFixed(4)) : null,
    cashBuyPer100: cashBuy ? Number(cashBuy.toFixed(4)) : null,
    midRatePer100: mid ? Number(mid.toFixed(4)) : null,
    updatedAt: normalizeTime((row.publishDate || "") + " " + (row.publishTime || "")),
    source: "工行官网 API"
  });
}

async function fetchBOCOM(spec) {
  const html = await fetchText(
    "https://www.bankcomm.com/BankCommSite/simple/cn/whpj/queryExchangeResult.do?type=simple",
    5500,
    { Accept: "text/html" }
  );
  const re = new RegExp(
    "<tr[^>]*>[\\s\\S]*?(?:" + spec.code + "|" + spec.cnNames.join("|") + ")[\\s\\S]*?<\\/tr>",
    "i"
  );
  const m = html.match(re);
  if (!m) throw new Error("未匹配到 " + spec.code);
  const nums = (m[0].match(/\d+\.\d+/g) || []).map(Number).filter((n) => n > 0);
  if (nums.length < 3) throw new Error("解析失败");
  const normalized = nums.map((n) => (n < 20 && spec.code === "HKD" ? n * 100 : n));
  return Object.assign({}, BANK_META.BOCOM, {
    status: "live",
    sellRatePer100: Number(normalized[2].toFixed(4)),
    buyRatePer100: Number(normalized[0].toFixed(4)),
    cashBuyPer100: Number(normalized[1].toFixed(4)),
    midRatePer100: null,
    updatedAt: "",
    source: "交行外汇牌价页"
  });
}

export async function onRequestGet(context) {
  const reqUrl = new URL(context.request.url);
  const curParam = (reqUrl.searchParams.get("currency") || "HKD").toUpperCase();
  const spec = CURRENCY_SPEC[curParam] || CURRENCY_SPEC.HKD;

  const jobs = [
    { meta: BANK_META.ABC, fn: () => fetchABC(spec) },
    { meta: BANK_META.CMB, fn: () => fetchCMB(spec) },
    { meta: BANK_META.BOC, fn: () => fetchBOC(spec) },
    { meta: BANK_META.CCB, fn: () => fetchCCB(spec) },
    { meta: BANK_META.ICBC, fn: () => fetchICBC(spec) },
    { meta: BANK_META.BOCOM, fn: () => fetchBOCOM(spec) }
  ];

  const settled = await Promise.allSettled(jobs.map((j) => j.fn()));
  const banks = settled.map((res, i) => {
    if (res.status === "fulfilled") {
      return res.value;
    }
    return Object.assign({}, jobs[i].meta, {
      status: "unavailable",
      sellRatePer100: null,
      buyRatePer100: null,
      cashBuyPer100: null,
      midRatePer100: null,
      updatedAt: "",
      error: (res.reason && res.reason.message) || "接口暂不可达",
      source: "需在手机银行 App 查看"
    });
  });

  // 按现汇卖出价升序排序（买入港币/美元汇往香港时，卖出价越低越划算）
  banks.sort((a, b) => {
    if (a.sellRatePer100 && b.sellRatePer100) return a.sellRatePer100 - b.sellRatePer100;
    if (a.sellRatePer100) return -1;
    if (b.sellRatePer100) return 1;
    return 0;
  });

  const liveCount = banks.filter((b) => b.status === "live").length;
  const payload = {
    ok: liveCount > 0,
    currency: spec.code,
    unit: 100,
    direction: "CNY_TO_" + spec.code,
    liveCount: liveCount,
    totalCount: banks.length,
    fetchedAt: new Date().toISOString(),
    note: "按“现汇卖出价”（每 100 " + spec.code + " 需支付的人民币）从低到高排序，越低越划算。实际跨境支付通成交价请以各银行手机银行确认页锁定汇率为准。",
    banks: banks
  };

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=180, s-maxage=180"
    }
  });
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Max-Age": "86400"
    }
  });
}
