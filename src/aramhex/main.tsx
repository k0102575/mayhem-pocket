import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers3,
  Moon,
  Sun,
  Star,
  Search,
  PackageOpen,
  ChevronRight,
  Info,
} from "lucide-react";
import {
  AugmentTable,
  OverviewAugments,
  ItemStatsPanel,
  BuildBoots,
  useSaved,
} from "../App";
import { GameIcon as Icon } from "../components/GameIcon";
import { Button } from "../components/ui/button";
import { championTiers, matches } from "../ui-model";
import "../style.css";
import "./style.css";

const snapshot = (window as any).MAYHEM_DATA;
const migrated = (window as any).MAYHEM_PREFERENCES;
const core = snapshot?.meta?.components?.core;
const timestamp = (value?: string) =>
  value
    ? new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })
    : "미제공";
function localIcon<T extends { iconUrl?: string }>(entry: T): T {
  return {
    ...entry,
    iconUrl: snapshot.iconData?.[entry.iconUrl ?? ""] ?? entry.iconUrl,
  };
}
const champions: any[] =
  snapshot?.schema === 1
    ? snapshot.champions.map((champ: any) => ({
        ...localIcon(champ),
        spells: champ.spells.map((pair: any) => ({
          ...pair,
          items: pair.items.map(localIcon),
        })),
        augments: champ.augments.map((row: any) => ({
          ...localIcon(snapshot.augmentCatalog[row.id]),
          ...row,
        })),
        items: champ.items.map((row: any) => ({
          ...localIcon(snapshot.itemCatalog[row.id]),
          ...row,
        })),
        boots: champ.boots.map((row: any) => ({
          ...localIcon(snapshot.itemCatalog[row.id]),
          ...row,
        })),
        builds: champ.builds
          .map((row: any) => ({
            ...row,
            items: row.items.map((id: number) =>
              localIcon((snapshot.coreItemCatalog ?? snapshot.itemCatalog)[id]),
            ),
          }))
          .sort((a: any, b: any) =>
            (Number.isFinite(b.pick) ? b.pick : -1) -
              (Number.isFinite(a.pick) ? a.pick : -1) ||
            b.games - a.games,
          ),
      }))
    : [];
const tiers = championTiers(champions);
const percent = (n: number) =>
  Number.isFinite(n) ? `${(n * 100).toFixed(2)}%` : "—";
const rarityOptions = [
  ["all", "전체"],
  ["silver", "실버"],
  ["gold", "골드"],
  ["prismatic", "프리즘"],
];

function App() {
  const [theme, setTheme] = useSaved(
    "aramhex-theme",
    migrated?.theme === "light" ? "light" : "dark",
  );
  const [favorites, setFavorites] = useSaved<number[]>(
    "aramhex-favorites",
    Array.isArray(migrated?.favorites)
      ? migrated.favorites.filter(
          (id: unknown) =>
            typeof id === "number" && Number.isSafeInteger(id) && id > 0,
        )
      : [],
  );
  const [id, select] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("summary");
  const [augmentQuery, setAugmentQuery] = useState("");
  const [rarity, setRarity] = useState("all");
  const [info, setInfo] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  useEffect(() => { if (list.current) list.current.scrollTop = 0; }, [query]);
  useEffect(() => { if (detail.current) detail.current.scrollTop = 0; }, [id, tab]);
  useEffect(() => {
    document.documentElement.classList.add("aramhex-root");
    return () => document.documentElement.classList.remove("aramhex-root");
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.key === "/" && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const filtered = champions
    .filter((c) => matches(c.name, query) || matches(c.alias, query))
    .sort(
      (a, b) =>
        Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) ||
        b.stats.winRate - a.stats.winRate,
    );
  const champ = champions.find((c) => c.id === id);
  const augments =
    champ?.augments
      .filter(
        (a: any) =>
          (rarity === "all" || a.rarityName === rarity) &&
          matches(a.name, augmentQuery),
      )
      .sort(
        (a: any, b: any) =>
          (a.stats.rank ?? Infinity) - (b.stats.rank ?? Infinity) ||
          b.stats.games - a.stats.games,
      ) ?? [];
  return (
    <div className="shell aramhex-app">
      <header>
        <a className="brand" href="#">
          <span className="brand-icon">
            <Layers3 size={22} />
          </span>
          <span>
            MAYHEM <strong>POCKET</strong>
          </span>
        </a>
        <div className="header-right">
          <span className="data-version">
            AramHex · {snapshot?.version?.patch ?? "데이터 없음"} · seq{" "}
            {snapshot?.version?.seq ?? "—"}
          </span>
          <Button
            variant="ghost"
            aria-expanded={info}
            aria-label="데이터 정보"
            onClick={() => setInfo(!info)}
          >
            <Info size={17} /> 데이터 정보
          </Button>
          <span className="local">
            <i />
            오프라인 조회
          </span>
          <Button
            variant="ghost"
            aria-label={
              theme === "dark" ? "라이트 모드로 전환" : "다크 모드로 전환"
            }
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </Button>
        </div>
      </header>
      {info && (
        <section className="source-info" aria-label="데이터 정보">
          <div>
            <strong>통계</strong> AramHex · 중국 서버 ·{" "}
            {snapshot?.version?.matches?.toLocaleString() ?? "—"} 경기
          </div>
          <div>
            <strong>통계 집계 종료 (한국 시간)</strong>{" "}
            {timestamp(snapshot?.version?.snapshot_at)}
          </div>
          <div>
            <strong>핵심 빌드</strong> 패치 {core?.patch ?? "—"} ·{" "}
            {timestamp(core?.end_exclusive)} · 상위 5% 우선, 부족 시 전체 표본
          </div>
          <div>
            <strong>한국어 리소스</strong> Data Dragon / CommunityDragon{" "}
            {snapshot?.gameVersion ?? "—"}
            {snapshot?.coreGameVersion &&
            snapshot.coreGameVersion !== snapshot.gameVersion
              ? ` · 빌드 ${snapshot.coreGameVersion}`
              : ""}
          </div>
          <div>
            증강은 게임 종료 시 보유 횟수 기준 · 아이템 보유율은 장비 방해 증강
            제외 표본 기준 · 신발 보유율은 종료 시 보유 장비 표본 기준
          </div>
        </section>
      )}
      <main className="workspace">
        <aside>
          <div className="search">
            <Search size={17} />
            <input
              ref={search}
              aria-label="챔피언 검색"
              placeholder="챔피언 검색 · 이름, 초성, 영문"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <kbd>/</kbd>
          </div>
          <div className="list-head">
            <span>
              챔피언 <b>{filtered.length}</b>
            </span>
            <span>자체 티어</span>
          </div>
          <div className="champion-list" ref={list}>
            {filtered.length === 0 && (
              <p className="empty-small">
                {champions.length
                  ? "검색 결과가 없습니다."
                  : "저장된 데이터가 없습니다."}
              </p>
            )}
            {filtered.map((c) => (
              <button
                className={"champion-row " + (id === c.id ? "selected" : "")}
                key={c.id}
                onClick={() => {
                  select(c.id);
                  setAugmentQuery("");
                }}
              >
                <Icon url={c.iconUrl} name={c.name} />
                <span className="champion-label">
                  {c.name}
                  <small>{percent(c.stats.winRate)}</small>
                </span>
                {favorites.includes(c.id) && (
                  <Star size={12} className="gold" />
                )}
                <span
                  className={`tier-badge tier-${tiers.get(c.id)?.tier.toLowerCase()}`}
                >
                  {tiers.get(c.id)?.tier}
                </span>
              </button>
            ))}
          </div>
        </aside>
        <section className="detail">
          {!champ ? (
            <div className="empty">
              <Search size={36} />
              <h2>
                {champions.length
                  ? "어떤 챔피언을 플레이하나요?"
                  : "저장된 데이터가 없습니다."}
              </h2>
              <p>
                {champions.length
                  ? "왼쪽에서 챔피언을 선택해 주세요."
                  : "데이터 갱신 실행기를 실행해 주세요."}
              </p>
            </div>
          ) : (
            <>
              <div className="champion-header">
                <Icon url={champ.iconUrl} name={champ.name} size={52} />
                <div className="champion-title">
                  <h2>
                    {champ.name}
                    <button
                      className={
                        "favorite " +
                        (favorites.includes(champ.id) ? "gold" : "")
                      }
                      aria-label="즐겨찾기"
                      aria-pressed={favorites.includes(champ.id)}
                      onClick={() =>
                        setFavorites((old) =>
                          old.includes(champ.id)
                            ? old.filter((x) => x !== champ.id)
                            : [...old, champ.id],
                        )
                      }
                    >
                      <Star
                        size={19}
                        fill={
                          favorites.includes(champ.id) ? "currentColor" : "none"
                        }
                      />
                    </button>
                    <span
                      className={`tier-badge tier-${tiers.get(champ.id)?.tier.toLowerCase()}`}
                    >
                      {tiers.get(champ.id)?.tier}
                    </span>
                  </h2>
                  <span>{champ.stats.games.toLocaleString()} 경기</span>
                </div>
                <div className="metric">
                  <small>승률</small>
                  <strong>{percent(champ.stats.winRate)}</strong>
                </div>
              </div>
              <div className="tabs" role="tablist">
                {[
                  ["summary", "빌드"],
                  ["augments", "증강 순위"],
                  ["items", "아이템 통계"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    role="tab"
                    aria-selected={tab === value}
                    className={tab === value ? "active" : ""}
                    onClick={() => setTab(value)}
                  >
                    {value === "items" ? (
                      <PackageOpen size={16} />
                    ) : (
                      <Layers3 size={16} />
                    )}{" "}
                    {label}
                  </button>
                ))}
              </div>
              <div className="detail-scroll" ref={detail} tabIndex={0} aria-label="챔피언 상세 내용">
              {tab === "summary" ? (
                <div
                  className="overview"
                  role="tabpanel"
                  aria-label="챔피언 빌드"
                >
                  <div className="overview-loadout">
                    <section className="overview-preparation">
                      <h3>소환사 주문</h3>
                      <div className="spell-pairs">
                        {champ.spells.length === 0 && (
                          <p className="muted">저장된 주문 정보가 없습니다.</p>
                        )}
                        {champ.spells.map((pair: any, index: number) => (
                          <div
                            className="spell-pair"
                            key={index}
                            role="group"
                            aria-label={`추천 주문 조합 ${index + 1}`}
                          >
                            {pair.items.map((s: any) => (
                              <span key={s.id}>
                                <Icon url={s.iconUrl} name={s.name} size={32} />
                                <small>{s.name}</small>
                              </span>
                            ))}
                          </div>
                        ))}
                      </div>
                    </section>
                    <BuildBoots
                      boots={champ.boots
                        .filter((b: any) => !b.stats.lowSample && b.id !== 1001)
                        .slice(0, 3)}
                    />
                  </div>
                  <OverviewAugments
                    offline
                    showDescription={false}
                    key={champ.id}
                    augments={champ.augments.filter(
                      (a: any) => !a.stats.lowSample,
                    )}
                  />
                  <section className="overview-build">
                    <h3>
                      핵심 아이템 빌드{" "}
                      <span>
                        · 픽률순 · {core?.patch ?? "—"} ·{" "}
                        {core?.all_fallback_heroes?.includes(String(champ.id))
                          ? "전체 표본"
                          : "상위 5% 표본"}
                      </span>
                    </h3>
                    {champ.builds.length === 0 && (
                      <p className="muted">제공된 핵심 빌드가 없습니다.</p>
                    )}
                    <div className="overview-core-builds">
                      {champ.builds.map((build: any, index: number) => (
                        <div key={index} className="overview-core-build">
                          <span className="rank">{index + 1}</span>
                          <div
                            className="core-items"
                            aria-label={
                              build.ordered ? "실제 구매 순서" : "아이템 조합"
                            }
                          >
                            {build.items.map((item: any, itemIndex: number) => (
                              <React.Fragment key={`${item.id}-${itemIndex}`}>
                                {build.ordered && itemIndex > 0 && (
                                  <ChevronRight
                                    className="route-arrow"
                                    size={14}
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="core-item">
                                  <Icon
                                    url={item.iconUrl}
                                    name={item.name}
                                    size={34}
                                  />
                                  <small>{item.name}</small>
                                </span>
                              </React.Fragment>
                            ))}
                          </div>
                          <div className="route-stat">
                            <small>
                              {build.ordered ? "구매 순서" : "순서 미제공"}
                            </small>
                            <small>
                              {build.games.toLocaleString()} 경기 ·{" "}
                              {percent(build.pick)}
                            </small>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              ) : tab === "items" ? (
                <ItemStatsPanel
                  key={champ.id}
                  items={champ.items}
                  boots={champ.boots}
                  offline
                />
              ) : (
                <div role="tabpanel" aria-label="증강 순위">
                  <div className="filters">
                    <div className="pills">
                      {rarityOptions.map(([value, label]) => (
                        <button
                          className={rarity === value ? "active " + value : ""}
                          key={value}
                          onClick={() => setRarity(value)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <span className="muted">
                      등급별 보유 횟수 순위 · 소표본 순위 제외
                    </span>
                  </div>
                  <div className="augment-search search">
                    <Search size={16} />
                    <input
                      value={augmentQuery}
                      onChange={(e) => setAugmentQuery(e.target.value)}
                      placeholder="지금 나온 증강을 검색해 보세요"
                      aria-label="증강 검색"
                    />
                  </div>
                  <AugmentTable
                    augments={augments}
                    empty="조건에 맞는 증강이 없습니다."
                    offline
                  />
                </div>
              )}
              </div>
            </>
          )}
        </section>
      </main>
      <footer className="aramhex-footer">
        통계 AramHex · CC BY-NC 4.0 · 한국어 리소스 Riot Games Data Dragon /
        CommunityDragon · 비상업적 이용
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
