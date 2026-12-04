<#
Rebuilds the custom T3 Code on top of an official release.

  .\custom\update.ps1                 # rebase onto the latest stable release and build the installer
  .\custom\update.ps1 -Tag v0.1.7     # a specific release
  .\custom\update.ps1 -NoRebase       # rebuild the current branch as is
  .\custom\update.ps1 -Publish        # also push and publish a release the installed app updates from
  .\custom\update.ps1 -Install        # run the installer afterwards (closes T3 Code)

Exit codes: 0 done or already up to date, 2 rebase conflict (repo left mid-rebase), 1 anything else.
The custom commits live on the `custom` branch. refs/custom/base records the release they sit on.
#>
param(
  [string]$Tag,
  [switch]$NoRebase,
  [switch]$Publish,
  [switch]$Install,
  [switch]$Force,
  [switch]$CheckAdapters,
  [switch]$PublishBuilt
)

if ($PublishBuilt -and (-not $Publish -or -not $NoRebase -or $Install)) {
  throw 'PublishBuilt requires Publish and NoRebase, and cannot install the update.'
}

# Native tools write progress to stderr; failures are caught by exit code instead.
$ErrorActionPreference = "Continue"
$UpstreamRepo = "pingdotgg/t3code"
$CustomRepo = "santistebanc/t3code-custom"
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
if (-not (Get-Command vp -ErrorAction SilentlyContinue)) {
  . "$env:APPDATA\vite-plus\env.ps1"
}
# Pick up tools installed since this shell started (Python for node-gyp).
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
  [Environment]::GetEnvironmentVariable("Path", "User") + ";" + $env:Path

function Run([string]$what, [scriptblock]$block) {
  Write-Host "==> $what" -ForegroundColor Cyan
  & $block
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit $LASTEXITCODE)" }
}

# `gh release view` writes to stderr when missing, which PowerShell 5.1 turns into a terminating error.
function CustomReleaseExists([string]$name) {
  $tags = gh release list -R $CustomRepo --limit 100 --json tagName -q ".[].tagName"
  return @($tags) -contains $name
}

if ((git branch --show-current) -ne "custom") { throw "Check out the 'custom' branch first." }
if (git status --porcelain --untracked-files=no) { throw "Commit or stash your changes first." }

Run "Fetching upstream" { git fetch upstream --tags --force --quiet }

if (-not $Tag) {
  $Tag = gh release view -R $UpstreamRepo --json tagName -q .tagName
  if (-not $Tag) { throw "Could not find the latest release." }
}
$base = git rev-parse --verify --quiet refs/custom/base
if (-not $base) { throw "refs/custom/base is missing. Set it with: git update-ref refs/custom/base <release tag>" }

$target = git rev-parse --verify "refs/tags/$Tag^{commit}"
if ($LASTEXITCODE -ne 0) { throw "Could not resolve upstream tag $Tag." }
if ($Publish -and -not $Force -and -not $NoRebase -and $target -eq $base) {
  if (CustomReleaseExists $Tag) {
    Write-Host "Up to date: $Tag is already published." -ForegroundColor Green
    exit 0
  }
}

if (-not $NoRebase -and $target -ne $base) {
  Write-Host "==> Rebasing custom commits onto $Tag" -ForegroundColor Cyan
  git rebase --onto $Tag refs/custom/base custom
  if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "Rebase stopped on a conflict. Resolve it, then:" -ForegroundColor Yellow
    Write-Host "  git add <files>; git rebase --continue"
    Write-Host "  git update-ref refs/custom/base $Tag"
    Write-Host "  .\custom\update.ps1 -NoRebase [-Publish]"
    Write-Host "To give up and go back: git rebase --abort"
    exit 2
  }
  git update-ref refs/custom/base $Tag
}

$baseTag = git tag --points-at refs/custom/base | Where-Object { $_ -match '^v\d+\.\d+\.\d+$' } |
  Select-Object -First 1
if (-not $baseTag) { throw "refs/custom/base does not point at a release tag." }
$version = $baseTag.TrimStart("v")
$releaseDir = Join-Path $repo "release"
$checkedCommitFile = Join-Path $releaseDir "checked-commit.txt"

if ($PublishBuilt) {
  $checkedCommit = Get-Content -LiteralPath $checkedCommitFile -ErrorAction Stop
  if ($checkedCommit -ne (git rev-parse HEAD) -or $LASTEXITCODE -ne 0) {
    throw 'The checked build does not match the current commit.'
  }
}

if (-not $PublishBuilt) {
  if (Test-Path -LiteralPath $checkedCommitFile) {
    Remove-Item -LiteralPath $checkedCommitFile -ErrorAction Stop
  }
  Run "Installing dependencies" { vp i }
  Run "Typechecking web" { vp run --filter @t3tools/web typecheck }
  Run "Testing custom changes" {
    Push-Location apps\web
    try { vp test run src/components/chat/threadDetailsItems.test.ts } finally { Pop-Location }
  }
  if ($CheckAdapters) {
    Push-Location apps\server
    try {
      Run "Typechecking server" { vp exec effect-tsgo tsrs --noEmit }
      Run "Testing provider adapters" {
        vp test run src/orchestration-v2/Adapters/CodexAdapterV2.test.ts src/orchestration-v2/Adapters/ClaudeAdapterV2.test.ts
      }
    } finally { Pop-Location }
  }

  # Packaged Windows builds embed the same release's Linux CLI as the WSL runtime.
  $wslDir = Join-Path $repo "release\wsl-runtime"
  $wslArchive = Join-Path $wslDir "t3-$version-linux-x64.tar.gz"
  if (-not (Test-Path $wslArchive)) {
    New-Item -ItemType Directory -Force $wslDir | Out-Null
    Run "Downloading WSL runtime for $baseTag" {
      gh release download $baseTag -R $UpstreamRepo -p "t3-$version-linux-x64.tar.gz" -D $wslDir --clobber
    }
  }

  # The installed app updates from this repo's releases, never from the official ones.
  $env:T3CODE_DESKTOP_UPDATE_REPOSITORY = $CustomRepo
  $env:T3CODE_DESKTOP_VERSION = $version
  $env:T3CODE_DESKTOP_WSL_RUNTIME = $wslArchive
  Remove-Item Env:GITHUB_REPOSITORY -ErrorAction SilentlyContinue
  # T3 Connect needs the public sign-in settings at build time. CI has no .env, so use the
  # public example values; without them saved remote environments wait for sign-in forever.
  $envFile = Join-Path $repo ".env"
  if (-not (Test-Path -LiteralPath $envFile) -and -not $env:T3CODE_RELAY_URL) {
    Copy-Item -LiteralPath (Join-Path $repo ".env.example") -Destination $envFile -ErrorAction Stop
  }
  $relayUrl = $env:T3CODE_RELAY_URL
  if (-not $relayUrl) {
    $relayUrl = Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^T3CODE_RELAY_URL=' } |
      ForEach-Object { ($_ -split '=', 2)[1].Trim() } | Select-Object -First 1
  }
  if (-not $relayUrl) { throw 'T3CODE_RELAY_URL is empty. T3 Connect would not work in this build.' }
  Get-ChildItem $releaseDir -File -ErrorAction SilentlyContinue | Remove-Item
  Run "Building the Windows installer ($version)" { vp run dist:desktop:win:x64 }
  $serverBundle = Get-ChildItem (Join-Path $repo "apps\server\dist") -Filter *.mjs -Recurse |
    Select-String -SimpleMatch $relayUrl -List | Select-Object -First 1
  if (-not $serverBundle) { throw "The server bundle does not contain $relayUrl. T3 Connect would not work." }
  if ($CheckAdapters) {
    $checkedCommit = git rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'Could not identify the checked commit.' }
    Set-Content -LiteralPath $checkedCommitFile -Value $checkedCommit -ErrorAction Stop
  }
}

$installer = Get-ChildItem $releaseDir -Filter "*$version*x64*.exe" | Select-Object -First 1
if (-not $installer) { throw "Build finished but no installer was found in release\." }
Write-Host "Built $($installer.FullName)" -ForegroundColor Green

if ($Publish) {
  $assets = @($installer.FullName, "$($installer.FullName).blockmap", (Join-Path $releaseDir "latest.yml"))
  foreach ($asset in $assets) { if (-not (Test-Path $asset)) { throw "Missing release asset $asset" } }
  if ($PublishBuilt -and (CustomReleaseExists $baseTag)) {
    throw "$baseTag is already published. Keep the existing release."
  }
  Run "Pushing the custom branch" { git push --force-with-lease origin custom }
  if (-not $PublishBuilt -and (CustomReleaseExists $baseTag)) {
    Run "Removing the previous $baseTag release" { gh release delete $baseTag -R $CustomRepo --yes --cleanup-tag }
  }
  $notes = "Custom build of the official $baseTag release, with the commits on the custom branch."
  Run "Publishing release $baseTag" {
    gh release create $baseTag -R $CustomRepo --target (git rev-parse refs/heads/custom) --title "T3 Code Custom $version" --notes $notes @assets
  }
}

if ($Install) { Start-Process $installer.FullName }
