# ============================================================
#  Ufuq - Staging multi-tenant migration runner (Windows PowerShell)
#
#  SAFETY:
#   - Staging ONLY. Never point -DatabaseUrl at the production project.
#   - Requires explicit -ConfirmStaging.
#   - Always takes a pg_dump backup first (stored under backups/, gitignored).
#   - Never prints the database password.
#   - Upgrade mode runs the read-only preflight first and aborts on any missing
#     legacy table/column/function.
#   - Fresh mode expects an EMPTY staging Supabase project (auth + storage exist).
#   - Runs postflight verification at the end and fails loudly on any failure.
#
#  Usage (PowerShell):
#   $env:STAGING_DB_URL = "postgresql://postgres:<PASSWORD>@db.<staging-ref>.supabase.co:5432/postgres?sslmode=require"
#   powershell -ExecutionPolicy Bypass -File .\scripts\staging-migrate.ps1 `
#     -DatabaseUrl $env:STAGING_DB_URL -Mode fresh -ConfirmStaging
#
#   For an existing staging database that already has all legacy patches:
#   ... -Mode upgrade -ConfirmStaging
# ============================================================

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$DatabaseUrl,

  [ValidateSet("fresh", "upgrade")]
  [string]$Mode = "upgrade",

  [switch]$ConfirmStaging,

  [string]$BackupDir = ""
)

$ErrorActionPreference = "Stop"

if (-not $ConfirmStaging) {
  Write-Host "REFUSED: this script only runs against a separate STAGING database." -ForegroundColor Red
  Write-Host "Re-run with -ConfirmStaging after verifying -DatabaseUrl is NOT the production Supabase project." -ForegroundColor Yellow
  exit 2
}

try {
  $uri = [System.Uri]$DatabaseUrl
} catch {
  Write-Host "ERROR: -DatabaseUrl is not a valid PostgreSQL connection URL." -ForegroundColor Red
  exit 2
}

if ($uri.Scheme -notin @("postgres", "postgresql")) {
  Write-Host "ERROR: -DatabaseUrl must start with postgresql:// or postgres://" -ForegroundColor Red
  exit 2
}

$target = "{0}:{1}/{2}" -f $uri.Host, $uri.Port, $uri.AbsolutePath.TrimStart("/")
Write-Host "Target staging database: $target (credentials hidden)"
Write-Host "Mode: $Mode"
Write-Host ""

try {
  $repoRoot = Split-Path -Parent $PSScriptRoot
  $supabaseDir = (Resolve-Path -LiteralPath (Join-Path $repoRoot "supabase")).Path
  $scriptsDir = $PSScriptRoot

  $psqlCmd = Get-Command psql -ErrorAction SilentlyContinue
  $pgDumpCmd = Get-Command pg_dump -ErrorAction SilentlyContinue
  $useNative = [bool]($psqlCmd -and $pgDumpCmd)
  if (-not $useNative) {
    $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
    if (-not $dockerCmd) {
      throw "Neither PostgreSQL tools (psql/pg_dump) nor Docker were found. Install Docker Desktop or PostgreSQL client 16+."
    }
    & docker info *> $null
    if ($LASTEXITCODE -ne 0) {
      throw "Docker is not running. Start Docker Desktop or install psql/pg_dump 16+."
    }
    Write-Host "Using Docker image postgres:16-alpine for psql/pg_dump."
  } else {
    Write-Host "Using local psql/pg_dump."
  }

  if ([string]::IsNullOrWhiteSpace($BackupDir)) {
    $BackupDir = Join-Path $repoRoot "backups"
  }
  if (-not (Test-Path -LiteralPath $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
  }
  $BackupDir = (Resolve-Path -LiteralPath $BackupDir).Path

  $freshOrder = @(
    "schema.sql",
    "storage.sql",
    "migrations/patch_exams_payments.sql",
    "migrations/patch_quiz_review.sql",
    "migrations/patch_platform_updates.sql",
    "migrations/patch_settings.sql",
    "migrations/patch_visits.sql",
    "migrations/patch_assignments.sql",
    "migrations/patch_live_sessions.sql",
    "migrations/patch_audit_fixes.sql",
    "migrations/patch_full_platform.sql",
    "migrations/patch_multitenant.sql",
    "migrations/patch_tenant_enforcement.sql",
    "migrations/patch_security_audit.sql",
    "migrations/patch_paymob_refund_void.sql",
    "migrations/patch_add_science_category.sql",
    "migrations/patch_student_experience.sql",
    "migrations/patch_ai_and_zoom_admin.sql"
  )
  $upgradeOrder = @(
    "migrations/patch_multitenant.sql",
    "migrations/patch_tenant_enforcement.sql",
    "migrations/patch_security_audit.sql",
    "migrations/patch_paymob_refund_void.sql",
    "migrations/patch_add_science_category.sql",
    "migrations/patch_student_experience.sql",
    "migrations/patch_ai_and_zoom_admin.sql"
  )

  $applyOrder = if ($Mode -eq "fresh") { $freshOrder } else { $upgradeOrder }
  foreach ($name in $applyOrder) {
    $full = Join-Path $supabaseDir $name
    if (-not (Test-Path -LiteralPath $full)) {
      throw "Missing SQL file: $full"
    }
  }
  if ($Mode -eq "upgrade" -and -not (Test-Path -LiteralPath (Join-Path $supabaseDir "verification/verify_pre_multitenant.sql"))) {
    throw "Missing SQL file: supabase/verification/verify_pre_multitenant.sql"
  }
  if (-not (Test-Path -LiteralPath (Join-Path $supabaseDir "verification/verify_post_multitenant.sql"))) {
    throw "Missing SQL file: supabase/verification/verify_post_multitenant.sql"
  }

  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $backupFile = Join-Path $BackupDir "ufuq-staging-pre-multitenant-$stamp.dump"

  function Invoke-SqlFile {
    param([string]$Name)
    $filePath = Join-Path $supabaseDir $Name
    Write-Host "==> $Name"
    if ($useNative) {
      & $psqlCmd.Source --dbname $DatabaseUrl -X -v ON_ERROR_STOP=1 -f $filePath
    } else {
      & docker run --rm -v "${supabaseDir}:/sql:ro" postgres:16-alpine psql --dbname $DatabaseUrl -X -v ON_ERROR_STOP=1 -f "/sql/$Name"
    }
    if ($LASTEXITCODE -ne 0) {
      throw "SQL failed at $Name (exit code $LASTEXITCODE). Stop and inspect the error above."
    }
  }

  function Invoke-Backup {
    Write-Host "==> Taking backup (pg_dump custom format)"
    $leaf = Split-Path -Leaf $backupFile
    if ($useNative) {
      & $pgDumpCmd.Source --dbname $DatabaseUrl --format=custom --no-owner --no-privileges --file=$backupFile
    } else {
      & docker run --rm -v "${BackupDir}:/backup" postgres:16-alpine pg_dump --dbname $DatabaseUrl --format=custom --no-owner --no-privileges --file="/backup/$leaf"
    }
    if ($LASTEXITCODE -ne 0) {
      throw "pg_dump failed (exit code $LASTEXITCODE). Migration aborted before any SQL was applied."
    }
    $item = Get-Item -LiteralPath $backupFile -ErrorAction SilentlyContinue
    if (-not $item -or $item.Length -le 0) {
      throw "Backup file was not created or is empty: $backupFile"
    }
    Write-Host "Backup saved: $backupFile ($($item.Length) bytes)"
  }

  # 1) Backup first, always.
  Invoke-Backup

  # 2) Upgrade preflight (read-only).
  if ($Mode -eq "upgrade") {
    Write-Host ""
    Write-Host "==> Preflight (read-only) before multi-tenant patches"
    Invoke-SqlFile -Name "verification/verify_pre_multitenant.sql"
  }

  # 3) Apply SQL in the exact documented order.
  Write-Host ""
  Write-Host "==> Applying SQL files ($Mode)"
  foreach ($name in $applyOrder) {
    Invoke-SqlFile -Name $name
  }

  # 4) Postflight verification (read-only) - raises exception on any failed check.
  Write-Host ""
  Write-Host "==> Postflight verification"
  Invoke-SqlFile -Name "verification/verify_post_multitenant.sql"

  Write-Host ""
  Write-Host "DONE: staging database migrated and verified." -ForegroundColor Green
  Write-Host "Backup kept at: $backupFile"
  Write-Host ""
  Write-Host "Next steps (see docs/STAGING_DEPLOY_RUNBOOK.md):"
  Write-Host "  1. Point the staging web deployment ONLY at the staging Supabase project."
  Write-Host "  2. Run the functional smoke checklist (auth, payments, quizzes, assignments, certificates, notifications)."
  Write-Host "  3. Run local tests: cd web; `$env:PG_CONTAINER='ufuq-db-1'; npm.cmd test"
  Write-Host "  4. Do NOT deploy to production until staging passes and a production backup/PITR exists."
} catch {
  Write-Host ""
  Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
