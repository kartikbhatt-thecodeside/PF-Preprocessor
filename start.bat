@echo off
echo ==========================================
echo  Payroll ^& PF Challan Pre-Processor
echo ==========================================
echo.

cd /d "%~dp0backend"

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found. Install Python 3.11+
    pause
    exit /b 1
)

REM Create venv if needed
if not exist "venv" (
    echo Creating Python virtual environment...
    python -m venv venv
)

REM Activate venv
call venv\Scripts\activate.bat

REM Install deps
echo Installing Python dependencies...
pip install -r requirements.txt --quiet

REM Check if frontend is built
if not exist "..\frontend\dist\index.html" (
    echo.
    echo Building frontend...
    cd ..\frontend
    call npm install
    call npm run build
    cd ..\backend
)

REM Check GEMINI_API_KEY
if "%GEMINI_API_KEY%"=="" (
    echo.
    echo WARNING: GEMINI_API_KEY environment variable is not set.
    echo The AI extraction feature will not work without it.
    echo Set it with: set GEMINI_API_KEY=your_key_here
    echo.
)

echo.
echo Starting server on http://0.0.0.0:8000
echo Access from LAN: http://YOUR_PC_IP:8000
echo Press Ctrl+C to stop.
echo.
python main.py
pause
