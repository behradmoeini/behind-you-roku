' Behind You!: a party word-guessing game for Roku. The whole game lives in components/GameScene.
sub Main(args as dynamic)
    screen = CreateObject("roSGScreen")
    port = CreateObject("roMessagePort")
    screen.SetMessagePort(port)
    scene = screen.CreateScene("GameScene")
    screen.Show()
    scene.ObserveField("exitApp", port)
    ' Memory watch, as Roku's certification asks: log the limit and any low-memory warning.
    mem = CreateObject("roAppMemoryMonitor")
    if mem <> invalid
        mem.SetMessagePort(port)
        mem.EnableMemoryWarningEvent(true)
        print "[mem] limit "; mem.GetChannelMemoryLimit(); " KB, available "; mem.GetChannelAvailableMemory(); " KB, used "; mem.GetMemoryLimitPercent(); "%"
    end if
    dev = CreateObject("roDeviceInfo")
    dev.SetMessagePort(port)
    dev.EnableLowGeneralMemoryEvent(true)
    while true
        msg = Wait(0, port)
        t = Type(msg)
        if t = "roSGScreenEvent"
            if msg.IsScreenClosed()
                return
            end if
        else if t = "roAppMemoryNotificationEvent" or t = "roDeviceInfoEvent"
            if mem <> invalid then print "[mem] warning: "; mem.GetMemoryLimitPercent(); "% used"
        else if t = "roSGNodeEvent"
            if msg.GetField() = "exitApp" and msg.GetData() = true
                return
            end if
        end if
    end while
end sub
