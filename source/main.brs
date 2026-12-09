' Behind You!: a party word-guessing game for Roku. The whole game lives in components/GameScene.
sub Main(args as dynamic)
    screen = CreateObject("roSGScreen")
    port = CreateObject("roMessagePort")
    screen.SetMessagePort(port)
    scene = screen.CreateScene("GameScene")
    screen.Show()
    scene.ObserveField("exitApp", port)
    while true
        msg = Wait(0, port)
        t = Type(msg)
        if t = "roSGScreenEvent"
            if msg.IsScreenClosed()
                return
            end if
        else if t = "roSGNodeEvent"
            if msg.GetField() = "exitApp" and msg.GetData() = true
                return
            end if
        end if
    end while
end sub
