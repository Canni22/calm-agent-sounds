# Plays the sounds on Windows.
#   windows.ps1 -Sound <file> -Volume 0.6   called by play.sh, which runs in Git Bash
#   windows.ps1 -Category task.complete     called by play.cmd, when there is no Git Bash
param([string]$Sound, [string]$Category, [double]$Volume = 0.6)

function Play([string]$Path) {
  $wav = [IO.File]::ReadAllBytes($Path)
  if ($Volume -lt 1) {
    # SoundPlayer has no volume control, so make the samples quieter: 16-bit numbers from byte 44 on.
    $samples = New-Object int16[] (($wav.Length - 44) / 2)
    [Buffer]::BlockCopy($wav, 44, $samples, 0, $samples.Length * 2)
    for ($i = 0; $i -lt $samples.Length; $i++) { $samples[$i] = $samples[$i] * $Volume }
    [Buffer]::BlockCopy($samples, 0, $wav, 44, $samples.Length * 2)
  }
  [Media.SoundPlayer]::new([IO.MemoryStream]::new($wav)).PlaySync()
}

if ($Sound) {
  Play $Sound
  exit 0
}

# From here on: the rules of play.sh for the Claude Code plugin.
function Test-SentBack {
  if ($json -notmatch '"transcript_path":"([^"]*)"') { return $false }
  $transcript = $Matches[1].Replace('\\', '\')
  if (-not (Test-Path -LiteralPath $transcript)) { return $false }
  for ($i = 0; $i -lt 10; $i++) {
    Start-Sleep -Milliseconds 200
    $outcome = ''
    foreach ($line in Get-Content -LiteralPath $transcript -Tail 40) {
      if ($line.Contains('"type":"assistant"')) { $outcome = '' }
      if ($line.Contains('"subtype":"stop_hook_summary"')) {
        $outcome = 'done'
        if ($line.Contains('"hookAdditionalContext":["') -or
          ($line.Contains('"hookErrors":["') -and $line.Contains('"failedHookErrorIndexes":[]'))) { $outcome = 'back' }
      }
      if ($line.Contains('"subtype":"turn_duration"')) { $outcome = 'done' }
    }
    if ($outcome) { break }
  }
  return $outcome -eq 'back'
}

if ($env:CLAUDE_CODE_ENTRYPOINT -like 'sdk-*' -or $env:CLAUDE_CODE_REMOTE -eq 'true') { exit 0 }

$pack = 'calm-studio'
if ($env:CLAUDE_PLUGIN_OPTION_PACK) { $pack = $env:CLAUDE_PLUGIN_OPTION_PACK.ToLowerInvariant().Replace(' ', '-') }
$percent = 60
if ($env:CLAUDE_PLUGIN_OPTION_VOLUME) { $percent = [double]$env:CLAUDE_PLUGIN_OPTION_VOLUME }
$Volume = [Math]::Min(1.0, [Math]::Max(0.0, $percent / 100))
if ($Volume -le 0) { exit 0 }

$json = ''
if ([Console]::IsInputRedirected) { $json = [IO.StreamReader]::new([Console]::OpenStandardInput()).ReadToEnd() } # UTF-8
$listen = "$env:CLAUDE_PLUGIN_DATA\listen"

switch ($Category) {
  'listen' {
    if ($json -match '"command_args":"[^"]*glass') { $pack = 'calm-glass' }
    if ($json -match '"command_args":"[^"]*studio') { $pack = 'calm-studio' }
    [IO.File]::WriteAllText($listen, $pack)
    exit 0
  }
  'task.acknowledge' {
    if ($json -match '"prompt":"<task-notification>') { exit 0 }
    if ($json -notmatch '"prompt":"/[^"]*listen') { Remove-Item -LiteralPath $listen -ErrorAction SilentlyContinue }
  }
  'task.complete' {
    if (Test-Path -LiteralPath $listen) {
      $Category = 'demo'
      $pack = [IO.File]::ReadAllText($listen)
      Remove-Item -LiteralPath $listen
    } elseif ($json -match '"type":"(subagent|workflow)"' -or (Test-SentBack)) {
      exit 0
    }
  }
  'turn.failed' {
    if ($json -match '"error":"(rate_limit|billing_error)"') { $Category = 'resource.limit' } else { $Category = 'task.error' }
  }
}

$important = 'task.complete', 'task.error', 'input.required', 'resource.limit', 'demo'
if ($env:CLAUDE_PLUGIN_OPTION_SOUNDS -like 'Important*' -and $important -notcontains $Category) { exit 0 }

$categories = @($Category)
if ($Category -eq 'demo') {
  $categories = 'session.start', 'task.acknowledge', 'task.complete', 'task.error', 'input.required', 'resource.limit', 'session.end', 'task.progress'
}

$sounds = [IO.Path]::Combine((Split-Path $PSScriptRoot), 'packs', $pack, 'sounds')
foreach ($name in $categories) {
  $file = Get-ChildItem -LiteralPath $sounds -Filter "$($name.Replace('.', '-'))-*.wav" -ErrorAction SilentlyContinue | Get-Random
  if (-not $file) { continue }
  if ($env:CALM_DRY_RUN) {
    # For tests, see play.sh
    $line = $Volume.ToString('0.00', [Globalization.CultureInfo]::InvariantCulture) + ' ' + $file.FullName
    if ($env:CALM_DRY_RUN -eq '1') { $file.FullName } else { Add-Content -LiteralPath "$env:CALM_DRY_RUN\$Category" $line }
    continue
  }
  Play $file.FullName
  if ($categories.Count -gt 1) { Start-Sleep -Seconds 1 }
}
exit 0
