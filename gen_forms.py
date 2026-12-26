#!/usr/bin/env python3
"""Generate data/forms.json: for every entry, the exact form token(s) of the
headword as they appear in the example sentence (for highlighting), plus a
short Chinese formNote when the form differs from the headword (conjugation,
separable verb, adjective ending, contraction, plural...).

Run after editing examples in data/chunk-*.json, then run build.py.
words.json (build output) carries form/formNote/conj for the Space sync.
"""
import json, os, re, sys

BASE = os.path.dirname(os.path.abspath(__file__))
# Read examples straight from the chunk data (build.py regenerates words.json
# from these + forms.json, so words.json may lag behind example edits).
words = []
for _name in ["ab", "cf", "gk", "lr", "sz"]:
    for _row in json.load(open(os.path.join(BASE, "data", f"chunk-{_name}.json"),
                               encoding="utf-8")):
        words.append({"w": _row[0], "zh": _row[2], "pos": _row[3],
                      "ex": _row[5], "exZh": _row[6]})

TOKEN = re.compile(r"[A-Za-zÄÖÜäöüßé]+(?:-[A-Za-zÄÖÜäöüßé]+)*")
SEP_PREFIXES = ["fern", "an", "ab", "aus", "ein", "auf", "mit", "um", "vor",
                "zu", "weg", "los", "statt", "teil", "zurück", "weiter"]
PRONOUNS = {"ich", "du", "er", "sie", "es", "wir", "ihr", "Sie", "man"}

CONJ = {
    "sein": "ich bin · du bist · er/sie/es ist · wir sind · ihr seid · sie/Sie sind",
    "haben": "ich habe · du hast · er/sie/es hat · wir haben · ihr habt · sie/Sie haben",
    "können": "ich kann · du kannst · er/sie kann · wir können · ihr könnt",
    "müssen": "ich muss · du musst · er/sie muss · wir müssen · ihr müsst",
    "wollen": "ich will · du willst · er/sie will · wir wollen · ihr wollt",
    "dürfen": "ich darf · du darfst · er/sie darf · wir dürfen · ihr dürft",
    "sollen": "ich soll · du sollst · er/sie soll · wir sollen · ihr sollt",
    "möchten": "ich möchte · du möchtest · er/sie möchte · wir möchten",
    "mögen": "ich mag · du magst · er/sie mag · wir mögen · ihr mögt",
    "wissen": "ich weiß · du weißt · er/sie weiß · wir wissen · ihr wisst",
    "werden": "ich werde · du wirst · er/sie wird · wir werden · ihr werdet",
}

# headword -> (form tokens in example, note) for cases auto-detection
# cannot or should not guess.
MANUAL = {
    "sein": (["bin"], "例句里是变位形式：sein → ich bin（我是）。sein 的变位不规则，整组记。"),
    "sie": (["Sie"], "句首大写 Sie，这里是「她」（动词 kommt 是单数）；小写 sie 也是「他们」，大写 Sie 是「您」，靠动词分。"),
    "an": (["am"], "an + dem 合并成 am（在周一）。"),
    "ander-": (["andere"], "ander- 要加词尾：das andere Buch（另外那本书）。"),
    "letzt-": (["Letzte"], "letzt- 要加词尾：letzte Woche（上周）。"),
    "nächst-": (["Nächste"], "nächst- 要加词尾：nächste Woche（下周）。"),
    "lieb-": (["Liebe"], "lieb- 要加词尾：Liebe Anna（亲爱的安娜，写信开头）。"),
    "all-": (["Alle"], "all- 要加词尾：alle Kinder（所有孩子）。"),
    "dies-": (["Dieses"], "dies- 要加词尾：dieses Zimmer（这个房间）。"),
    "welch-": (["Welchen"], "welch- 要加词尾：welchen Bus（哪路公交车）。"),
    "unser-": (["Unser"], "unser- 是「我们的」，后面跟名词；词尾随名词变（unser Haus / unsere Wohnung）。"),
    "meist-": (["meisten"], "meist- 要加词尾：die meisten Schüler（大多数学生）。"),
    "Lieblings-": (["Lieblingsessen"], "Lieblings- 是前缀，后面拼名词：Lieblings + Essen = 最喜欢的食物。"),
    "der, die, das": (["Der", "die", "das"], "三个定冠词：der（阳）/ die（阴）/ das（中），名词连冠词一起记。"),
    "(sich) vorstellen": (["stelle", "vor"], "sich vorstellen 是「介绍自己」，句中分开：Ich stelle mich vor（我介绍一下自己）。sich 随主语变。"),
    "der/die Bekannte": (["Bekannter"], "例句里是阳性形式：ein Bekannter（一个熟人）；女性是 eine Bekannte。"),
    "weh tun": (["tut", "weh"], "weh tun 在句中分开：Mein Kopf tut weh（我头疼）。"),
    "Rad fahren": (["fahre", "Rad"], "Rad fahren 在句中分开：ich fahre … Rad（我骑自行车）。"),
    "gern(e)": (["gern"], "gern 和 gerne 都可以，意思一样（喜欢做某事）。"),
    "können": (["kann"], "情态动词变位不规则：können → ich kann（我能/会）。"),
    "dürfen": (["Darf"], "情态动词变位不规则：dürfen → darf ich …?（我可以……吗？）"),
    "müssen": (["muss"], "情态动词变位不规则：müssen → ich muss（我必须）。"),
    "wollen": (["will"], "情态动词变位不规则：wollen → ich will（我想/打算）。"),
    "wissen": (["weiß"], "变位不规则：wissen → ich weiß（我知道）。"),
    "mögen": (["mag"], "变位不规则：mögen → ich mag（我喜欢）。"),
    "wie viel": (["Wie", "viel"], "wie viel 连用问数量/价钱：Wie viel kostet das?（这个多少钱？）"),
    "die Hausfrau / der Hausmann": (["Hausfrau"], "女性 die Hausfrau（家庭主妇），男性 der Hausmann（家庭主夫）。"),
    "die Pommes frites": (["Pommes", "frites"], "Pommes frites 是固定说法（薯条），口语常只说 Pommes。"),
    "zum Beispiel": (["zum", "Beispiel"], "zum Beispiel 是固定说法（例如），缩写 z. B.。"),
    "ihr / ihm / ihn": (["ihn"], "ihn 是 er 的宾格（他，作宾语）：Ich sehe ihn（我看见他）。ihr=她/你们，ihm=给他。"),
    "was für ein": (["Was", "für", "ein"], "was für ein 连用问种类：Was für ein Auto …?（什么样的车？）"),
    "jeder": (["jeden"], "jeder 要加词尾：jeden Tag（每天），词尾随后面的名词变。"),
    "kennenlernen": (["lerne", "kennen"], "可分动词：kennenlernen 在句中分开 → ich lerne … kennen（认识）。"),
    "der Fuß": (["Fuß"], "zu Fuß 是固定说法（步行）：Ich gehe zu Fuß（我步行去）。复数 die Füße。"),
}

def base_word(w):
    return re.sub(r"^(der|die|das)\s+", "", w)

def tokens(ex):
    return TOKEN.findall(ex)

def stem_variants(inf):
    """Possible stems of a German infinitive for matching conjugated forms."""
    stems = set()
    if inf.endswith("en"):
        stems.add(inf[:-2])
    elif inf.endswith("n"):
        stems.add(inf[:-1])
    stems.add(inf)
    out = set(stems)
    for s in stems:
        # vowel change e->i/ie, a->ä, o->ö, u->ü, au->äu in stem
        for a, b in [("e", "i"), ("e", "ie"), ("a", "ä"), ("o", "ö"),
                     ("u", "ü"), ("au", "äu")]:
            if a in s:
                out.add(s.replace(a, b, 1))
        if s.endswith("e"):
            out.add(s[:-1])
    return {s for s in out if len(s) >= 2}

def subject_before(toks, idx):
    # pronoun anywhere adjacent-ish (questions put it after the verb)
    order = sorted(range(len(toks)), key=lambda i: abs(i - idx))
    for i in order:
        t = toks[i]
        if t in PRONOUNS or t.lower() in ("ich", "du", "er", "sie", "es",
                                          "wir", "ihr", "man"):
            return t if t == "Sie" else t.lower()
    return None

IMPERATIVES = {"bringen", "machen", "stellen", "öffnen", "drücken"}

def detect(x):
    w, ex, pos = x["w"], x["ex"], x["pos"]
    base = base_word(w)
    toks = tokens(ex)
    low = [t.lower() for t in toks]

    if w in MANUAL:
        form, note = MANUAL[w]
        return form, note

    # reflexive / (sich) verbs: strip marker, remember it
    reflexive = False
    verb = base
    m = re.match(r"^\(sich\)\s+(.+)$", base) or re.match(r"^sich\s+(.+)$", base)
    if m:
        reflexive = True
        verb = m.group(1)

    # 1) exact token (case-insensitive)
    for i, t in enumerate(toks):
        if t.lower() == verb.lower():
            form = [t]
            # noun: include matching article right before it
            art = re.match(r"^(der|die|das)\s+", w)
            if art and i > 0 and toks[i - 1].lower() == art.group(1):
                form = [toks[i - 1], t]
            if reflexive and "sich" not in low and not any(
                    p in low for p in ("mich", "dich", "uns", "euch")):
                return form, f"反身动词：{base}，sich 随主语变（ich→mich，du→dich，er/sie→sich）。"
            return form, ""

    # 2) separable verb: prefix token near the end + conjugated rest
    if pos == "动词":
        for p in SEP_PREFIXES:
            if verb.startswith(p) and len(verb) > len(p) + 2:
                rest = verb[len(p):]
                if p in low:
                    pi = len(low) - 1 - low[::-1].index(p)
                    for i, t in enumerate(toks):
                        if i == pi:
                            continue
                        if any(t.lower().startswith(s.lower())
                               for s in stem_variants(rest)):
                            note = (f"可分动词：{verb} 在句中分开 → {t} … {toks[pi]}"
                                    f"（{p} 放句尾）。")
                            if reflexive and any(q in low for q in
                                                 ("mich", "dich", "sich",
                                                  "uns", "euch")):
                                note += "sich 随主语变（mich/dich/sich）。"
                            return [t, toks[pi]], note

    # 3) conjugated verb: token starts with a stem variant
    if pos == "动词":
        stems = stem_variants(verb)
        for i, t in enumerate(toks):
            tl = t.lower()
            if any(tl.startswith(s.lower()) and tl != verb.lower()
                   for s in stems):
                subj = subject_before(toks, i)
                who = f"{subj} {t}" if subj else t
                if verb in IMPERATIVES and i == 0:
                    note = f"例句里是命令式（请……）：{verb} → {t} …！"
                elif verb in ("möchten", "sollen"):
                    note = f"情态动词变位：{verb} → {who}。"
                else:
                    note = f"例句里是变位形式：{verb} → {who}。"
                if reflexive and any(p in low for p in
                                     ("mich", "dich", "sich", "uns", "euch")):
                    note += "反身代词随主语变（mich/dich/sich）。"
                return [t], note

    # 4) adjective / pronoun / noun with ending or plural: token starts
    #    with the base and is longer (klein->kleines, Kind->Kinder)
    for i, t in enumerate(toks):
        if t.lower().startswith(base.lower()) and len(t) > len(base):
            if pos == "名词":
                return [t], f"例句里是复数形式：{base} → {t}。"
            return [t], f"词尾变化：{base} → {t}（词尾随名词变）。"

    # 5) compound containing the base (Lieblingsessen style, handled above
    #    for known cases; generic fallback)
    for t in toks:
        if base.lower() in t.lower() and t.lower() != base.lower():
            return [t], f"例句里 {base} 在复合词 {t} 里面。"

    return None, None

def main():
    forms, unresolved, noted = {}, [], 0
    for x in words:
        form, note = detect(x)
        if form is None:
            unresolved.append((x["w"], x["pos"], x["ex"]))
            continue
        # every form token must literally appear in the example
        toks = tokens(x["ex"])
        for f in form:
            assert f in toks, (x["w"], f, x["ex"])
        entry = {"form": form, "note": note or ""}
        if x["w"] in CONJ:
            entry["conj"] = CONJ[x["w"]]
        if note:
            noted += 1
        forms[x["w"]] = entry
    if unresolved:
        print("UNRESOLVED", len(unresolved))
        for u in unresolved:
            print(" ", u)
        sys.exit(1)
    out = os.path.join(BASE, "data", "forms.json")
    json.dump(forms, open(out, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1, sort_keys=True)
    print(f"forms={len(forms)} with-note={noted} conj-tables={len(CONJ)} -> {out}")

if __name__ == "__main__":
    main()
