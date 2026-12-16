@echo off
rem Aurix terminal demo - local start
cd /d "%~dp0"
start "" http://localhost:8080/index.html
py -m http.server 8080 2>nul || python -m http.server 8080 || (echo Python not found. Open index.html directly in Chrome. & pause)
