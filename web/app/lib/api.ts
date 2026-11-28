/**
 * 设置域与概览的 API 客户端（规格 §8.4）。
 *
 * 全部 JSON；错误统一是 {ok:false, error:{code, message}}。这里只做一件事：
 * 把 HTTP 形状翻成 TypeScript 类型，把非 2xx 变成 HttpError，别处不再手工拼 URL。
 */

import type { SubscriptionSkip } from "./skips";

export type SectionName =
  | "javdb"
  | "list_registry"
  | "qbittorrent"
  | "jellyfin"
  | "mteam"
  | "ai_translation"
  | "telegram"
  | "app";

/** 敏感字段对外的唯一形态：有没有值 + 一段掩码，原文永不出现在前端。 */
export type Masked = {
  configured: boolean;
  masked: string;
};

export type LastTest = {
  at: string;
  ok: boolean;
  error?: string;
  /** javdb 的测试读到过的登记清单 id：门禁「清单验读」的凭据（其他节缺省）。 */
  list_id?: string;
};

export type ListEntry = {
  /** JavDB 清单 id：实测是 6 字符 nanoid 字符串（#16），不是整数。 */
  list_id: string;
  purpose: "want_watch" | "want_watch_zh";
  name: string;
};

export type SectionState = {
  configured: boolean;
  enabled?: boolean;
  revision: string;
  data: Record<string, unknown>;
  last_test?: LastTest | null;
};

export type ConfigSnapshot = {
  ok: boolean;
  initialized: boolean;
  /** 门禁的第二半：媒体库目录在这台机器上可见（P4-2）。 */
  media_root_visible: boolean;
  sections: Record<SectionName, SectionState>;
};

export type TestResult = {
  /** 测试结论，不是 HTTP 信封：false 时看 code。 */
  ok: boolean;
  code?: string;
  detail?: string;
  duration_ms: number;
  /** javdb 测试实际读到的登记清单 id（没读清单时缺省）。 */
  list_id?: string;
};

/**
 * 通知事件的键（规格 §5.6）。设置里的四个布尔开关与它对上：
 * 事件名同时是 side_effect 的 target_key 前缀（"<event>:<infohash>"）。
 */
export type NotifyEvent =
  | "download_started"
  | "filed"
  | "processing_failed"
  | "download_stalled";

/** 事件 → 开关列：侧效应队列与「需要人工」区据此说清「哪个通知没发出去」。 */
export const notifyEventLabels: Record<NotifyEvent, string> = {
  download_started: "下载开始",
  filed: "入库完成",
  processing_failed: "加工失败",
  download_stalled: "下载停滞",
};

/** target_key 的第一段就是事件名（filed:<infohash>）；不认识的事件名回空串。 */
export function notifyEventOf(targetKey: string): NotifyEvent | "" {
  const event = targetKey.split(":")[0];
  // Object.hasOwn 而不是 `in`：后者会认 "constructor" / "toString" 这类原型键，
  // 于是一个脏 target_key 会渲染成「发 Telegram · undefined」。
  return Object.hasOwn(notifyEventLabels, event) ? (event as NotifyEvent) : "";
}

/** JavDB 清单探测结果里的一张清单：id 是身份，name 只是快照。 */
export type JavDBList = {
  id: string;
  name: string;
  is_default: boolean;
  movies_count: number;
};

/** App 收藏里的一位演员（规格 §8.4 的「从 App 收藏导入」，#50）。 */
export type CollectedActress = {
  /** 上游的演员 id：订阅身份就是这个（不是名字，名字只是快照）。 */
  id: string;
  name: string;
  videos_count: number;
  /** 上游的性别码：0 = 女优，1 = 男优（实测，原样透出；详情端点没有这个字段）。 */
  gender: number;
  /** 订阅表里有没有她——服务端算的，导入面板据此把已订的置灰。 */
  subscribed: boolean;
};

export type CollectedActresses = {
  ok: boolean;
  actresses: CollectedActress[];
  /** 收藏超过页数上限（20 页 × 10 位）时为 true：面板据此说「只列到前 200 位」。 */
  truncated: boolean;
};

export type Overview = {
  ok: boolean;
  initialized: boolean;
  paused: boolean;
  counts: {
    downloading: number;
    processing: number;
    finished: number;
    /** 全部版本都失败的任务数：与 `?state=failed` 同一口径，不等于「需要人工」的行数。 */
    failed: number;
  };
  loops: Record<
    "poll" | "reconcile" | "sidefx" | "subscription",
    {
      last_run_at: string | null;
      last_ok: boolean | null;
      /** 最近一次成功的时间：连败判据（LoopStalled 看它，不看 last_run）。 */
      last_success_at: string | null;
      /** 本轮起跑时间；null = 没在跑。进程内状态，重启即「还没跑过」。 */
      running_since: string | null;
      /** 本进程累计迭代；门禁没开、抢锁抢输的轮次不算。 */
      iterations: { ok: number; error: number };
    }
  >;
};

/** 订阅区的一行（规格 §6.4/§8.4，GLOSSARY「女优订阅」）。 */
export type Subscription = {
  id: number;
  /** 演员快照：名字来自上游，gender/avatar_url 等刮削补（建订阅时是空的）。 */
  actor: { javdb_actor_id: string; name: string; avatar_url: string; gender: string };
  /** 上一轮见过的最晚发行日（`YYYY-MM-DD`）；空串＝不知道，不编今天。 */
  watermark_date: string;
  /** 回看窗口天数（默认 30）：让「出水时还没磁力」的作品下一轮仍被看见。 */
  lookback_days: number;
  /** 回灌设置的取数下界；null＝没在回灌。 */
  backfill_from: string | null;
  enabled: boolean;
  /** 「带来 N 部」：任务表里由这条订阅发现的任务数。 */
  tasks_count: number;
  /** 这批里还有版本在等加种（add_pending）的条数。 */
  pending_count: number;
  /**
   * 「还有 N 部待入队」：回看窗口里已发现、被每轮限量留在门外的作品数（§6.4）。
   *
   * 与 `pending_count` 不是一回事：那个数已入队的版本，这个数还没入队的作品。
   * 它由订阅循环每轮末尾置数（不落库），所以重启后第一个轮次之前读到的 0 是
   * 「还没跑过」——两种情况面板都不显示这一句。
   */
  deferred_count: number;
};

export type SubscriptionList = {
  ok: boolean;
  actresses: Subscription[];
};

/**
 * 「最近被排掉的」（规格 §8.2/§8.4，GLOSSARY「跳过」）：订阅筛子排掉的、30 天内还没被
 * 收下的作品。已收下的不进这个列表——它们已经不是被排掉的，而是待办。
 */
export type SubscriptionSkips = {
  ok: boolean;
  skips: SubscriptionSkip[];
};

/**
 * 「最近被排掉的」一行：形状（含三条判据的名字）定义在 `lib/skips.ts`——那块折叠格的
 * 文案与类型放在同一处，免得两边各写一份判据词表。
 */
export type { SubscriptionSkip } from "./skips";

/** 「收下」的回执（§8.4）：outcome ∈ accepted / no_magnet。 */
export type SubscriptionAccept = {
  ok: boolean;
  movie_id: string;
  outcome: string;
};


/**
 * 回灌的两种请求形状（规格 §8.4）：{days} 或 {all:true}，二选一。
 *
 * `days` 要大于回看窗口（否则是空操作，服务端 400）；`all` 是「翻到她最早的作品」。
 */
export type SubscriptionBackfillBody = { days: number } | { all: true };

/** 添加订阅的回执：outcome=duplicate 是幂等放行（同一位女优第二次添加）。 */
export type SubscriptionWrite = {
  ok: boolean;
  outcome: string;
  actress: Subscription;
};

/**
 * 启停的回执：outcome 说的是「它现在是什么状态」，不是「这条订阅是怎么来的」。
 *
 * 与 `SubscriptionWrite` 分开是刻意的：那边的 outcome 是 created / duplicate，
 * 这边是 enabled / disabled——同一个字段装两套词，读的人迟早会问「enabled 是什么意思」。
 */
export type SubscriptionToggle = {
  ok: boolean;
  outcome: "enabled" | "disabled";
  actress: Subscription;
};

/** 版本状态：四个值是规格 §3 的完整集合（任务级状态由视图聚合，名字相同）。 */
export type TaskState = "downloading" | "processing" | "finished" | "failed";

/** 一条版本（面板 chip 与抽屉列表）。 */
export type TaskVersion = {
  infohash: string;
  /** 四个来源与后端 CHECK 同一套词：清单磁力、M-Team 私种、手工登记（#39）、补录（#43）。 */
  source: "javdb_magnet" | "mteam_torrent" | "manual" | "backfill";
  delivery: "magnet" | "torrent" | "none";
  /** best-effort 展示标签（如「中文」），空串表示没有可展示的标签。 */
  label: string;
  status: TaskState;
  /** 失败发生在哪一步（仅 failed 时有值）。 */
  error_phase?: "downloading" | "scrape" | "organize";
  error_reason?: string;
  /** 已落库、还没加种（崩溃自愈的中间态）。 */
  add_pending: boolean;
  /** 加种成功后置起，等旁路循环删清单项。 */
  list_removal_pending: boolean;
  /** 下一次取数不许复用元数据（人工「强制重刮」置起，取数成功后清掉）。 */
  force_rescrape: boolean;
  attempts: number;
  created_at: string;
  updated_at: string;
};

/** 任务行：一行一任务，版本以小 chip 展示。 */
export type TaskRow = {
  movie_id: string;
  number: string;
  list_id: string;
  /** 空串表示这个任务还没有版本（正常流程不会出现）。 */
  state: TaskState | "";
  versions: TaskVersion[];
  created_at: string;
  updated_at: string;
};

export type TaskEvent = {
  id: number;
  movie_id: string;
  infohash?: string;
  kind: "state_change" | "side_effect" | "alert" | "manual_retry";
  from_state?: string;
  to_state?: string;
  phase?: string;
  reason: string;
  /** 结构化附注：人工重试把旧 raw_snapshot 的对比基准留在这里（规格 P13-3）。 */
  detail?: Record<string, unknown>;
  at: string;
};

export type TaskList = {
  ok: boolean;
  tasks: TaskRow[];
  page: number;
  /** 同筛选条件下的总条数：面板说「共 N 条」并关掉最后一页的「下一页」。 */
  total: number;
  page_size: number;
};

export type TaskDetail = {
  ok: boolean;
  task: TaskRow;
  events: TaskEvent[];
};

/** 一次重试对一条版本的结局（规格 §6.1 人工重试行）。 */
export type TaskRetryAction = "reset_processing" | "readded" | "skipped" | "failed";

export type TaskRetryOutcome = {
  infohash: string;
  action: TaskRetryAction;
  from_state: TaskState;
  to_state: TaskState;
  /** 给人看的一句话：被拒、加种失败、重新加种成功都在这里说清。 */
  reason: string;
  /** 下一次取数不复用元数据（强制重刮）。 */
  force_rescrape: boolean;
};

/** 逐版结果：一条任务可以有多条版本，各走各的分支。 */
export type TaskRetryResult = {
  ok: boolean;
  movie_id: string;
  force: boolean;
  results: TaskRetryOutcome[];
};

/** 副作用的三种 kind（规格 §4.2）。 */
export type SideEffectKind = "list_removal" | "jellyfin_refresh" | "notify";

/** 手工登记的回执（GLOSSARY「手工登记」）：outcome 是后端的登记结局。 */
export type ManualRegistration = {
  ok: boolean;
  movie_id: string;
  infohash: string;
  number: string;
  outcome: "added" | "adopted" | "already_tracked" | "deferred" | "duplicate";
  /** deferred / duplicate 时给人看的那句话。 */
  message?: string;
};

/** 「未补录目录」的一行（GLOSSARY「补录」）：媒体库里的旧目录，任务表还没有它的番号。 */
export type BackfillDir = {
  number: string;
  /** 目录里的视频文件数：0 的目录进不了列表（没有可登记的版本）。 */
  videos: number;
  bytes: number;
};

export type BackfillScan = {
  ok: boolean;
  dirs: BackfillDir[];
};

/** 补录的回执（GLOSSARY「补录」）：duplicate = 番号已有任务，幂等放行零写入。 */
export type BackfillResult = {
  ok: boolean;
  movie_id: string;
  number: string;
  outcome: "backfilled" | "duplicate";
  versions: number;
  message?: string;
};

/** 副作用队列的两个筛选（规格 §8.4）：pending = 排队中，stuck = 驻留（需人工）。 */
export type SideEffectState = "pending" | "stuck";

/** 一条待办：面板的「需要人工」区与底部副作用队列读它。 */
export type SideEffect = {
  id: number;
  kind: SideEffectKind;
  /** list_removal 是 "<list_id>:<movie_id>"，jellyfin_refresh 是 movie_id，notify 是 "<event>:<infohash>"。 */
  target_key: string;
  /** 入箱时写的上下文（番号/标签/清单 id）：面板用它说清这一条在做什么。 */
  payload: Record<string, unknown>;
  attempts: number;
  last_error?: string;
  next_attempt_at: string | null;
  /** 驻留＝需人工（done_at IS NULL 且 next_attempt_at 为 NULL）。 */
  stuck: boolean;
  /**
   * 入箱时间：面板拿它说「最早 N 天前」。
   * 迁移前入箱的老行是 null，比本项目旧的部署根本不发这个键——两种都是「不知道」，都不说年龄。
   */
  created_at?: string | null;
};

export type SideEffectList = {
  ok: boolean;
  side_effects: SideEffect[];
};

/** 「需要人工」区的一行（任务侧）：失败（phase + reason）或停滞。 */
export type AttentionItem = {
  movie_id: string;
  number: string;
  infohash: string;
  /** 版本的来源与标签：一部作品两个版本同时出事时，行上要能分辨是哪一条。 */
  source: TaskVersion["source"];
  label: string;
  /** 仅失败行有值：失败发生在哪一步。 */
  phase?: "downloading" | "scrape" | "organize";
  reason: string;
  at: string;
};

export type Attention = {
  ok: boolean;
  failed: AttentionItem[];
  stalled: AttentionItem[];
  incomplete: IncompleteItem[];
  /** 每半上限 50 行；被截断时面板写「50+」，不把 50 说成总量。 */
  failed_truncated: boolean;
  stalled_truncated: boolean;
  incomplete_truncated: boolean;
};

/** 缺的那一面（#42）：机器名与后端 task.missing_faces、copy.ts 的文案同一套词。 */
export type MissingFace = "images" | "actors" | "outline" | "title_zh";

/** IncompleteItem 是「待补齐」区的一行：一个任务 + 它缺的那几面（无 infohash/source：缺口是任务级的）。 */
export type IncompleteItem = {
  movie_id: string;
  number: string;
  missing_faces: MissingFace[];
  updated_at: string;
};

/** autorun 改写的前后对比：GET 只读预览，POST 是人工确认后的落地。 */
export type AutorunPlan = {
  ok: boolean;
  /** 完整命令串，不截断：向导要原样给人对比。 */
  before: string;
  after: string;
  /** 现值已含本项目回调 → 跳过不改（幂等）。 */
  skip: boolean;
  changed: boolean;
  /** qbt 的 autorun 开关现值：关着的话命令写了也不会跑。 */
  enabled: boolean;
  warning?: string;
  applied: boolean;
};

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }

  get isRevisionConflict(): boolean {
    return this.code === "revision_conflict";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  const body = (await response.json().catch(() => null)) as
    | { error?: { code?: string; message?: string } }
    | null;

  // 非 JSON 只可能是中间层接的：但「哪一种病」要分开诊——
  // 200 + 登录页是 authelia 的会话过期，治法是重登后刷新；
  // 非 200（502/503）是网关或上游暂时没回话，重登没用，等一等再刷新。
  // 以前两者同诊（gateway_html），于是上游 502 被教去登录，白白重登一次。
  if (!body) {
    throw new HttpError(
      response.status,
      response.ok ? "gateway_auth" : "gateway_bad",
      response.ok
        ? "网关返回的是登录页，不是数据"
        : `网关返回了 HTTP ${response.status}，不是数据`,
    );
  }

  if (!response.ok) {
    throw new HttpError(
      response.status,
      body.error?.code ?? `http_${response.status}`,
      body.error?.message ?? `请求失败（HTTP ${response.status}）`,
    );
  }
  return body as T;
}

/**
 * isGatewayAuthError 认出「不是应用说的，是前面那层网关说的」且要重登的那一类失败。
 *
 * 应用层没有鉴权（长期约束），登录页（200 + HTML）与 401/403 只可能来自网关。这类失败
 * 唯一有意义的动作是重登，不能靠重试同一个请求。
 */
export function isGatewayAuthError(error: unknown): boolean {
  if (!(error instanceof HttpError)) return false;
  return error.code === "gateway_auth" || error.status === 401 || error.status === 403;
}

/**
 * isGatewayBadError 认出网关的另一种死法：上游没回话（502/503/504）或网关回了非 JSON。
 *
 * 应用自己只会说 200/400/429/500（JSON 信封），这三档状态码只可能出自中间层。
 * 治法与登录页相反：会话没失效，重登是白跑一趟，稍等再刷新才有意义。
 */
export function isGatewayBadError(error: unknown): boolean {
  if (!(error instanceof HttpError)) return false;
  return (
    error.code === "gateway_bad" ||
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504
  );
}

export const api = {
  config: () => request<ConfigSnapshot>("/api/config"),

  /** 部分字段 + revision：省略＝不改，敏感字段空串＝不改。 */
  save: (name: SectionName, patch: Record<string, unknown>) =>
    request<SectionState>(`/api/config/${name}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  test: (name: SectionName) =>
    request<TestResult>(`/api/config/${name}/test`, { method: "POST" }),

  overview: () => request<Overview>("/api/overview"),

  /** 面板任务表：一行一任务，带版本摘要（规格 §8.4）。 */
  tasks: (params: { state?: TaskState; q?: string; page?: number } = {}, init?: RequestInit) => {
    const search = new URLSearchParams();
    if (params.state) search.set("state", params.state);
    if (params.q) search.set("q", params.q);
    if (params.page) search.set("page", String(params.page));
    const query = search.toString();
    return request<TaskList>(`/api/tasks${query ? `?${query}` : ""}`, init);
  },

  /** 抽屉数据：任务 + 版本列表 + 最近事件。 */
  task: (movieID: string) => request<TaskDetail>(`/api/tasks/${encodeURIComponent(movieID)}`),

  /**
   * 人工重试（规格 §6.1 人工重试行）：force=false 是「重试」，force=true 是「强制重刮」。
   * 版本侧的结局（被拒、加种失败）是 200 里的逐版结果，不是 HTTP 错误。
   */
  /**
   * 重试 / 强制重刮。infohashes 为空就是整个任务（抽屉用），
   * 给了就只动这几条（面板的行是版本组，按钮写几条就只动几条）。
   */
  retryTask: (movieID: string, force = false, infohashes?: string[]) =>
    request<TaskRetryResult>(`/api/tasks/${encodeURIComponent(movieID)}/retry`, {
      method: "POST",
      body: JSON.stringify(infohashes?.length ? { force, infohashes } : { force }),
    }),

  /** 「需要人工」区的任务侧两半：失败版本与停滞下载（规格 §8.2）。 */
  attention: () => request<Attention>("/api/attention"),

  /** 副作用队列；不传 state 即全部未完成（规格 §8.4）。 */
  sideEffects: (state?: SideEffectState) =>
    request<SideEffectList>(`/api/side-effects${state ? `?state=${state}` : ""}`),

  /** 人工重发：清驻留、重排；执行仍归 sidefx 循环。 */
  retrySideEffect: (id: number) =>
    request<{ ok: boolean; side_effect: SideEffect }>(`/api/side-effects/${id}/retry`, {
      method: "POST",
    }),

  /** 探测用户自建的清单（向导「读取已有清单」）。 */
  javdbLists: () => request<{ ok: boolean; lists: JavDBList[] }>("/api/javdb/lists"),

  /** 读 qbt 的 autorun 现值并算出共存改写（不改上游）。 */
  qbtAutorunPlan: () => request<AutorunPlan>("/api/qbittorrent/autorun"),

  /** 确认后把改写落到 qbt：只写 autorun_program。 */
  qbtAutorunApply: () =>
    request<AutorunPlan>("/api/qbittorrent/autorun", { method: "POST" }),

  /** 代建一张清单（向导「一键创建」），返回新清单 id。 */
  javdbCreateList: (name: string, description?: string) =>
    request<{ ok: boolean; id: string; name: string }>("/api/javdb/lists", {
      method: "POST",
      body: JSON.stringify({ name, description }),
    }),

  /** 手工登记：贴磁力 + JavDB 链接，不经清单轮询直接建任务加种（GLOSSARY）。 */
  manualRegister: (magnet: string, javdbUrl: string) =>
    request<ManualRegistration>("/api/manual-tasks", {
      method: "POST",
      body: JSON.stringify({ magnet, javdb_url: javdbUrl }),
    }),

  /** 补录扫描：媒体库里的旧目录 ∧ 任务表无此番号（GLOSSARY「补录」）。 */
  backfillScan: () => request<BackfillScan>("/api/backfill/scan"),

  /** 订阅区列表：只列已订阅的女优（上游没有搜名字的端点，所以没有搜索框）。 */
  subscriptions: () => request<SubscriptionList>("/api/subscriptions"),

  /**
   * App 收藏的演员名单（#50）：**需 token**，没保存就 400 并写明原因。
   * 已订阅的那几位带 subscribed=true；没有搜索端点（上游不提供，§13）。
   */
  collectedActresses: () => request<CollectedActresses>("/api/javdb/collected-actors"),

  /** 添加订阅：贴女优 id 或女优页链接，二选一（服务端解析 id 并 upsert actor）。 */
  addSubscription: (input: { actress_id: string } | { javdb_url: string }) =>
    request<SubscriptionWrite>("/api/subscriptions", {
      method: "POST",
      body: JSON.stringify(input),
    }),

  /** 启停：停用只停追新，已建任务照走完。 */
  setSubscriptionEnabled: (id: number, enabled: boolean) =>
    request<SubscriptionToggle>(`/api/subscriptions/${id}/${enabled ? "enable" : "disable"}`, {
      method: "POST",
    }),

  /** 回灌 N 天：把取数下界往回拨，回执给 backfill_from。 */
  backfillSubscription: (id: number, body: SubscriptionBackfillBody) =>
    request<{ ok: boolean; backfill_from: string | null }>(`/api/subscriptions/${id}/backfill`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  /** 「最近被排掉的」：最近 30 天被筛子排掉、还没被收下的作品（GLOSSARY「跳过」）。 */
  subscriptionSkips: (id: number) =>
    request<SubscriptionSkips>(`/api/subscriptions/${id}/skips`),

  /** 收下（GLOSSARY「收下」）：把一条跳过转成正常待办，重复收下幂等。 */
  acceptSubscriptionSkip: (id: number, skipID: number) =>
    request<SubscriptionAccept>(`/api/subscriptions/${id}/skips/${skipID}/accept`, {
      method: "POST",
    }),

  /** 一键补录：删旧 NFO、现有视频原地入库，重刮由流水线接着做（GLOSSARY「补录」）。 */
  backfill: (number: string) =>
    request<BackfillResult>("/api/backfill", {
      method: "POST",
      body: JSON.stringify({ number }),
    }),
};
