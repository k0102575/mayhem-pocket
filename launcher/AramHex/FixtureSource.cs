#if NET8_0 || ARAMHEX_TEST
using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;

namespace MayhemPocket.AramHex
{
    // Replays captured public JSON and PNG bytes through the identical updater/cache code path.
    // This implementation is excluded from the distributed Windows executable.
    internal sealed class FixtureSource : ISource
    {
        private readonly string root;
        private readonly string failure;
        private readonly Dictionary<string, string> images = new Dictionary<string, string>();
        private readonly string version;
        internal FixtureSource(string root, string failure)
        {
            this.root = Path.GetFullPath(root); this.failure = failure;
            var latest = Json.Parse(File.ReadAllBytes(Path.Combine(root, "cache", "latest.json")));
            var patch = Json.Str(latest, "patch");
            version = Json.Array(Json.Parse(File.ReadAllBytes(Path.Combine(root, "cache", "versions.json")))).Cast<string>().First(x => x.StartsWith(patch + ".", StringComparison.Ordinal));
            foreach (var kind in new[] { "champion", "item", "summoner" })
            {
                var group = kind == "summoner" ? "spell" : kind;
                var catalog = Json.Map(Json.Parse(File.ReadAllBytes(Path.Combine(root, "cache", version, kind + ".json"))), "data");
                foreach (var pair in catalog)
                {
                    var id = kind == "item" ? pair.Key : Json.Str(pair.Value, "key");
                    var filename = Json.Str(Json.Get(pair.Value, "image"), "full");
                    images[Cache.Dragon + "cdn/" + version + "/img/" + group + "/" + filename] = Path.Combine(root, "data", "images", version, group, id + ".png");
                }
            }
            foreach (var row in Json.Array(Json.Parse(File.ReadAllBytes(Path.Combine(root, "cache", version, "cherry-augments.json")))))
            {
                var path = Json.Str(row, "augmentSmallIconPath").ToLowerInvariant().Replace("/lol-game-data/assets/", "");
                var id = Json.Str(row, "id");
                var image = Path.Combine(root, "data", "images", version, "augment", id + ".png");
                if (File.Exists(image)) images[Cache.Community + patch + "/plugins/rcp-be-lol-game-data/global/default/" + path] = image;
            }
        }
        public byte[] Read(string url)
        {
            int delay;
            if (Int32.TryParse(Environment.GetEnvironmentVariable("MAYHEM_FIXTURE_DELAY_MS"), out delay) && delay > 0) System.Threading.Thread.Sleep(delay);
            if (!String.IsNullOrEmpty(failure) && url.Contains(failure)) throw new IOException("테스트 다운로드 실패: " + url);
            string image;
            if (images.TryGetValue(url, out image)) return File.ReadAllBytes(image);
            var name = url.Split('/').Last();
            var directory = url.StartsWith(Cache.AramHex, StringComparison.Ordinal) || name == "versions.json" ? Path.Combine(root, "cache") : Path.Combine(root, "cache", version);
            return File.ReadAllBytes(Path.Combine(directory, name));
        }
        public void Dispose() { }
    }
}
#endif
