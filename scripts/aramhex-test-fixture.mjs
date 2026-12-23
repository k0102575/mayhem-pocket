import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");
const patch = "16.24",
  version = `${patch}.1`,
  snapshot = "2026-12-18T01:00:00+08:00";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uoAAAAASUVORK5CYII=",
  "base64",
);
const stats = (games) => ({
  games,
  wins: Math.floor(games / 2),
  win_rate: 0.5,
  low_sample: false,
});
const championIDs = [1, 2];
const itemIDs = [301, 302, 303, 304];
const rarityNames = ["silver", "gold", "prismatic"];
const augmentRows = rarityNames.flatMap((rarity, group) =>
  Array.from({ length: 10 }, (_, i) => ({
    id: 1000 + group * 10 + i,
    name: `검증 증강 ${group + 1}-${i + 1}`,
    rarity,
  })),
);
const record = (ids, make) =>
  Object.fromEntries(ids.map((id) => [id, make(id)]));
const catalog = (ids, make, group, key = true) => ({
  data: record(ids, (id) => ({
    ...(key ? { key: String(id) } : {}),
    name: make(id),
    id: `Test${id}`,
    image: { full: `test-${group}-${id}.png` },
  })),
});

// Entirely synthetic, disposable inputs for exercising schema/cache behavior; never exported in ZIP.
export async function createFixture(root) {
  const cache = path.join(root, "cache");
  const resources = path.join(cache, version);
  await mkdir(resources, { recursive: true });
  const write = async (file, data) => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(data));
  };
  const heroes = record(championIDs, (id) => stats(id === 1 ? 1000 : 700));
  const builds = record(championIDs, () => [
    {
      items: ["301", "302", "303"],
      ordered: true,
      games: 100,
      wins: 50,
      pick: 0.1,
      win: 0.5,
    },
    {
      items: ["303", "301", "302"],
      ordered: false,
      games: 80,
      wins: 40,
      pick: 0.08,
      win: 0.5,
    },
  ]);
  const tables = {
    meta: {
      patch,
      snapshot_at: snapshot,
      components: {
        core: { patch, end_exclusive: snapshot, all_fallback_heroes: [] },
      },
    },
    heroes,
    augments: Object.fromEntries(
      augmentRows.map((a) => [a.id, { name: a.name, rarity: a.rarity }]),
    ),
    hero_augments: record(championIDs, () =>
      Object.fromEntries(augmentRows.map((a, i) => [a.id, stats(200 - i * 2)])),
    ),
    hero_spells: record(championIDs, () => ({ "4+32": stats(100) })),
    core_builds: builds,
    hero_items: record(championIDs, () =>
      record(itemIDs.slice(0, 3), () => stats(100)),
    ),
    equipment_recommendation_heroes: heroes,
    hero_item_holdings: record(championIDs, () =>
      record(itemIDs, () => stats(100)),
    ),
    equipment_heroes: heroes,
    item_metadata: record(itemIDs, (id) => ({
      types: id === 304 ? ["Boots"] : [],
    })),
  };
  const files = {};
  for (const [name, value] of Object.entries(tables)) {
    const bytes = Buffer.from(JSON.stringify(value));
    await writeFile(path.join(cache, `${name}.json`), bytes);
    files[`${name}.json`] = { sha256: sha256(bytes), size: bytes.length };
  }
  const latest = {
    patch,
    seq: 1,
    path: `patches/${patch}/normal`,
    mode: "normal",
    schema_version: 1,
    snapshot_at: snapshot,
    matches: 1000,
    files,
  };
  await write(path.join(cache, "latest.json"), latest);
  await write(path.join(cache, "versions.json"), [version]);
  await write(
    path.join(resources, "champion.json"),
    catalog(
      championIDs,
      (id) => (id === 1 ? "검증 챔피언 가" : "검증 챔피언 나"),
      "champion",
    ),
  );
  await write(
    path.join(resources, "item.json"),
    catalog(
      itemIDs,
      (id) => (id === 304 ? "검증 신발" : `검증 아이템 ${id}`),
      "item",
      false,
    ),
  );
  await write(
    path.join(resources, "summoner.json"),
    catalog(
      [4, 32],
      (id) => (id === 4 ? "검증 주문 가" : "검증 주문 나"),
      "spell",
    ),
  );
  await write(
    path.join(resources, "cherry-augments.json"),
    augmentRows.map((a) => ({
      id: a.id,
      nameTRA: a.name,
      augmentSmallIconPath: `/lol-game-data/assets/test/${a.id}.png`,
    })),
  );
  const kiwi = {},
    entries = {};
  for (const a of augmentRows) {
    const key = `test_${a.id}`;
    kiwi[key] = {
      __type: "AugmentData",
      AugmentPlatformId: a.id,
      DescriptionTra: `${key}_desc`,
      AugmentTooltipTra: `${key}_tip`,
      RootSpell: `${key}_spell`,
    };
    kiwi[`${key}_spell`] = {
      mSpell: {
        DataValues: [{ name: "Bonus", values: [10, 10, 10, 10, 10, 10, 10] }],
      },
    };
    entries[`${key}_desc`] = "검증용 능력치 @Bonus@ 증가";
    entries[`${key}_tip`] = "검증용 능력치 @Bonus@ 증가";
  }
  await write(path.join(resources, "kiwi.bin.json"), kiwi);
  await write(path.join(resources, "lol.stringtable.json"), { entries });
  for (const [group, ids] of Object.entries({
    champion: championIDs,
    item: itemIDs,
    spell: [4, 32],
    augment: augmentRows.map((a) => a.id),
  })) {
    const dir = path.join(root, "data/images", version, group);
    await mkdir(dir, { recursive: true });
    for (const id of ids) await writeFile(path.join(dir, `${id}.png`), png);
  }
  return latest;
}
