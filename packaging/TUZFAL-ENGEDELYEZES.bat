@echo off
setlocal DisableDelayedExpansion
title Selejtes kiserletek - tuzfal
set "SELF=%~f0"
set "NODE=%~dp0node\node.exe"
net session >nul 2>&1
if errorlevel 1 (
  echo Rendszergazdai engedelyt kerek a tuzfalszabalyhoz...
  powershell -NoProfile -Command "$q=[char]34; Start-Process $env:ComSpec -Verb RunAs -ArgumentList ('/c '+$q+$q+$env:SELF+$q+$q)"
  exit /b
)
netsh advfirewall firewall delete rule name=all dir=in program="%NODE%" >nul
netsh advfirewall firewall add rule name="Selejtes kiserletek" dir=in action=allow program="%NODE%" protocol=TCP localport=8080-8089,18080-18089 remoteip=localsubnet profile=private,public
if errorlevel 1 (echo HIBA: a szabaly nem jott letre.) else (echo Kesz. Olvassatok be ujra a QR-kodot.)
pause
