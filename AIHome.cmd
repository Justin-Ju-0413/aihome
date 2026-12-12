@echo off
setlocal DisableDelayedExpansion
title AIHome
set "runtime=%AIHOME_NODE%"
if not defined runtime for %%I in (node.exe) do set "runtime=%%~$PATH:I"
if not defined runtime (
  echo AIHome needs Node.js 22.22.2 or newer. Check PATH or set AIHOME_NODE.
  goto :failed
)
"%runtime%" "%~dp0scripts\launch-local.mjs"
if errorlevel 1 goto :failed
exit /b 0
:failed
echo See docs\windows-console.md for setup and troubleshooting.
if not defined AIHOME_NO_OPEN pause
exit /b 1
