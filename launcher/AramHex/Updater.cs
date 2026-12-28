using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace MayhemPocket.AramHex
{
    internal sealed class Updater
    {
        internal const int ConverterVersion = 4;
        private readonly string root;
        private readonly Cache cache;
        private readonly Action<string> report;
        internal Updater(string root, ISource source, Action<string> report)
        {
            this.root = root; cache = new Cache(Path.Combine(root, "cache"), source); this.report = report;
        }
        internal string DataPath { get { return Path.Combine(root, "data", "mayhem-data.js"); } }
        private string StatePath { get { return Path.Combine(root, "cache", "published.json"); } }
        internal int Downloads { get { return cache.Downloads; } }
        internal static void ValidateLatest(object latest)
        {
            var patch = Json.Str(latest, "patch");
            if (Json.Int(latest, "schema_version") != 1 || Json.Str(latest, "mode") != "normal" || Json.Int(latest, "seq") <= 0 || !Regex.IsMatch(patch, @"^\d+\.\d+$") || Json.Str(latest, "path") != "patches/" + patch + "/normal")
                throw new InvalidDataException("지원하지 않는 AramHex 스냅샷 형식");
            foreach (var name in Snapshot.StatFiles) Json.Required(Json.Get(latest, "files"), name + ".json");
        }
        private bool Current(string identity)
        {
            if (!File.Exists(StatePath)) return false;
            try
            {
                var state = Json.Parse(File.ReadAllBytes(StatePath));
                return Json.Int(state, "converterVersion") == ConverterVersion && Json.Str(state, "identity") == identity && Cache.Verified(DataPath, Json.Str(state, "sha256")) != null;
            }
            catch (Exception) { return false; }
        }
        private string Identity(object latest)
        {
            var files = Json.Map(latest, "files");
            return Cache.Hash(Json.Bytes(new object[] { Json.Str(latest, "seq"), Json.Str(latest, "patch"), Json.Str(latest, "snapshot_at"), Snapshot.StatFiles.Select(name => Json.Str(files[name + ".json"], "sha256")).ToArray() }));
        }
        internal bool Refresh()
        {
            report("최신 통계 버전 확인 중…");
            var latest = cache.Latest(); ValidateLatest(latest);
            var identity = Identity(latest);
            if (Current(identity)) return false;
            var patch = Json.Str(latest, "patch");
            var prefix = Cache.AramHex + "data-v" + Json.Str(latest, "seq") + "/" + Json.Str(latest, "path") + "/";
            report("변경된 통계 파일 확인 및 SHA-256 검증 중…");
            var stats = new System.Collections.Concurrent.ConcurrentDictionary<string, object>();
            var files = Json.Get(latest, "files");
            // Identical tables share one cache path. Keep each hash on a single worker.
            var groups = Snapshot.StatFiles.GroupBy(name =>
                Json.Str(Json.Get(files, name + ".json"), "sha256"), StringComparer.OrdinalIgnoreCase);
            Parallel.ForEach(groups, new ParallelOptions { MaxDegreeOfParallelism = 6 }, group =>
            {
                foreach (var name in group)
                    stats[name] = cache.Stats(prefix + name + ".json", Json.Get(files, name + ".json"));
            });
            report("한국어 게임 리소스 버전 확인 중…");
            var versions = Json.Array(Json.Parse(cache.Resource(Cache.Dragon + "api/versions.json", refresh: true))).Cast<string>().ToArray();
            var gameVersion = versions.FirstOrDefault(v => v.StartsWith(patch + ".", StringComparison.Ordinal) && Regex.IsMatch(v, @"^\d+\.\d+\.\d+$"));
            if (gameVersion == null) throw new InvalidDataException("게임 버전에 맞는 한국어 리소스가 없습니다: " + patch);
            var corePatch = Json.Str(Json.Get(Json.Get(stats["meta"], "components"), "core"), "patch");
            if (!Regex.IsMatch(corePatch, @"^\d+\.\d+$")) throw new InvalidDataException("핵심 빌드 패치 형식 오류");
            var coreGameVersion = versions.FirstOrDefault(v => v.StartsWith(corePatch + ".", StringComparison.Ordinal) && Regex.IsMatch(v, @"^\d+\.\d+\.\d+$"));
            if (coreGameVersion == null) throw new InvalidDataException("핵심 빌드 패치의 한국어 리소스가 없습니다: " + corePatch);
            var dd = Cache.Dragon + "cdn/" + gameVersion + "/data/ko_KR/";
            var cd = Cache.Community + patch + "/";
            var urls = new Dictionary<string, string> {
                {"champion", dd + "champion.json"}, {"item", dd + "item.json"}, {"summoner", dd + "summoner.json"},
                {"cherry-augments", cd + "plugins/rcp-be-lol-game-data/global/ko_kr/v1/cherry-augments.json"},
                {"kiwi.bin", cd + "game/maps/modespecificdata/kiwi.bin.json"}, {"lol.stringtable", cd + "game/ko_kr/data/menu/en_us/lol.stringtable.json"}
            };
            if (coreGameVersion != gameVersion) urls.Add("core-item", Cache.Dragon + "cdn/" + coreGameVersion + "/data/ko_KR/item.json");
            var resources = new System.Collections.Concurrent.ConcurrentDictionary<string, object>();
            Parallel.ForEach(urls, new ParallelOptions { MaxDegreeOfParallelism = 6 }, pair => resources[pair.Key] = Json.Parse(cache.Resource(pair.Value)));
            report("챔피언, 증강, 아이템 ID 및 한국어 설명 결합 중…");
            var snapshot = new Snapshot(cache, latest, gameVersion, coreGameVersion, stats.ToDictionary(x => x.Key, x => x.Value), resources.ToDictionary(x => x.Key, x => x.Value), report);
            var data = snapshot.Build();
            report("검증된 데이터 게시 중…");
            var bytes = Json.Bytes(data, "window.MAYHEM_DATA = ", ";\n");
            // The page consumes exactly one atomically replaced file, including its version and all images.
            // Audit and bookkeeping are expendable; they never participate in page rendering.
            Cache.AtomicWrite(Path.Combine(root, "cache", "augment-audit.json"), Json.Bytes(snapshot.Audit));
            Cache.AtomicWrite(DataPath, bytes);
            try
            {
                Cache.AtomicWrite(StatePath, Json.Bytes(Json.Of("converterVersion", ConverterVersion, "identity", identity, "sha256", Cache.Hash(bytes), "version", latest, "gameVersion", gameVersion)));
            }
            catch (IOException) { report("데이터 게시 완료 · 캐시 상태는 다음 갱신에서 복구합니다."); }
            catch (UnauthorizedAccessException) { report("데이터 게시 완료 · 캐시 상태는 다음 갱신에서 복구합니다."); }
            return true;
        }
        // A one-time, read-only preference migration. Existing browser preferences take precedence.
        private static void InstallPreferences(string root)
        {
            var output = Path.Combine(root, "data", "preferences.js");
            if (File.Exists(output)) return;
            var parent = Directory.GetParent(root);
            var preferences = Json.Of("theme", "dark", "favorites", new int[0]);
            if (parent != null && String.Equals(Path.GetFileName(root.TrimEnd(Path.DirectorySeparatorChar)), "aramhex", StringComparison.OrdinalIgnoreCase) && String.Equals(parent.Name, "mayhem-pocket", StringComparison.OrdinalIgnoreCase))
            {
                var legacy = Path.Combine(parent.FullName, "settings.json");
                if (File.Exists(legacy))
                {
                    try
                    {
                        var settings = Json.Parse(File.ReadAllBytes(legacy));
                        var theme = Json.Opt(settings, "theme");
                        if (theme == "dark" || theme == "light") preferences["theme"] = theme;
                        var ids = new List<int>();
                        foreach (var value in Json.List(settings, "favorites"))
                        {
                            int id;
                            if (Int32.TryParse(Convert.ToString(value, CultureInfo.InvariantCulture), NumberStyles.None, CultureInfo.InvariantCulture, out id) && id > 0 && !ids.Contains(id)) ids.Add(id);
                        }
                        preferences["favorites"] = ids.ToArray();
                    }
                    catch (Exception) { /* Unreadable legacy preferences must not prevent startup. */ }
                }
            }
            Cache.AtomicWrite(output, Json.Bytes(preferences, "window.MAYHEM_PREFERENCES = ", ";\n"));
        }

        internal static void InstallWeb(string source, string root)
        {
            var index = Path.Combine(source, "index.html");
            var assets = Path.Combine(source, "assets");
            if (!File.Exists(index) || !Directory.Exists(assets)) throw new FileNotFoundException("정적 웹 파일이 없습니다: " + source);
            foreach (var file in Directory.GetFiles(assets))
            {
                var bytes = File.ReadAllBytes(file);
                var target = Path.Combine(root, "assets", Path.GetFileName(file));
                if (Cache.Verified(target, Cache.Hash(bytes)) == null) Cache.AtomicWrite(target, bytes);
            }
            InstallPreferences(root);
            var page = File.ReadAllBytes(index);
            var installed = Path.Combine(root, "index.html");
            if (Cache.Verified(installed, Cache.Hash(page)) == null) Cache.AtomicWrite(installed, page);
        }
    }
}
