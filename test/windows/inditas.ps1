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

'A Windows által lefoglalt port (Hyper-V, WSL, Docker mellett gyakori)'
Start-Sleep 2
netsh int ipv4 add excludedportrange protocol=tcp startport=8080 numberofports=2 | Out-Null
Jo ((netsh int ipv4 show excludedportrange protocol=tcp | Out-String) -match '\s8080\s+8081') 'a próba lefoglalta a 8080-as és a 8081-es portot'
$foglalt = Start-Process "$env:CSOMAG\INDITAS.bat" -PassThru
Jo ((Var-Port 8082 10) -match 'Selejtes') 'ilyenkor is továbblép a következő szabad portra (8082)'
Leall $foglalt
netsh int ipv4 delete excludedportrange protocol=tcp startport=8080 numberofports=2 | Out-Null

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
  Jo (($szabaly | Get-NetFirewallPortFilter).LocalPort -eq '8080-8089') 'csak a játék portjait nyitja'
}
if ($hibak) { "`n$($hibak.Count) hiba"; exit 1 }
"`nMinden indítófájl rendben"
