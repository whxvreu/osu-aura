@echo off
setlocal
set "CARGO_HOME=Z:\toolchains\cargo"
set "RUSTUP_HOME=Z:\toolchains\rustup"
set "PATH=Z:\toolchains\cargo\bin;Z:\toolchains\vs-buildtools\VC\Tools\MSVC\14.44.35207\bin\Hostx64\x64;%PATH%"
cd /d "%~dp0"
call npm run tauri build
endlocal
