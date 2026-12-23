using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace MayhemPocket.AramHex
{
    internal interface ISource : IDisposable { byte[] Read(string url); }

    internal sealed class PublicSource : ISource
    {
        private readonly HttpClient client = new HttpClient { Timeout = TimeSpan.FromSeconds(120) };
        internal PublicSource()
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            client.DefaultRequestHeaders.UserAgent.ParseAdd("MayhemPocket/0.2.0-beta.1");
        }
        public byte[] Read(string url)
        {
            using (var response = client.GetAsync(url).GetAwaiter().GetResult())
            {
                response.EnsureSuccessStatusCode();
                return response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult();
            }
        }
        public void Dispose() { client.Dispose(); }
    }

    internal sealed class Cache
    {
        internal const string AramHex = "https://raw.githubusercontent.com/czgreat/aramhex-data/";
        internal const string Dragon = "https://ddragon.leagueoflegends.com/";
        internal const string Community = "https://raw.communitydragon.org/";
        private readonly string root;
        private readonly ISource source;
        internal Cache(string root, ISource source) { this.root = root; this.source = source; }
        internal int Downloads;
        internal static string Hash(byte[] bytes)
        {
            using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
        }
        internal static void AtomicWrite(string path, byte[] bytes)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                {
                    stream.Write(bytes, 0, bytes.Length);
                    stream.Flush(true);
                }
                if (File.Exists(path)) File.Replace(temp, path, null);
                else File.Move(temp, path);
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
        internal static byte[] Verified(string path, string expected)
        {
            if (!File.Exists(path)) return null;
            var bytes = File.ReadAllBytes(path);
            return String.Equals(Hash(bytes), expected, StringComparison.OrdinalIgnoreCase) ? bytes : null;
        }
        private byte[] Fetch(string url)
        {
            var bytes = source.Read(url);
            System.Threading.Interlocked.Increment(ref Downloads);
            return bytes;
        }
        internal object Latest() { return Json.Parse(Fetch(AramHex + "main/latest.json")); }
        internal object Stats(string url, object entry)
        {
            var sha = Json.Str(entry, "sha256").ToLowerInvariant();
            if (!Regex.IsMatch(sha, "^[a-f0-9]{64}$")) throw new InvalidDataException("통계 해시 형식 오류");
            var path = Path.Combine(root, "objects", sha + ".json");
            var bytes = Verified(path, sha);
            if (bytes == null)
            {
                bytes = Fetch(url);
                if (Hash(bytes) != sha || bytes.LongLength != Json.Int(entry, "size")) throw new InvalidDataException("통계 파일 검증 실패: " + url);
                var parsed = Json.Parse(bytes);
                AtomicWrite(path, bytes);
                return parsed;
            }
            if (bytes.LongLength != Json.Int(entry, "size")) throw new InvalidDataException("통계 파일 크기 불일치: " + url);
            return Json.Parse(bytes);
        }
        // URL hashes isolate patch-specific resources. The sidecar proves bytes survived local storage.
        internal byte[] Resource(string url, bool image = false, bool refresh = false)
        {
            var key = Hash(System.Text.Encoding.UTF8.GetBytes(url));
            var path = Path.Combine(root, "resources", key + (image ? ".png" : ".json"));
            var checksum = path + ".sha256";
            byte[] bytes = null;
            if (!refresh && File.Exists(checksum)) bytes = Verified(path, File.ReadAllText(checksum).Trim());
            if (bytes != null) return bytes;
            bytes = Fetch(url);
            if (image)
            {
                byte[] signature = { 137, 80, 78, 71, 13, 10, 26, 10 };
                if (!bytes.Take(8).SequenceEqual(signature)) throw new InvalidDataException("PNG 형식 오류: " + url);
            }
            else Json.Parse(bytes);
            AtomicWrite(path, bytes);
            AtomicWrite(checksum, System.Text.Encoding.ASCII.GetBytes(Hash(bytes)));
            return bytes;
        }
    }
}
