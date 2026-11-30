#include <emscripten/bind.h>
#include <regex.h>
#include <regex>
#include <string>
#include <vector>
#include <stdexcept>
extern "C" {
#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"
}

using emscripten::val;
using std::string;

static val capture(const string &text, size_t start, size_t end) {
    auto boundary = [&](size_t i) { return i == text.size() || (text[i] & 0xc0) != 0x80; };
    if (!boundary(start) || !boundary(end)) throw std::runtime_error("The engine captured part of a UTF-8 character.");
    return val(text.substr(start, end - start));
}

static void append(val &items, size_t start, size_t end, const val &groups) {
    auto item = val::object();
    item.set("start", start);
    item.set("end", end);
    item.set("groups", groups);
    items.call<void>("push", item);
}

static val posix(const string &engine, const string &pattern, const string &flags, const val &subjects, bool all) {
    if (pattern.find('\0') != string::npos) throw std::runtime_error("NUL in POSIX pattern");
    regex_t rx;
    int options = engine == "ere" ? REG_EXTENDED : 0;
    if (flags.find('i') != string::npos) options |= REG_ICASE;
    if (flags.find('m') != string::npos) options |= REG_NEWLINE;
    int rc = regcomp(&rx, pattern.c_str(), options);
    if (rc) {
        char message[256];
        regerror(rc, &rx, message, sizeof(message));
        throw std::runtime_error(message);
    }
    struct Cleanup {regex_t *rx; ~Cleanup() {regfree(rx);}} cleanup{&rx};
    auto result = val::array();
    std::vector<regmatch_t> spans(rx.re_nsub + 1);
    for (unsigned i = 0; i < subjects["length"].as<unsigned>(); ++i) {
        auto text = subjects[i].as<string>();
        if (text.find('\0') != string::npos) throw std::runtime_error("NUL in POSIX subject");
        auto items = val::array();
        size_t from = 0;
        while (from <= text.size()) {
            int mode = from && !(options & REG_NEWLINE && text[from - 1] == '\n') ? REG_NOTBOL : 0;
            rc = regexec(&rx, text.c_str() + from, spans.size(), spans.data(), mode);
            if (rc == REG_NOMATCH) break;
            if (rc) throw std::runtime_error("regexec failed");
            auto groups = val::array();
            for (size_t j = 1; j < spans.size(); ++j) {
                auto s = spans[j];
                groups.set(j - 1, s.rm_so < 0 ? val::null() : capture(text, from + s.rm_so, from + s.rm_eo));
            }
            append(items, from + spans[0].rm_so, from + spans[0].rm_eo, groups);
            if (!all) break;
            from += spans[0].rm_eo + (spans[0].rm_so == spans[0].rm_eo);
        }
        result.set(i, items);
    }
    return result;
}

static val cpp(const string &pattern, const string &flags, const val &subjects, bool all) {
    auto options = std::regex::ECMAScript;
    if (flags.find('i') != string::npos) options |= std::regex::icase;
    std::regex rx(pattern, options);
    auto result = val::array();
    for (unsigned i = 0; i < subjects["length"].as<unsigned>(); ++i) {
        auto text = subjects[i].as<string>();
        auto items = val::array();
        for (std::sregex_iterator it(text.begin(), text.end(), rx), end; it != end; ++it) {
            auto groups = val::array();
            for (size_t j = 1; j < it->size(); ++j)
                groups.set(j - 1, (*it)[j].matched ? capture(text, it->position(j), it->position(j) + it->length(j)) : val::null());
            append(items, it->position(), it->position() + it->length(), groups);
            if (!all) break;
        }
        result.set(i, items);
    }
    return result;
}

static val lua(const string &pattern, const val &subjects, bool all) {
    auto state = luaL_newstate();
    if (!state) throw std::bad_alloc();
    struct Cleanup {lua_State *s; ~Cleanup() {lua_close(s);}} cleanup{state};
    luaopen_string(state);
    auto result = val::array();
    for (unsigned i = 0; i < subjects["length"].as<unsigned>(); ++i) {
        auto text = subjects[i].as<string>();
        auto items = val::array();
        size_t from = 0, previousEnd = string::npos;
        while (from <= text.size()) {
            lua_getfield(state, 1, "find");
            lua_pushlstring(state, text.data(), text.size());
            lua_pushlstring(state, pattern.data(), pattern.size());
            lua_pushinteger(state, from + 1);
            if (lua_pcall(state, 3, LUA_MULTRET, 0)) throw std::runtime_error(lua_tostring(state, -1));
            if (lua_isnil(state, 2)) break;
            size_t start = lua_tointeger(state, 2) - 1, end = lua_tointeger(state, 3);
            if (end != previousEnd) {
                auto groups = val::array();
                for (int j = 4; j <= lua_gettop(state); ++j) {
                    size_t len;
                    const char *s = lua_tolstring(state, j, &len);
                    groups.set(j - 4, string(s, len));
                }
                append(items, start, end, groups);
                previousEnd = end;
            }
            lua_settop(state, 1);
            if (!all || pattern.starts_with("^")) break;
            from = end + (end == start);
        }
        lua_settop(state, 1);
        result.set(i, items);
    }
    return result;
}

static val find(const string &engine, const string &pattern, const string &flags, const val &subjects, bool all) {
    try {
        if (engine == "cpp") return cpp(pattern, flags, subjects, all);
        if (engine == "lua") return lua(pattern, subjects, all);
        return posix(engine, pattern, flags, subjects, all);
    } catch (const std::exception &e) { return val(string(e.what())); }
}

EMSCRIPTEN_BINDINGS(regexr) {emscripten::function("find", &find);}
