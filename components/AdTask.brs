Library "Roku_Ads.brs"

sub init()
    m.top.functionName = "playBreak"
end sub

sub playBreak()
    r = m.top.request
    raf = Roku_Ads()
    ' "" = Roku's own test ad (one ad); otherwise the ad server's address from ads.json (namayesh-feed), whose
    ' Roku macros (device ad id, limit-ad-tracking, channel id...) RAF fills in.
    if r.url <> invalid and r.url <> "" then raf.setAdUrl(r.url)
    ' Audience measurement (required for the U.S. store) with the content's metadata.
    raf.enableAdMeasurements(true)
    raf.setContentGenre("Games")
    if r.contentId <> invalid then raf.setContentId(r.contentId)
    if r.length <> invalid and r.length > 0 then raf.setContentLength(r.length)
    pods = raf.getAds()
    if pods = invalid or pods.Count() = 0 then
        print "[behind] ads: none returned"
        m.top.result = { shown: 0, completed: true }
        return
    end if
    if m.top.cancel then
        print "[behind] ads: arrived after the player gave up; not shown"
        m.top.result = { shown: 0, completed: true }
        return
    end if
    n = 0
    for each pod in pods
        if pod.ads <> invalid then n = n + pod.ads.Count()
    end for
    print "[behind] ads: break with "; n; " ad(s)"
    completed = raf.showAds(pods, invalid, m.top.view)
    print "[behind] ads: break done, completed = "; completed
    m.top.result = { shown: n, completed: completed }
end sub
