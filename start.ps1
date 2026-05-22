# start.ps1 — Launch the full app with a single command.
# Run from the project root:  .\start.ps1
#
# Opens two terminal windows:
#   Backend  → http://localhost:5000
#   Frontend → http://localhost:5173

$root = $PSScriptRoot

# Check that .env exists before starting
if (-not (Test-Path "$root\backend\.env")) {
  Write-Host ""
  Write-Host "  ERROR: backend\.env not found." -ForegroundColor Red
  Write-Host "  Copy backend\.env.example to backend\.env and set JWT_SECRET." -ForegroundColor Yellow
  Write-Host "  Example: cd backend; cp .env.example .env" -ForegroundColor Yellow
  Write-Host ""
  exit 1
}

Write-Host ""
Write-Host "  Starting 3D Projection Mapping App..." -ForegroundColor Cyan
Write-Host ""

# Start backend in a new window
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; npm run dev" -WindowStyle Normal

# Brief pause so backend can initialize before frontend tries to proxy to it
Start-Sleep -Seconds 2

# Start frontend in a new window
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm run dev" -WindowStyle Normal

Write-Host "  Backend  → http://localhost:5000" -ForegroundColor Green
Write-Host "  Frontend → http://localhost:5173" -ForegroundColor Green
Write-Host ""
Write-Host "  Open http://localhost:5173 in your browser." -ForegroundColor Cyan
Write-Host "  (Both windows must stay open while the app is running.)" -ForegroundColor DarkGray
Write-Host ""
