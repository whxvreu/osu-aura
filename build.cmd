@echo off
setlocal
set "CARGO_HOME=Z:\toolchains\cargo"
set "RUSTUP_HOME=Z:\toolchains\rustup"
set "PATH=Z:\toolchains\cargo\bin;Z:\toolchains\vs-buildtools\VC\Tools\MSVC\14.44.35207\bin\Hostx64\x64;%PATH%"
cd /d "%~dp0"
call npm run tauri build
if exist "src-tauri\target\release\osu-aura-overlay.exe" copy /y "src-tauri\target\release\osu-aura-overlay.exe" "osu-aura-overlay.exe" >nul
if exist "src-tauri\target\release\bundle\nsis\osu-aura_1.1.1_x64-setup.exe" copy /y "src-tauri\target\release\bundle\nsis\osu-aura_1.1.1_x64-setup.exe" "osu-aura-setup.exe" >nul
endlocal
