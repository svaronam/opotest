# OpoTest · IA local en tu PC con Ollama (gratis, sin límites de cuota)
# Ejecútalo en PowerShell COMO ADMINISTRADOR (clic derecho → Ejecutar como administrador):
#     powershell -ExecutionPolicy Bypass -File pc\ia_local.ps1
#     powershell -ExecutionPolicy Bypass -File pc\ia_local.ps1 -Modelo gemma3:12b     # otro modelo
param([string]$Modelo = "qwen2.5:14b")
$ErrorActionPreference = "Stop"
function Paso($t) { Write-Host "`n== $t ==" -ForegroundColor Cyan }

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw "Abre PowerShell como administrador (hace falta para la regla del cortafuegos)." }

$exe = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
Paso "1/5 Ollama"
if (-not (Test-Path $exe) -and -not (Get-Command ollama -ErrorAction SilentlyContinue)) {
    winget install -e --id Ollama.Ollama --accept-package-agreements --accept-source-agreements
}
if (-not (Test-Path $exe)) { $exe = (Get-Command ollama).Source }
Write-Host "Ollama en $exe"

Paso "2/5 Que escuche también por Tailscale"
[Environment]::SetEnvironmentVariable("OLLAMA_HOST", "0.0.0.0:11434", "User")
[Environment]::SetEnvironmentVariable("OLLAMA_KEEP_ALIVE", "30m", "User")
# Todo en la gráfica: solo CUDA (sin Vulkan, que cuenta la misma GPU dos veces) y caché del contexto comprimida
[Environment]::SetEnvironmentVariable("OLLAMA_FLASH_ATTENTION", "1", "User")
[Environment]::SetEnvironmentVariable("OLLAMA_KV_CACHE_TYPE", "q8_0", "User")
[Environment]::SetEnvironmentVariable("OLLAMA_VULKAN", "0", "User")
$env:OLLAMA_FLASH_ATTENTION = "1"; $env:OLLAMA_KV_CACHE_TYPE = "q8_0"; $env:OLLAMA_VULKAN = "0"
Stop-ScheduledTask -TaskName "Ollama para OpoTest" -ErrorAction SilentlyContinue
Get-Process | Where-Object { $_.ProcessName -like "ollama*" } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep 2
$env:OLLAMA_HOST = "0.0.0.0:11434"
$app = Join-Path (Split-Path $exe) "ollama app.exe"
# Arranque oculto al iniciar sesión. Un lanzador .vbs no abre ninguna ventana (con Windows Terminal,
# «powershell -WindowStyle Hidden» deja una ventana visible que, si se cierra, para Ollama).
$vbs = Join-Path (Split-Path $exe) "opotest_ollama.vbs"
@"
Set sh = CreateObject("WScript.Shell")
Set env = sh.Environment("Process")
env("OLLAMA_HOST") = "0.0.0.0:11434"
env("OLLAMA_FLASH_ATTENTION") = "1"
env("OLLAMA_KV_CACHE_TYPE") = "q8_0"
env("OLLAMA_VULKAN") = "0"
sh.Run """$exe"" serve", 0, False
"@ | Set-Content -Path $vbs -Encoding ASCII
$a = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$vbs`""
$t = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit 0
Register-ScheduledTask -TaskName "Ollama para OpoTest" -Action $a -Trigger $t -Settings $s -Force | Out-Null
Start-Sleep 3
Start-ScheduledTask -TaskName "Ollama para OpoTest"
Start-Sleep 4

Paso "3/5 Cortafuegos: puerto 11434 solo para tus equipos de Tailscale"
$regla = "Ollama (solo Tailscale)"
if (-not (Get-NetFirewallRule -DisplayName $regla -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $regla -Direction Inbound -Protocol TCP -LocalPort 11434 -RemoteAddress 100.64.0.0/10 -Action Allow | Out-Null
}
Write-Host "Regla '$regla' lista."

# El servidor escucha en 0.0.0.0, pero el cliente tiene que hablarle por 127.0.0.1 (a 0.0.0.0 no se puede conectar en Windows)
$env:OLLAMA_HOST = "127.0.0.1:11434"
$listo = $false
for ($i = 0; $i -lt 30 -and -not $listo; $i++) {
    try { Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 | Out-Null; $listo = $true } catch { Start-Sleep 2 }
}
if (-not $listo) { throw "Ollama no ha arrancado. Ábrelo desde el menú Inicio y vuelve a ejecutar este script." }

Paso "4/5 Descargando el modelo $Modelo (unos 9 GB, solo la primera vez)"
& $exe pull $Modelo
if ($LASTEXITCODE -ne 0) { throw "No se pudo descargar $Modelo" }

Paso "5/5 Dirección para OpoTest"
$ip = $null
try { $ip = (& tailscale ip -4 2>$null | Select-Object -First 1) } catch {}
if (-not $ip) { $ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like "100.*" } | Select-Object -First 1).IPAddress }
if ($ip) {
    Write-Host "En OpoTest → Ajustes → IA local, pon:" -ForegroundColor Green
    Write-Host "   Dirección:  http://${ip}:11434" -ForegroundColor Green
    Write-Host "   Modelo:     $Modelo" -ForegroundColor Green
} else {
    Write-Host "No encuentro la IP de Tailscale de este PC. Ábrela en la app de Tailscale (empieza por 100.)." -ForegroundColor Yellow
}
Write-Host "`nOllama arranca solo con Windows. Si el PC está apagado, OpoTest sigue usando Gemini."
