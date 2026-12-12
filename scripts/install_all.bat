@echo off
set ROOT=%~dp0..
echo Installing SmartTrap backend...
cd /d "%ROOT%\backend"
call npm.cmd install
if errorlevel 1 goto failed
echo Installing SmartTrap frontend...
cd /d "%ROOT%\frontend"
call npm.cmd install
if errorlevel 1 goto failed
echo.
echo Installation completed. Open three terminals to start Backend, Frontend and Simulator.
pause
exit /b 0
:failed
echo Installation failed. Check the error above.
pause
exit /b 1
