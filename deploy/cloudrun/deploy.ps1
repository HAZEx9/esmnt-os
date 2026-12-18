# Builds Quasar and deploys it to Cloud Run in the Tida project.
# Usage (from the repo root):  .\deploy\cloudrun\deploy.ps1
# Needs: gcloud signed in as an account with admin on the project, and app/.env present.
param(
    [string]$Project = "software-flair",
    [string]$Region = "us-central1",
    [string]$Service = "quasar",
    [string]$Account = "lex@tidasolution.com",
    # A runtime identity with no roles (the site only serves files). Empty: Cloud Run's
    # default, the Compute Engine account, which holds broad project roles.
    [string]$ServiceAccount = ""
)
$ErrorActionPreference = "Stop"
$root = Resolve-Path "$PSScriptRoot\..\.."

Push-Location "$root\app"
npm ci
if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
npm run build
if ($LASTEXITCODE -ne 0) { throw "build failed" }
Pop-Location

$stage = Join-Path ([IO.Path]::GetTempPath()) "quasar-cloudrun"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory $stage | Out-Null
Copy-Item "$PSScriptRoot\Dockerfile", "$PSScriptRoot\nginx.conf", "$PSScriptRoot\csp.mjs" $stage
Copy-Item -Recurse "$root\app\dist" "$stage\dist"

$sa = @()
if ($ServiceAccount) { $sa = @("--service-account", $ServiceAccount) }
gcloud run deploy $Service --source $stage --project $Project --region $Region `
    --account $Account --allow-unauthenticated --port 8080 `
    --min-instances 0 --max-instances 3 --memory 256Mi --cpu 1 @sa
