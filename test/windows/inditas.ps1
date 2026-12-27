# A kicsomagolt windowsos csomag indítófájljai, úgy, ahogy egy játékos duplán kattint rájuk. A mappa a CSOMAG változóban.
$ErrorActionPreference = 'Stop'
$hibak = @()
function Jo([bool]$ok, [string]$mi) { if ($ok) { "  OK    $mi" } else { "  HIBA  $mi"; $script:hibak += $mi } }
function Var-Port([int]$port, [int]$mp = 30) {
  for ($i = 0; $i -lt $mp * 4; $i++) { try { return (Invoke-WebRequest "http://localhost:$port/kijelzo" -TimeoutSec 3).Content } catch { Start-Sleep -Milliseconds 250 } }
  return ''
}
function Bongeszo([string]$minta) {
  for ($i = 0; $i -lt 40; $i++) { $p = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -notin 'cmd.exe', 'pwsh.exe', 'node.exe' -and $_.CommandLine -like $minta }); if ($p) { return $p[0].Name }; Start-Sleep -Milliseconds 500 }
  return ''
}
function Kep([string]$nev) {
  try { Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $r = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $b = New-Object Drawing.Bitmap $r.Width, $r.Height; $g = [Drawing.Graphics]::FromImage($b); $g.CopyFromScreen($r.Location, [Drawing.Point]::Empty, $r.Size); $b.Save("$PWD\kepek-ki\$nev.png") } catch { "  (nincs képernyőkép: $($_.Exception.Message))" }
}
function Leall($p) { taskkill /T /F /PID $p.Id 2>$null | Out-Null }

'INDITAS.bat, dupla kattintás'
$ora = [Diagnostics.Stopwatch]::StartNew()
$elso = Start-Process "$env:CSOMAG\INDITAS.bat" -PassThru
$lap = Var-Port 8080
Jo ($lap -match 'Selejtes') "a kijelző oldala bejön ($([math]::Round($ora.Elapsed.TotalSeconds, 1)) mp)"
Jo ((Invoke-WebRequest 'http://localhost:8080/').Content -match 'JELENTKEZEM') 'a telefonos oldal bejön'
$nev = Bongeszo '*localhost:8080/kijelzo*'
Jo ([bool]$nev) "magától megnyílik a böngésző ($nev)"
$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notmatch '^(127|169\.254)\.' } | Select-Object -First 1).IPAddress
Jo ((Invoke-WebRequest "http://${ip}:8080/").Content -match 'JELENTKEZEM') "a helyi hálózati címen is elérhető ($ip)"
$szerver = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*server.cjs*' } | Select-Object -First 1
"  A szerver elsőbbsége: $((Get-Process -Id $szerver.ProcessId).PriorityClass)"
Start-Sleep 12; Kep 'asztal'

'Még egyszer elindítva, foglalt porttal'
$masodik = Start-Process "$env:CSOMAG\INDITAS.bat" -PassThru
Jo ((Var-Port 8081) -match 'Selejtes') 'a következő szabad porton indul (8081)'
Leall $masodik; Leall $elso
Start-Sleep 2
$el = $true; try { Invoke-WebRequest 'http://localhost:8080/' -TimeoutSec 2 | Out-Null } catch { $el = $false }
Jo (-not $el) 'az ablak bezárása leállítja a szervert'

'INDITAS-GYORS.bat'
# A már futó böngésző átvenné a lapot, és nem látszana a címe: legyen tiszta lap.
Get-Process msedge -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2
$gyors = Start-Process "$env:CSOMAG\INDITAS-GYORS.bat" -PassThru
Jo ((Var-Port 8080) -match 'Selejtes') 'elindul'
Jo ([bool](Bongeszo '*kijelzo?gyors=1*')) 'a böngésző a könnyebb grafikával nyílik meg'
Leall $gyors

'A Windows által lefoglalt portok (Hyper-V, WSL, Docker mellett előfordul)'
Start-Sleep 2
# A netsh-féle kizárás nem jó próbának: azt a portot egy program ettől még megnyithatja.
$api = Add-Type -PassThru -Name Port -Namespace Proba -MemberDefinition '[DllImport("iphlpapi.dll")] public static extern uint CreatePersistentTcpPortReservation(ushort s, ushort n, out ulong t); [DllImport("iphlpapi.dll")] public static extern uint DeletePersistentTcpPortReservation(ushort s, ushort n);'
$port = [BitConverter]::ToUInt16([byte[]](0x1F, 0x90), 0); $jel = [uint64]0 # 8080 hálózati bájtsorrendben
Jo ($api::CreatePersistentTcpPortReservation($port, 10, [ref]$jel) -eq 0) 'a próba lefoglalta a 8080-8089 portokat'
$foglalt = Start-Process "$env:CSOMAG\INDITAS.bat" -PassThru
Jo ((Var-Port 18080 10) -match 'Selejtes') 'ilyenkor a tartalék porton indul (18080)'
Leall $foglalt
$api::DeletePersistentTcpPortReservation($port, 10) | Out-Null

'TUZFAL-ENGEDELYEZES.bat (rendszergazdaként)'
# Ha valaki a Windows kérdésénél a Mégse gombra nyom, tiltó szabály marad, és az erősebb az engedélyezőnél.
New-NetFirewallRule -DisplayName 'node.exe' -Direction Inbound -Action Block -Program "$env:CSOMAG\node\node.exe" -Protocol TCP | Out-Null
Set-Content sor.txt "`r`n"
Start-Process "$env:CSOMAG\TUZFAL-ENGEDELYEZES.bat" -RedirectStandardInput sor.txt -RedirectStandardOutput ki.txt -NoNewWindow -PassThru | Wait-Process -Timeout 40
Jo ((Get-Content ki.txt -Raw) -match 'Kesz\.') 'jelzi, hogy kész'
$szabaly = Get-NetFirewallRule -DisplayName 'Selejtes kiserletek' -ErrorAction SilentlyContinue
Jo ([bool]$szabaly) 'létrejött a tűzfalszabály'
$tilt = @(Get-NetFirewallApplicationFilter -Program "$env:CSOMAG\node\node.exe" -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object Action -eq 'Block')
Jo ($tilt.Count -eq 0) 'a korábbi elutasításból maradt tiltást törli'
if ($szabaly) {
  Jo (($szabaly | Get-NetFirewallApplicationFilter).Program -eq "$env:CSOMAG\node\node.exe") 'a szabály ennek a mappának a node.exe fájljára szól'
  Jo ((@(($szabaly | Get-NetFirewallPortFilter).LocalPort) -join ',') -in '8080-8089', '8080-8089,18080-18089') 'csak a játék portjait nyitja'
}
if ($hibak) { "`n$($hibak.Count) hiba"; exit 1 }
"`nMinden indítófájl rendben"
