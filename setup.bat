@echo off
REM Interactive Education System - Setup Script for Windows

echo 🎓 Interactive Education System Setup
echo ====================================
echo.

REM Check Python version
echo Checking Python version...
python --version
echo.

REM Check Node version
echo Checking Node.js version...
node --version
echo.

echo Setting up Backend...
echo --------------------

cd backend

REM Create virtual environment
if not exist "venv" (
    echo Creating Python virtual environment...
    python -m venv venv
)

REM Activate virtual environment
echo Activating virtual environment...
call venv\Scripts\activate

REM Install Python dependencies
echo Installing Python dependencies...
pip install -r requirements.txt

REM Create .env file if it doesn't exist
if not exist ".env" (
    echo Creating .env file...
    copy .env.example .env
    echo.
    echo ⚠️  IMPORTANT: Please edit backend\.env and add your OPENAI_API_KEY
    echo.
)

cd ..

echo.
echo Setting up Frontend...
echo --------------------

cd frontend

REM Install Node dependencies
echo Installing Node.js dependencies...
call npm install

cd ..

echo.
echo ✅ Setup Complete!
echo.
echo Next steps:
echo 1. Edit backend\.env and add your OPENAI_API_KEY
echo 2. Start the backend:
echo    cd backend
echo    venv\Scripts\activate
echo    uvicorn app.main:app --reload
echo.
echo 3. In a new terminal, start the frontend:
echo    cd frontend
echo    npm run dev
echo.
echo 4. Open http://localhost:3000 in your browser
echo.

pause

