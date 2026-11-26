# Deployment der Legacy-Seite auf fedor.it-tools.me per SFTP (WinSCP)
#
# 1. Einmalig WinSCP installieren:   winget install WinSCP.WinSCP
# 2. Ordnerliste ansehen:            .\_dev\deploy.ps1 -List
# 3. Hochladen:                      .\_dev\deploy.ps1 -RemoteDir "/home/www/web/student/fedor"
#    (Der Zugang startet in /home/www/web/student, dort liegt je Person ein Ordner mit dem Vornamen.)
#
# Server und Benutzer stehen nicht im Repository, sondern kommen aus zwei Umgebungsvariablen:
#   $env:ED_SFTP_HOST = "<Server aus der Zugangsuebersicht>"; $env:ED_SFTP_USER = "<Benutzer>"
# Das Passwort steht bewusst nirgends im Projekt. WinSCP fragt beim Verbinden danach.
# Nur im eigenen Ordner arbeiten: der SFTP-Zugang sieht alle Studierendenordner.

param(
  [string]$RemoteDir = "",
  [switch]$List,
  [switch]$Diag
)

$ErrorActionPreference = "Stop"
$legacy = Split-Path -Parent $PSScriptRoot
$stage = Join-Path (Split-Path -Parent $legacy) "deploy\legacy"
$hostName = $env:ED_SFTP_HOST   # Server aus der Zugangsuebersicht der LV
$user = $env:ED_SFTP_USER       # Benutzer aus der Zugangsuebersicht der LV
if (-not $hostName -or -not $user) { throw "Bitte zuerst ED_SFTP_HOST und ED_SFTP_USER setzen (siehe Kopf dieser Datei)." }
# Server-Schluessel (ssh-ed25519, SHA256), am 24.11.2026 mit ssh-keyscan gegengeprueft.
# Nur der Hash, ohne Leerzeichen: Windows PowerShell 5.1 reicht Anfuehrungszeichen im Argument nicht an WinSCP weiter.
$hostKey = "1gx2w8Rtv3wCgi7Jh8myf/KVd72cRQbow03UP8P095Q"
$open = "open sftp://$user@$hostName/ -hostkey=$hostKey"

$winscp = @(
  "$env:ProgramFiles\WinSCP\WinSCP.com",
  "${env:ProgramFiles(x86)}\WinSCP\WinSCP.com",
  "$env:LOCALAPPDATA\Programs\WinSCP\WinSCP.com"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $winscp) { throw "WinSCP.com nicht gefunden. Installation: winget install WinSCP.WinSCP" }

if ($List) {
  & $winscp /ini=nul /command $open "ls" "exit"
  exit $LASTEXITCODE
}
if (-not $RemoteDir) { throw "Bitte -RemoteDir angeben, z. B. -RemoteDir '/home/www/web/student/fedor'. Ordner mit -List ansehen." }

# Diagnose: legt im eigenen Ordner eine kleine Testdatei auf drei Arten an und loescht sie wieder.
if ($Diag) {
  $probeDir = Join-Path $env:TEMP "edprobe"
  New-Item -ItemType Directory -Force $probeDir | Out-Null
  $probe = Join-Path $probeDir "edtest.txt"
  Set-Content -Path $probe -Value "EscapeDock Upload-Test" -Encoding ascii
  & $winscp /ini=nul /command $open `
    "option batch continue" `
    "cd $RemoteDir" `
    "pwd" `
    "ls" `
    "echo ===_A:_Datei_wie_beim_Upload" `
    "put $probe ./edtest-a.txt" `
    "echo ===_B:_ohne_Zeitstempel_und_Rechte" `
    "put -nopreservetime -nopermissions -resumesupport=off $probe ./edtest-b.txt" `
    "echo ===_C:_Ordner_anlegen" `
    "mkdir edtest-c" `
    "ls" `
    "rm edtest-a.txt" `
    "rm edtest-b.txt" `
    "rmdir edtest-c" `
    "exit"
  exit $LASTEXITCODE
}

# 1. Versionsdatei aus Git erzeugen
Push-Location $legacy
node _dev/version.mjs
Pop-Location

# 2. Auslieferbare Dateien in einen sauberen Ordner kopieren (ohne _dev, .git)
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage -Confirm:$false }
New-Item -ItemType Directory -Force $stage | Out-Null
# .htaccess fehlt bewusst: der Server lehnt das Anlegen per SFTP ab (Fehlercode 4, 24.11.2026).
$items = @("*.html", "robots.txt", "sitemap.xml", "favicon.svg", "css", "js", "data", "img", "fonts", "evidence")
foreach ($i in $items) { Copy-Item -Path (Join-Path $legacy $i) -Destination $stage -Recurse -Force }
Write-Host "Bereit zum Upload: $stage"

# 3. Hochladen (ändert nur Dateien, löscht auf dem Server nichts)
& $winscp /ini=nul /command `
  $open `
  "cd `"$RemoteDir`"" `
  "synchronize remote -criteria=size,time `"$stage`" `"$RemoteDir`"" `
  "exit"
exit $LASTEXITCODE
