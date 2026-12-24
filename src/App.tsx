import {
  useId,
  useEffect,
  useMemo,
  useRef,
  useState,
  type SetStateAction,
} from "react";
import {
  Search,
  RefreshCw,
  Power,
  Star,
  Download,
  LoaderCircle,
  Sun,
  Moon,
  ArrowUpRight,
  Layers3,
  PackageOpen,
} from "lucide-react";
import { createPortal } from "react-dom";
import { descriptionText } from "./augment-description";
import { GameIcon as Icon } from "./components/GameIcon";
import { AugmentEncyclopedia } from "./components/AugmentEncyclopedia";
import { Button } from "./components/ui/button";
import {
  championTiers,
  basicSkillPriority,
  sameDataPatch,
  matches,
  summaryAugmentsByRarity,
  summaryBuild,
  rankedChampionItems,
} from "./ui-model";
import { validRate } from "../server/normalize";
const pct = (n: any) =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1
    ? `${(n * 100).toFixed(2)}%`
    : "—";
const dateTime = (value: any) =>
  value && !Number.isNaN(Date.parse(value))
    ? new Date(value).toLocaleString("ko-KR")
    : "미기록";
const count = (n: any) => (typeof n === "number" ? n.toLocaleString() : "—");
function AugmentName({
  augment: a,
  compact,
  offline = false,
}: {
  augment: any;
  compact: boolean;
  offline?: boolean;
}) {
  const tooltipId = useId();
  const anchor = useRef<HTMLElement | null>(null);
  const [position, POSITION] = useState<{
    left: number;
    top: number;
    above: boolean;
    maxHeight: number;
  } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const text = descriptionText(a.tooltip) || descriptionText(a.description);
  const clearHide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  };
  const hide = () => {
    clearHide();
    hideTimer.current = setTimeout(() => POSITION(null), 150);
  };
  useEffect(() => () => clearHide(), []);
  useEffect(() => {
    if (!position) return;
    const close = (event: Event) => {
      if (
        event.target instanceof Element &&
        event.target.closest(".augment-tooltip")
      )
        return;
      if (event.type === "scroll" && anchor.current) {
        const rect = anchor.current.getBoundingClientRect();
        if (
          Math.abs(
            (position.above ? rect.top - 8 : rect.bottom + 8) - position.top,
          ) < 1
        )
          return;
      }
      POSITION(null);
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [position]);
  function show(element: HTMLElement) {
    anchor.current = element;
    clearHide();
    const rect = element.getBoundingClientRect();
    const width = Math.min(offline ? 420 : 360, window.innerWidth - 24);
    const belowSpace = window.innerHeight - rect.bottom - 20;
    const aboveSpace = rect.top - 20;
    const above = belowSpace < 260 && aboveSpace > belowSpace;
    POSITION({
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      top: above ? rect.top - 8 : rect.bottom + 8,
      above,
      maxHeight: Math.max(48, Math.min(260, above ? aboveSpace : belowSpace)),
    });
  }
  return (
    <>
      <div
        className="augment-name augment-tooltip-trigger"
        tabIndex={0}
        aria-describedby={position ? tooltipId : undefined}
        onMouseEnter={(e) => show(e.currentTarget)}
        onMouseLeave={hide}
        onFocus={(e) => show(e.currentTarget)}
        onBlur={() => {
          clearHide();
          POSITION(null);
        }}
        onClick={(e) => show(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            clearHide();
            POSITION(null);
            e.stopPropagation();
          }
        }}
      >
        <Icon
          url={a.iconUrl}
          name={a.name ?? String(a.id)}
          size={compact ? 36 : 38}
        />
        <div>
          {a.name ?? a.id}
          {!compact && (
            <small className={a.rarityName}>
              {a.rarityDisplayName ?? a.rarityName}
            </small>
          )}
        </div>
      </div>
      {position &&
        createPortal(
          <div
            role="tooltip"
            id={tooltipId}
            className="augment-tooltip"
            style={{
              left: position.left,
              top: position.top,
              maxHeight: position.maxHeight,
              transform: position.above ? "translateY(-100%)" : undefined,
            }}
            onMouseEnter={clearHide}
            onMouseLeave={hide}
          >
            <strong>{a.name ?? a.id}</strong>
            <p>
              {text ||
                (offline
                  ? "저장된 한국어 설명이 없습니다."
                  : "저장된 설명이 없습니다. 증강 도감에서 설명을 받을 수 있습니다.")}
            </p>
            {text && /\?|@[\w.]+@/.test(text) && (
              <small>일부 수치는 API에서 제공하지 않습니다.</small>
            )}
            {a.descriptionVersion && (
              <small>설명 데이터 {a.descriptionVersion}</small>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
export function AugmentTable({
  augments,
  compact = false,
  empty,
  offline = false,
  showDescription = true,
}: {
  offline?: boolean;
  showDescription?: boolean;
  augments: any[];
  compact?: boolean;
  empty: string;
}) {
  return (
    <div className={"table-wrap" + (compact ? " compact-augments" : "")}>
      <table>
        <thead>
          <tr>
            <th>추천</th>
            <th>증강</th>
            {!compact && (
              <>
                {!offline && <th>승률</th>}
                <th>표본</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {augments.map((a) => (
            <tr key={a.id}>
              <td>
                <span className={"rank " + (a.stats?.rank <= 3 ? "top" : "")}>
                  {a.stats?.rank ?? "—"}
                </span>
              </td>
              <td>
                {showDescription ? (
                  <AugmentName augment={a} compact={compact} offline={offline} />
                ) : (
                  <div className="augment-name">
                    <Icon url={a.iconUrl} name={a.name ?? String(a.id)} size={36} />
                    <span>{a.name ?? a.id}</span>
                  </div>
                )}
              </td>
              {!compact && (
                <>
                  {!offline && (
                    <td className="rate">{pct(validRate(a.stats))}</td>
                  )}
                  <td className="muted">{count(a.stats?.games)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!augments.length && <div className="empty-small">{empty}</div>}
    </div>
  );
}
export function OverviewAugments({
  augments,
  offline = false,
  showDescription = true,
}: {
  augments: any[];
  offline?: boolean;
  showDescription?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const gridId = useId();
  const groups = summaryAugmentsByRarity(augments);
  const canExpand = groups.some((group) => group.augments.length > 5);
  return (
    <section className="overview-augments" aria-labelledby="overview-augments">
      <h3 id="overview-augments">등급별 추천 증강</h3>
      <div className="overview-augment-grid" id={gridId}>
        {groups.map((group) => (
          <section key={group.rarity} aria-label={group.label}>
            <h4 className={group.rarity}>{group.label}</h4>
            <AugmentTable
              augments={group.augments.slice(0, expanded ? 10 : 5)}
              offline={offline}
              showDescription={showDescription}
              compact
              empty="저장된 증강 정보가 없습니다."
            />
          </section>
        ))}
      </div>
      {canExpand && (
        <div className="overview-augment-actions">
          <Button
            variant="outline"
            aria-expanded={expanded}
            aria-controls={gridId}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? "5개만 보기" : "등급별 10개 보기"}
          </Button>
        </div>
      )}
    </section>
  );
}
export function RecommendedItemRow({ items }: { items: any[] }) {
  return (
    <div className="overview-items recommended-item-row">
      {items.map((item, index) => (
        <span key={`${item.id}-${index}`}>
          <Icon
            url={item.iconUrl}
            name={item.name ?? String(item.id)}
            size={42}
          />
          <small className="overview-item-name">{item.name ?? item.id}</small>
        </span>
      ))}
    </div>
  );
}
function OverviewItems({ items }: { items: any[] }) {
  const [expanded, setExpanded] = useState(false);
  const rowsId = useId();
  return (
    <section className="overview-build" aria-label="추천 아이템">
      <div className="recommended-items-header">
        <h3>추천 아이템</h3>
        {items.length > 5 && (
          <Button
            variant="outline"
            aria-expanded={expanded}
            aria-controls={rowsId}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? "5개만 보기" : `${items.length}개 보기`}
          </Button>
        )}
      </div>
      <div id={rowsId}>
        {items.length ? (
          <>
            <RecommendedItemRow items={items.slice(0, 5)} />
            {expanded && <RecommendedItemRow items={items.slice(5)} />}
          </>
        ) : (
          <p className="muted">저장된 아이템 통계가 없습니다.</p>
        )}
      </div>
    </section>
  );
}
function ItemStatsTable({
  items,
  label,
  offline = false,
}: {
  items: any[];
  label: string;
  offline?: boolean;
}) {
  return (
    <section className="item-stats-group">
      <h3>{label}</h3>
      <div className="table-wrap">
        <table aria-label={label}>
          <thead>
            <tr>
              <th scope="col">아이템</th>
              <th scope="col">{offline ? "보유율" : "픽률"}</th>
              <th scope="col">승률</th>
              <th scope="col">경기 수</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <span className="item-stats-name">
                    <Icon
                      url={item.iconUrl}
                      name={item.name ?? String(item.id)}
                      size={32}
                    />
                    <span>{item.name ?? item.id}</span>
                  </span>
                </td>
                <td className="rate">{pct(item.stats?.pickRate)}</td>
                <td>{pct(validRate(item.stats))}</td>
                <td className="muted">{count(item.stats?.games)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ItemStatsPanel({
  items,
  boots,
  offline = false,
}: {
  items: any[];
  boots: any[];
  offline?: boolean;
}) {
  const [query, setQuery] = useState("");
  const matchesItem = (item: any) =>
    matches(item.name ?? String(item.id), query.trim());
  const visibleItems = items.filter(matchesItem);
  const visibleBoots = boots.filter(matchesItem);
  return (
    <div role="tabpanel" aria-label="아이템 통계">
      <div className="augment-search search">
        <Search size={16} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="아이템 이름이나 초성으로 검색"
          aria-label="아이템 검색"
        />
      </div>
      {visibleItems.length > 0 && (
        <ItemStatsTable items={visibleItems} label="아이템" offline={offline} />
      )}
      {visibleBoots.length > 0 && (
        <ItemStatsTable items={visibleBoots} label="신발" offline={offline} />
      )}
      {!visibleItems.length && !visibleBoots.length && (
        <div className="empty-small" role="status">
          {items.length || boots.length
            ? "검색 결과가 없습니다."
            : "저장된 아이템 통계가 없습니다."}
        </div>
      )}
    </div>
  );
}

export function BuildBoots({ boots }: { boots: any[] }) {
  return (
    <section className="build-boots" aria-label="신발">
      <h4>신발</h4>
      {boots.length ? (
        <div className="situational">
          {boots.map((item: any) => (
            <div title={item.name} key={item.id ?? item.name}>
              <Icon
                url={item.iconUrl}
                name={item.name ?? String(item.id)}
                size={42}
              />
              <small>{item.name ?? item.id}</small>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">저장된 신발 정보가 없습니다.</p>
      )}
    </section>
  );
}
function BuildPreparation({ build }: { build: any }) {
  const spellPairs = (build?.summonerSpells ?? [])
    .filter((row: any) => row.spells?.length)
    .slice(0, 2);
  const skills = basicSkillPriority(build?.skillOrders?.[0]?.skillKeys);
  return (
    <div className="build-preparation">
      <div className="preparation-spells">
        <h4>소환사 주문</h4>
        {spellPairs.length ? (
          <div className="spell-pairs">
            {spellPairs.map((pair: any, index: number) => (
              <div
                className="spell-pair"
                role="group"
                aria-label={`추천 주문 조합 ${index + 1}`}
                key={index}
              >
                {pair.spells.map((spell: any) => (
                  <span key={spell.id} title={spell.name}>
                    <Icon
                      url={spell.iconUrl}
                      name={spell.name ?? String(spell.id)}
                      size={32}
                    />
                    <small>{spell.name ?? spell.id}</small>
                  </span>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <p>저장된 주문 정보가 없습니다.</p>
        )}
      </div>
      <div className="preparation-skills">
        <h4>스킬 마스터 순서</h4>
        {skills.length ? (
          <ol className="level-skills" aria-label="기본 스킬 마스터 순서">
            {skills.map((skill, index) => (
              <li key={skill}>
                {index > 0 && <span aria-hidden="true">→</span>}
                <strong>{skill}</strong>
              </li>
            ))}
          </ol>
        ) : (
          <p>저장된 스킬 정보가 없습니다.</p>
        )}
      </div>
    </div>
  );
}
export function useSaved<T>(key: string, fallback: T) {
  const [v, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {}
  }, [key, v]);
  return [v, set] as const;
}
function usePreference<T>(key: string, fallback: T) {
  const [value, setValue] = useSaved<T>(key, fallback);
  const edited = useRef(false);
  const update = (next: SetStateAction<T>) => {
    edited.current = true;
    setValue(next);
  };
  const restore = (saved: T) => {
    if (!edited.current) setValue(saved);
  };
  return [value, update, restore] as const;
}
export default function App() {
  const [status, S] = useState<any>({});
  const [page, PAGE] = useState<"champions" | "encyclopedia">("champions");
  const activePage = useRef(page);
  activePage.current = page;
  const encyclopediaSearch = useRef<HTMLInputElement>(null);
  const [champs, C] = useState<any[]>([]);
  const [descriptionData, DESCRIPTIONS] = useState<any>({ data: [] });
  const [id, I] = useState<number | null>(null);
  const [theme, THEME, restoreTheme] = usePreference<"dark" | "light">(
    "theme",
    "dark",
  );
  useEffect(() => {
    document.documentElement.dataset.theme =
      theme === "light" ? "light" : "dark";
  }, [theme]);
  const [tab, T] = useState("summary");
  const [favs, F, restoreFavorites] = usePreference<number[]>("favorites", []);
  const [recent, R, restoreRecent] = usePreference<number[]>("recent", []);
  const [q, Q] = useState("");
  const [aq, AQ] = useState("");
  const [rarity, RR, restoreRarity] = usePreference("rarity", "all");
  const [sort, SS, restoreSort] = usePreference("sort", "rank");
  const [detail, D] = useState<any>(null);
  const [downloading, DOWNLOADING] = useState<number | null>(null);
  const downloadLock = useRef(false);
  const [busy, B] = useState(false);
  const [catalogLoading, SETCATALOGLOADING] = useState(false);
  const [error, E] = useState("");
  const [notice, N] = useState("");
  const [managementOpen, MANAGEMENT] = useState(false);
  const [editingKey, EDITKEY] = useState(false);
  const [keyInput, KEYINPUT] = useState("");
  const [savingKey, SAVINGKEY] = useState(false);
  const [hiddenJob, HIDEJOB] = useState("");
  const [ended, END] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [settingsError, SETTINGSERROR] = useState("");
  const [settingsReadRetry, RETRYSETTINGS] = useState(0);
  const [settingsSaveRetry, RETRYSAVE] = useState(0);
  const [settingsSavingFailed, SAVEFAILED] = useState(false);
  const [checkFailed, CHECKFAILED] = useState(false);
  const [detailError, DETAILERROR] = useState("");
  const [detailRetry, RETRYDETAIL] = useState(0);
  const detailRequest = useRef(0);
  const [settingsReady, SETTINGS] = useState(false);
  const savedSettings = useRef("");
  const selection = useRef(id);
  selection.current = id;
  useEffect(() => {
    if (
      !notice ||
      !/완료|확인했습니다|다시 받습니다/.test(notice) ||
      /실패|중단|끊어|오프라인/.test(notice)
    )
      return;
    const timer = setTimeout(() => N(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (status.job?.running) {
      HIDEJOB("");
      return;
    }
    if (status.job?.message !== "전체 증강 캐시 완료") return;
    const timer = setTimeout(() => HIDEJOB(status.job.message), 4000);
    return () => clearTimeout(timer);
  }, [status.job?.running, status.job?.message]);
  async function api(url: string, body?: object) {
    const r = await fetch(
      "/api" + url,
      body
        ? {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Session-Token": status.token,
            },
            body: JSON.stringify(body),
          }
        : undefined,
    );
    const d = await r.json();
    if (!r.ok) throw Error(d.error ?? "요청에 실패했습니다.");
    return d;
  }
  async function refresh() {
    const [s, c, descriptions] = await Promise.all([
      api("/status"),
      api("/champions"),
      api("/augment-descriptions"),
    ]);
    DESCRIPTIONS(descriptions);
    S(s);
    C(c);
  }
  useEffect(() => {
    void refresh().catch(() =>
      E("로컬 서버에 연결할 수 없습니다. 실행.cmd를 다시 실행하세요."),
    );
    const key = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        (activePage.current === "encyclopedia"
          ? encyclopediaSearch.current
          : input.current
        )?.focus();
      }
      if (e.key === "Escape") {
        input.current?.blur();
        Q("");
        AQ("");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!status.token) return;
    let active = true;
    SETTINGS(false);
    SETTINGSERROR("");
    void api("/settings")
      .then((value) => {
        if (!active) return;
        if (value) {
          if (value.theme === "light" || value.theme === "dark")
            restoreTheme(value.theme);
          restoreFavorites(value.favorites);
          restoreRecent(value.recent);
          restoreRarity(value.rarity);
          restoreSort(value.sort);
          savedSettings.current = JSON.stringify(value);
        }
        SETTINGS(true);
      })
      .catch(() => {
        if (active)
          SETTINGSERROR(
            "설정을 불러오지 못했습니다. 현재 선택은 브라우저에 유지되며 파일 저장은 재시도 후 재개됩니다.",
          );
      });
    return () => {
      active = false;
    };
  }, [status.token, settingsReadRetry]);
  useEffect(() => {
    if (!settingsReady || !status.token) return;
    const value = {
      champion: null,
      theme,
      tab: "summary",
      favorites: favs,
      recent,
      rarity,
      sort,
    };
    const encoded = JSON.stringify(value);
    if (encoded === savedSettings.current) return;
    const timer = setTimeout(
      () =>
        void api("/settings", value)
          .then(() => {
            savedSettings.current = encoded;
            SAVEFAILED(false);
          })
          .catch(() => SAVEFAILED(true)),
      300,
    );
    return () => clearTimeout(timer);
  }, [
    settingsReady,
    settingsSaveRetry,
    status.token,
    theme,
    favs,
    recent,
    rarity,
    sort,
  ]);
  useEffect(() => {
    if (!status.token) return;
    void api("/check", {})
      .then(() => {
        CHECKFAILED(false);
        return refresh();
      })
      .catch(() => {
        CHECKFAILED(true);
        void refresh().catch(() => {});
      });
  }, [status.token]);
  useEffect(() => {
    const request = ++detailRequest.current;
    let active = true;
    DETAILERROR("");
    if (!id) {
      D(null);
      return;
    }
    void api("/champions/" + id)
      .then((value) => {
        if (
          active &&
          request === detailRequest.current &&
          selection.current === id
        )
          D(value);
      })
      .catch((error) => {
        if (
          active &&
          request === detailRequest.current &&
          selection.current === id
        )
          DETAILERROR(error.message);
      });
    return () => {
      active = false;
    };
  }, [id, status.job?.done, detailRetry]);
  useEffect(() => {
    if (!status.job?.running) return;
    const t = setInterval(
      () =>
        void refresh().catch(() =>
          N("서버 연결이 끊어졌습니다. 기존 화면은 유지됩니다."),
        ),
      1800,
    );
    return () => clearInterval(t);
  }, [status.job?.running]);
  async function action(fn: () => Promise<void>) {
    B(true);
    E("");
    try {
      await fn();
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
      await refresh().catch(() => {});
    }
  }
  async function downloadCatalog() {
    SETCATALOGLOADING(true);
    try {
      await action(async () => {
        const result = await api("/catalog", {});
        CHECKFAILED(false);
        N(
          result.downloaded
            ? "최신 챔피언 목록을 저장했습니다."
            : "저장된 최신 챔피언 목록을 확인했습니다.",
        );
      });
    } finally {
      SETCATALOGLOADING(false);
    }
  }
  async function downloadDetail() {
    if (!id || downloadLock.current || busy || status.job?.running) return;
    const selected = id;
    const name = champs.find((c) => c.id === selected)?.name ?? "챔피언";
    downloadLock.current = true;
    DOWNLOADING(selected);
    N("");
    try {
      await action(async () => {
        const result = await api(`/champions/${selected}/download`, {});
        if (selection.current === selected) {
          ++detailRequest.current;
          DETAILERROR("");
          D(result);
          C((values) =>
            values.map((champion) =>
              champion.id === selected
                ? { ...champion, detailVersion: result.meta?.dataVersion }
                : champion,
            ),
          );
        }
        N(
          `${name} 상세 ${result.reused ? "캐시를 확인했습니다" : "다운로드가 완료됐습니다"}.`,
        );
      });
    } finally {
      DOWNLOADING(null);
      downloadLock.current = false;
    }
  }
  async function downloadAugments() {
    await action(async () => {
      const result = await api("/augment-descriptions/download", {});
      CHECKFAILED(false);
      DESCRIPTIONS(result);
      N(
        result.reused
          ? "저장된 증강 도감을 확인했습니다."
          : "증강 도감 다운로드가 완료됐습니다.",
      );
    });
  }
  function select(n: number) {
    if (n !== id) {
      ++detailRequest.current;
      I(n);
      T("summary");
      D(null);
      DETAILERROR("");
      AQ("");
    }
    R([n, ...recent.filter((x) => x !== n)].slice(0, 8));
  }
  const tiers = useMemo(() => championTiers(champs), [champs]);
  const filtered = useMemo(
    () =>
      champs
        .filter((c) => matches(c.name ?? "", q) || matches(c.alias ?? "", q))
        .sort(
          (a, b) =>
            Number(favs.includes(b.id)) - Number(favs.includes(a.id)) ||
            (validRate(b.stats) ?? -1) - (validRate(a.stats) ?? -1),
        ),
    [champs, q, favs],
  );
  const latestVersion =
    status.checkError || checkFailed ? null : status.remoteVersion;
  const catalogUpdateAvailable =
    !!latestVersion &&
    !!status.catalogVersion &&
    !sameDataPatch(status.catalogVersion, latestVersion);
  const catalogCurrent =
    !!latestVersion && status.catalogVersion === latestVersion;
  const hasAugmentDescriptions = (descriptionData.data ?? []).some(
    (augment: any) => augment.description || augment.tooltip,
  );
  const augmentCatalogCurrent =
    hasAugmentDescriptions &&
    sameDataPatch(descriptionData.version, latestVersion);
  const patchStatus =
    status.checkError || checkFailed
      ? "패치 확인 실패 · 저장된 데이터 사용 중"
      : !latestVersion
        ? "최신 패치 확인 중…"
        : catalogUpdateAvailable ||
            (hasAugmentDescriptions && !augmentCatalogCurrent)
          ? "새 패치 데이터 있음"
          : !status.catalogVersion || !hasAugmentDescriptions
            ? "받을 데이터가 있습니다"
            : "최신 패치 데이터 사용 중";
  const currentVersion = detail?.meta?.dataVersion;
  const hasFullDetail =
    !!detail?.data && (!detail.data.rawOnly || !!detail.buildMeta);
  const fullDetailVersion = detail?.buildMeta?.dataVersion ?? currentVersion;
  const detailUpdateAvailable =
    hasFullDetail &&
    !!latestVersion &&
    !!fullDetailVersion &&
    !sameDataPatch(fullDetailVersion, latestVersion);
  const detailCurrent =
    hasFullDetail &&
    !!latestVersion &&
    sameDataPatch(fullDetailVersion, latestVersion);
  const d = detail?.data;
  const catalogChampion = champs.find((c) => c.id === id);
  const champ =
    d?.champion ??
    catalogChampion ??
    descriptionData.data
      ?.flatMap((a: any) => a.topChampions ?? [])
      .find((c: any) => c.id === id);
  const augmentDates = [
    ...new Set<string>(
      (d?.augments ?? [])
        .map((a: any) => a.stats?.winRateDate)
        .filter((x: any) => typeof x === "string"),
    ),
  ].sort();
  const augmentDateText =
    augmentDates.length > 1
      ? `${augmentDates[0]} ~ ${augmentDates[augmentDates.length - 1]}`
      : (augmentDates[0] ?? "미제공");
  const describedAugments = useMemo(() => {
    const descriptions = new Map<number, any>(
      (descriptionData.data ?? []).map((a: any) => [a.id, a]),
    );
    return (d?.augments ?? []).map((a: any) => ({
      ...a,
      description: descriptions.get(a.id)?.description ?? a.description,
      tooltip: descriptions.get(a.id)?.tooltip ?? a.tooltip,
      descriptionVersion: descriptions.has(a.id)
        ? descriptionData.version
        : currentVersion,
    }));
  }, [d?.augments, descriptionData, currentVersion]);
  const augments = useMemo(
    () =>
      [...describedAugments]
        .filter(
          (a) =>
            (rarity === "all" || a.rarityName === rarity) &&
            matches(a.name ?? String(a.id), aq),
        )
        .sort((a, b) =>
          sort === "winRate"
            ? (validRate(b.stats) ?? -1) - (validRate(a.stats) ?? -1)
            : (a.stats?.rank ?? 9999) - (b.stats?.rank ?? 9999),
        ),
    [describedAugments, rarity, aq, sort],
  );
  const { items: recommendedItems, boots } = rankedChampionItems(d?.items);
  const overviewBuild = summaryBuild(d?.builds);
  if (ended)
    return (
      <main className="ended">
        <Layers3 size={48} />
        <h1>Mayhem Pocket을 종료했습니다.</h1>
        <p>이 탭을 닫아도 됩니다. 다시 사용하려면 실행.cmd를 눌러주세요.</p>
      </main>
    );
  return (
    <div className="shell">
      <header>
        <a className="brand" href="#">
          <span className="brand-icon">
            <Layers3 size={22} />
          </span>
          <span>
            MAYHEM <strong>POCKET</strong>
          </span>
        </a>
        <nav className="main-navigation" aria-label="주요 화면">
          <button
            type="button"
            aria-current={page === "champions" ? "page" : undefined}
            aria-controls="champion-page"
            onClick={() => PAGE("champions")}
          >
            챔피언
          </button>
          <button
            type="button"
            aria-current={page === "encyclopedia" ? "page" : undefined}
            aria-controls="encyclopedia-page"
            onClick={() => PAGE("encyclopedia")}
          >
            증강 도감
          </button>
        </nav>
        <div className="header-right">
          <Button
            variant="ghost"
            aria-label={
              theme === "dark" ? "라이트 모드로 전환" : "다크 모드로 전환"
            }
            title={theme === "dark" ? "라이트 모드로 전환" : "다크 모드로 전환"}
            onClick={() => THEME(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </Button>
          <Button
            variant="ghost"
            aria-expanded={managementOpen}
            aria-controls="data-management"
            onClick={() => MANAGEMENT(!managementOpen)}
          >
            데이터 관리
          </Button>
          <Button
            variant="ghost"
            title="프로그램 종료"
            onClick={() =>
              void action(async () => {
                await api("/shutdown", {});
                END(true);
              })
            }
          >
            <Power size={16} />
            종료
          </Button>
        </div>
      </header>
      <section className="intro" hidden={page !== "champions"}>
        <div>
          <div className="eyebrow">ARAM: MAYHEM COMPANION</div>
          <h1>다음 선택을, 조금 더 쉽게.</h1>
          <p>챔피언에 맞는 증강과 아이템을 빠르게 찾아보세요.</p>
        </div>
        <div className="home-data-actions">
          <div className="sync-buttons">
            <Button
              variant="outline"
              disabled={busy || status.job?.running || !status.hasKey}
              aria-busy={catalogLoading}
              onClick={() => void downloadCatalog()}
            >
              <Download size={14} />
              {catalogLoading
                ? "챔피언 목록 확인 중…"
                : catalogCurrent
                  ? "챔피언 목록 확인 · 최대 1"
                  : status.catalogVersion
                    ? "챔피언 목록 갱신 · 최대 1"
                    : "챔피언 목록 받기 · 최대 1"}
            </Button>
            <Button
              variant="outline"
              disabled={busy || status.job?.running || !status.hasKey}
              onClick={() => void downloadAugments()}
            >
              <Download size={14} />
              {augmentCatalogCurrent
                ? "증강 도감 확인 · 최대 1"
                : hasAugmentDescriptions
                  ? "증강 도감 갱신 · 최대 1"
                  : "증강 도감 받기 · 최대 1"}
            </Button>
          </div>
          <span className="muted" role="status">
            {patchStatus}
            {status.token &&
              !status.hasKey &&
              " · 목록과 도감을 받으려면 API 키를 등록해 주세요."}
          </span>
        </div>
      </section>
      <section
        id="data-management"
        className="management-panel"
        hidden={!managementOpen}
        aria-label="데이터 관리"
      >
        <Button
          variant="outline"
          disabled={busy || status.job?.running}
          onClick={() => EDITKEY(true)}
        >
          API 키 {status.hasKey ? "변경" : "등록"}
        </Button>
        <div className="sync-panel">
          <span className="muted">
            캐시 {status.catalogVersion ?? "없음"}{" "}
            <span className="separator">/</span>{" "}
            {status.creditsEstimated ? "예상 잔여" : "마지막 확인 잔여"}{" "}
            <strong>{status.credits ?? "—"}</strong> credits
          </span>
        </div>
        <div className="freshness">
          <span>
            {status.checkError || checkFailed
              ? "최신 여부 확인 불가"
              : latestVersion
                ? status.catalogVersion === latestVersion
                  ? "목록 최신"
                  : catalogUpdateAvailable
                    ? "새 패치 데이터 있음 · 목록 갱신을 눌러주세요."
                    : status.catalogVersion
                      ? "같은 패치의 목록 사용 중"
                      : "저장된 목록 없음"
                : "최신 버전 확인 중"}
          </span>
          <span>서버 {latestVersion ?? "확인 불가"}</span>
        </div>
        <details className="metadata global-metadata">
          <summary>목록·API 정보</summary>
          <dl>
            <div>
              <dt>목록 다운로드</dt>
              <dd>{dateTime(status.catalogDownloadedAt)}</dd>
            </div>
            <div>
              <dt>목록 제공자 생성</dt>
              <dd>{dateTime(status.catalogStatsDate)}</dd>
            </div>
            <div>
              <dt>최신 버전 확인</dt>
              <dd>{dateTime(status.checkedAt)}</dd>
            </div>
            <div>
              <dt>credits 마지막 확인</dt>
              <dd>{dateTime(status.creditsCheckedAt)}</dd>
            </div>
          </dl>
        </details>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() =>
            void action(async () => {
              await api("/images/reset", {});
              window.dispatchEvent(new Event("pocket-images-retry"));
              N(
                "통계는 유지하고 아이콘만 다시 받습니다. API credits는 사용하지 않습니다.",
              );
            })
          }
        >
          아이콘 다시 받기
        </Button>
      </section>
      {page === "champions" &&
        !managementOpen &&
        (status.checkError || checkFailed) && (
          <div className="update-notice">
            최신 여부 확인 불가 · 저장된 데이터를 표시합니다.
            <button onClick={() => MANAGEMENT(true)}>데이터 관리 열기</button>
          </div>
        )}
      {status.token && !status.prototype && (!status.hasKey || editingKey) && (
        <form
          className="alert api-key-form"
          aria-label={status.hasKey ? "API 키 변경" : "최초 API 키 등록"}
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || savingKey || status.job?.running || !keyInput.trim())
              return;
            SAVINGKEY(true);
            void action(async () => {
              await api("/credentials", { apiKey: keyInput });
              KEYINPUT("");
              EDITKEY(false);
              N("API 키를 저장했습니다.");
            }).finally(() => SAVINGKEY(false));
          }}
        >
          <strong>
            {status.hasKey
              ? "API 키 변경"
              : "처음 한 번, API 키를 등록해 주세요."}
          </strong>
          <p>
            키는 이 PC의 문서 폴더에 저장되며, 다음 실행부터 자동으로
            사용합니다.
          </p>
          <div className="api-key-controls">
            <label htmlFor="api-key">ARAMGG API 키</label>
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={512}
              value={keyInput}
              onChange={(event) => KEYINPUT(event.target.value)}
              disabled={busy || savingKey || status.job?.running}
              placeholder="발급받은 API 키를 붙여넣으세요"
            />
            <Button
              type="submit"
              disabled={
                busy || savingKey || status.job?.running || !keyInput.trim()
              }
              aria-busy={savingKey}
            >
              {savingKey && <LoaderCircle size={14} className="spin" />}
              {savingKey ? "저장 중…" : "키 저장"}
            </Button>
            {status.hasKey && (
              <Button
                type="button"
                variant="ghost"
                disabled={busy || savingKey}
                onClick={() => {
                  KEYINPUT("");
                  EDITKEY(false);
                }}
              >
                취소
              </Button>
            )}
          </div>
        </form>
      )}
      {settingsError && (
        <div className="alert error" role="alert">
          <span>{settingsError}</span>
          <button onClick={() => RETRYSETTINGS((value) => value + 1)}>
            설정 다시 불러오기
          </button>
        </div>
      )}
      {settingsSavingFailed && (
        <div className="alert error" role="alert">
          <span>
            설정 파일 저장에 실패했습니다. 현재 선택은 브라우저에 유지됩니다.
          </span>
          <button onClick={() => RETRYSAVE((value) => value + 1)}>
            설정 다시 저장
          </button>
        </div>
      )}
      {error && (
        <div className="alert error" role="alert">
          {error}
          <button onClick={() => E("")}>닫기</button>
        </div>
      )}
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {status.job?.message &&
        (status.job.running || status.job.message !== hiddenJob) && (
          <div className="notice">
            {status.job.message} {status.job.done}/{status.job.total}
            {status.job.running && (
              <progress value={status.job.done} max={status.job.total} />
            )}
          </div>
        )}
      <main
        id="encyclopedia-page"
        className="encyclopedia-page"
        hidden={page !== "encyclopedia"}
        aria-label="증강 도감"
      >
        <AugmentEncyclopedia
          catalog={descriptionData}
          latestVersion={latestVersion}
          busy={busy || !!status.job?.running}
          hasKey={!!status.hasKey}
          onDownload={() => void downloadAugments()}
          onSelectChampion={(championId) => {
            select(championId);
            PAGE("champions");
          }}
          searchRef={encyclopediaSearch}
        />
      </main>
      <main
        id="champion-page"
        className="workspace"
        hidden={page !== "champions"}
        aria-label="챔피언"
      >
        <aside>
          <div className="search">
            <Search size={17} />
            <input
              ref={input}
              value={q}
              onChange={(e) => Q(e.target.value)}
              placeholder="챔피언 검색 · 이름, 초성, 영문"
              aria-label="챔피언 검색"
            />
            <kbd>/</kbd>
          </div>
          <div className="list-head">
            <span>
              챔피언 <b>{filtered.length}</b>
            </span>
            <span title="전체 챔피언 승률 순위 기준 자체 티어">자체 티어</span>
          </div>
          <details className="tier-guide metadata">
            <summary>승률 기준 자체 티어</summary>
            <p>
              전체 목록의 유효한 승률 순위 기준입니다. 검색·즐겨찾기와 무관하며
              같은 승률은 같은 티어입니다. 목록을 새로 받으면 티어도 갱신됩니다.
              통계 기준일 {dateTime(status.catalogStatsDate)}.
            </p>
            <p>
              S 상위 10% · A 10~30% · B 30~70% · C 70~90% · D 하위 10%. 제공자의
              공식 티어가 아닙니다. 동률은 더 높은 순위로 처리해 구간별 인원은
              달라질 수 있습니다.
            </p>
          </details>
          <div className="champion-list">
            {filtered.map((c) => (
              <button
                className={"champion-row " + (id === c.id ? "selected" : "")}
                key={c.id}
                onClick={() => select(c.id)}
              >
                <Icon url={c.iconUrl} name={c.name} />
                <span className="champion-label">
                  {c.name}
                  <small>
                    {!c.detailVersion
                      ? "상세 받기 필요"
                      : latestVersion &&
                          !sameDataPatch(c.detailVersion, latestVersion)
                        ? "업데이트 필요"
                        : "다운로드 완료"}
                  </small>
                </span>
                {favs.includes(c.id) && <Star size={12} className="gold" />}
                <span
                  className="champion-rating"
                  title={
                    tiers.has(c.id)
                      ? `승률 기준 자체 티어 · ${tiers.get(c.id)!.rank}/${tiers.get(c.id)!.total}위`
                      : "유효한 승률 정보 없음"
                  }
                >
                  <span
                    className={`tier-badge tier-${tiers.get(c.id)?.tier.toLowerCase() ?? "unknown"}`}
                    aria-label={
                      tiers.has(c.id)
                        ? `자체 티어 ${tiers.get(c.id)!.tier}`
                        : "티어 정보 없음"
                    }
                  >
                    {tiers.get(c.id)?.tier ?? "—"}
                  </span>
                </span>
              </button>
            ))}
            {!filtered.length && (
              <div className="empty-small">
                {champs.length
                  ? "검색 결과가 없습니다."
                  : "목록 받기를 눌러 시작하세요."}
              </div>
            )}
          </div>
        </aside>
        <section className="detail">
          {!id ? (
            <div className="empty">
              <span className="empty-symbol">
                <Search size={36} />
              </span>
              <h2>어떤 챔피언을 플레이하나요?</h2>
              <p>
                왼쪽에서 챔피언을 선택하면
                <br />
                추천 증강과 아이템을 확인할 수 있습니다.
              </p>
              <span className="tag">이름 대신 초성으로도 검색할 수 있어요</span>
            </div>
          ) : (
            <>
              <div className="champion-header">
                <Icon
                  url={champ?.iconUrl}
                  name={champ?.name ?? "?"}
                  size={64}
                />
                <div className="champion-title">
                  <h2>
                    {champ?.name ?? "불러오는 중"}
                    <button
                      className={
                        "favorite " + (favs.includes(id) ? "gold" : "")
                      }
                      aria-label="즐겨찾기"
                      onClick={() =>
                        F(
                          favs.includes(id)
                            ? favs.filter((n) => n !== id)
                            : [...favs, id],
                        )
                      }
                    >
                      <Star
                        size={19}
                        fill={favs.includes(id) ? "currentColor" : "none"}
                      />
                    </button>
                  </h2>
                  {d && (
                    <div className="detail-freshness">
                      <span>
                        {hasFullDetail ? "마지막 다운로드" : "증강 다운로드"}{" "}
                        {dateTime(
                          (detail.buildCache ?? detail.cache)?.downloadedAt,
                        )}
                        {" · 데이터 "}
                        {fullDetailVersion ?? "미제공"}
                        {detailUpdateAvailable && ` → ${latestVersion}`}
                      </span>
                      <details className="metadata" key={id}>
                        <summary>데이터 정보</summary>
                        <dl>
                          <div>
                            <dt>패치 / 데이터 버전</dt>
                            <dd>
                              {detail.meta?.gamePatch ?? "미제공"} /{" "}
                              {detail.meta?.dataVersion ?? "미제공"}
                            </dd>
                          </div>

                          <div>
                            <dt>챔피언 통계 출처</dt>
                            <dd>CN / Tencent</dd>
                          </div>
                          <div>
                            <dt>증강 출처</dt>
                            <dd>추천 순위 CN / 승률 WORLD 업로드 표본</dd>
                          </div>
                          <div>
                            <dt>챔피언·추천 기준일</dt>
                            <dd>
                              {d.champion?.stats?.date ??
                                detail.meta?.statsDate ??
                                "미제공"}
                            </dd>
                          </div>
                          <div>
                            <dt>증강 승률 기준일</dt>
                            <dd>{augmentDateText}</dd>
                          </div>
                          <div>
                            <dt>제공자 생성</dt>
                            <dd>{dateTime(detail.meta?.generatedAt)}</dd>
                          </div>
                        </dl>
                      </details>
                    </div>
                  )}
                </div>
                <div className="metric" aria-label="챔피언 승률">
                  <small>승률</small>
                  <strong>
                    {pct(validRate((catalogChampion ?? champ)?.stats))}
                  </strong>
                </div>
                <div className="champion-download">
                  {detail && (detailUpdateAvailable || !hasFullDetail) && (
                    <span className="detail-update-badge" role="status">
                      {detailUpdateAvailable
                        ? "업데이트 필요"
                        : "상세 받기 필요"}
                    </span>
                  )}
                  <Button
                    variant="outline"
                    disabled={busy || status.job?.running || !status.hasKey}
                    title={
                      detailCurrent && fullDetailVersion === latestVersion
                        ? "저장된 최신 상세를 재사용합니다. 추가 credits는 소비하지 않습니다."
                        : "최신 상세 다운로드 · 최대 2 credits"
                    }
                    aria-busy={downloading === id}
                    onClick={() => void downloadDetail()}
                  >
                    {downloading === id ? (
                      <LoaderCircle size={14} className="spin" />
                    ) : (
                      <Download size={14} />
                    )}
                    {downloading === id
                      ? "상세 받는 중…"
                      : detailCurrent && fullDetailVersion === latestVersion
                        ? "상세 확인"
                        : detailCurrent
                          ? "상세 다시 받기 · 최대 2"
                          : "상세 받기 · 최대 2"}
                  </Button>
                </div>
              </div>
              {downloading !== null && downloading !== id && (
                <div
                  className="download-status"
                  role="status"
                  aria-live="polite"
                >
                  <LoaderCircle size={16} className="spin" />
                  {champs.find((c) => c.id === downloading)?.name ??
                    "챔피언"}{" "}
                  상세를 받고 있습니다.
                </div>
              )}
              <div className="tabs" role="tablist" aria-label="챔피언 상세">
                <button
                  role="tab"
                  aria-selected={tab === "summary"}
                  className={tab === "summary" ? "active" : ""}
                  onClick={() => T("summary")}
                >
                  <Layers3 size={16} />
                  요약
                </button>
                <button
                  role="tab"
                  aria-selected={tab === "augments"}
                  className={tab === "augments" ? "active" : ""}
                  onClick={() => T("augments")}
                >
                  <Layers3 size={16} />
                  증강 순위{" "}
                  <span>{detail ? (d?.augments?.length ?? 0) : "…"}</span>
                </button>
                <button
                  role="tab"
                  aria-selected={tab === "items"}
                  className={tab === "items" ? "active" : ""}
                  onClick={() => T("items")}
                >
                  <PackageOpen size={16} />
                  아이템 통계{" "}
                  <span>
                    {detail ? recommendedItems.length + boots.length : "…"}
                  </span>
                </button>
              </div>
              {detailError && (
                <div className="alert error detail-error" role="alert">
                  <span>상세를 불러오지 못했습니다. {detailError}</span>
                  <button onClick={() => RETRYDETAIL((value) => value + 1)}>
                    상세 다시 시도
                  </button>
                </div>
              )}
              {!detail ? (
                !detailError && (
                  <div className="empty-small">
                    저장된 정보를 읽고 있습니다…
                  </div>
                )
              ) : detail.missing ? (
                <div className="empty">
                  <Download size={32} />
                  <h2>아직 저장된 상세 정보가 없습니다.</h2>
                  <p>
                    상세 받기를 누르면 증강과 아이템 통계를 함께 저장합니다.
                    <br />한 번 받은 정보는 오프라인에서도 볼 수 있어요.
                  </p>
                </div>
              ) : (
                <>
                  {tab === "summary" ? (
                    <div
                      key="summary"
                      className="overview"
                      role="tabpanel"
                      aria-label="챔피언 요약"
                    >
                      <section
                        className="overview-preparation"
                        aria-label="소환사 주문과 스킬 순서"
                      >
                        <BuildPreparation build={overviewBuild} />
                      </section>
                      <OverviewAugments key={id} augments={describedAugments} />
                      <OverviewItems
                        key={id}
                        items={recommendedItems.slice(0, 10)}
                      />
                      <BuildBoots boots={boots} />
                    </div>
                  ) : tab === "items" ? (
                    <ItemStatsPanel
                      key={`items-${id}`}
                      items={recommendedItems}
                      boots={boots}
                    />
                  ) : (
                    <div key="augments" role="tabpanel" aria-label="증강 순위">
                      <div className="filters">
                        <div className="pills">
                          {[
                            ["all", "전체"],
                            ["silver", "실버"],
                            ["gold", "골드"],
                            ["prismatic", "프리즘"],
                          ].map(([v, n]) => (
                            <button
                              className={rarity === v ? "active " + v : ""}
                              key={v}
                              onClick={() => RR(v)}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                        <select
                          aria-label="증강 정렬"
                          value={sort}
                          onChange={(e) => SS(e.target.value)}
                        >
                          <option value="rank">추천 순위순</option>
                          <option value="winRate">승률순</option>
                        </select>
                      </div>
                      <div className="augment-search search">
                        <Search size={16} />
                        <input
                          value={aq}
                          onChange={(e) => AQ(e.target.value)}
                          placeholder="지금 나온 증강을 검색해 보세요"
                          aria-label="증강 검색"
                        />
                      </div>
                      <AugmentTable
                        augments={augments}
                        empty="조건에 맞는 증강이 없습니다."
                      />
                      {d.augmentTrios?.length > 0 && (
                        <section className="trios">
                          <h3>증강 조합 참고</h3>
                          {d.augmentTrios.map((t: any, i: number) => (
                            <div key={i}>
                              <span>
                                {t.augments
                                  ?.map((a: any) => a.name)
                                  .join(" + ")}
                              </span>
                              <small>
                                {pct(validRate(t.stats))} ·{" "}
                                {count(t.stats?.games)}게임
                              </small>
                            </div>
                          ))}
                        </section>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>
      </main>
      <footer>
        <span>
          Mayhem Pocket <b>v0.1.13</b> · 데이터:{" "}
          <a href="https://aramgg.com" target="_blank" rel="noreferrer">
            ARAMGG <ArrowUpRight size={11} />
          </a>
        </span>

        <span>
          Riot Games의 공식 서비스가 아닙니다. 게임 자산의 권리는 각 권리자에게
          있습니다.
        </span>
      </footer>
    </div>
  );
}
