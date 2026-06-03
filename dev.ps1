[CmdletBinding()]
param(
    [string]$HostAddress = "127.0.0.1",
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 3000,
    [switch]$BackendReload
)

$ErrorActionPreference = "Stop"

$repoRoot = $PSScriptRoot
Set-Location $repoRoot

function Get-BackendPython {
    $windowsVenvPython = Join-Path $repoRoot ".venv\Scripts\python.exe"
    $posixVenvPython = Join-Path $repoRoot ".venv/bin/python"

    if (Test-Path $windowsVenvPython) {
        return $windowsVenvPython
    }

    if (Test-Path $posixVenvPython) {
        return $posixVenvPython
    }

    foreach ($pythonCommand in @("python", "python3", "py")) {
        $command = Get-Command $pythonCommand -ErrorAction SilentlyContinue
        if ($command) {
            return $command.Source
        }
    }

    throw "Could not find Python. Create the backend environment with 'python3 -m venv .venv', activate it, then run 'pip install -r requirements.txt'."
}

function Get-NpmCommand {
    foreach ($npmCommand in @("npm.cmd", "npm")) {
        $command = Get-Command $npmCommand -ErrorAction SilentlyContinue
        if ($command) {
            return $command.Source
        }
    }

    throw "Could not find 'npm'. Install Node.js, then run 'npm install'."
}

function Start-DevProcess {
    param(
        [string]$Name,
        [string]$FilePath,
        [string[]]$Arguments,
        [hashtable]$Environment = @{}
    )

    $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $startInfo.FileName = $FilePath
    foreach ($argument in $Arguments) {
        [void]$startInfo.ArgumentList.Add($argument)
    }

    $startInfo.WorkingDirectory = $repoRoot
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true

    foreach ($key in $Environment.Keys) {
        $startInfo.Environment[$key] = [string]$Environment[$key]
    }

    $process = [System.Diagnostics.Process]::new()
    $process.StartInfo = $startInfo
    $process.EnableRaisingEvents = $true

    Register-ObjectEvent -InputObject $process -EventName OutputDataReceived -Action {
        if ($EventArgs.Data) {
            Write-Host "[$($Event.MessageData)] $($EventArgs.Data)"
        }
    } -MessageData $Name | Out-Null

    Register-ObjectEvent -InputObject $process -EventName ErrorDataReceived -Action {
        if ($EventArgs.Data) {
            Write-Host "[$($Event.MessageData)] $($EventArgs.Data)" -ForegroundColor Yellow
        }
    } -MessageData $Name | Out-Null

    [void]$process.Start()

    $process.BeginOutputReadLine()
    $process.BeginErrorReadLine()

    return $process
}

function Stop-DevProcess {
    param([System.Diagnostics.Process]$Process)

    if ($Process -and -not $Process.HasExited) {
        $Process.Kill($true)
        $Process.WaitForExit()
    }
}

function Read-DotEnvFile {
    param([string]$Path)

    $values = @{}
    if (-not (Test-Path $Path)) {
        return $values
    }

    foreach ($line in Get-Content $Path) {
        $trimmed = $line.Trim()
        if (-not $trimmed -or $trimmed.StartsWith("#")) {
            continue
        }

        $separatorIndex = $trimmed.IndexOf("=")
        if ($separatorIndex -le 0) {
            continue
        }

        $key = $trimmed.Substring(0, $separatorIndex).Trim()
        $value = $trimmed.Substring($separatorIndex + 1).Trim()

        if (
            ($value.StartsWith('"') -and $value.EndsWith('"')) -or
            ($value.StartsWith("'") -and $value.EndsWith("'"))
        ) {
            $value = $value.Substring(1, $value.Length - 2)
        }

        $values[$key] = $value
    }

    return $values
}

function Get-LocalEnvironment {
    $environment = @{}
    foreach ($envFileName in @(".env", ".env.local")) {
        $envFilePath = Join-Path $repoRoot $envFileName
        foreach ($entry in (Read-DotEnvFile -Path $envFilePath).GetEnumerator()) {
            $environment[$entry.Key] = $entry.Value
        }
    }

    return $environment
}

$npm = Get-NpmCommand
$backendPython = Get-BackendPython
$localEnv = Get-LocalEnvironment

$apiBaseUrl = "http://${HostAddress}:${BackendPort}/api"
$backendEnv = $localEnv.Clone()
$backendEnv["WATCHFILES_FORCE_POLLING"] = "true"

$frontendEnv = @{}
foreach ($entry in $localEnv.GetEnumerator()) {
    if ($entry.Key.StartsWith("NEXT_PUBLIC_")) {
        $frontendEnv[$entry.Key] = $entry.Value
    }
}
$frontendEnv["NEXT_PUBLIC_API_BASE_URL"] = $apiBaseUrl
$frontendEnv["PORT"] = $FrontendPort

Write-Host "Starting Branchr dev servers..."
Write-Host "Backend:  http://${HostAddress}:${BackendPort}"
Write-Host "Frontend: http://localhost:${FrontendPort}"
Write-Host "API base: $apiBaseUrl"
Write-Host "Backend reload: $BackendReload"
Write-Host "Press Ctrl+C to stop both servers."

$backend = $null
$frontend = $null

try {
    $backendArguments = @(
        "-m", "uvicorn",
        "api.index:app",
        "--host", $HostAddress,
        "--port", [string]$BackendPort
    )

    if ($BackendReload) {
        $backendArguments += @(
            "--reload",
            "--reload-dir", "api",
            "--reload-dir", "backend"
        )
    }

    $backend = Start-DevProcess `
        -Name "backend" `
        -FilePath $backendPython `
        -Arguments $backendArguments `
        -Environment $backendEnv

    $frontend = Start-DevProcess `
        -Name "frontend" `
        -FilePath $npm `
        -Arguments @("run", "dev", "--", "--hostname", $HostAddress, "--port", [string]$FrontendPort) `
        -Environment $frontendEnv

    while ($true) {
        if ($backend.HasExited) {
            throw "Backend exited with code $($backend.ExitCode)."
        }

        if ($frontend.HasExited) {
            throw "Frontend exited with code $($frontend.ExitCode)."
        }

        Start-Sleep -Seconds 1
    }
}
finally {
    Write-Host ""
    Write-Host "Stopping Branchr dev servers..."
    Stop-DevProcess -Process $frontend
    Stop-DevProcess -Process $backend
}
