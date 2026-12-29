@echo off
cd /d "%~dp0"
if exist "D:\node.js\node.exe" (
  "D:\node.js\node.exe" server.cjs
) else (
  node server.cjs
)
