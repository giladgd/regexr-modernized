import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.teavm.jso.JSExport;
import org.teavm.jso.JSBody;
import org.teavm.jso.JSObject;
import org.teavm.jso.core.JSArray;
import org.teavm.jso.core.JSString;

public class Regexr {
    @JSBody(params = {"index", "values", "replacement"}, script = "return {index, values, replacement};")
    private static native JSObject match(int index, JSArray<JSString> values, String replacement);

    @JSBody(params = {"value"}, script = "return JSON.stringify(value);")
    private static native String json(JSObject value);

    @JSExport
    public static String find(String pattern, String flags, JSArray<JSString> subjects, boolean all, String template) {
        try {
            int options = 0;
            if (flags.contains("i")) options |= Pattern.CASE_INSENSITIVE;
            if (flags.contains("m")) options |= Pattern.MULTILINE;
            if (flags.contains("s")) options |= Pattern.DOTALL;
            if (flags.contains("x")) options |= Pattern.COMMENTS;
            Pattern regex = Pattern.compile(pattern, options);
            JSArray<JSArray<JSObject>> results = new JSArray<>();
            for (int i = 0; i < subjects.getLength(); i++) {
                Matcher matcher = regex.matcher(subjects.get(i).stringValue());
                JSArray<JSObject> items = new JSArray<>();
                int previous = 0;
                while (matcher.find()) {
                    JSArray<JSString> values = new JSArray<>();
                    for (int j = 0; j <= matcher.groupCount(); j++) {
                        String value = matcher.group(j);
                        values.push(value == null ? null : JSString.valueOf(value));
                    }
                    String replacement = null;
                    if (template != null) {
                        StringBuffer buffer = new StringBuffer();
                        matcher.appendReplacement(buffer, template);
                        replacement = buffer.substring(matcher.start() - previous);
                    }
                    items.push(match(matcher.start(), values, replacement));
                    previous = matcher.end();
                    if (!all) break;
                }
                results.push(items);
            }
            return json(results);
        } catch (RuntimeException err) {
            return json(JSString.valueOf(err.toString()));
        }
    }
}
