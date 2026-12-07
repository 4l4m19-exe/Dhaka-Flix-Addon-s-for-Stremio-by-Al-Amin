Set objWMIService = GetObject("winmgmts:\\.\root\cimv2")
Set objStartup = objWMIService.Get("Win32_ProcessStartup").SpawnInstance_
objStartup.ShowWindow = 0 ' Run completely hidden
Set objProcess = objWMIService.Get("Win32_Process")

Set WshShell = CreateObject("WScript.Shell")
addonPID = 0

Do
    Set colStremio = objWMIService.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name = 'stremio-shell-ng.exe'")
    
    If colStremio.Count > 0 Then
        ' Stremio is running -> start addon if not already running
        If addonPID = 0 Then
            objProcess.Create "cmd.exe /c npm start", "D:\Others\Works\Self\Dhakaflix Addons", objStartup, addonPID
        End If
    Else
        ' Stremio is closed -> stop addon if it is running
        If addonPID <> 0 Then
            WshShell.Run "taskkill /F /T /PID " & addonPID, 0, True
            addonPID = 0
        End If
    End If
    
    WScript.Sleep 3000 ' Check every 3 seconds
Loop