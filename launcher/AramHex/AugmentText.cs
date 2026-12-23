using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace MayhemPocket.AramHex
{
    internal sealed class AugmentText
    {
        private readonly object strings;
        private readonly string skill;
        private readonly Dictionary<string, double[]> values = new Dictionary<string, double[]>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, object> calculations = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
        private static readonly Regex Variables = new Regex(@"@([^@]+)@");
        private static readonly Regex Translations = new Regex(@"\{\{\s*([^{}]+?)\s*\}\}");
        private static readonly Regex NameAndScale = new Regex(@"^([\w.]+)(?:\*(\d+))?$");

        internal sealed class Result
        {
            internal string Text;
            internal readonly List<string> Resolved = new List<string>();
            internal readonly List<string> Unresolved = new List<string>();
        }

        internal AugmentText(object strings, object spell, object definition)
        {
            this.strings = strings;
            var name = Json.Opt(definition, "AugmentNameId");
            // Four distinct definitions explicitly identify the enhanced skill.
            var match = Regex.Match(name, @"^GoH_PentakillAug_([QWER])$");
            skill = match.Success ? match.Groups[1].Value : null;
            AddValues(Json.List(spell, "DataValues"));
            AddValues(Json.List(Json.Get(Json.Get(spell, "DataValuesModeOverride"), "kiwi"), "SpellDataValues"));
            var map = Json.Get(spell, "mSpellCalculations") as Dictionary<string, object>;
            if (map != null) foreach (var pair in map) calculations.Add(pair.Key, pair.Value);
        }

        private void AddValues(IEnumerable<object> entries)
        {
            foreach (var entry in entries)
            {
                var name = Json.Opt(entry, "name");
                if (name.Length > 0) values[name] = Json.List(entry, "values").Select(x => Convert.ToDouble(x, CultureInfo.InvariantCulture)).ToArray();
            }
        }

        // CommunityDragon BIN property hashes use lower-case FNV-1a (32 bit).
        internal static string HashName(string name)
        {
            uint hash = 2166136261;
            foreach (var b in Encoding.UTF8.GetBytes(name.ToLowerInvariant())) hash = unchecked((hash ^ b) * 16777619);
            return "{" + hash.ToString("x8", CultureInfo.InvariantCulture) + "}";
        }

        private static string Format(double value)
        {
            return value.ToString("G7", CultureInfo.InvariantCulture);
        }
        private bool Constant(string name, out double number)
        {
            double[] data;
            number = 0;
            if (!values.TryGetValue(name, out data) || data.Length == 0 || data.Any(x => x != data[0])) return false;
            number = data[0];
            return !Double.IsNaN(number) && !Double.IsInfinity(number);
        }
        private bool Part(object part, out double start, out double end)
        {
            start = end = 0;
            switch (Json.Opt(part, "__type"))
            {
                case "NumberCalculationPart":
                    if (Json.Get(part, "mNumber") == null) return false;
                    start = end = Json.Num(part, "mNumber"); return true;
                case "NamedDataValueCalculationPart":
                    if (!Constant(Json.Opt(part, "mDataValue"), out start)) return false;
                    end = start; return true;
                case "ByCharLevelInterpolationCalculationPart":
                    if (Json.Get(part, "mStartValue") == null || Json.Get(part, "mEndValue") == null) return false;
                    // Both endpoints are explicitly stored. The actual champion level is dynamic.
                    start = Json.Num(part, "mStartValue"); end = Json.Num(part, "mEndValue"); return true;
                default: return false;
            }
        }

        private string StatName(object part)
        {
            if (Object.Equals(Json.Get(part, "UseNewStats"), true)) return null;
            var stat = Json.Get(part, "mStat") == null ? 0 : Json.Int(part, "mStat");
            var formula = Json.Get(part, "mStatFormula") == null ? 0 : Json.Int(part, "mStatFormula");
            string name;
            switch (stat)
            {
                case 0: name = "주문력"; break;
                case 1: name = "방어력"; break;
                case 2: name = "공격력"; break;
                case 6: name = "마법 저항력"; break;
                case 11: name = "스킬 가속"; break;
                case 12: name = formula == 0 ? "최대 체력" : "체력"; break;
                default: return null;
            }
            if (formula == 1) name = "기본 " + name;
            else if (formula == 2) name = "추가 " + name;
            else if (formula != 0) return null;
            return Object.Equals(Json.Get(part, "UseTargetStats"), true) ? "대상 " + name : name;
        }

        private string Calculate(string name, bool explicitPercent, double scale)
        {
            object calculation;
            if (!calculations.TryGetValue(name, out calculation) && !calculations.TryGetValue(HashName(name), out calculation)) return null;
            if (Json.Opt(calculation, "__type") != "GameCalculation" || Json.Get(calculation, "mRangedMultiplier") != null || Json.Get(calculation, "ResultModifier") != null) return null;
            var parts = Json.List(calculation, "mFormulaParts").ToArray();
            if (parts.Length == 0) return null;
            var percent = Object.Equals(Json.Get(calculation, "mDisplayAsPercent"), true);
            if (percent && scale != 1) return null;
            var factor = scale * (percent ? 100 : 1);
            var multiplier = Json.Get(calculation, "mMultiplier");
            if (multiplier != null)
            {
                double lo, hi;
                if (!Part(multiplier, out lo, out hi) || lo != hi) return null;
                factor *= lo;
            }
            double start = 0, end = 0;
            var ratios = new List<string>();
            foreach (var part in parts)
            {
                double lo, hi;
                if (Part(part, out lo, out hi)) { start += lo; end += hi; continue; }
                double ratio;
                var kind = Json.Opt(part, "__type");
                if (kind == "StatByNamedDataValueCalculationPart")
                {
                    if (!Constant(Json.Opt(part, "mDataValue"), out ratio)) return null;
                }
                else if (kind == "StatByCoefficientCalculationPart" && Json.Get(part, "mCoefficient") != null) ratio = Json.Num(part, "mCoefficient");
                else return null;
                var stat = StatName(part);
                if (stat == null || ratio < 0 || factor < 0 || explicitPercent) return null;
                if (ratio != 0) ratios.Add(percent ? stat + " 1당 " + Format(ratio * factor) + "%" : stat + "의 " + Format(ratio * factor * 100) + "%");
            }
            var terms = new List<string>();
            if (start != 0 || end != 0 || ratios.Count == 0)
            {
                var text = Format(start * factor) + (start == end ? "" : "~" + Format(end * factor));
                text += percent && !explicitPercent ? "%" : "";
                if (start != end) text += "(레벨에 따라)";
                terms.Add(text);
            }
            terms.AddRange(ratios);
            return String.Join(" + ", terms);
        }

        private string Translate(Match match, Result result, int depth)
        {
            var key = match.Groups[1].Value.Trim();
            if (key.Equals("SpellName", StringComparison.OrdinalIgnoreCase) && skill != null)
            {
                result.Resolved.Add(key);
                return skill;
            }
            var translation = Json.Get(strings, key.ToLowerInvariant()) as string;
            if (translation == null || depth >= 6 || translation.Trim() == match.Value)
            {
                result.Unresolved.Add(key);
                return key.Equals("SpellName", StringComparison.OrdinalIgnoreCase) ? "[스킬 미확인]" : "[용어 미확인]";
            }
            return Translations.Replace(translation, m => Translate(m, result, depth + 1));
        }

        internal Result Render(string raw)
        {
            var result = new Result();
            var text = Translations.Replace(raw, m => Translate(m, result, 0));
            var expanded = text;
            text = Variables.Replace(text, match =>
            {
                var token = match.Groups[1].Value;
                if (token.Equals("SpellName", StringComparison.OrdinalIgnoreCase) && skill != null)
                {
                    result.Resolved.Add(token);
                    return skill;
                }
                var parsed = NameAndScale.Match(token);
                if (parsed.Success)
                {
                    var name = parsed.Groups[1].Value;
                    var factor = parsed.Groups[2].Success ? Double.Parse(parsed.Groups[2].Value, CultureInfo.InvariantCulture) : 1;
                    double number;
                    string replacement = null;
                    // A named calculation takes precedence over a raw value of the same name.
                    if (calculations.ContainsKey(name) || calculations.ContainsKey(HashName(name)))
                        replacement = Calculate(name, match.Index + match.Length < expanded.Length && expanded[match.Index + match.Length] == '%', factor);
                    else if (Constant(name, out number)) replacement = Format(number * factor);
                    if (replacement != null)
                    {
                        result.Resolved.Add(token);
                        return replacement;
                    }
                }
                result.Unresolved.Add(token);
                if (Regex.IsMatch(token, @"^f\d+$", RegexOptions.IgnoreCase)) return "[게임 중 집계]";
                return token.Equals("SpellName", StringComparison.OrdinalIgnoreCase) ? "[스킬 미확인]" : "[수치 미확인]";
            });
            text = Regex.Replace(text, @"\{\{[^{}]*\}\}|@[^@]*@", "[값 미확인]");
            text = Regex.Replace(text, "%i:[^%]+%", "");
            text = Regex.Replace(text, "<br\\s*/?>", "\n", RegexOptions.IgnoreCase);
            text = WebUtility.HtmlDecode(Regex.Replace(text, "<[^>]+>", ""));
            result.Text = Regex.Replace(text, "[ \\t]+", " ").Trim();
            return result;
        }
    }
}
