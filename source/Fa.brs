' Persian text on Roku.
'
' Roku OS draws text left to right, one code point per glyph: it has no Arabic shaping and no
' right-to-left layout. So every Persian string shown on screen goes through Fa() first, which
' (1) picks each letter's joined form from the Arabic Presentation Forms blocks, which the bundled
' Vazirmatn font has, and (2) puts the result in visual order: right-to-left runs reversed,
' Latin words and numbers kept left to right. Labels showing it are right-aligned.

' Persian/Latin string -> string to put in a Label.
function Fa(s as dynamic) as string
    if s = invalid then return ""
    s = s.ToStr()
    if not Fa_hasRtl(s) then return s
    return Fa_visual(Fa_shape(s))
end function

' Long text -> visual lines no wider than maxWidth, measured with `measure` (a Label with the
' same font as the one that shows the text, wrap off). Lines break between words.
function Fa_lines(s as dynamic, maxWidth as float, measure as object, maxLines = 0 as integer) as object
    out = []
    if s = invalid then return out
    for each para in s.ToStr().Tokenize(Chr(10))
        line = ""
        for each word in para.Tokenize(" ")
            cand = word
            if line <> "" then cand = line + " " + word
            measure.text = Fa(cand)
            if line <> "" and measure.boundingRect().width > maxWidth then
                out.Push(Fa(line))
                line = word
            else
                line = cand
            end if
        end for
        if line <> "" then out.Push(Fa(line))
    end for
    if maxLines > 0 and out.Count() > maxLines then
        cut = []
        for i = 0 to maxLines - 1
            cut.Push(out[i])
        end for
        cut[maxLines - 1] = "…" + cut[maxLines - 1]
        return cut
    end if
    return out
end function

' Western digits -> Persian digits (for numbers written into Persian text).
function Fa_digits(n as dynamic) as string
    s = n.ToStr()
    out = ""
    for i = 1 to Len(s)
        c = Asc(Mid(s, i, 1))
        if c >= 48 and c <= 57 then out = out + Chr(&h06F0 + c - 48) else out = out + Chr(c)
    end for
    return out
end function

function Fa_hasRtl(s as string) as boolean
    for i = 1 to Len(s)
        if Fa_dir(Asc(Mid(s, i, 1))) = "R" then return true
    end for
    return false
end function

' ---------------------------------------------------------------- shaping

' code point -> [joining type, isolated, final, initial, medial]
' "D" joins on both sides, "R" only to the letter before it.
function Fa_table() as object
    g = GetGlobalAA()
    if g.faTable <> invalid then return g.faTable
    rows = [
        [&h0622, "R", &hFE81, &hFE82, 0, 0], [&h0623, "R", &hFE83, &hFE84, 0, 0],
        [&h0624, "R", &hFE85, &hFE86, 0, 0], [&h0625, "R", &hFE87, &hFE88, 0, 0],
        [&h0626, "D", &hFE89, &hFE8A, &hFE8B, &hFE8C], [&h0627, "R", &hFE8D, &hFE8E, 0, 0],
        [&h0628, "D", &hFE8F, &hFE90, &hFE91, &hFE92], [&h0629, "R", &hFE93, &hFE94, 0, 0],
        [&h062A, "D", &hFE95, &hFE96, &hFE97, &hFE98], [&h062B, "D", &hFE99, &hFE9A, &hFE9B, &hFE9C],
        [&h062C, "D", &hFE9D, &hFE9E, &hFE9F, &hFEA0], [&h062D, "D", &hFEA1, &hFEA2, &hFEA3, &hFEA4],
        [&h062E, "D", &hFEA5, &hFEA6, &hFEA7, &hFEA8], [&h062F, "R", &hFEA9, &hFEAA, 0, 0],
        [&h0630, "R", &hFEAB, &hFEAC, 0, 0], [&h0631, "R", &hFEAD, &hFEAE, 0, 0],
        [&h0632, "R", &hFEAF, &hFEB0, 0, 0], [&h0633, "D", &hFEB1, &hFEB2, &hFEB3, &hFEB4],
        [&h0634, "D", &hFEB5, &hFEB6, &hFEB7, &hFEB8], [&h0635, "D", &hFEB9, &hFEBA, &hFEBB, &hFEBC],
        [&h0636, "D", &hFEBD, &hFEBE, &hFEBF, &hFEC0], [&h0637, "D", &hFEC1, &hFEC2, &hFEC3, &hFEC4],
        [&h0638, "D", &hFEC5, &hFEC6, &hFEC7, &hFEC8], [&h0639, "D", &hFEC9, &hFECA, &hFECB, &hFECC],
        [&h063A, "D", &hFECD, &hFECE, &hFECF, &hFED0], [&h0641, "D", &hFED1, &hFED2, &hFED3, &hFED4],
        [&h0642, "D", &hFED5, &hFED6, &hFED7, &hFED8], [&h0644, "D", &hFEDD, &hFEDE, &hFEDF, &hFEE0],
        [&h0645, "D", &hFEE1, &hFEE2, &hFEE3, &hFEE4], [&h0646, "D", &hFEE5, &hFEE6, &hFEE7, &hFEE8],
        [&h0647, "D", &hFEE9, &hFEEA, &hFEEB, &hFEEC], [&h0648, "R", &hFEED, &hFEEE, 0, 0],
        [&h0649, "R", &hFEEF, &hFEF0, 0, 0],
        [&h067E, "D", &hFB56, &hFB57, &hFB58, &hFB59], [&h0686, "D", &hFB7A, &hFB7B, &hFB7C, &hFB7D],
        [&h0698, "R", &hFB8A, &hFB8B, 0, 0], [&h06A9, "D", &hFB8E, &hFB8F, &hFB90, &hFB91],
        [&h06AF, "D", &hFB92, &hFB93, &hFB94, &hFB95], [&h06C0, "R", &hFBA4, &hFBA5, 0, 0],
        [&h06CC, "D", &hFBFC, &hFBFD, &hFBFE, &hFBFF],
        [&h0640, "C", &h0640, &h0640, &h0640, &h0640]
    ]
    t = {}
    for each r in rows
        t[r[0].ToStr()] = r
    end for
    g.faTable = t
    return t
end function

function Fa_joinType(cp as integer, t as object) as string
    r = t[cp.ToStr()]
    if r = invalid then return "U"
    return r[1]
end function

' Logical-order string -> logical-order string of presentation forms.
function Fa_shape(s as string) as string
    t = Fa_table()
    cps = []
    for i = 1 to Len(s)
        c = Asc(Mid(s, i, 1))
        ' Arabic yeh/kaf -> Persian; heh + hamza above -> ۀ; drop vowel marks and direction marks.
        if c = &h064A then c = &h06CC
        if c = &h0643 then c = &h06A9
        if c = &h0654 and cps.Count() > 0 and cps[cps.Count() - 1] = &h0647 then
            cps[cps.Count() - 1] = &h06C0
        else if (c >= &h064B and c <= &h065F) or c = &h0670 or c = &h200E or c = &h200F then
            ' dropped
        else
            cps.Push(c)
        end if
    end for

    out = ""
    n = cps.Count()
    i = 0
    while i < n
        c = cps[i]
        r = t[c.ToStr()]
        adv = 1
        if c = &h200C then
            ' zero-width non-joiner: only stops joining, draws nothing
        else if r = invalid then
            out = out + Chr(c)
        else
            prevJoins = false
            if i > 0 then
                pt = Fa_joinType(cps[i - 1], t)
                prevJoins = (pt = "D" or pt = "C")
            end if
            nextType = "U"
            if i + 1 < n then nextType = Fa_joinType(cps[i + 1], t)
            nextJoins = (nextType = "D" or nextType = "R" or nextType = "C")

            lig = invalid
            if c = &h0644 and i + 1 < n then ' lam + alef ligatures
                a = cps[i + 1]
                if a = &h0627 then lig = [&hFEFB, &hFEFC]
                if a = &h0622 then lig = [&hFEF5, &hFEF6]
                if a = &h0623 then lig = [&hFEF7, &hFEF8]
                if a = &h0625 then lig = [&hFEF9, &hFEFA]
            end if

            if lig <> invalid then
                if prevJoins then out = out + Chr(lig[1]) else out = out + Chr(lig[0])
                adv = 2
            else if r[1] = "D" or r[1] = "C" then
                if prevJoins and nextJoins then
                    out = out + Chr(r[5])
                else if prevJoins then
                    out = out + Chr(r[3])
                else if nextJoins then
                    out = out + Chr(r[4])
                else
                    out = out + Chr(r[2])
                end if
            else
                if prevJoins then out = out + Chr(r[3]) else out = out + Chr(r[2])
            end if
        end if
        i = i + adv
    end while
    return out
end function

' ---------------------------------------------------------------- visual order

' "R" right-to-left letter, "L" Latin letter or digit, "N" neutral (space, punctuation).
function Fa_dir(c as integer) as string
    if c >= &h06F0 and c <= &h06F9 then return "L" ' Persian digits read left to right
    if c >= &h0660 and c <= &h0669 then return "L"
    if c >= &h0590 and c <= &h08FF then return "R"
    if c >= &hFB1D and c <= &hFDFF then return "R"
    if c >= &hFE70 and c <= &hFEFF then return "R"
    if (c >= 48 and c <= 57) or (c >= 65 and c <= 90) or (c >= 97 and c <= 122) then return "L"
    if c >= &h00C0 and c < &h0590 then return "L"
    return "N"
end function

function Fa_mirror(c as integer) as integer
    if c = 40 then return 41
    if c = 41 then return 40
    if c = 91 then return 93
    if c = 93 then return 91
    if c = 123 then return 125
    if c = 125 then return 123
    if c = 60 then return 62
    if c = 62 then return 60
    if c = &h00AB then return &h00BB
    if c = &h00BB then return &h00AB
    return c
end function

' Logical order, right-to-left paragraph -> visual (left-to-right) order.
function Fa_visual(s as string) as string
    n = Len(s)
    cps = []
    dirs = []
    for i = 1 to n
        c = Asc(Mid(s, i, 1))
        cps.Push(c)
        dirs.Push(Fa_dir(c))
    end for
    ' Neutrals take the direction of the strong characters on both sides when they agree,
    ' otherwise the paragraph's (right to left).
    i = 0
    while i < n
        j = i + 1
        if dirs[i] = "N" then
            j = i
            while j < n and dirs[j] = "N"
                j = j + 1
            end while
            before = "R"
            if i > 0 then before = dirs[i - 1]
            after = "R"
            if j < n then after = dirs[j]
            d = "R"
            if before = "L" and after = "L" then d = "L"
            for k = i to j - 1
                dirs[k] = d
            end for
        end if
        i = j
    end while
    ' Runs of one direction, last run first; right-to-left runs reversed and mirrored.
    runs = []
    i = 0
    while i < n
        j = i
        while j < n and dirs[j] = dirs[i]
            j = j + 1
        end while
        runs.Push({ d: dirs[i], a: i, b: j - 1 })
        i = j
    end while
    out = ""
    for r = runs.Count() - 1 to 0 step -1
        rn = runs[r]
        if rn.d = "R" then
            for k = rn.b to rn.a step -1
                out = out + Chr(Fa_mirror(cps[k]))
            end for
        else
            for k = rn.a to rn.b
                out = out + Chr(cps[k])
            end for
        end if
    end for
    return out
end function
