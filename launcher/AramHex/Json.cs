using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
#if NET8_0
using System.Text.Json;
#else
using System.Web.Script.Serialization;
#endif

namespace MayhemPocket.AramHex
{
    internal static class Json
    {
        private static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);

        internal static object Parse(byte[] bytes)
        {
#if NET8_0
            using (var document = JsonDocument.Parse(bytes, new JsonDocumentOptions { MaxDepth = 256 }))
                return ConvertElement(document.RootElement);
#else
            var text = Utf8.GetString(bytes);
            var serializer = new JavaScriptSerializer { MaxJsonLength = Int32.MaxValue, RecursionLimit = 256 };
            // CommunityDragon uses __type as an ordinary field. JavaScriptSerializer
            // reserves that name for CLR type metadata, so protect it during parsing.
            if (!text.Contains("\"__type\"")) return serializer.DeserializeObject(text);
            var marker = "mayhemType" + Guid.NewGuid().ToString("N");
            text = ProtectTypeField(text, marker);
            var parsed = serializer.DeserializeObject(text);
            RestoreTypeField(parsed, marker);
            return parsed;
#endif
        }
#if !NET8_0
        private static string ProtectTypeField(string text, string marker)
        {
            var result = new StringBuilder(text.Length);
            var cursor = 0;
            const string field = "\"__type\"";
            for (var i = 0; i < text.Length; i++)
            {
                if (text[i] != '"') continue;
                var start = i++;
                while (i < text.Length && text[i] != '"')
                {
                    if (text[i] == '\\') i++;
                    i++;
                }
                if (i >= text.Length) break;
                if (i - start + 1 != field.Length || String.CompareOrdinal(text, start, field, 0, field.Length) != 0) continue;
                var next = i + 1;
                while (next < text.Length && Char.IsWhiteSpace(text[next])) next++;
                if (next >= text.Length || text[next] != ':') continue;
                result.Append(text, cursor, start - cursor);
                result.Append('"').Append(marker).Append('"');
                cursor = i + 1;
            }
            result.Append(text, cursor, text.Length - cursor);
            return result.ToString();
        }
        private static void RestoreTypeField(object value, string marker)
        {
            var map = value as Dictionary<string, object>;
            if (map != null)
            {
                object type;
                if (map.TryGetValue(marker, out type))
                {
                    map.Remove(marker);
                    map.Add("__type", type);
                }
                foreach (var child in map.Values) RestoreTypeField(child, marker);
                return;
            }
            var array = value as object[];
            if (array != null) foreach (var child in array) RestoreTypeField(child, marker);
        }
#endif
#if NET8_0
        private static object ConvertElement(JsonElement value)
        {
            switch (value.ValueKind)
            {
                case JsonValueKind.Object: return value.EnumerateObject().ToDictionary(x => x.Name, x => ConvertElement(x.Value));
                case JsonValueKind.Array: return value.EnumerateArray().Select(ConvertElement).ToArray();
                case JsonValueKind.String: return value.GetString();
                case JsonValueKind.Number: long integer; return value.TryGetInt64(out integer) ? (object)integer : value.GetDouble();
                case JsonValueKind.True: return true;
                case JsonValueKind.False: return false;
                default: return null;
            }
        }
#endif
        internal static byte[] Bytes(object data, string prefix = "", string suffix = "")
        {
#if NET8_0
            var text = JsonSerializer.Serialize(data, new JsonSerializerOptions { MaxDepth = 256, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
#else
            var text = new JavaScriptSerializer { MaxJsonLength = Int32.MaxValue, RecursionLimit = 256 }.Serialize(data);
#endif
            return Utf8.GetBytes(prefix + text.Replace("\u2028", "\\u2028").Replace("\u2029", "\\u2029") + suffix);
        }

        internal static Dictionary<string, object> Obj(object value)
        {
            var map = value as Dictionary<string, object>;
            if (map == null) throw new InvalidDataException("JSON 객체 형식이 올바르지 않습니다.");
            return map;
        }
        internal static Dictionary<string, object> Map(object value, string key)
        {
            return Obj(Get(value, key));
        }
        internal static object Get(object value, string key)
        {
            var map = value as Dictionary<string, object>;
            object result;
            return map != null && map.TryGetValue(key, out result) ? result : null;
        }
        internal static string Str(object value, string key)
        {
            var item = Get(value, key);
            if (item == null) throw new InvalidDataException("필수 JSON 필드가 없습니다: " + key);
            return Convert.ToString(item, CultureInfo.InvariantCulture);
        }
        internal static string Opt(object value, string key)
        {
            return Convert.ToString(Get(value, key), CultureInfo.InvariantCulture) ?? "";
        }
        internal static long Int(object value, string key) { return Convert.ToInt64(Required(value, key), CultureInfo.InvariantCulture); }
        internal static double Num(object value, string key) { return Convert.ToDouble(Required(value, key), CultureInfo.InvariantCulture); }
        internal static bool Bool(object value, string key) { return Convert.ToBoolean(Required(value, key), CultureInfo.InvariantCulture); }
        internal static object Required(object value, string key)
        {
            var item = Get(value, key);
            if (item == null) throw new InvalidDataException("필수 JSON 필드가 없습니다: " + key);
            return item;
        }
        internal static IEnumerable<object> Array(object value)
        {
            var array = value as IEnumerable;
            if (array == null || value is string || value is IDictionary) throw new InvalidDataException("JSON 배열 형식이 올바르지 않습니다.");
            return array.Cast<object>();
        }
        internal static IEnumerable<object> List(object value, string key)
        {
            var array = Get(value, key);
            return array == null ? Enumerable.Empty<object>() : Array(array);
        }
        internal static Dictionary<string, object> Of(params object[] fields)
        {
            var result = new Dictionary<string, object>();
            for (var i = 0; i < fields.Length; i += 2) result.Add((string)fields[i], fields[i + 1]);
            return result;
        }
    }
}
