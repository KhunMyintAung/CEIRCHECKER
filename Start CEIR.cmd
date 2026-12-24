@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "if (-not (Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 3031 -State Listen -ErrorAction SilentlyContinue)) { Start-Process node -ArgumentList 'server.mjs' -WindowStyle Hidden; Start-Sleep -Seconds 2 }; $exe=(Resolve-Path '.\private\cloudflared.exe').Path; if (-not (Get-Process cloudflared -ErrorAction SilentlyContinue | Where-Object Path -eq $exe)) { Start-Process $exe -ArgumentList 'tunnel --config private/ceir.yml run' -WindowStyle Hidden -RedirectStandardError 'private/tunnel.log' }"
start "" "http://127.0.0.1:3031/"
