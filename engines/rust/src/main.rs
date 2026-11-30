use regex::RegexBuilder;
use serde_json::{json, Map, Value};
use std::io;

fn matches(req: Value) -> Result<Value, regex::Error> {
    let flags = req["flags"].as_str().unwrap();
    let rx = RegexBuilder::new(req["pattern"].as_str().unwrap())
        .case_insensitive(flags.contains('i')).multi_line(flags.contains('m'))
        .dot_matches_new_line(flags.contains('s')).ignore_whitespace(flags.contains('x'))
        .swap_greed(flags.contains('U')).build()?;
    let limit = if req["all"] == true { usize::MAX } else { 1 };
    let mut results = vec![];
    for text in req["subjects"].as_array().unwrap() {
        let mut items = vec![];
        for captures in rx.captures_iter(text.as_str().unwrap()).take(limit) {
            let values: Vec<_> = captures.iter().map(|m| m.map(|s| s.as_str())).collect();
            let names: Map<_, _> = rx.capture_names().flatten().map(|name|
                (name.to_string(), json!(captures.name(name).map(|m| m.as_str())))).collect();
            let replacement = req["template"].as_str().map(|template| {
                let mut value = String::new();
                captures.expand(template, &mut value);
                value
            });
            items.push(json!({"index":captures.get(0).unwrap().start(),"values":values,"names":names,"replacement":replacement}));
        }
        results.push(items);
    }
    Ok(json!(results))
}

fn main() {
    let req = serde_json::from_reader(io::stdin()).unwrap();
    println!("{}", matches(req).unwrap_or_else(|e| json!(e.to_string())));
}
