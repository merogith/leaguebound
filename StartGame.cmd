@echo off
setlocal
cd /d "%~dp0"
set "LEAGUEBOUND_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%LEAGUEBOUND_NODE%" set "LEAGUEBOUND_NODE=node"
"%LEAGUEBOUND_NODE%" -e "if(Number(process.versions.node.split('.')[0])<20){console.error('Leaguebound needs Node.js 20 or newer.');process.exit(1)}"
if errorlevel 1 goto failed
"%LEAGUEBOUND_NODE%" scripts\serve.mjs --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo.
echo The game could not start. See the message above and README.md.
pause
exit /b 1
