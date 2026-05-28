$ErrorActionPreference = "Stop"

$frontendResponse = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000
if ($frontendResponse.StatusCode -ne 200) {
  throw "Frontend did not return 200"
}

$health = Invoke-RestMethod http://127.0.0.1:8000/health
if (-not $health.ok) {
  throw "Backend health check failed"
}

$login = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/auth/login -ContentType "application/json" -Body (@{
  email = "admin@gali.dev"
  password = "gali123456"
} | ConvertTo-Json)

if (-not $login.access_token) {
  throw "Login did not return access token"
}

Write-Output "HTTP smoke passed"
