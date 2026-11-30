package main

import (
	"encoding/json"
	"os"
	"regexp"
	"strings"
)

type request struct {
	Template *string
	Pattern  string
	Flags    string
	Subjects []string
	All      bool
}

type match struct {
	Replacement *string            `json:"replacement,omitempty"`
	Index       int                `json:"index"`
	Values      []*string          `json:"values"`
	Names       map[string]*string `json:"names"`
}

func main() {
	var req request
	if err := json.NewDecoder(os.Stdin).Decode(&req); err != nil {
		panic(err)
	}
	flags := strings.ReplaceAll(req.Flags, "g", "")
	if flags != "" {
		req.Pattern = "(?" + flags + ")" + req.Pattern
	}
	rx, err := regexp.Compile(req.Pattern)
	output := json.NewEncoder(os.Stdout)
	if err != nil {
		output.Encode(err.Error())
		return
	}
	count := 1
	if req.All {
		count = -1
	}
	results := make([][]match, 0, len(req.Subjects))
	for _, text := range req.Subjects {
		items := []match{}
		for _, spans := range rx.FindAllStringSubmatchIndex(text, count) {
			m := match{Index: spans[0], Values: make([]*string, len(spans)/2), Names: map[string]*string{}}
			for i, name := range rx.SubexpNames() {
				if spans[2*i] >= 0 {
					value := text[spans[2*i]:spans[2*i+1]]
					m.Values[i] = &value
					if name != "" {
						m.Names[name] = &value
					}
				}
			}
			if req.Template != nil {
				output := string(rx.ExpandString(nil, *req.Template, text, spans))
				m.Replacement = &output
			}
			items = append(items, m)
		}
		results = append(results, items)
	}
	output.Encode(results)
}
