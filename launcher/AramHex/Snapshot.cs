using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Threading.Tasks;

namespace MayhemPocket.AramHex
{
    internal sealed class Snapshot
    {
        internal static readonly string[] StatFiles = { "meta", "heroes", "augments", "hero_augments", "hero_spells", "core_builds", "hero_items", "equipment_recommendation_heroes", "hero_item_holdings", "equipment_heroes", "item_metadata" };
        private static readonly string[] Rarities = { "silver", "gold", "prismatic" };
        private static readonly string[] RarityLabels = { "실버", "골드", "프리즘" };
        private readonly Cache cache;
        private readonly Action<string> report;
        private readonly string patch;
        private readonly string gameVersion;
        private readonly string coreGameVersion;
        private readonly object latest;
        private readonly Dictionary<string, object> tables;
        private readonly Dictionary<string, object> resources;
        private readonly Dictionary<string, string> imageUrls = new Dictionary<string, string>();
        private readonly HashSet<string> neededImages = new HashSet<string>();
        private readonly Dictionary<string, object> champions;
        private readonly Dictionary<string, object> items;
        private readonly Dictionary<string, object> coreItems;
        private readonly Dictionary<string, object> spells;
        private readonly Dictionary<string, object> augments = new Dictionary<string, object>();
        internal readonly Dictionary<string, object> Audit = new Dictionary<string, object>();

        internal Snapshot(Cache cache, object latest, string gameVersion, string coreGameVersion, Dictionary<string, object> tables, Dictionary<string, object> resources, Action<string> report)
        {
            this.cache = cache; this.latest = latest; this.gameVersion = gameVersion; this.coreGameVersion = coreGameVersion; this.report = report;
            this.tables = tables; this.resources = resources; patch = Json.Str(latest, "patch");
            if (Json.Str(tables["meta"], "patch") != patch || Json.Str(tables["meta"], "snapshot_at") != Json.Str(latest, "snapshot_at"))
                throw new InvalidDataException("스냅샷 메타데이터 불일치");
            champions = Catalog("champion", "champion", true);
            items = Catalog("item", "item", false);
            coreItems = coreGameVersion == gameVersion ? items : Catalog("core-item", "item", false, coreGameVersion);
            spells = Catalog("summoner", "spell", true);
            MapAugments();
        }
        private string Icon(string group, string id, string url, string version = null)
        {
            var path = "data/images/" + (version ?? gameVersion) + "/" + group + "/" + id + ".png";
            imageUrls.Add(path, url);
            return path;
        }
        private Dictionary<string, object> Catalog(string resource, string group, bool keyField, string version = null)
        {
            version = version ?? gameVersion;
            var result = new Dictionary<string, object>();
            foreach (var pair in Json.Map(resources[resource], "data"))
            {
                var value = pair.Value;
                var id = keyField ? Json.Str(value, "key") : pair.Key;
                var filename = Json.Str(Json.Get(value, "image"), "full");
                var row = Json.Of("id", Int32.Parse(id, CultureInfo.InvariantCulture), "name", Json.Str(value, "name"), "iconUrl", Icon(group, id, Cache.Dragon + "cdn/" + version + "/img/" + group + "/" + filename, version));
                if (group == "champion") row.Add("alias", Json.Str(value, "id"));
                result.Add(id, row);
            }
            return result;
        }
        private void Need(object row) { neededImages.Add(Json.Str(row, "iconUrl")); }
        private void MapAugments()
        {
            var kiwi = Json.Obj(resources["kiwi.bin"]);
            var strings = Json.Map(resources["lol.stringtable"], "entries");
            var definitions = kiwi.Values.Where(x => Json.Opt(x, "__type") == "AugmentData" && Json.Get(x, "AugmentPlatformId") != null).ToDictionary(x => Json.Str(x, "AugmentPlatformId"));
            var localized = Json.Array(resources["cherry-augments"]).ToDictionary(x => Json.Str(x, "id"));
            foreach (var pair in Json.Obj(tables["augments"]))
            {
                var id = pair.Key;
                var definition = definitions[id]; var local = localized[id];
                var descriptionKey = Json.Str(definition, "DescriptionTra").ToLowerInvariant();
                var tooltipKey = Json.Str(definition, "AugmentTooltipTra").ToLowerInvariant();
                var description = (string)strings[descriptionKey]; var tooltip = (string)strings[tooltipKey];
                var root = Json.Opt(definition, "RootSpell");
                var spell = Json.Get(Json.Get(kiwi, root), "mSpell");
                var resolver = new AugmentText(strings, spell, definition);
                var summary = resolver.Render(description);
                var detail = resolver.Render(tooltip);
                var rarity = Json.Str(pair.Value, "rarity");
                var rarityIndex = Array.IndexOf(Rarities, rarity);
                if (rarityIndex < 0) throw new InvalidDataException("알 수 없는 증강 등급: " + rarity);
                var iconPath = Json.Str(local, "augmentSmallIconPath").ToLowerInvariant();
                const string prefix = "/lol-game-data/assets/";
                if (!iconPath.StartsWith(prefix, StringComparison.Ordinal) || iconPath.Contains("..")) throw new InvalidDataException("증강 아이콘 경로 오류: " + iconPath);
                var row = Json.Of("id", Int32.Parse(id, CultureInfo.InvariantCulture), "name", Json.Str(local, "nameTRA"), "rarityName", rarity, "rarityDisplayName", RarityLabels[rarityIndex], "description", summary.Text, "tooltip", detail.Text, "descriptionVersion", gameVersion, "iconUrl", Icon("augment", id, Cache.Community + patch + "/plugins/rcp-be-lol-game-data/global/default/" + iconPath.Substring(prefix.Length)));
                augments.Add(id, row);
                Audit.Add(id, Json.Of("name", row["name"], "key", descriptionKey, "tooltipKey", tooltipKey, "raw", description, "rawTooltip", tooltip, "text", summary.Text, "tooltip", detail.Text, "resolved", summary.Resolved, "unresolved", summary.Unresolved, "tooltipResolved", detail.Resolved, "tooltipUnresolved", detail.Unresolved));
            }
        }
        private static Dictionary<string, object> Stats(object value, long denominator = 0)
        {
            var games = Json.Int(value, "games"); var wins = Json.Int(value, "wins"); var rate = Json.Num(value, "win_rate");
            if (games < 0 || wins < 0 || wins > games || Double.IsNaN(rate) || rate < 0 || rate > 1) throw new InvalidDataException("통계 범위 오류");
            if (denominator > 0 && games > denominator) throw new InvalidDataException("보유 통계 분모 오류");
            return Json.Of("games", games, "wins", wins, "winRate", rate, "pickRate", denominator > 0 ? (object)((double)games / denominator) : null, "lowSample", Json.Bool(value, "low_sample"));
        }
        private Dictionary<string, object> HeroTable(string name, string id) { return Json.Map(tables[name], id); }
        private bool IsBoot(string id) { return Json.List(Json.Get(tables["item_metadata"], id), "types").Any(x => Object.Equals(x, "Boots")); }
        private List<object> Equipment(string id, string source, string denominator, bool boots)
        {
            var games = Json.Int(Json.Get(tables[denominator], id), "games");
            var rows = new List<object>();
            foreach (var pair in HeroTable(source, id).OrderByDescending(x => Json.Int(x.Value, "games")).ThenBy(x => Int32.Parse(x.Key, CultureInfo.InvariantCulture)))
            {
                if (IsBoot(pair.Key) != boots) continue;
                Need(items[pair.Key]);
                rows.Add(Json.Of("id", Int32.Parse(pair.Key, CultureInfo.InvariantCulture), "stats", Stats(pair.Value, games)));
            }
            return rows;
        }
        private List<object> Augments(string id)
        {
            var result = new List<object>();
            var table = HeroTable("hero_augments", id);
            foreach (var rarity in Rarities)
            {
                int rank = 0;
                foreach (var pair in table.Where(x => Json.Str(augments[x.Key], "rarityName") == rarity).OrderByDescending(x => Json.Int(x.Value, "games")).ThenBy(x => Int32.Parse(x.Key, CultureInfo.InvariantCulture)))
                {
                    var low = Json.Bool(pair.Value, "low_sample");
                    Need(augments[pair.Key]);
                    result.Add(Json.Of("id", Int32.Parse(pair.Key, CultureInfo.InvariantCulture), "stats", Json.Of("games", Json.Int(pair.Value, "games"), "rank", low ? null : (object)++rank, "lowSample", low)));
                }
            }
            return result;
        }
        private List<object> Builds(string id)
        {
            var result = new List<object>();
            var list = Json.Get(tables["core_builds"], id);
            if (list == null) return result;
            foreach (var row in Json.Array(list).Take(3))
            {
                var ids = Json.List(row, "items").Select(x => Convert.ToString(x, CultureInfo.InvariantCulture)).ToArray();
                if (ids.Length != 3 || ids.Any(IsBoot)) throw new InvalidDataException("핵심 조합 형식 오류: " + id);
                foreach (var item in ids) Need(coreItems[item]);
                var copy = new Dictionary<string, object>(Json.Obj(row));
                copy["items"] = ids.Select(x => Int32.Parse(x, CultureInfo.InvariantCulture)).ToArray();
                result.Add(copy);
            }
            return result;
        }
        private List<object> Spells(string id)
        {
            var result = new List<object>();
            foreach (var pair in HeroTable("hero_spells", id).Where(x => !Json.Bool(x.Value, "low_sample")).OrderByDescending(x => Json.Int(x.Value, "games")).ThenBy(x => x.Key, StringComparer.Ordinal).Take(2))
            {
                var combo = pair.Key.Split('+').Select(x => spells[x]).ToArray();
                if (combo.Length != 2) throw new InvalidDataException("주문 조합 형식 오류: " + id);
                foreach (var spell in combo) Need(spell);
                result.Add(Json.Of("items", combo, "games", Json.Int(pair.Value, "games")));
            }
            return result;
        }
        internal object Build()
        {
            var rows = new List<object>();
            foreach (var pair in Json.Obj(tables["heroes"]))
            {
                var id = pair.Key;
                var row = new Dictionary<string, object>(Json.Obj(champions[id])); Need(row);
                row.Add("stats", Stats(pair.Value));
                row.Add("augments", Augments(id));
                row.Add("builds", Builds(id));
                row.Add("spells", Spells(id));
                row.Add("items", Equipment(id, "hero_items", "equipment_recommendation_heroes", false));
                row.Add("boots", Equipment(id, "hero_item_holdings", "equipment_heroes", true));
                rows.Add(row);
            }
            if (rows.Count == 0 || augments.Count == 0) throw new InvalidDataException("빈 스냅샷");
            foreach (var row in augments.Values) Need(row);
            var iconData = new System.Collections.Concurrent.ConcurrentDictionary<string, object>();
            var groups = neededImages.GroupBy(path => imageUrls[path]).ToArray();
            var completed = 0;
            report("로컬 아이콘 확인 중… 0/" + groups.Length);
            Parallel.ForEach(groups, new ParallelOptions { MaxDegreeOfParallelism = 12 }, group =>
            {
                var encoded = "data:image/png;base64," + Convert.ToBase64String(cache.Resource(group.Key, true));
                foreach (var path in group) iconData[path] = encoded;
                var count = System.Threading.Interlocked.Increment(ref completed);
                if (count % 25 == 0 || count == groups.Length) report("로컬 아이콘 확인 중… " + count + "/" + groups.Length);
            });
            return Json.Of("schema", 1, "version", latest, "meta", tables["meta"], "gameVersion", gameVersion, "coreGameVersion", coreGameVersion, "champions", rows, "augmentCatalog", augments,
                "itemCatalog", items.Where(x => neededImages.Contains(Json.Str(x.Value, "iconUrl"))).ToDictionary(x => x.Key, x => x.Value),
                "coreItemCatalog", coreGameVersion == gameVersion ? null : coreItems.Where(x => neededImages.Contains(Json.Str(x.Value, "iconUrl"))).ToDictionary(x => x.Key, x => x.Value), "iconData", iconData.ToDictionary(x => x.Key, x => x.Value));
        }
    }
}
