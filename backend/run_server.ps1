# Start MediGo FastAPI server using the local venv
$venvPython = Join-Path $PSScriptRoot "venv\Scripts\python.exe"
& $venvPython -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --app-dir $PSScriptRoot
