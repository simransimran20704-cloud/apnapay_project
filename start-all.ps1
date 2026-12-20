param(
    [switch]$BackendOnly,
    [switch]$KeepAlive
)

$ErrorActionPreference = 'Stop'
$rootDir = $PSScriptRoot.TrimEnd('\')
$logDir = Join-Path $rootDir 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  ApnyPay Microservices Launcher          " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# Step 0: Ensure JAVA_HOME points to a real JDK (avoids Oracle javapath shim hangs)
function Resolve-JavaHome {
    if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) {
        return $env:JAVA_HOME
    }
    $candidates = @()
    foreach ($base in @('C:\Program Files\Java', 'C:\Program Files\Eclipse Adoptium', 'C:\Program Files\Microsoft')) {
        if (Test-Path $base) {
            $candidates += Get-ChildItem -Path $base -Directory -Filter 'jdk*' -ErrorAction SilentlyContinue |
                Where-Object { Test-Path (Join-Path $_.FullName 'bin\java.exe') }
        }
    }
    $picked = $candidates | Sort-Object Name -Descending | Select-Object -First 1
    if ($picked) {
        return $picked.FullName
    }
    return $null
}

$resolvedJavaHome = Resolve-JavaHome
if (-not $resolvedJavaHome) {
    Write-Host "[ERROR] Could not locate a valid JDK (jdk-*). Install JDK 17+ or set JAVA_HOME." -ForegroundColor Red
    exit 1
}
$env:JAVA_HOME = $resolvedJavaHome
$env:Path = "$resolvedJavaHome\bin;$env:Path"
Write-Host "Using JAVA_HOME: $resolvedJavaHome" -ForegroundColor DarkGray
Write-Host "Service logs:    $logDir" -ForegroundColor DarkGray

# Step 1: Verify MySQL is reachable on 127.0.0.1:3306
function Test-TcpPort([string]$HostName, [int]$Port, [int]$TimeoutMs = 1500) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $ar = $client.BeginConnect($HostName, $Port, $null, $null)
        if (-not $ar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
            return $false
        }
        $client.EndConnect($ar)
        return $true
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

Write-Host "Checking MySQL on 127.0.0.1:3306..." -ForegroundColor Yellow
if (-not (Test-TcpPort -HostName '127.0.0.1' -Port 3306)) {
    Write-Host "[ERROR] MySQL is not listening on 127.0.0.1:3306. Start MySQL Server first and re-run this script." -ForegroundColor Red
    exit 1
}
Write-Host "MySQL (3306) is UP." -ForegroundColor Green

# Step 2: Free up target ports cleanly
$ports = if ($BackendOnly) { @(8080, 8081, 8082, 8083) } else { @(8080, 8081, 8082, 8083, 5173) }
Write-Host "Checking and freeing ports $($ports -join ', ')..." -ForegroundColor Yellow
foreach ($p in $ports) {
    $pids = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($procId in $pids) {
        if ($procId -gt 4) {
            Write-Host "Closing process on port $p (PID: $procId)..." -ForegroundColor DarkYellow
            $prevEap = $ErrorActionPreference
            $ErrorActionPreference = 'SilentlyContinue'
            cmd.exe /c "taskkill /F /PID $procId /T" 2>$null | Out-Null
            Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
            $ErrorActionPreference = $prevEap
        }
    }
}
Start-Sleep -Seconds 1

# Fail fast if any target port is still held (prevents false [READY] from stale processes)
$stillOccupied = @()
foreach ($p in $ports) {
    $busyPids = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
    if ($busyPids) {
        $stillOccupied += "Port $p (PID: $($busyPids -join ', '))"
    }
}
if ($stillOccupied.Count -gt 0) {
    Write-Host "[ERROR] Could not free ports: $($stillOccupied -join '; ')." -ForegroundColor Red
    Write-Host "        Stop those processes (or run as Administrator) before restarting." -ForegroundColor Yellow
    exit 1
}

# Resolve service directories (works both with local junctions and fresh ZIP/Git clones)
$authDir = if (Test-Path (Join-Path $rootDir 'auth-service\pom.xml')) { Join-Path $rootDir 'auth-service' } else { Join-Path $rootDir 'PayEase\auth-service' }
$gatewayDir = if (Test-Path (Join-Path $rootDir 'api-gateway\pom.xml')) { Join-Path $rootDir 'api-gateway' } else { Join-Path $rootDir 'PayEase\api-gateway' }

# Step 3: Launch services directly via WorkingDirectory (avoids cmd.exe /k quoting bugs with spaces/parentheses)
$services = @(
    @{
        Key  = 'auth-service'
        Name = 'Auth Service [8081]'
        Dir  = $authDir
        File = Join-Path $authDir 'mvnw.cmd'
        Args = @('spring-boot:run')
        Url  = 'http://127.0.0.1:8081/auth/otp/test'
    },
    @{
        Key  = 'customer-service'
        Name = 'Customer Service [8082]'
        Dir  = Join-Path $rootDir 'customer-service'
        File = Join-Path $rootDir 'customer-service\mvnw.cmd'
        Args = @('spring-boot:run')
        Url  = 'http://127.0.0.1:8082/customer/test'
    },
    @{
        Key  = 'transaction-service'
        Name = 'Transaction Service [8083]'
        Dir  = Join-Path $rootDir 'transaction-service'
        File = Join-Path $rootDir 'transaction-service\mvnw.cmd'
        Args = @('spring-boot:run')
        Url  = 'http://127.0.0.1:8083/transaction/test'
    },
    @{
        Key  = 'api-gateway'
        Name = 'API Gateway [8080]'
        Dir  = $gatewayDir
        File = Join-Path $gatewayDir 'mvnw.cmd'
        Args = @('spring-boot:run')
        Url  = 'http://127.0.0.1:8080/auth/otp/test'
    }
)

if (-not $BackendOnly) {
    $services += @{
        Key  = 'frontend'
        Name = 'Frontend [5173]'
        Dir  = Join-Path $rootDir 'frontend'
        File = 'npm.cmd'
        Args = @('run', 'dev')
        Url  = 'http://127.0.0.1:5173'
    }
}

$totalSteps = $services.Count
$step = 0
$pending = New-Object System.Collections.ArrayList

foreach ($svc in $services) {
    $step++
    $outLog = Join-Path $logDir "$($svc.Key).log"
    $errLog = Join-Path $logDir "$($svc.Key).err.log"
    Remove-Item -Force -ErrorAction SilentlyContinue $outLog, $errLog

    Write-Host "[$step/$totalSteps] Starting $($svc.Name)..." -ForegroundColor Green
    $proc = Start-Process -FilePath $svc.File `
        -ArgumentList $svc.Args `
        -WorkingDirectory $svc.Dir `
        -RedirectStandardOutput $outLog `
        -RedirectStandardError $errLog `
        -WindowStyle Hidden `
        -PassThru

    [void]$pending.Add(@{
        Name   = $svc.Name
        Key    = $svc.Key
        Url    = $svc.Url
        Proc   = $proc
        OutLog = $outLog
        ErrLog = $errLog
    })
}

# Step 4: Wait for real health checks before reporting ready
$failed = New-Object System.Collections.ArrayList
$deadline = (Get-Date).AddSeconds(90)
Write-Host "Waiting for services to pass health checks (up to 90s)..." -ForegroundColor DarkGray

while ($pending.Count -gt 0 -and (Get-Date) -lt $deadline) {
    for ($i = $pending.Count - 1; $i -ge 0; $i--) {
        $svc = $pending[$i]
        $isUp = $false
        try {
            $resp = Invoke-WebRequest -Uri $svc.Url -UseBasicParsing -TimeoutSec 2
            if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400) {
                $isUp = $true
            }
        } catch {
            # Still starting up
        }

        if ($isUp) {
            Write-Host "  [READY] $($svc.Name)" -ForegroundColor Green
            $pending.RemoveAt($i)
            continue
        }

        if ($svc.Proc.HasExited) {
            Write-Host "  [EXITED] $($svc.Name) (exit code $($svc.Proc.ExitCode))" -ForegroundColor Red
            [void]$failed.Add($svc)
            $pending.RemoveAt($i)
        }
    }
    if ($pending.Count -gt 0) {
        Start-Sleep -Seconds 2
    }
}

foreach ($svc in $pending) {
    [void]$failed.Add($svc)
}

Write-Host ""
if ($failed.Count -gt 0) {
    Write-Host "==========================================" -ForegroundColor Red
    Write-Host " Some services failed to become ready:    " -ForegroundColor Red
    Write-Host "==========================================" -ForegroundColor Red
    foreach ($svc in $failed) {
        Write-Host "  [NOT READY] $($svc.Name) ($($svc.Url))" -ForegroundColor Red
        Write-Host "  Log: $($svc.OutLog)" -ForegroundColor DarkGray
        if (Test-Path $svc.ErrLog) {
            $errLines = Get-Content $svc.ErrLog -Tail 15 -ErrorAction SilentlyContinue
            if ($errLines) {
                Write-Host "  --- stderr tail ---" -ForegroundColor Yellow
                $errLines | ForEach-Object { Write-Host "    $_" -ForegroundColor Yellow }
            }
        }
        if (Test-Path $svc.OutLog) {
            $outLines = Get-Content $svc.OutLog -Tail 20 -ErrorAction SilentlyContinue
            if ($outLines) {
                Write-Host "  --- stdout tail ---" -ForegroundColor DarkGray
                $outLines | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray }
            }
        }
    }
    exit 1
}

Write-Host "==========================================" -ForegroundColor Green
Write-Host " All services are UP and healthy!         " -ForegroundColor Green
Write-Host " Open: http://localhost:5173              " -ForegroundColor Cyan
Write-Host " Logs: $logDir" -ForegroundColor DarkGray
Write-Host "==========================================" -ForegroundColor Green

if ($KeepAlive) {
    Write-Host "KeepAlive mode enabled. Press Ctrl+C or stop task to shut down." -ForegroundColor DarkGray
    while ($true) {
        Start-Sleep -Seconds 60
    }
}
