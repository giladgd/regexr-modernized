using System.Runtime.InteropServices.JavaScript;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

record CaptureResult(int index, string?[] values, Dictionary<string, string?> names, string? replacement);
[JsonSerializable(typeof(List<List<CaptureResult>>))]
partial class ResultJson : JsonSerializerContext {}

public partial class Program {
    public static void Main() {}

    [JSExport]
    public static string Find(string pattern, string flags, string[] subjects, bool all, string? template) {
        var options = RegexOptions.CultureInvariant;
        if (flags.Contains('i')) options |= RegexOptions.IgnoreCase;
        if (flags.Contains('m')) options |= RegexOptions.Multiline;
        if (flags.Contains('s')) options |= RegexOptions.Singleline;
        if (flags.Contains('x')) options |= RegexOptions.IgnorePatternWhitespace;
        var regex = new Regex(pattern, options);
        var results = new List<List<CaptureResult>>();
        foreach (var subject in subjects) {
            var items = new List<CaptureResult>();
            for (var m = regex.Match(subject); m.Success; m = m.NextMatch()) {
                var values = regex.GetGroupNumbers().Select(n => m.Groups[n].Success ? m.Groups[n].Value : null).ToArray();
                var names = regex.GetGroupNames().ToDictionary(name => name, name => m.Groups[name].Success ? m.Groups[name].Value : null);
                items.Add(new(m.Index, values, names, template == null ? null : m.Result(template)));
                if (!all) break;
            }
            results.Add(items);
        }
        return JsonSerializer.Serialize(results, ResultJson.Default.ListListCaptureResult);
    }
}
