' Behind You!: a party word-guessing game.
'
' One player (the guesser) sits with their back to the TV. A word appears; everyone else makes them guess it:
' by talking, by miming, by answering yes/no questions, with one-word clues, or a mix the cards decide. The
' remote holder presses OK when the guesser gets it, ► to skip, ◄ to undo. A round is a race against the
' clock, one card against the clock, or untimed; teams take turns and the most correct answers win.
'
' Words come from data/<lang>.json (tools/build-words.js); in languages Roku cannot draw (Hindi, Chinese,
' Japanese, Korean, Russian) a word is a picture {u, p, w, h} instead of a string. The menus use the
' language when there is menu text for it (UiLangs), English otherwise.

sub init()
    m.screen = m.top.findNode("screen")
    m.fx = m.top.findNode("fx")
    m.overlay = m.top.findNode("overlay")
    m.adView = m.top.findNode("adView")
    m.bg = m.top.findNode("bg")
    m.measure = m.top.findNode("measure")
    m.clock = m.top.findNode("clock")
    m.clock.ObserveField("fire", "OnClock")
    m.later = m.top.findNode("later")
    m.later.ObserveField("fire", "OnLater")
    m.snd = {}
    for each s in ["Correct", "Skip", "Tick", "Beep", "Go", "Buzzer", "Move", "Select", "Fanfare"]
        m.snd[LCase(s)] = m.top.findNode("s" + s)
    end for
    m.fonts = {}
    m.animList = []
    m.cardBusy = false
    m.nid = 0
    m.ui = UiText()
    m.langs = ParseJson(ReadAsciiFile("pkg:/data/langs.json"))
    m.reg = CreateObject("roRegistrySection", "behind")
    m.soundOn = RegGet("sound", "1") = "1"
    m.timerOpts = [{ k: "race", n: 60 }, { k: "race", n: 90 }, { k: "race", n: 120 }, { k: "one", n: 30 }, { k: "one", n: 45 }, { k: "one", n: 60 }, { k: "none", n: 0 }]
    m.timerSel = RegGet("timer", "0").ToInt()
    if m.timerSel < 0 or m.timerSel >= m.timerOpts.Count() then m.timerSel = 0
    m.teamCount = RegGet("teams", "2").ToInt()
    m.roundCount = RegGet("rounds", "3").ToInt()
    m.modes = [
        { id: "talk", color: "#3C8CE7" }, { id: "mime", color: "#E8455B" }, { id: "q20", color: "#2BB673" },
        { id: "one", color: "#E9A21F" }, { id: "wild", color: "#9B59D0" }
    ]
    m.teamColors = ["#FF5C7A", "#3FA9FF", "#3DDC84", "#FFC83D"]
    m.modeSel = 0
    m.deckSel = 0
    m.roundsSinceAd = 0
    m.top.SetFocus(true)
    lang = RegGet("lang", "")
    if lang = ""
        m.lang = "en"
        m.uiLang = "en"
        m.uiIdx = 0
        ShowLangPicker(true)
    else
        SetLang(lang)
        ShowHome()
    end if
end sub

' ---------------------------------------------------------------------------------------------------------
' small helpers

function RegGet(key as string, def as string) as string
    if m.reg.Exists(key) then return m.reg.Read(key)
    return def
end function

sub RegSet(key as string, value as string)
    m.reg.Write(key, value)
    m.reg.Flush()
end sub

sub Play(name as string)
    if m.soundOn and m.snd[name] <> invalid then m.snd[name].control = "play"
end sub

function Fnt(size as integer, bold = true as boolean) as object
    key = size.ToStr() + bold.ToStr()
    if m.fonts[key] = invalid
        f = CreateObject("roSGNode", "Font")
        if bold then f.uri = "pkg:/fonts/Vazirmatn-Bold.ttf" else f.uri = "pkg:/fonts/Vazirmatn-Regular.ttf"
        f.size = size
        m.fonts[key] = f
    end if
    return m.fonts[key]
end function

function Rtl() as boolean
    return m.uiLang = "fa" or m.uiLang = "ar"
end function

' menu text in the menu language, ready to show
function Tx(key as string) as string
    return Fa(m.ui[key][m.uiIdx])
end function

' menu text before shaping: join pieces raw, then shape the whole line once with Fa(), so a number or a
' second word lands where a Persian or Arabic reader expects it (shaping pieces separately reverses them)
function Raw(key as string) as string
    return m.ui[key][m.uiIdx]
end function

function TeamName(n as integer) as string
    return Fa(Raw("team") + " " + Num(n))
end function

function Words(n as integer) as string
    return Fa(Num(n) + " " + Raw("words"))
end function

function TxN(key as string, n as integer) as string
    return Fa(m.ui[key][m.uiIdx].Replace("{n}", Num(n)))
end function

function Num(n as integer) as string
    s = n.ToStr()
    if m.uiLang <> "fa" then return s
    out = ""
    for i = 0 to Len(s) - 1
        c = Mid(s, i + 1, 1)
        if c >= "0" and c <= "9" then out = out + Chr(&h06F0 + Asc(c) - 48) else out = out + c
    end for
    return out
end function

function NewId() as string
    m.nid = m.nid + 1
    return "n" + m.nid.ToStr()
end function

sub ClearScreen()
    m.clock.control = "stop"
    m.later.control = "stop"
    for each a in m.animList
        a.control = "stop"
        m.top.RemoveChild(a)
    end for
    m.animList = []
    m.screen.RemoveChildrenIndex(m.screen.GetChildCount(), 0)
    m.overlay.RemoveChildrenIndex(m.overlay.GetChildCount(), 0)
    m.fx.RemoveChildrenIndex(m.fx.GetChildCount(), 0)
    m.items = []
    m.sel = 0
end sub

function Pic(parent as object, uri as string, x as float, y as float, w as float, h as float, color = "#FFFFFF" as string, opacity = 1.0 as float) as object
    p = parent.CreateChild("Poster")
    p.uri = uri
    p.translation = [x, y]
    p.width = w
    p.height = h
    p.blendColor = color
    p.opacity = opacity
    return p
end function

function Rect(parent as object, x as float, y as float, w as float, h as float, color as string, opacity = 1.0 as float) as object
    r = parent.CreateChild("Rectangle")
    r.translation = [x, y]
    r.width = w
    r.height = h
    r.color = color
    r.opacity = opacity
    return r
end function

' a one-line label; align "left" | "center" | "right"; w = 0 sizes it to the text
function Lbl(parent as object, text as string, x as float, y as float, w as float, size as integer, color = "#FFFFFF" as string, align = "center" as string, bold = true as boolean) as object
    l = parent.CreateChild("Label")
    l.font = Fnt(size, bold)
    l.color = color
    l.text = text
    l.translation = [x, y]
    if w > 0
        l.width = w
        l.horizAlign = align
    end if
    l.vertAlign = "center"
    l.height = Int(size * 1.6)
    return l
end function

' wrapped text in the menu language (right-to-left lines are broken here, Roku cannot)
function LblWrap(parent as object, text0 as string, x as float, y as float, w as float, size as integer, color = "#FFFFFF" as string, bold = false as boolean) as object
    l = parent.CreateChild("Label")
    l.font = Fnt(size, bold)
    l.color = color
    l.translation = [x, y]
    l.width = w
    l.horizAlign = "center"
    if Rtl()
        m.measure.font = l.font
        l.text = Fa_lines(text0, w, m.measure).Join(Chr(10))
        l.wrap = false
    else
        l.wrap = true
        l.text = text0
    end if
    l.lineSpacing = size * 0.25
    return l
end function

' a word or name from the deck (a string, or a picture of it), centred on (cx, cy), at most maxW wide
function WordNode(parent as object, v as dynamic, cx as float, cy as float, maxW as float, size as integer, color = "#FFFFFF" as string) as object
    if Type(v) = "roAssociativeArray"
        k = size / v.p
        if v.w * k > maxW then k = maxW / v.w
        p = Pic(parent, v.u, cx - v.w * k / 2, cy - v.h * k / 2, v.w * k, v.h * k, color)
        return p
    end if
    s = v
    if m.data.rtl then s = Fa(v)
    l = parent.CreateChild("Label")
    l.color = color
    sz = size
    while true
        l.font = Fnt(sz)
        l.text = s
        w = l.boundingRect().width
        if w <= maxW or sz <= Int(size * 0.55) then exit while
        sz = Int(sz * 0.88)
    end while
    if w > maxW and not m.data.rtl
        ' still too long: two lines
        l.width = maxW
        l.wrap = true
        l.horizAlign = "center"
        l.translation = [cx - maxW / 2, cy - l.boundingRect().height / 2]
    else
        l.translation = [cx - w / 2, cy - l.boundingRect().height / 2]
    end if
    return l
end function

sub SetH(n as object, h as float)
    n.height = h
end sub

sub SetOp(n as object, o as float)
    n.opacity = o
end sub

sub Ink(n as object, color as string)
    if n = invalid then return
    if n.subtype() = "Label" then n.color = color else n.blendColor = color
end sub

' ---------------------------------------------------------------------------------------------------------
' animation

sub Anim(node as object, field as string, values as object, dur as float, ease = "outCubic" as string, wait0 = 0.0 as float, loop = false as boolean)
    if node.id = "" then node.id = NewId()
    ' animations sit on the scene itself: an interpolator finds its node by id from the animation's parent
    if m.animList.Count() > 40
        keep = []
        for each old in m.animList
            if old.state = "stopped" then m.top.RemoveChild(old) else keep.Push(old)
        end for
        m.animList = keep
    end if
    a = m.top.CreateChild("Animation")
    m.animList.Push(a)
    a.duration = dur
    a.easeFunction = ease
    a.delay = wait0
    a.repeat = loop
    if field = "opacity" or field = "rotation"
        i = a.CreateChild("FloatFieldInterpolator")
    else
        i = a.CreateChild("Vector2DFieldInterpolator")
    end if
    keys = []
    for k = 0 to values.Count() - 1
        keys.Push(k / (values.Count() - 1))
    end for
    i.key = keys
    i.keyValue = values
    i.fieldToInterp = node.id + "." + field
    a.control = "start"
end sub

sub Pop(node as object, cx as float, cy as float, dur = 0.35 as float)
    node.scaleRotateCenter = [cx, cy]
    Anim(node, "scale", [[0.6, 0.6], [1.08, 1.08], [1.0, 1.0]], dur, "linear")
end sub

sub Delay(sec as float, action as string)
    m.laterAction = action
    m.later.control = "stop"
    m.later.duration = sec
    m.later.control = "start"
end sub

sub OnLater()
    a = m.laterAction
    m.laterAction = ""
    if a = "next" then NextCard(true)
    if a = "count" then CountStep()
    if a = "result" then ShowResult()
end sub

sub Confetti(n = 90 as integer)
    colors = ["#FF5C7A", "#3FA9FF", "#3DDC84", "#FFC83D", "#B57BFF", "#FF9F45", "#5BE7E0"]
    for i = 0 to n - 1
        x = Rnd(1900)
        if Rnd(2) = 1 then uri = "pkg:/images/confetti_r.png" else uri = "pkg:/images/confetti_c.png"
        p = Pic(m.fx, uri, x, -60, 18, 36, colors[Rnd(colors.Count()) - 1])
        if uri.InStr("_c") > 0
            p.width = 22
            p.height = 22
        end if
        p.scaleRotateCenter = [9, 18]
        d = 2.2 + Rnd(150) / 100.0
        drift = Rnd(300) - 150
        Anim(p, "translation", [[x, -60 - Rnd(400)], [x + drift / 2, 500], [x + drift, 1120]], d, "linear", Rnd(60) / 100.0)
        Anim(p, "rotation", [0.0, 6.28 * (Rnd(3) - 2 + 0.5)], d, "linear")
    end for
end sub

' ---------------------------------------------------------------------------------------------------------
' focusable items: a list of {g, bg, lbl, ic, val, act} the arrows move through

function AddPill(x as float, y as float, w as float, icon as string, text as string, act as string, value = invalid as dynamic) as object
    g = m.screen.CreateChild("Group")
    g.translation = [x, y]
    g.scaleRotateCenter = [w / 2, 48]
    it = { g: g, act: act, w: w, kind: "pill", row: false }
    it.bg = Pic(g, "pkg:/images/pill.png", 0, 0, w, 96)
    textX = 0
    isRtl = Rtl()
    if icon <> ""
        if isRtl then ix = w - 98 else ix = 34
        it.ic = Pic(g, "pkg:/images/ic_" + icon + ".png", ix, 16, 64, 64)
        textX = 60
    end if
    if value = invalid
        it.lbl = Lbl(g, text, textX, 0, w - textX * 2, 40, "#FFFFFF", "center")
        it.lbl.height = 96
    else if isRtl
        it.lbl = Lbl(g, text, w - 400, 0, 290, 38, "#FFFFFF", "right")
        it.lbl.height = 96
        it.val = WordNode(g, value, 150, 48, 220, 38)
    else
        it.lbl = Lbl(g, text, 110, 0, 0, 38)
        it.lbl.height = 96
        it.val = WordNode(g, value, w - 150, 48, 220, 38)
    end if
    m.items.Push(it)
    return it
end function

sub FocusPill(it as object, on as boolean)
    if on
        it.bg.blendColor = "#FFD23F"
        it.bg.opacity = 1
        Ink(it.lbl, "#1A0B33")
        Ink(it.ic, "#1A0B33")
        Ink(it.val, "#1A0B33")
        it.g.scale = [1.06, 1.06]
    else
        it.bg.blendColor = "#FFFFFF"
        it.bg.opacity = 0.13
        Ink(it.lbl, "#FFFFFF")
        Ink(it.ic, "#FFFFFF")
        Ink(it.val, "#E9DDFF")
        it.g.scale = [1, 1]
    end if
end sub

sub FocusTile(it as object, on as boolean)
    if on
        it.bg.opacity = 1
        it.g.scale = [1.1, 1.1]
        it.g.opacity = 1
    else
        it.bg.opacity = 0.42
        it.g.scale = [1, 1]
        it.g.opacity = 0.8
    end if
end sub

sub ShowFocus()
    for i = 0 to m.items.Count() - 1
        it = m.items[i]
        if it.kind = "tile" then FocusTile(it, i = m.sel) else FocusPill(it, i = m.sel)
    end for
    if m.phase = "mode" then ShowModeDesc()
end sub

' ---------------------------------------------------------------------------------------------------------
' language

sub SetLang(lang as string)
    m.lang = lang
    RegSet("lang", lang)
    m.data = ParseJson(ReadAsciiFile("pkg:/data/" + lang + ".json"))
    m.uiLang = "en"
    m.uiIdx = 0
    ui = UiLangs()
    for i = 0 to ui.Count() - 1
        if ui[i] = lang
            m.uiLang = lang
            m.uiIdx = i
        end if
    end for
    m.seen = {}
    for each k in RegGet("seen_" + lang, "").Tokenize(",")
        m.seen[k] = true
    end for
end sub

sub ShowLangPicker(first as boolean)
    ClearScreen()
    m.phase = "lang"
    m.langFirst = first
    m.bg.uri = "pkg:/images/bg.jpg"
    Pic(m.screen, "pkg:/images/ic_globe.png", 910, 70, 100, 100, "#FFD23F")
    Lbl(m.screen, Fa("Language · زبان · Idioma · Langue · Sprache · Dil · اللغة"), 0, 190, 1920, 44, "#FFFFFF")
    n = m.langs.Count()
    for i = 0 to n - 1
        row = Int(i / 5)
        col = i mod 5
        inRow = 5
        if row = Int((n - 1) / 5) then inRow = n - row * 5
        x0 = (1920 - (inRow * 330 + (inRow - 1) * 30)) / 2
        g = m.screen.CreateChild("Group")
        g.translation = [x0 + col * 360, 320 + row * 170]
        g.scaleRotateCenter = [165, 60]
        it = { g: g, kind: "tile", act: "lang", lang: m.langs[i].lang }
        colors = ["#F0803C", "#E8455B", "#3C8CE7", "#2BB673", "#9B59D0", "#F4B731", "#1FB5B0", "#5B6CF0", "#EF6AA8", "#00A3E0", "#D9534F", "#7A4DD8", "#C8963E"]
        it.bg = Pic(g, "pkg:/images/lang_tile.png", 0, 0, 330, 120, colors[i])
        v = m.langs[i].native
        if Type(v) <> "roAssociativeArray" and m.langs[i].rtl then v = Fa(v)
        if Type(v) = "roAssociativeArray"
            k = 50 / v.p
            Pic(g, v.u, 165 - v.w * k / 2, 60 - v.h * k / 2, v.w * k, v.h * k)
        else
            SetH(Lbl(g, v, 0, 0, 330, 50), 120)
        end if
        m.items.Push(it)
        if m.langs[i].lang = m.lang then m.sel = i
    end for
    Footer("")
    ShowFocus()
end sub

' a quiet line of what the keys do, at the bottom
sub Footer(text as string)
    if text <> "" then Lbl(m.screen, text, 0, 990, 1920, 30, "#B9A8E0", "center", false)
end sub

' ---------------------------------------------------------------------------------------------------------
' home

sub ShowHome()
    ClearScreen()
    m.phase = "home"
    m.bg.uri = "pkg:/images/bg.jpg"
    tg = m.screen.CreateChild("Group")
    tg.translation = [440, 14]
    Pic(tg, "pkg:/images/title_" + m.uiLang + ".png", 0, 0, 1040, 320)
    tg.scaleRotateCenter = [520, 160]
    Anim(tg, "scale", [[1.0, 1.0], [1.035, 1.035], [1.0, 1.0]], 3.2, "inOutQuad", 0, true)
    LblWrap(m.screen, m.ui.tagline[m.uiIdx], 360, 336, 1200, 34, "#E9DDFF")
    y = 440
    AddPill(640, y, 640, "play", Tx("play"), "play")
    AddPill(640, y + 112, 640, "teams", Tx("teams"), "teams")
    AddPill(640, y + 224, 640, "help", Tx("howTo"), "help")
    AddPill(640, y + 336, 640, "globe", Tx("language"), "lang", m.data.native)
    if m.soundOn then st = m.ui.on[m.uiIdx] else st = m.ui.off[m.uiIdx]
    AddPill(640, y + 448, 640, "sound_on", Tx("sounds"), "sound", st)
    if m.homeSel <> invalid then m.sel = m.homeSel
    ShowFocus()
end sub

sub HomeOk()
    it = m.items[m.sel]
    m.homeSel = m.sel
    Play("select")
    if it.act = "play"
        m.isTeam = false
        ShowMode()
    else if it.act = "teams"
        m.isTeam = true
        ShowMode()
    else if it.act = "help"
        ShowHelp()
    else if it.act = "lang"
        ShowLangPicker(false)
    else if it.act = "sound"
        m.soundOn = not m.soundOn
        if m.soundOn then RegSet("sound", "1") else RegSet("sound", "0")
        Play("select")
        ShowHome()
    end if
end sub

' ---------------------------------------------------------------------------------------------------------
' how to play

sub ShowHelp()
    ClearScreen()
    m.phase = "help"
    Pic(m.screen, "pkg:/images/panel.png", 260, 150, 1400, 760, "#1A0B33", 0.72)
    Lbl(m.screen, Tx("howTo"), 0, 70, 1920, 60, "#FFD23F")
    lines = m.ui.howLines
    for i = 0 to lines.Count() - 1
        y = 210 + i * 136
        dot = Pic(m.screen, "pkg:/images/disc.png", 330, y + 12, 76, 76, m.teamColors[i mod 4])
        SetH(Lbl(m.screen, Num(i + 1), 330, y + 12, 76, 40, "#1A0B33"), 76)
        l = LblWrap(m.screen, lines[i][m.uiIdx], 440, y + 10, 1160, 36, "#FFFFFF")
        l.horizAlign = "left"
        if Rtl() then l.horizAlign = "right"
    end for
    AddPill(760, 940, 400, "", Tx("back"), "back")
    ShowFocus()
end sub

' ---------------------------------------------------------------------------------------------------------
' clue style

sub ShowMode()
    ClearScreen()
    m.phase = "mode"
    Lbl(m.screen, Tx("chooseMode"), 0, 90, 1920, 64, "#FFFFFF")
    if m.isTeam then Lbl(m.screen, Tx("teams"), 0, 170, 1920, 34, "#FFD23F")
    x0 = (1920 - (5 * 320 + 4 * 40)) / 2
    for i = 0 to m.modes.Count() - 1
        md = m.modes[i]
        g = m.screen.CreateChild("Group")
        g.translation = [x0 + i * 360, 270]
        g.scaleRotateCenter = [160, 190]
        it = { g: g, kind: "tile", act: "mode", idx: i }
        it.bg = Pic(g, "pkg:/images/tile.png", 0, 0, 320, 380, md.color)
        Pic(g, "pkg:/images/ic_" + md.id + ".png", 80, 50, 160, 160)
        LblWrap(g, Raw("m_" + md.id), 20, 262, 280, 42, "#FFFFFF", true)
        m.items.Push(it)
    end for
    m.modeDesc = m.screen.CreateChild("Group")
    m.sel = m.modeSel
    ShowFocus()
end sub

sub ShowModeDesc()
    m.modeDesc.RemoveChildrenIndex(m.modeDesc.GetChildCount(), 0)
    md = m.modes[m.sel]
    LblWrap(m.modeDesc, m.ui["m_" + md.id + "_d"][m.uiIdx], 310, 730, 1300, 40, "#FFFFFF", false)
end sub

' ---------------------------------------------------------------------------------------------------------
' deck

sub ShowDeck()
    ClearScreen()
    m.phase = "deck"
    Lbl(m.screen, Tx("chooseCat"), 0, 80, 1920, 64, "#FFFFFF")
    cats = m.data.cats
    n = cats.Count() + 1
    for i = 0 to n - 1
        row = Int(i / 5)
        col = i mod 5
        inRow = 5
        if row = Int((n - 1) / 5) then inRow = n - row * 5
        x0 = (1920 - (inRow * 300 + (inRow - 1) * 36)) / 2
        g = m.screen.CreateChild("Group")
        g.translation = [x0 + col * 336, 230 + row * 200]
        g.scaleRotateCenter = [150, 75]
        it = { g: g, kind: "tile", act: "deck", idx: i - 1 }
        if i = 0
            it.bg = Pic(g, "pkg:/images/tile_s.png", 0, 0, 300, 150, "#FFD23F")
            Lbl(g, Tx("everything"), 0, 40, 300, 42, "#1A0B33")
            total = 0
            for each c in cats
                total = total + c.words.Count()
            end for
            Lbl(g, Words(total), 0, 100, 300, 26, "#5A3D00", "center", false)
        else
            c = cats[i - 1]
            it.bg = Pic(g, "pkg:/images/tile_s.png", 0, 0, 300, 150, c.color)
            WordNode(g, c.name, 150, 62, 270, 40)
            SetOp(Lbl(g, Words(c.words.Count()), 0, 100, 300, 26, "#FFFFFF", "center", false), 0.8)
        end if
        m.items.Push(it)
    end for
    m.sel = m.deckSel
    if m.sel >= m.items.Count() then m.sel = 0
    ShowFocus()
end sub

' ---------------------------------------------------------------------------------------------------------
' timer, teams and rounds

sub ShowSetup()
    ClearScreen()
    m.phase = "setup"
    md = m.modes[m.modeSel]
    Pic(m.screen, "pkg:/images/ic_" + md.id + ".png", 900, 60, 120, 120, md.color)
    Lbl(m.screen, Tx("m_" + md.id), 0, 190, 1920, 52, "#FFFFFF")
    g = m.screen.CreateChild("Group")
    if m.deckSel = 0
        Lbl(m.screen, Tx("everything"), 0, 260, 1920, 34, "#FFD23F")
    else
        WordNode(m.screen, m.data.cats[m.deckSel - 1].name, 960, 285, 800, 34, "#FFD23F")
    end if
    y = 360
    AddRow(y, Tx("timer"), "timer")
    if m.isTeam
        AddRow(y + 120, Tx("howMany"), "teams")
        AddRow(y + 240, Tx("rounds"), "rounds")
        y = y + 240
    end if
    AddPill(660, y + 170, 600, "play", Tx("start"), "start")
    m.sel = m.items.Count() - 1
    ShowFocus()
end sub

sub AddRow(y as float, label as string, act as string)
    g = m.screen.CreateChild("Group")
    g.translation = [410, y]
    g.scaleRotateCenter = [550, 48]
    it = { g: g, act: act, w: 1100, kind: "pill", row: true }
    it.bg = Pic(g, "pkg:/images/row.png", 0, 0, 1100, 96)
    if Rtl()
        it.lbl = Lbl(g, label, 640, 0, 420, 36, "#FFFFFF", "right")
    else
        it.lbl = Lbl(g, label, 40, 0, 420, 36, "#FFFFFF", "left")
    end if
    it.lbl.height = 96
    it.ic = Pic(g, "pkg:/images/arrow_l.png", 470, 28, 28, 40)
    it.val = Lbl(g, "", 510, 0, 540, 34, "#FFFFFF", "center")
    it.val.height = 96
    it.arrowR = Pic(g, "pkg:/images/arrow_r.png", 1050, 28, 28, 40)
    if Rtl()
        it.ic.translation = [40, 28]
        it.val.translation = [80, 0]
        it.arrowR.translation = [620, 28]
    end if
    m.items.Push(it)
    RowValue(it)
end sub

sub RowValue(it as object)
    if it.act = "timer"
        o = m.timerOpts[m.timerSel]
        if o.k = "race" then it.val.text = TxN("raceFmt", o.n)
        if o.k = "one" then it.val.text = TxN("oneFmt", o.n)
        if o.k = "none" then it.val.text = Tx("noTimer")
    else if it.act = "teams"
        it.val.text = Num(m.teamCount)
    else if it.act = "rounds"
        it.val.text = Num(m.roundCount)
    end if
end sub

sub RowChange(d as integer)
    it = m.items[m.sel]
    if not it.row then return
    if it.act = "timer"
        m.timerSel = (m.timerSel + d + m.timerOpts.Count()) mod m.timerOpts.Count()
        RegSet("timer", m.timerSel.ToStr())
    else if it.act = "teams"
        m.teamCount = m.teamCount + d
        if m.teamCount < 2 then m.teamCount = 4
        if m.teamCount > 4 then m.teamCount = 2
        RegSet("teams", m.teamCount.ToStr())
    else if it.act = "rounds"
        m.roundCount = m.roundCount + d
        if m.roundCount < 1 then m.roundCount = 10
        if m.roundCount > 10 then m.roundCount = 1
        RegSet("rounds", m.roundCount.ToStr())
    end if
    Play("move")
    RowValue(it)
    it.val.scaleRotateCenter = [270, 48]
    Anim(it.val, "scale", [[0.85, 0.85], [1.0, 1.0]], 0.18)
end sub

' ---------------------------------------------------------------------------------------------------------
' a game: a bag of words, then turns

sub StartGame()
    m.timer = m.timerOpts[m.timerSel]
    m.mode = m.modes[m.modeSel].id
    m.turn = 0
    if m.isTeam
        m.scores = []
        for i = 1 to m.teamCount
            m.scores.Push(0)
        end for
        m.totalTurns = m.teamCount * m.roundCount
    end if
    FillBag()
    ShowReady()
end sub

sub FillBag()
    m.bag = []
    for pass = 1 to 2
        for ci = 0 to m.data.cats.Count() - 1
            if m.deckSel = 0 or m.deckSel - 1 = ci
                for wi = 0 to m.data.cats[ci].words.Count() - 1
                    key = ci.ToStr() + "." + wi.ToStr()
                    if not m.seen.DoesExist(key) then m.bag.Push({ c: ci, w: wi })
                end for
            end if
        end for
        if m.bag.Count() > 0 then exit for
        ' every word of this deck has been played: start it over
        for ci = 0 to m.data.cats.Count() - 1
            if m.deckSel = 0 or m.deckSel - 1 = ci
                for wi = 0 to m.data.cats[ci].words.Count() - 1
                    m.seen.Delete(ci.ToStr() + "." + wi.ToStr())
                end for
            end if
        end for
    end for
    ' shuffle
    for i = m.bag.Count() - 1 to 1 step -1
        j = Rnd(i + 1) - 1
        t = m.bag[i]
        m.bag[i] = m.bag[j]
        m.bag[j] = t
    end for
end sub

sub SaveSeen()
    keys = []
    for each k in m.seen
        keys.Push(k)
    end for
    RegSet("seen_" + m.lang, keys.Join(","))
end sub

function CurTeam() as integer
    return m.turn mod m.teamCount
end function

sub ShowReady()
    ClearScreen()
    m.phase = "ready"
    if m.isTeam
        t = CurTeam()
        Lbl(m.screen, Tx("upNext"), 0, 70, 1920, 38, "#E9DDFF")
        chip = Pic(m.screen, "pkg:/images/pill.png", 660, 130, 600, 110, m.teamColors[t])
        SetH(Lbl(m.screen, TeamName(t + 1), 660, 130, 600, 64, "#1A0B33"), 110)
        Pop(chip, 960, 185)
    end if
    ill = m.screen.CreateChild("Group")
    ill.translation = [0, 0]
    disc = Pic(ill, "pkg:/images/disc.png", 600, 290, 300, 300, "#FFFFFF", 0.1)
    Pic(ill, "pkg:/images/ic_tv.png", 650, 340, 200, 200, "#FFFFFF")
    Pic(ill, "pkg:/images/disc.png", 1020, 290, 300, 300, "#FFD23F", 0.18)
    person = Pic(ill, "pkg:/images/ic_person.png", 1070, 340, 200, 200, "#FFD23F")
    Pic(ill, "pkg:/images/arrow_l.png", 925, 410, 40, 56, "#FFD23F")
    Lbl(m.screen, Tx("turnBack"), 0, 640, 1920, 52, "#FFD23F")
    Lbl(m.screen, Tx("holdRemote"), 0, 720, 1920, 36, "#E9DDFF", "center", false)
    it = AddPill(660, 850, 600, "play", Tx("pressOk"), "go")
    ShowFocus()
    it.g.scaleRotateCenter = [300, 48]
    Anim(it.g, "scale", [[1.06, 1.06], [1.12, 1.12], [1.06, 1.06]], 1.2, "inOutQuad", 0, true)
end sub

sub StartCountdown()
    ClearScreen()
    m.phase = "count"
    m.countN = 3
    m.countLbl = invalid
    CountStep()
end sub

sub CountStep()
    m.screen.RemoveChildrenIndex(m.screen.GetChildCount(), 0)
    if m.countN = 0
        g = m.screen.CreateChild("Group")
        Lbl(g, Tx("go"), 0, 380, 1920, 220, "#3DDC84")
        g.scaleRotateCenter = [960, 540]
        Anim(g, "scale", [[0.4, 0.4], [1.15, 1.15], [1.0, 1.0]], 0.4, "linear")
        Play("go")
        m.countN = -1
        Delay(0.6, "count")
        return
    end if
    if m.countN < 0
        StartRound()
        return
    end if
    g = m.screen.CreateChild("Group")
    colors = ["", "#FF5C7A", "#FFC83D", "#3FA9FF"]
    ring = Pic(g, "pkg:/images/disc.png", 760, 340, 400, 400, colors[m.countN], 0.2)
    SetH(Lbl(g, Num(m.countN), 0, 340, 1920, 260, colors[m.countN]), 400)
    g.scaleRotateCenter = [960, 540]
    Anim(g, "scale", [[1.6, 1.6], [1.0, 1.0], [0.9, 0.9]], 0.8, "linear")
    Anim(g, "opacity", [0.0, 1.0, 1.0, 0.0], 0.8, "linear")
    Play("beep")
    m.countN = m.countN - 1
    Delay(0.8, "count")
end sub

' ---------------------------------------------------------------------------------------------------------
' a round

sub StartRound()
    ClearScreen()
    m.phase = "play"
    m.results = []
    m.correct = 0
    m.lastSec = -1
    m.timed = m.timer.k <> "none"
    m.roundLen = m.timer.n
    m.elapsed = 0.0
    m.ts = CreateObject("roTimespan")
    ' the timer ring
    m.dots = []
    cx = 960
    cy = 140
    r = 98
    if m.timed
        Pic(m.screen, "pkg:/images/ring_glow.png", cx - 130, cy - 130, 260, 260, "#FFFFFF", 0.6)
        for i = 0 to 59
            a = i / 60.0 * 6.2831853
            m.dots.Push(Pic(m.screen, "pkg:/images/dot.png", cx + r * Sin(a) - 9, cy - r * Cos(a) - 9, 18, 18, "#3DDC84"))
        end for
        m.secLbl = Lbl(m.screen, "", cx - 90, cy - 50, 180, 72, "#FFFFFF")
        m.secLbl.height = 100
    end if
    ' score
    sg = m.screen.CreateChild("Group")
    sg.translation = [70, 70]
    Pic(sg, "pkg:/images/pill_s.png", 0, 0, 300, 120, "#3DDC84", 0.18)
    Pic(sg, "pkg:/images/check.png", 24, 24, 72, 72, "#3DDC84")
    m.scoreLbl = Lbl(sg, Num(0), 110, 0, 170, 72, "#FFFFFF", "left")
    m.scoreLbl.height = 120
    m.scoreG = sg
    sg.scaleRotateCenter = [150, 60]
    if m.isTeam
        t = CurTeam()
        Pic(m.screen, "pkg:/images/pill_s.png", 1550, 82, 300, 96, m.teamColors[t])
        SetH(Lbl(m.screen, TeamName(t + 1), 1550, 82, 300, 44, "#1A0B33"), 96)
    end if
    ' the card
    m.cardG = m.screen.CreateChild("Group")
    m.cardG.translation = [320, 300]
    m.cardG.scaleRotateCenter = [640, 300]
    ' the hints
    hints = [["OK", Tx("correct")], ["►", Tx("skip")], ["◄", Tx("undo")]]
    if m.mode = "q20" then hints.Push(["▲", Tx("question")])
    hg = m.screen.CreateChild("Group")
    x = 0
    isRtl = Rtl()
    if isRtl then hints.Reverse()
    for each h in hints
        if isRtl
            ' label, then its key on the right: read from the right, key first
            l = Lbl(hg, h[1], x, 0, 0, 32, "#E9DDFF", "left", false)
            l.height = 56
            kx = x + l.boundingRect().width + 16
            Pic(hg, "pkg:/images/pill_s.png", kx, 0, 92, 56, "#FFFFFF", 0.16)
            SetH(Lbl(hg, h[0], kx, 0, 92, 30, "#FFFFFF"), 56)
            x = kx + 92 + 56
        else
            Pic(hg, "pkg:/images/pill_s.png", x, 0, 92, 56, "#FFFFFF", 0.16)
            SetH(Lbl(hg, h[0], x, 0, 92, 30, "#FFFFFF"), 56)
            l = Lbl(hg, h[1], x + 108, 0, 0, 32, "#E9DDFF", "left", false)
            l.height = 56
            x = x + 108 + l.boundingRect().width + 56
        end if
    end for
    hg.translation = [(1920 - (x - 56)) / 2, 975]
    NextCard(false)
    if m.timed then UpdateRing(m.roundLen)
    m.clock.control = "start"
end sub

sub NextCard(animate as boolean)
    m.cardBusy = false
    if m.bag.Count() = 0 then FillBag()
    m.cur = m.bag.Pop()
    m.seen[m.cur.c.ToStr() + "." + m.cur.w.ToStr()] = true
    m.q = 0
    m.style = ""
    if m.mode = "wild"
        styles = ["talk", "mime", "sounds", "draw", "slow", "one", "talk", "mime"]
        m.style = styles[Rnd(styles.Count()) - 1]
    end if
    DrawCard()
    if animate
        Anim(m.cardG, "translation", [[320, 360], [320, 300]], 0.28)
        Anim(m.cardG, "opacity", [0.0, 1.0], 0.2)
    else
        m.cardG.opacity = 1
        m.cardG.translation = [320, 300]
        Pop(m.cardG, 640, 300, 0.4)
    end if
end sub

sub DrawCard()
    g = m.cardG
    g.RemoveChildrenIndex(g.GetChildCount(), 0)
    cat = m.data.cats[m.cur.c]
    Pic(g, "pkg:/images/card.png", -40, -30, 1360, 700)
    Pic(g, "pkg:/images/card_band.png", 0, 0, 1280, 120, cat.color)
    Pic(g, "pkg:/images/band_sheen.png", 0, 0, 1280, 120)
    WordNode(g, cat.name, 640, 60, 1000, 44, "#FFFFFF")
    WordNode(g, cat.words[m.cur.w], 640, 330, 1160, 120, "#1A0B33")
    m.subG = g.CreateChild("Group")
    DrawSub()
end sub

' the line under the word: how to give clues (wild mix) or the question count (20 questions)
sub DrawSub()
    s = m.subG
    s.RemoveChildrenIndex(s.GetChildCount(), 0)
    if m.style <> ""
        names = { talk: "m_talk", mime: "m_mime", sounds: "w_sounds", draw: "w_draw", slow: "w_slow", one: "m_one" }
        colors = { talk: "#3C8CE7", mime: "#E8455B", sounds: "#F0803C", draw: "#2BB673", slow: "#1FB5B0", one: "#E9A21F" }
        c = colors[m.style]
        l = Lbl(s, Tx(names[m.style]), 0, 0, 0, 38, "#FFFFFF")
        w = l.boundingRect().width + 150
        x0 = 640 - w / 2
        Pic(s, "pkg:/images/pill.png", x0, 482, w, 84, c)
        if Rtl()
            Pic(s, "pkg:/images/ic_" + m.style + ".png", x0 + w - 86, 494, 60, 60)
            l.translation = [x0 + 46, 482]
        else
            Pic(s, "pkg:/images/ic_" + m.style + ".png", x0 + 26, 494, 60, 60)
            l.translation = [x0 + 104, 482]
        end if
        l.height = 84
        s.scaleRotateCenter = [640, 524]
        Anim(s, "scale", [[0.5, 0.5], [1.1, 1.1], [1.0, 1.0]], 0.35, "linear", 0.12)
    else if m.mode = "q20"
        c = "#2BB673"
        if m.q >= 15 then c = "#E9A21F"
        if m.q >= 20 then c = "#E8455B"
        Pic(s, "pkg:/images/pill.png", 440, 482, 400, 84, c)
        SetH(Lbl(s, Fa(Raw("question") + "  " + Num(m.q) + " / " + Num(20)), 440, 482, 400, 40, "#FFFFFF"), 84)
    end if
end sub

sub OnCorrect()
    if m.cardBusy then return
    Play("correct")
    m.results.Push({ c: m.cur.c, w: m.cur.w, ok: true })
    m.correct = m.correct + 1
    m.scoreLbl.text = Num(m.correct)
    Anim(m.scoreG, "scale", [[1.0, 1.0], [1.25, 1.25], [1.0, 1.0]], 0.3, "linear")
    plus = Lbl(m.screen, "+1", 1480, 300, 200, 90, "#3DDC84")
    Anim(plus, "translation", [[1480, 330], [1480, 230]], 0.6)
    Anim(plus, "opacity", [1.0, 1.0, 0.0], 0.6, "linear")
    if m.timer.k = "one"
        EndRound()
        return
    end if
    Anim(m.cardG, "translation", [[320, 300], [320, 200]], 0.2, "inCubic")
    Anim(m.cardG, "opacity", [1.0, 0.0], 0.2, "linear")
    m.cardBusy = true
    Delay(0.2, "next")
end sub

sub OnSkip()
    if m.cardBusy then return
    Play("skip")
    m.results.Push({ c: m.cur.c, w: m.cur.w, ok: false })
    if m.timer.k = "one"
        EndRound()
        return
    end if
    Anim(m.cardG, "translation", [[320, 300], [-500, 330]], 0.22, "inCubic")
    Anim(m.cardG, "opacity", [1.0, 0.0], 0.22, "linear")
    m.cardBusy = true
    Delay(0.22, "next")
end sub

sub OnUndo()
    if m.cardBusy or m.results.Count() = 0 then return
    last = m.results.Pop()
    if last.ok
        m.correct = m.correct - 1
        m.scoreLbl.text = Num(m.correct)
    end if
    m.bag.Push(m.cur)
    m.cur = { c: last.c, w: last.w }
    Play("move")
    DrawCard()
    Anim(m.cardG, "translation", [[-300, 300], [320, 300]], 0.25)
    m.cardG.opacity = 1
end sub

sub OnQuestion()
    m.q = m.q + 1
    Play("move")
    DrawSub()
end sub

sub OnClock()
    if m.phase <> "play" or not m.timed then return
    left = m.roundLen - (m.elapsed + m.ts.TotalMilliseconds() / 1000.0)
    if left <= 0
        UpdateRing(0)
        TimeUp()
        return
    end if
    UpdateRing(left)
end sub

sub UpdateRing(left as float)
    frac = left / m.roundLen
    lit = Int(frac * 60 + 0.999)
    c = "#3DDC84"
    if frac < 0.5 then c = "#FFC83D"
    if frac < 0.2 or left <= 10 then c = "#FF5C7A"
    for i = 0 to 59
        if i < lit
            m.dots[i].blendColor = c
            m.dots[i].opacity = 1
        else
            m.dots[i].blendColor = "#FFFFFF"
            m.dots[i].opacity = 0.14
        end if
    end for
    sec = Int(left + 0.999)
    if sec <> m.lastSec
        m.lastSec = sec
        m.secLbl.text = Num(sec)
        if sec <= 5 and sec > 0
            Play("tick")
            m.secLbl.color = "#FF5C7A"
            m.secLbl.scaleRotateCenter = [90, 50]
            Anim(m.secLbl, "scale", [[1.4, 1.4], [1.0, 1.0]], 0.3)
        end if
    end if
end sub

sub TimeUp()
    m.clock.control = "stop"
    m.phase = "timesup"
    Play("buzzer")
    if m.timer.k = "one" then m.results.Push({ c: m.cur.c, w: m.cur.w, ok: false })
    Rect(m.overlay, 0, 0, 1920, 1080, "#0C0620", 0.6)
    g = m.overlay.CreateChild("Group")
    Pic(g, "pkg:/images/pill.png", 510, 440, 900, 200, "#FF5C7A")
    SetH(Lbl(g, Tx("timeUp"), 510, 440, 900, 90, "#FFFFFF"), 200)
    g.scaleRotateCenter = [960, 540]
    Anim(g, "scale", [[0.3, 0.3], [1.1, 1.1], [1.0, 1.0]], 0.4, "linear")
    Anim(g, "rotation", [0.0, -0.06, 0.05, -0.03, 0.0], 0.6, "linear", 0.4)
    Delay(1.8, "result")
end sub

sub EndRound()
    m.clock.control = "stop"
    m.phase = "timesup"
    Delay(0.7, "result")
end sub

sub PauseGame()
    m.phase = "paused"
    if m.timed then m.elapsed = m.elapsed + m.ts.TotalMilliseconds() / 1000.0
    Rect(m.overlay, 0, 0, 1920, 1080, "#0C0620", 0.82)
    Lbl(m.overlay, Tx("paused"), 0, 300, 1920, 80, "#FFD23F")
    m.pauseItems = []
    m.pauseSel = 0
    for i = 0 to 2
        g = m.overlay.CreateChild("Group")
        g.translation = [660, 450 + i * 120]
        g.scaleRotateCenter = [300, 48]
        it = { g: g, kind: "pill", bg: Pic(g, "pkg:/images/pill.png", 0, 0, 600, 96) }
        keys = ["resume", "endRound", "menu"]
        it.lbl = Lbl(g, Tx(keys[i]), 0, 0, 600, 40)
        it.lbl.height = 96
        it.act = keys[i]
        m.pauseItems.Push(it)
    end for
    PauseFocus()
end sub

sub PauseFocus()
    for i = 0 to m.pauseItems.Count() - 1
        FocusPill(m.pauseItems[i], i = m.pauseSel)
    end for
end sub

sub ResumeGame()
    m.overlay.RemoveChildrenIndex(m.overlay.GetChildCount(), 0)
    m.phase = "play"
    m.ts.Mark()
end sub

' ---------------------------------------------------------------------------------------------------------
' after a round

sub ShowResult()
    SaveSeen()
    if m.isTeam then m.scores[CurTeam()] = m.scores[CurTeam()] + m.correct
    ClearScreen()
    m.phase = "result"
    m.roundsSinceAd = m.roundsSinceAd + 1
    Lbl(m.screen, Tx("turnAround"), 0, 50, 1920, 52, "#FFD23F")
    if m.timer.k = "one" and m.results.Count() > 0
        r = m.results[0]
        if r.ok
            Play("fanfare")
            Lbl(m.screen, Tx("gotOne"), 0, 150, 1920, 110, "#3DDC84")
            Confetti(60)
        else
            Lbl(m.screen, Tx("notThis"), 0, 150, 1920, 90, "#FF8FA3")
        end if
        card = m.screen.CreateChild("Group")
        card.translation = [460, 340]
        Pic(card, "pkg:/images/card.png", -20, -15, 1040, 420)
        c = m.data.cats[r.c]
        Pic(card, "pkg:/images/card_band.png", 20, 15, 960, 90, c.color)
        WordNode(card, c.name, 500, 60, 800, 36)
        WordNode(card, c.words[r.w], 500, 250, 880, 96, "#1A0B33")
        Pop(card, 500, 200)
    else
        big = m.screen.CreateChild("Group")
        SetH(Lbl(big, Num(m.correct), 0, 120, 1920, 150, "#FFFFFF"), 200)
        Lbl(big, Tx("youGot"), 0, 290, 1920, 40, "#3DDC84")
        big.scaleRotateCenter = [960, 220]
        Anim(big, "scale", [[0.5, 0.5], [1.08, 1.08], [1.0, 1.0]], 0.45, "linear")
        if m.correct > 0 then Play("fanfare")
        ' the words of the round
        n = m.results.Count()
        shown = n
        if shown > 15 then shown = 15
        for i = 0 to shown - 1
            r = m.results[i]
            col = i mod 3
            row = Int(i / 3)
            if Rtl() then col = 2 - col
            x = 190 + col * 520
            y = 390 + row * 92
            item = m.screen.CreateChild("Group")
            item.translation = [x, y]
            Pic(item, "pkg:/images/pill_s.png", 0, 0, 500, 76, "#FFFFFF", 0.08)
            if r.ok
                Pic(item, "pkg:/images/check.png", 16, 12, 52, 52, "#3DDC84")
                WordNode(item, m.data.cats[r.c].words[r.w], 280, 38, 400, 40, "#FFFFFF")
            else
                Pic(item, "pkg:/images/cross.png", 16, 12, 52, 52, "#FF5C7A")
                WordNode(item, m.data.cats[r.c].words[r.w], 280, 38, 400, 40, "#9C8CC0")
            end if
            item.opacity = 0
            Anim(item, "opacity", [0.0, 1.0], 0.25, "linear", 0.3 + i * 0.05)
        end for
    end if
    ' team scores
    if m.isTeam then ScoreStrip(860)
    ' buttons
    if m.isTeam
        m.turn = m.turn + 1
        if m.turn >= m.totalTurns
            ButtonPair("teams", Tx("next"), "final")
        else
            ButtonPair("play", Tx("next"), "nextTurn")
        end if
    else
        ButtonPair("play", Tx("playAgain"), "again")
    end if
    ShowFocus()
end sub

' the main button and Menu side by side; the main one comes first in reading order (on the right in RTL)
sub ButtonPair(icon as string, text as string, act as string)
    if Rtl()
        AddPill(560, 960, 380, "", Tx("menu"), "menu")
        AddPill(980, 960, 380, icon, text, act)
        m.sel = 1
    else
        AddPill(560, 960, 380, icon, text, act)
        AddPill(980, 960, 380, "", Tx("menu"), "menu")
        m.sel = 0
    end if
end sub

sub ScoreStrip(y as float)
    n = m.teamCount
    w = 300
    x0 = (1920 - (n * w + (n - 1) * 30)) / 2
    for i = 0 to n - 1
        g = m.screen.CreateChild("Group")
        g.translation = [x0 + i * (w + 30), y]
        Pic(g, "pkg:/images/pill_s.png", 0, 0, w, 72, m.teamColors[i])
        ' name and score as two labels: one mixed line would put two numbers in the wrong order in RTL
        if Rtl()
            SetH(Lbl(g, TeamName(i + 1), 110, 0, 170, 34, "#1A0B33", "right"), 72)
            SetH(Lbl(g, Num(m.scores[i]), 20, 0, 80, 38, "#1A0B33", "left"), 72)
        else
            SetH(Lbl(g, TeamName(i + 1), 20, 0, 170, 34, "#1A0B33", "left"), 72)
            SetH(Lbl(g, Num(m.scores[i]), 200, 0, 80, 38, "#1A0B33", "right"), 72)
        end if
    end for
end sub

sub ResultOk()
    act = m.items[m.sel].act
    Play("select")
    if act = "menu"
        ShowHome()
    else if act = "final"
        ShowFinal()
    else if act = "nextTurn"
        MaybeAd("ready")
    else if act = "again"
        MaybeAd("ready")
    end if
end sub

sub ShowFinal()
    ClearScreen()
    m.phase = "final"
    Play("fanfare")
    best = 0
    for i = 0 to m.teamCount - 1
        if m.scores[i] > m.scores[best] then best = i
    end for
    ties = 0
    for i = 0 to m.teamCount - 1
        if m.scores[i] = m.scores[best] then ties = ties + 1
    end for
    star = Pic(m.screen, "pkg:/images/star.png", 880, 60, 160, 160, "#FFD23F")
    Pop(star, 80, 80, 0.5)
    if ties > 1
        Lbl(m.screen, Tx("tie"), 0, 240, 1920, 100, "#FFFFFF")
    else
        Lbl(m.screen, Fa(Raw("team") + " " + Num(best + 1) + " " + Raw("winner")), 0, 240, 1920, 100, m.teamColors[best])
    end if
    ' bars
    top = 1
    for each s in m.scores
        if s > top then top = s
    end for
    for i = 0 to m.teamCount - 1
        y = 420 + i * 110
        bw = 80 + 920 * m.scores[i] / top
        if Rtl()
            SetH(Lbl(m.screen, TeamName(i + 1), 1360, y, 300, 40, "#FFFFFF", "right"), 80)
            Pic(m.screen, "pkg:/images/pill_s.png", 360, y, 1000, 80, "#FFFFFF", 0.1)
            bar = Pic(m.screen, "pkg:/images/pill_s.png", 1360 - bw, y, bw, 80, m.teamColors[i])
            bar.scaleRotateCenter = [bw, 40]
            SetH(Lbl(m.screen, Num(m.scores[i]), 180, y, 160, 48, "#FFFFFF", "right"), 80)
        else
            SetH(Lbl(m.screen, TeamName(i + 1), 260, y, 300, 40, "#FFFFFF", "left"), 80)
            Pic(m.screen, "pkg:/images/pill_s.png", 560, y, 1000, 80, "#FFFFFF", 0.1)
            bar = Pic(m.screen, "pkg:/images/pill_s.png", 560, y, bw, 80, m.teamColors[i])
            bar.scaleRotateCenter = [0, 40]
            SetH(Lbl(m.screen, Num(m.scores[i]), 1580, y, 160, 48, "#FFFFFF", "left"), 80)
        end if
        Anim(bar, "scale", [[0.05, 1.0], [1.0, 1.0]], 0.9, "outCubic", 0.2 + i * 0.15)
    end for
    ButtonPair("play", Tx("playAgain"), "again")
    ShowFocus()
    Confetti(110)
end sub

sub FinalOk()
    act = m.items[m.sel].act
    Play("select")
    if act = "menu"
        ShowHome()
    else
        MaybeAd("restart")
    end if
end sub

' ---------------------------------------------------------------------------------------------------------
' an ad break every few rounds (Roku's ad framework; Roku's test ad until an ad server is set)

sub MaybeAd(nextStep as string)
    m.afterAd = nextStep
    if m.roundsSinceAd < 3
        AfterAd()
        return
    end if
    m.roundsSinceAd = 0
    ClearScreen()
    m.phase = "ad"
    m.adTask = CreateObject("roSGNode", "AdTask")
    m.adTask.view = m.adView
    m.adTask.request = { url: "", contentId: "behind-you-round", length: 600 }
    m.adTask.ObserveField("result", "OnAdDone")
    m.adTask.control = "RUN"
end sub

sub OnAdDone()
    m.adView.RemoveChildrenIndex(m.adView.GetChildCount(), 0)
    m.top.SetFocus(true)
    AfterAd()
end sub

sub AfterAd()
    if m.afterAd = "restart"
        StartGame()
    else
        ShowReady()
    end if
end sub

' ---------------------------------------------------------------------------------------------------------
' keys

function MoveSel(key as string) as boolean
    n = m.items.Count()
    if n = 0 then return false
    old = m.sel
    cols = 1
    if m.phase = "lang" or m.phase = "deck" then cols = 5
    if m.phase = "mode" then cols = 5
    if m.phase = "result" or m.phase = "final" then cols = 2
    horiz = cols > 1
    ' left always moves left on screen, in every language (2026-12-08, owner)
    if key = "left" and horiz and m.sel mod cols > 0 then m.sel = m.sel - 1
    if key = "right" and horiz and m.sel mod cols < cols - 1 and m.sel + 1 < n then m.sel = m.sel + 1
    if key = "up"
        if horiz then m.sel = m.sel - cols else m.sel = m.sel - 1
    end if
    if key = "down"
        if horiz then m.sel = m.sel + cols else m.sel = m.sel + 1
        if horiz and m.sel >= n and Int(old / cols) < Int((n - 1) / cols) then m.sel = n - 1
    end if
    if m.sel < 0 then m.sel = old
    if m.sel >= n then m.sel = old
    if m.sel <> old
        Play("move")
        ShowFocus()
    end if
    return true
end function

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return true
    p = m.phase
    if p = "ad" then return true
    if p = "play"
        if key = "OK" then OnCorrect()
        if key = "right" then OnSkip()
        if key = "left" then OnUndo()
        if key = "up" and m.mode = "q20" then OnQuestion()
        if key = "back" or key = "play" then PauseGame()
        return true
    end if
    if p = "paused"
        if key = "up" and m.pauseSel > 0 then m.pauseSel = m.pauseSel - 1
        if key = "down" and m.pauseSel < 2 then m.pauseSel = m.pauseSel + 1
        if key = "up" or key = "down"
            Play("move")
            PauseFocus()
        end if
        if key = "back" or key = "play" or (key = "OK" and m.pauseSel = 0)
            ResumeGame()
        else if key = "OK" and m.pauseSel = 1
            m.overlay.RemoveChildrenIndex(m.overlay.GetChildCount(), 0)
            ShowResult()
        else if key = "OK" and m.pauseSel = 2
            SaveSeen()
            ShowHome()
        end if
        return true
    end if
    if p = "count" or p = "timesup" then return true
    if key = "back"
        if p = "home" then return false
        if p = "lang" and m.langFirst then return false
        Play("move")
        if p = "deck"
            ShowMode()
        else if p = "setup"
            ShowDeck()
        else if p = "ready" and not m.isTeam
            ShowSetup()
        else
            ShowHome()
        end if
        return true
    end if
    if p = "setup" and (key = "left" or key = "right")
        if m.items[m.sel].row
            d = 1
            if key = "left" then d = -1
            RowChange(d)
            return true
        end if
    end if
    if key = "OK"
        if p = "lang"
            Play("select")
            SetLang(m.items[m.sel].lang)
            m.homeSel = invalid
            ShowHome()
        else if p = "home"
            HomeOk()
        else if p = "help"
            ShowHome()
        else if p = "mode"
            Play("select")
            m.modeSel = m.sel
            ShowDeck()
        else if p = "deck"
            Play("select")
            m.deckSel = m.sel
            ShowSetup()
        else if p = "setup"
            if m.items[m.sel].act = "start"
                Play("select")
                StartGame()
            else
                RowChange(1)
            end if
        else if p = "ready"
            Play("select")
            StartCountdown()
        else if p = "result"
            ResultOk()
        else if p = "final"
            FinalOk()
        end if
        return true
    end if
    if key = "up" or key = "down" or key = "left" or key = "right" then return MoveSel(key)
    return true
end function
