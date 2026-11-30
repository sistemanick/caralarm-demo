@echo off
rem Runs an npm script with the portable Node 24 in C:\Users\nickd\tools\node24.
rem Astro 7 needs Node 22.23.4 or later; the system Node is 18 and Laragon's is 22.12.
rem   run dev       live preview at http://localhost:4321 that reloads as you save
rem   run build     builds the finished site into dist\
rem   run preview   serves dist\ at http://localhost:4321
set "PATH=C:\Users\nickd\tools\node24;%PATH%"
set ASTRO_TELEMETRY_DISABLED=1
cd /d "%~dp0"
call npm run %*
