/**
 * KirinBonus 投资计算工具箱 — 全局可配置数据
 * 保持与旧版 window.CALCULATOR_DATA 结构兼容，可直接编辑后上传至 EdgeOne Pages。
 */
window.CALCULATOR_DATA = {
  // 兼容旧版字段
  title: "KirinBonus 投资工具箱",
  subtitle: "港美股 · 港澳银行定存 · 加息券 · 汇率换算 · 复利与股息测算",
  initialValues: {
    principal: 10000,
    days: 7,
    annualRate: 20,
    dailyRate: 0.05479452, // 20 / 365 (简单收益精确换算)
    mode: "simple",
    currency: "HKD",
    convertTo: "CNY",
    dayBasis: 365
  },

  // 品牌与外链配置（用于 KirinBonus.com 外链互通）
  brand: {
    name: "KirinBonus",
    tagline: "投资工具箱",
    siteUrl: "https://kirinbonus.com",
    siteLabel: "返回 KirinBonus.com",
    footerNote: "计算结果仅供测算参考，不构成任何投资建议；实际利息与汇率请以各银行及券商官方结算为准。"
  },

  // 支持币种列表（按港澳银行与海外券商常用度排序）
  currencies: [
    { code: "HKD", name: "港币", symbol: "HK$", flag: "🇭🇰", decimals: 2 },
    { code: "USD", name: "美元", symbol: "$", flag: "🇺🇸", decimals: 2 },
    { code: "CNY", name: "人民币", symbol: "¥", flag: "🇨🇳", decimals: 2 },
    { code: "MOP", name: "澳门元", symbol: "MOP$", flag: "🇲🇴", decimals: 2 },
    { code: "SGD", name: "新加坡元", symbol: "S$", flag: "🇸🇬", decimals: 2 },
    { code: "GBP", name: "英镑", symbol: "£", flag: "🇬🇧", decimals: 2 },
    { code: "EUR", name: "欧元", symbol: "€", flag: "🇪🇺", decimals: 2 },
    { code: "JPY", name: "日元", symbol: "¥", flag: "🇯🇵", decimals: 0 },
    { code: "AUD", name: "澳元", symbol: "A$", flag: "🇦🇺", decimals: 2 },
    { code: "CAD", name: "加元", symbol: "C$", flag: "🇨🇦", decimals: 2 }
  ],

  // 汇率 API（均无需 API Key、支持 CORS、适合静态网页直连）
  fxConfig: {
    cacheKey: "kb_fx_rates_v2",
    customKey: "kb_fx_custom_v2",
    ttlMs: 60 * 60 * 1000, // 1 小时缓存
    endpoints: [
      {
        name: "open.er-api.com",
        url: "https://open.er-api.com/v6/latest/USD",
        parse: function (data) {
          if (data && data.result === "success" && data.rates) {
            return {
              base: "USD",
              rates: data.rates,
              updatedAt: data.time_last_update_unix
                ? data.time_last_update_unix * 1000
                : Date.now(),
              source: "ExchangeRate-API"
            };
          }
          return null;
        }
      },
      {
        name: "fawazahmed0-currency-api",
        url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
        parse: function (data) {
          if (data && data.usd) {
            const rates = {};
            Object.keys(data.usd).forEach(function (k) {
              rates[k.toUpperCase()] = data.usd[k];
            });
            return {
              base: "USD",
              rates: rates,
              updatedAt: data.date ? Date.parse(data.date) || Date.now() : Date.now(),
              source: "Currency-API (CDN)"
            };
          }
          return null;
        }
      }
    ],
    // 离线默认参考汇率（以 USD = 1 为基准，联网后自动覆盖）
    fallbackRatesDate: "离线默认参考",
    fallbackRates: {
      USD: 1,
      CNY: 6.7,
      HKD: 7.78,
      MOP: 8.01,
      SGD: 1.29,
      GBP: 0.75,
      EUR: 0.87,
      JPY: 148.0,
      AUD: 1.48,
      CAD: 1.36
    }
  },

  // 本金收益计算器快捷场景预设
  yieldPresets: [
    {
      label: "新客 7天 20%",
      principal: 10000,
      days: 7,
      annualRate: 20,
      mode: "simple",
      currency: "HKD",
      dayBasis: 365
    },
    {
      label: "港币定存 90天 3.8%",
      principal: 100000,
      days: 90,
      annualRate: 3.8,
      mode: "simple",
      currency: "HKD",
      dayBasis: 365
    },
    {
      label: "美元定存 180天 4.5%",
      principal: 10000,
      days: 180,
      annualRate: 4.5,
      mode: "simple",
      currency: "USD",
      dayBasis: 360
    },
    {
      label: "货币基金 365天 3.5%复利",
      principal: 50000,
      days: 365,
      annualRate: 3.5,
      mode: "compound",
      currency: "CNY",
      dayBasis: 365
    }
  ],

  // 加息券与迎新奖励快捷预设
  bonusPresets: [
    {
      label: "7天 20% 加息券",
      currency: "HKD",
      principal: 50000,
      holdDays: 30,
      baseRate: 2.5,
      boostRate: 17.5,
      boostCap: 10000,
      boostDays: 7,
      cashBonus: 0,
      fee: 0
    },
    {
      label: "存1万 返300 锁30天",
      currency: "HKD",
      principal: 10000,
      holdDays: 30,
      baseRate: 3.0,
      boostRate: 0,
      boostCap: 0,
      boostDays: 0,
      cashBonus: 300,
      fee: 0
    },
    {
      label: "美元迎新 + 汇款费",
      currency: "USD",
      principal: 2000,
      holdDays: 60,
      baseRate: 4.2,
      boostRate: 5.8,
      boostCap: 2000,
      boostDays: 30,
      cashBonus: 50,
      fee: 15
    }
  ],

  // 跨境支付通内地参与银行汇率对比配置（EdgeOne Pages 部署后自动请求 /api/bank-fx 实时抓取）
  payConnect: {
    apiEndpoint: "/api/bank-fx",
    snapshotUpdatedAt: "2026-12-28 18:58",
    snapshots: {
      HKD: [
        {
          code: "ABC",
          name: "中国农业银行",
          shortName: "农业银行",
          batch: "首批上线",
          officialUrl: "https://ewealth.abchina.com/ForeignExchange/ListPrice/",
          sellRatePer100: 85.428,
          buyRatePer100: 85.087,
          cashBuyPer100: 85.087,
          midRatePer100: 85.258,
          updatedAt: "2026-12-28 18:57:56",
          status: "snapshot",
          source: "农行官网 API 快照"
        },
        {
          code: "CMB",
          name: "招商银行",
          shortName: "招商银行",
          batch: "首批上线",
          officialUrl: "https://fx.cmbchina.com/Hq/",
          sellRatePer100: 85.435,
          buyRatePer100: 85.093,
          cashBuyPer100: 85.093,
          midRatePer100: 85.264,
          updatedAt: "2026-12-28 18:57:58",
          status: "snapshot",
          source: "招行官网 API 快照"
        },
        {
          code: "BOC",
          name: "中国银行",
          shortName: "中国银行",
          batch: "首批上线",
          officialUrl: "https://www.boc.cn/sourcedb/whpj/",
          sellRatePer100: 85.44,
          buyRatePer100: 85.1,
          cashBuyPer100: 85.1,
          midRatePer100: 85.51,
          updatedAt: "2026-12-28 18:51:17",
          status: "snapshot",
          source: "中行外汇牌价页快照"
        },
        {
          code: "CCB",
          name: "中国建设银行",
          shortName: "建设银行",
          batch: "首批上线",
          officialUrl: "https://forex1.ccb.com/cn/forex/index.html",
          sellRatePer100: 85.44,
          buyRatePer100: 85.1,
          cashBuyPer100: 85.1,
          midRatePer100: 85.27,
          updatedAt: "2026-12-28 18:53:59",
          status: "snapshot",
          source: "建行官网 XML 快照"
        },
        {
          code: "ICBC",
          name: "中国工商银行",
          shortName: "工商银行",
          batch: "首批上线",
          officialUrl: "https://www.icbc.com.cn/column/1438058341489590354.html",
          sellRatePer100: 85.47,
          buyRatePer100: 85.06,
          cashBuyPer100: 85.06,
          midRatePer100: 85.26,
          updatedAt: "2026-12-28 18:56:59",
          status: "snapshot",
          source: "工行官网 API 快照"
        },
        {
          code: "BOCOM",
          name: "交通银行",
          shortName: "交通银行",
          batch: "首批上线",
          officialUrl: "https://www.bankcomm.com/BankCommSite/zonghang/cn/newWhpj/foreignExchangeSearch_Cn.html",
          sellRatePer100: null,
          buyRatePer100: null,
          cashBuyPer100: null,
          midRatePer100: null,
          updatedAt: "",
          status: "unavailable",
          source: "需在手机银行 App 查看"
        }
      ],
      USD: [
        {
          code: "ABC",
          name: "中国农业银行",
          shortName: "农业银行",
          batch: "首批上线",
          officialUrl: "https://ewealth.abchina.com/ForeignExchange/ListPrice/",
          sellRatePer100: 669.825,
          buyRatePer100: 667.018,
          cashBuyPer100: 667.018,
          midRatePer100: 668.355,
          updatedAt: "2026-12-28 18:57:56",
          status: "snapshot",
          source: "农行官网 API 快照"
        },
        {
          code: "BOC",
          name: "中国银行",
          shortName: "中国银行",
          batch: "首批上线",
          officialUrl: "https://www.boc.cn/sourcedb/whpj/",
          sellRatePer100: 670.02,
          buyRatePer100: 667.21,
          cashBuyPer100: 667.21,
          midRatePer100: 670.17,
          updatedAt: "2026-12-28 18:51:17",
          status: "snapshot",
          source: "中行外汇牌价页快照"
        },
        {
          code: "CCB",
          name: "中国建设银行",
          shortName: "建设银行",
          batch: "首批上线",
          officialUrl: "https://forex1.ccb.com/cn/forex/index.html",
          sellRatePer100: 670.07,
          buyRatePer100: 666.6,
          cashBuyPer100: 666.6,
          midRatePer100: 668.47,
          updatedAt: "2026-12-28 18:53:47",
          status: "snapshot",
          source: "建行官网 XML 快照"
        },
        {
          code: "CMB",
          name: "招商银行",
          shortName: "招商银行",
          batch: "首批上线",
          officialUrl: "https://fx.cmbchina.com/Hq/",
          sellRatePer100: 670.082,
          buyRatePer100: 667.174,
          cashBuyPer100: 667.174,
          midRatePer100: 668.411,
          updatedAt: "2026-12-28 18:58:03",
          status: "snapshot",
          source: "招行官网 API 快照"
        },
        {
          code: "ICBC",
          name: "中国工商银行",
          shortName: "工商银行",
          batch: "首批上线",
          officialUrl: "https://www.icbc.com.cn/column/1438058341489590354.html",
          sellRatePer100: 670.1,
          buyRatePer100: 666.76,
          cashBuyPer100: 666.76,
          midRatePer100: 668.36,
          updatedAt: "2026-12-28 18:56:59",
          status: "snapshot",
          source: "工行官网 API 快照"
        },
        {
          code: "BOCOM",
          name: "交通银行",
          shortName: "交通银行",
          batch: "首批上线",
          officialUrl: "https://www.bankcomm.com/BankCommSite/zonghang/cn/newWhpj/foreignExchangeSearch_Cn.html",
          sellRatePer100: null,
          buyRatePer100: null,
          cashBuyPer100: null,
          midRatePer100: null,
          updatedAt: "",
          status: "unavailable",
          source: "需在手机银行 App 查看"
        }
      ]
    }
  }
};
