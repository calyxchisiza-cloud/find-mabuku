#!/usr/bin/env pwsh
# =============================================================================
# Fix Supabase Auth Configuration for Find Mabuku
#
# USAGE:
#   .\scripts\fix-supabase-auth.ps1 -AccessToken "sbp_..." -GoogleClientId "..." -GoogleSecret "..."
#
# Get your personal access token:
#   https://supabase.com/dashboard/account/tokens
# =============================================================================

param(
    [Parameter(Mandatory=$true)]  [string]$AccessToken,
    [Parameter(Mandatory=$true)]  [string]$GoogleClientId,
    [Parameter(Mandatory=$true)]  [string]$GoogleSecret
)

$PROJECT_REF = "akytvrbufxgvzbjfjrbh"
$PROD_URL    = "https://find-mabuku.vercel.app"
$API_BASE    = "https://api.supabase.com"

$headers = @{ "Authorization" = "Bearer $AccessToken"; "Content-Type" = "application/json" }

Write-Host "[1/2] Reading current config..." -ForegroundColor Cyan
$current = Invoke-RestMethod -Uri "$API_BASE/v1/projects/$PROJECT_REF/config/auth" -Headers $headers -Method GET
Write-Host "  Site URL     : $($current.site_url)"
Write-Host "  Redirects    : $($current.uri_allow_list)"
Write-Host "  Auto-confirm : $($current.mailer_autoconfirm)"
Write-Host "  Google on    : $($current.external_google_enabled)"

Write-Host "`n[2/2] Applying fixes..." -ForegroundColor Cyan
$body = @{
    site_url                  = $PROD_URL
    uri_allow_list            = "$PROD_URL/**,http://localhost:3000/**"
    mailer_autoconfirm        = $true
    external_google_enabled   = $true
    external_google_client_id = $GoogleClientId
    external_google_secret    = $GoogleSecret
} | ConvertTo-Json

$result = Invoke-RestMethod -Uri "$API_BASE/v1/projects/$PROJECT_REF/config/auth" -Headers $headers -Method PATCH -Body $body

Write-Host "  Site URL     : $($result.site_url)" -ForegroundColor Green
Write-Host "  Redirects    : $($result.uri_allow_list)" -ForegroundColor Green
Write-Host "  Auto-confirm : $($result.mailer_autoconfirm)" -ForegroundColor Green
Write-Host "  Google on    : $($result.external_google_enabled)" -ForegroundColor Green
Write-Host "`nDone! Test at: https://find-mabuku.vercel.app/signin" -ForegroundColor Green
