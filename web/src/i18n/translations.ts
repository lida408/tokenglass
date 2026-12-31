export type Lang = 'en' | 'zh';

export interface Translations {
  brand: {
    name: string;
    tagline: string;
    subtitleTag: string;
  };
  nav: {
    story: string;
    overview: string;
    shareStudio: string;
    supplement: string;
    cinemaMode: string;
    downloadFloatingHtml: string;
    createShareCard: string;
    createShareCardShort: string;
    local: string;
    demo: string;
    snapshot: string;
    exitSnapshot: string;
    toolsCount: string;
    staticDemoHint: string;
    privacyOn: string;
    privacyOff: string;
    privacyTooltip: string;
    themeDark: string;
    themeLight: string;
    importJson: string;
    exportJson: string;
    snapshotMenu: string;
    importSuccess: string;
    importError: string;
    exportSuccess: string;
    refresh: string;
  };
  ranges: {
    '7d': string;
    '30d': string;
    '90d': string;
    year: string;
    all: string;
  };
  hero: {
    eyebrowLocal: string;
    eyebrowDemo: string;
    eyebrowSnapshot: string;
    privacyBadge: string;
    totalTokensLabel: string;
    exactTokensSuffix: string;
    estApiValue: string;
    withoutCache: string;
    cacheSavedPrefix: string;
    cacheSavedHitRate: string;
    archetypeEyebrow: string;
    cultivationEyebrow: string;
    cultivationNext: string;
    cultivationMaxed: string;
    cultivationLadderToggle: string;
    cultivationArchetypePrefix: string;
    activeDays: string;
    longestStreak: string;
    currentStreak: string;
    avgSession: string;
    daysUnit: string;
    sessionsLabel: string;
    requestsLabel: string;
    funNovelsLabel: string;
    funCodeLabel: string;
    funCodeSuffix: string;
    funCoffeeLabel: string;
    funCoffeeSuffix: string;
    funEnergyLabel: string;
  };
  heatmap: {
    eyebrow: string;
    titleAnnual: string;
    titleRange: string;
    metricTokens: string;
    metricCost: string;
    peakDay: string;
    longestStreak: string;
    currentStreak: string;
    less: string;
    more: string;
    noActivity: string;
    tokens: string;
    estCost: string;
    cacheSaved: string;
    sessions: string;
    topModel: string;
    activeCoverage: string;
    months: string[];
    weekdaysShort: string[];
    weekdaysFull: string[];
  };
  models: {
    eyebrow: string;
    title: string;
    subtitle: string;
    providerMix: string;
    totalShare: string;
    modelsUnit: string;
    colModel: string;
    colMix: string;
    colTotal: string;
    colInput: string;
    colOutput: string;
    colCacheRead: string;
    colCacheHit: string;
    colCost: string;
    colRequests: string;
    allProviders: string;
    noModels: string;
    sortHint: string;
  };
  anatomy: {
    eyebrow: string;
    title: string;
    subtitle: string;
    cacheRead: string;
    cacheReadDesc: string;
    promptInput: string;
    promptInputDesc: string;
    cacheWrite: string;
    cacheWriteDesc: string;
    completionOutput: string;
    completionOutputDesc: string;
    costImpactTitle: string;
    uncachedListPrice: string;
    actualBilled: string;
    netSavings: string;
    discountLabel: string;
    cacheHitLabel: string;
  };
  ecosystem: {
    toolsEyebrow: string;
    toolsTitle: string;
    toolsSubtitle: string;
    scannedSources: string;
    filesLabel: string;
    eventsLabel: string;
    foundBadge: string;
    notFoundBadge: string;
    sessionsShort: string;
    favoriteModel: string;
    projectsEyebrow: string;
    projectsTitle: string;
    projectsSubtitle: string;
    maskedNotice: string;
    lastActive: string;
    noProjects: string;
  };
  circadian: {
    eyebrow: string;
    title: string;
    subtitle: string;
    nightZoneLabel: string;
    peakHour: string;
    peakDay: string;
    nightOwlIndex: string;
    afterTenPm: string;
    weekendShare: string;
    insightsTitle: string;
    tooltipRequests: string;
    quietHour: string;
  };
  empty: {
    title: string;
    subtitle: string;
    checkedPaths: string;
    tryDemo: string;
    importSnapshot: string;
    noToolsFound: string;
  };
  shareBanner: {
    eyebrow: string;
    title: string;
    subtitle: string;
  };
  footer: {
    privacyStatement: string;
    copyCmd: string;
    copied: string;
    generatedAt: string;
    dedupedNote: string;
  };
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  en: {
    brand: {
      name: 'TokenGlass',
      tagline: 'Local-First AI Token Analytics',
      subtitleTag: 'v0.1 · LOCAL-FIRST',
    },
    nav: {
      story: 'Wrapped Story',
      overview: 'Pro Metrics',
      shareStudio: 'Share Studio',
      supplement: 'Year-End Add',
      cinemaMode: 'Cinema Mode',
      downloadFloatingHtml: 'Floating 3D HTML',
      createShareCard: 'Share Card',
      createShareCardShort: 'Share',
      local: 'Local',
      demo: 'Demo',
      snapshot: 'Snapshot',
      exitSnapshot: 'Exit Snapshot',
      toolsCount: '{n} tools',
      staticDemoHint: 'Static preview — running deterministic 365-day demo dataset',
      privacyOn: 'Masked',
      privacyOff: 'Privacy',
      privacyTooltip: 'Toggle Privacy Mask (anonymizes project names)',
      themeDark: 'Switch to Light Mode',
      themeLight: 'Switch to Dark Mode',
      importJson: 'Import Snapshot (.json)',
      exportJson: 'Export Snapshot (.json)',
      snapshotMenu: 'Snapshot',
      importSuccess: 'Snapshot loaded cleanly',
      importError: 'Invalid TokenGlass JSON snapshot',
      exportSuccess: 'Sanitized JSON snapshot exported',
      refresh: 'Rescan',
    },
    ranges: {
      '7d': '7D',
      '30d': '30D',
      '90d': '90D',
      year: '1Y',
      all: 'ALL',
    },
    hero: {
      eyebrowLocal: 'LOCAL SCAN · ZERO TELEMETRY',
      eyebrowDemo: 'DEMO DATASET · 365-DAY SIMULATION',
      eyebrowSnapshot: 'IMPORTED SNAPSHOT · OFFLINE VIEW',
      privacyBadge: 'PRIVACY MASK ACTIVE',
      totalTokensLabel: 'Total Tokens Burned',
      exactTokensSuffix: 'tokens processed',
      estApiValue: 'Est. API Value',
      withoutCache: 'without cache',
      cacheSavedPrefix: 'Cache saved you',
      cacheSavedHitRate: '{rate} hit rate',
      archetypeEyebrow: 'AI Coding Archetype',
      cultivationEyebrow: 'Cyber Cultivation Rank',
      cultivationNext: '{need} more to break through to {realm}',
      cultivationMaxed: 'Transcended all 12 realms — Primordial Dao Apex',
      cultivationLadderToggle: '12-Realm Ladder',
      cultivationArchetypePrefix: 'Style',
      activeDays: 'Active Days',
      longestStreak: 'Longest Streak',
      currentStreak: 'Current Streak',
      avgSession: 'Avg / Session',
      daysUnit: 'd',
      sessionsLabel: 'sessions',
      requestsLabel: 'API calls',
      funNovelsLabel: 'Reading Volume',
      funCodeLabel: 'Code Generated',
      funCodeSuffix: 'lines of code',
      funCoffeeLabel: 'Fuel Equivalent',
      funCoffeeSuffix: 'specialty coffees',
      funEnergyLabel: 'Compute Footprint',
    },
    heatmap: {
      eyebrow: 'Temporal Cadence',
      titleAnnual: '365-Day Token Burn Grid',
      titleRange: 'Daily Token Burn Timeline',
      metricTokens: 'Tokens',
      metricCost: 'Cost $',
      peakDay: 'Peak Day',
      longestStreak: 'Longest',
      currentStreak: 'Current',
      less: 'Less',
      more: 'More',
      noActivity: 'No recorded activity',
      tokens: 'Tokens',
      estCost: 'Est. Cost',
      cacheSaved: 'Cache Saved',
      sessions: 'Sessions',
      topModel: 'Top Model',
      activeCoverage: '{active} of {total} days active',
      months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      weekdaysShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      weekdaysFull: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    },
    models: {
      eyebrow: 'Model Intelligence',
      title: 'Models & Provider Allocation',
      subtitle: 'Token share, prompt caching efficiency, and estimated API spend across every model.',
      providerMix: 'Provider Mix',
      totalShare: 'of total',
      modelsUnit: 'models',
      colModel: 'Model',
      colMix: 'Token Mix',
      colTotal: 'Total',
      colInput: 'Input',
      colOutput: 'Output',
      colCacheRead: 'Cache Read',
      colCacheHit: 'Hit %',
      colCost: 'Est. Cost',
      colRequests: 'Calls',
      allProviders: 'All',
      noModels: 'No model usage in this window.',
      sortHint: 'Click headers to sort',
    },
    anatomy: {
      eyebrow: 'Prompt Caching ROI',
      title: 'Token Anatomy & Cache Efficiency',
      subtitle: 'How cached prefix reads compress your effective API bill.',
      cacheRead: 'Cache Read',
      cacheReadDesc: 'Reused context served at up to 90% discount',
      promptInput: 'Fresh Input',
      promptInputDesc: 'Uncached prompt tokens sent at full rate',
      cacheWrite: 'Cache Write',
      cacheWriteDesc: 'Context written into provider prompt cache',
      completionOutput: 'Output',
      completionOutputDesc: 'Generated code, prose & reasoning tokens',
      costImpactTitle: 'Prompt Caching Financial Impact',
      uncachedListPrice: 'Uncached List Price',
      actualBilled: 'Actual Est. Spend',
      netSavings: 'Net Cache Savings',
      discountLabel: 'effective bill reduction',
      cacheHitLabel: 'overall prompt cache hit rate',
    },
    ecosystem: {
      toolsEyebrow: 'Toolchain',
      toolsTitle: 'AI Coding Ecosystem',
      toolsSubtitle: 'Usage distribution across local editors, agents & CLIs.',
      scannedSources: 'Scanned local sources',
      filesLabel: 'files',
      eventsLabel: 'events',
      foundBadge: 'Detected',
      notFoundBadge: 'Not found',
      sessionsShort: 'sessions',
      favoriteModel: 'Top model',
      projectsEyebrow: 'Cultivation Leaderboard',
      projectsTitle: 'Top Projects · Cultivation Ranks',
      projectsSubtitle: 'Workspaces ranked by total token footprint and Cyber Cultivation realm.',
      maskedNotice: 'Project names anonymized via deterministic codenames',
      lastActive: 'Last active',
      noProjects: 'No project usage recorded for this range.',
    },
    circadian: {
      eyebrow: 'Circadian Rhythm',
      title: '7 × 24 Coding Pulse Matrix',
      subtitle: 'Hourly token density across the week — bubble scale and glow reflect burn intensity.',
      nightZoneLabel: 'Night-Owl Band (22:00–04:00)',
      peakHour: 'Peak Hour',
      peakDay: 'Busiest Day',
      nightOwlIndex: 'Night-Owl Ratio',
      afterTenPm: 'burned 22:00–04:59',
      weekendShare: 'Weekend Share',
      insightsTitle: 'Key Behavioral Insights',
      tooltipRequests: 'requests',
      quietHour: 'Quiet hour',
    },
    empty: {
      title: 'No local AI coding logs detected in this window',
      subtitle:
        'TokenGlass scanned standard local paths for Claude Code, Codex CLI, Cursor, Gemini CLI, OpenCode, and Cline. Try expanding the time range, exploring the 365-day Demo dataset, or importing a snapshot.',
      checkedPaths: 'Checked Local Sources',
      tryDemo: 'Explore 365-Day Demo',
      importSnapshot: 'Import JSON Snapshot',
      noToolsFound: '0 events matched',
    },
    shareBanner: {
      eyebrow: 'READY TO SHARE',
      title: 'Turn your AI token bill into a Thermal Receipt, Wrapped Cover, or GitHub Card',
      subtitle:
        '4 editorial templates · 16:9 / 1:1 / 4:5 / 9:16 presets · 2x PNG & standalone GitHub README SVG',
    },
    footer: {
      privacyStatement: '100% Local-First · Reads usage metadata only · Never touches prompts or source code',
      copyCmd: 'npx -y github:lida408/tokenglass',
      copied: 'Copied!',
      generatedAt: 'Generated',
      dedupedNote: '{deduped} deduped events',
    },
  },
  zh: {
    brand: {
      name: 'TokenGlass',
      tagline: '纯本地 AI Token 消耗洞察',
      subtitleTag: 'v0.1 · 纯本地隐私',
    },
    nav: {
      story: '灵境成就单',
      overview: '极客明细',
      shareStudio: '海报工坊',
      supplement: '年终补录',
      cinemaMode: '录屏演示',
      downloadFloatingHtml: '下载飘动玉碑',
      createShareCard: '生成海报',
      createShareCardShort: '海报',
      local: '本机数据',
      demo: '演示数据',
      snapshot: '快照模式',
      exitSnapshot: '退出快照',
      toolsCount: '{n} 款工具',
      staticDemoHint: '当前为静态演示站点 — 已加载 365 天仿真开发者数据集',
      privacyOn: '已脱敏',
      privacyOff: '隐私脱敏',
      privacyTooltip: '开启/关闭隐私脱敏（自动隐藏真实项目名称）',
      themeDark: '切换到暖纸浅色模式',
      themeLight: '切换到曜石暗色模式',
      importJson: '导入 JSON 快照',
      exportJson: '导出脱敏 JSON 快照',
      snapshotMenu: '快照',
      importSuccess: 'JSON 快照已加载',
      importError: '无效的 TokenGlass 快照文件',
      exportSuccess: '已导出脱敏 JSON 快照',
      refresh: '重新扫描',
    },
    ranges: {
      '7d': '7天',
      '30d': '30天',
      '90d': '90天',
      year: '近1年',
      all: '全部',
    },
    hero: {
      eyebrowLocal: '本机扫描 · 零遥测零上传',
      eyebrowDemo: '演示模式 · 365 天开发者数据仿真',
      eyebrowSnapshot: '已导入快照 · 离线只读视图',
      privacyBadge: '隐私脱敏已开启',
      totalTokensLabel: '累计燃烧 Token 总量',
      exactTokensSuffix: 'Tokens 吞吐',
      estApiValue: '折合 API 价值',
      withoutCache: '无缓存原价',
      cacheSavedPrefix: '提示词缓存已省',
      cacheSavedHitRate: '命中率 {rate}',
      archetypeEyebrow: 'AI 编程人格画像',
      cultivationEyebrow: '赛博修仙境界',
      cultivationNext: '距破境踏入「{realm}」还差 {need}',
      cultivationMaxed: '已登临十二重天巅峰 · 证道鸿蒙',
      cultivationLadderToggle: '十二重天境界榜',
      cultivationArchetypePrefix: '流派',
      activeDays: '活跃天数',
      longestStreak: '最长连续',
      currentStreak: '当前连击',
      avgSession: '单会话均值',
      daysUnit: '天',
      sessionsLabel: '次会话',
      requestsLabel: '次请求',
      funNovelsLabel: '阅读当量',
      funCodeLabel: '生成代码估算',
      funCodeSuffix: '行代码',
      funCoffeeLabel: '咖啡折算',
      funCoffeeSuffix: '杯精品手冲',
      funEnergyLabel: '算力能耗估算',
    },
    heatmap: {
      eyebrow: '时间节律',
      titleAnnual: '365 天 Token 燃烧热力图',
      titleRange: '每日 Token 燃烧时间轴',
      metricTokens: 'Token 量',
      metricCost: '折合费用 $',
      peakDay: '单日峰值',
      longestStreak: '最长连续',
      currentStreak: '当前连续',
      less: '少',
      more: '多',
      noActivity: '当日无消耗记录',
      tokens: 'Token 总量',
      estCost: '折合费用',
      cacheSaved: '缓存节省',
      sessions: '会话数',
      topModel: '主力模型',
      activeCoverage: '活跃 {active} / {total} 天',
      months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
      weekdaysShort: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
      weekdaysFull: ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'],
    },
    models: {
      eyebrow: '模型分布',
      title: '模型与厂商算力拆解',
      subtitle: '完整呈现各模型 Token 占比、缓存命中效率与 API 折算成本。',
      providerMix: '厂商占比',
      totalShare: '占总消耗',
      modelsUnit: '个模型',
      colModel: '模型名称',
      colMix: '构成比例',
      colTotal: '总量',
      colInput: '输入',
      colOutput: '输出',
      colCacheRead: '缓存读取',
      colCacheHit: '命中率',
      colCost: '折合费用',
      colRequests: '请求数',
      allProviders: '全部厂商',
      noModels: '当前时间范围内暂无模型使用记录。',
      sortHint: '点击表头排序',
    },
    anatomy: {
      eyebrow: '缓存降本账单',
      title: 'Token 构成剖析与缓存效率',
      subtitle: '可视化拆解 Prompt Caching 如何大幅压低真实 API 账单。',
      cacheRead: '缓存读取',
      cacheReadDesc: '复用上下文，享受最高 90% 价格折扣',
      promptInput: '新增输入',
      promptInputDesc: '未命中缓存的原始提示词输入',
      cacheWrite: '缓存写入',
      cacheWriteDesc: '首次写入厂商前缀缓存的上下文',
      completionOutput: '模型输出',
      completionOutputDesc: '生成的代码、文本与深度推理 Token',
      costImpactTitle: '提示词缓存省钱对比',
      uncachedListPrice: '无缓存原价账单',
      actualBilled: '折后真实花费',
      netSavings: '净省费用',
      discountLabel: '综合账单直降',
      cacheHitLabel: '全局提示词缓存命中率',
    },
    ecosystem: {
      toolsEyebrow: '工具生态',
      toolsTitle: '本地 AI 编程工具分布',
      toolsSubtitle: '跨 CLI 代理与 AI 编辑器的真实消耗排行。',
      scannedSources: '已扫描本地数据源',
      filesLabel: '个日志',
      eventsLabel: '条记录',
      foundBadge: '已发现',
      notFoundBadge: '未检测到',
      sessionsShort: '次会话',
      favoriteModel: '常用模型',
      projectsEyebrow: '赛博修仙功德榜',
      projectsTitle: '高耗能项目修仙境界榜',
      projectsSubtitle: '按 Token 炼化总量授予赛博修仙境界的本地工作区与仓库。',
      maskedNotice: '已启用隐私脱敏，项目名自动替换为匿名代号',
      lastActive: '最近活跃',
      noProjects: '当前时间范围内暂无项目记录。',
    },
    circadian: {
      eyebrow: '昼夜节律',
      title: '7 × 24 小时编程生物钟矩阵',
      subtitle: '气泡大小与亮度映射每小时 Token 密度，一眼看穿你是深夜炼丹师还是晨型工匠。',
      nightZoneLabel: '深夜高能区 (22:00–04:00)',
      peakHour: '峰值时段',
      peakDay: '最燃星期',
      nightOwlIndex: '熬夜指数',
      afterTenPm: '消耗于 22:00–04:59',
      weekendShare: '周末占比',
      insightsTitle: '核心行为洞察',
      tooltipRequests: '次请求',
      quietHour: '安静时段',
    },
    empty: {
      title: '当前时间范围内未检测到本机 AI 编程日志',
      subtitle:
        'TokenGlass 已扫描 Claude Code、Codex CLI、Cursor、Gemini CLI、OpenCode 与 Cline 的标准本机路径。你可以放宽时间范围、切换到 365 天演示数据，或导入 JSON 快照。',
      checkedPaths: '已检测的本地路径',
      tryDemo: '体验 365 天演示数据',
      importSnapshot: '导入 JSON 快照',
      noToolsFound: '匹配 0 条记录',
    },
    shareBanner: {
      eyebrow: '一键生成分享卡片',
      title: '把你的 AI Token 账单做成热敏小票、年度封面或 GitHub 卡片',
      subtitle: '4 款设计师模板 · 支持 16:9 / 1:1 / 4:5 / 9:16 高清 2x PNG 导出与纯 SVG 嵌入',
    },
    footer: {
      privacyStatement: '100% 纯本地运行 · 仅解析用量元数据 · 绝不读取提示词与业务源码',
      copyCmd: 'npx -y github:lida408/tokenglass',
      copied: '已复制!',
      generatedAt: '生成时间',
      dedupedNote: '去重后共 {deduped} 条事件',
    },
  },
};

export function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`,
  );
}
