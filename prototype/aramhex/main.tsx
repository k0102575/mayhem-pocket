import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Layers3, Moon, Sun, Star, Search, PackageOpen } from "lucide-react";
import {
  AugmentTable,
  OverviewAugments,
  RecommendedItemRow,
  ItemStatsPanel,
  BuildBoots,
  useSaved,
} from "../../src/App";
import { GameIcon as Icon } from "../../src/components/GameIcon";
import { Button } from "../../src/components/ui/button";
import { championTiers, matches } from "../../src/ui-model";
import "../../src/style.css";
import "./prototype.css";

const snapshot = (window as any).MAYHEM_DATA;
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
        builds: champ.builds.map((row: any) => ({
          ...row,
          items: row.items.map((id: number) =>
            localIcon(snapshot.itemCatalog[id]),
          ),
        })),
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
  const [theme, setTheme] = useSaved("aramhex-theme", "dark");
  const [favorites, setFavorites] = useSaved<number[]>("aramhex-favorites", []);
  const [id, select] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("summary");
  const [augmentQuery, setAugmentQuery] = useState("");
  const [rarity, setRarity] = useState("all");
  const search = useRef<HTMLInputElement>(null);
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
    <div className="shell aramhex-prototype">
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
      <section className="intro">
        <div>
          <h1>다음 선택을, 조금 더 쉽게.</h1>
          <p>챔피언에 맞는 증강과 아이템을 빠르게 찾아보세요.</p>
        </div>
        <div className="home-data-actions">
          <span>
            AramHex · {snapshot?.version.patch ?? "데이터 없음"} · seq{" "}
            {snapshot?.version.seq ?? "—"}
          </span>
          <small className="muted">
            {snapshot?.version.snapshot_at} · 중국 서버 표본
          </small>
        </div>
      </section>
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
          <div className="champion-list">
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
              <p>왼쪽에서 챔피언을 선택해 주세요.</p>
            </div>
          ) : (
            <>
              <div className="champion-header">
                <Icon url={champ.iconUrl} name={champ.name} size={64} />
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
                  ["summary", "요약"],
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
              {tab === "summary" ? (
                <div
                  className="overview"
                  role="tabpanel"
                  aria-label="챔피언 요약"
                >
                  <section className="overview-preparation">
                    <h3>소환사 주문</h3>
                    <div className="spell-pairs">
                      {champ.spells.map((pair: any, index: number) => (
                        <div className="spell-pair" key={index}>
                          {pair.items.map((s: any) => (
                            <span key={s.id}>
                              <Icon url={s.iconUrl} name={s.name} size={32} />
                              <small>{s.name}</small>
                            </span>
                          ))}
                          <small>{pair.games.toLocaleString()} 경기</small>
                        </div>
                      ))}
                    </div>
                  </section>
                  <OverviewAugments
                    key={champ.id}
                    augments={champ.augments.filter(
                      (a: any) => !a.stats.lowSample,
                    )}
                  />
                  <section className="overview-build">
                    <h3>
                      핵심 아이템 빌드{" "}
                      <span>
                        · {snapshot.meta.components.core.patch} ·{" "}
                        {snapshot.meta.components.core.all_fallback_heroes.includes(
                          String(champ.id),
                        )
                          ? "전체 표본"
                          : "상위 5% 표본"}
                      </span>
                    </h3>
                    <div className="overview-core-builds">
                      {champ.builds.map((build: any, index: number) => (
                        <div key={index} className="overview-core-build">
                          <span className="rank">{index + 1}</span>
                          <RecommendedItemRow items={build.items} />
                          <div className="route-stat">
                            <small>
                              {build.ordered ? "구매 순서" : "순서 미제공"}
                            </small>
                            <small>{build.games.toLocaleString()} 경기</small>
                            <small>빌드 표본 비중 {percent(build.pick)}</small>
                          </div>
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
            </>
          )}
        </section>
      </main>
      <footer className="prototype-footer">
        통계 AramHex · CC BY-NC 4.0 · 한국어 리소스 Riot Games Data Dragon /
        CommunityDragon · 비상업적 시제품
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
