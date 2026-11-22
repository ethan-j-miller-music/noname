@echo off
setlocal
node "%~dp0packages\extension\agent-player\start.mjs" %*
set "agent_exit=%errorlevel%"
if not "%agent_exit%"=="0" pause
exit /b %agent_exit%
