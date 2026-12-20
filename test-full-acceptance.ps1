param(
    [string]$BaseUrl = 'http://127.0.0.1:8080'
)

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$BaseUrl = $BaseUrl.TrimEnd('/')

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " APNYPAY SMOKE & SECURITY ACCEPTANCE SUITE ($BaseUrl)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$passed = 0
$failed = 0

function Invoke-Smoke([string]$Name, [string]$Method, [string]$Path, [int]$ExpectedStatus, [string]$Body = $null, [hashtable]$Headers = @{}) {
    $url = "$BaseUrl$Path"
    $actual = 0
    $raw = ''
    try {
        $req = [System.Net.HttpWebRequest]::Create($url)
        $req.Method = $Method
        $req.Timeout = 8000
        foreach ($k in $Headers.Keys) {
            if ($k -ieq 'Content-Type') { $req.ContentType = $Headers[$k] }
            else { $req.Headers.Add($k, [string]$Headers[$k]) }
        }
        if (-not [string]::IsNullOrEmpty($Body) -and $Method -notin @('GET','HEAD','OPTIONS','DELETE')) {
            if (-not $req.ContentType) { $req.ContentType = 'application/json' }
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($Body)
            $req.ContentLength = $bytes.Length
            $rs = $req.GetRequestStream(); $rs.Write($bytes, 0, $bytes.Length); $rs.Close()
        }
        $resp = [System.Net.HttpWebResponse]$req.GetResponse()
        $actual = [int]$resp.StatusCode
        $sr = New-Object IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8)
        $raw = $sr.ReadToEnd(); $sr.Close(); $resp.Close()
    } catch [System.Net.WebException] {
        if ($_.Exception.Response) {
            $actual = [int]([System.Net.HttpWebResponse]$_.Exception.Response).StatusCode
            $sr = New-Object IO.StreamReader($_.Exception.Response.GetResponseStream(), [System.Text.Encoding]::UTF8)
            $raw = $sr.ReadToEnd(); $sr.Close(); $_.Exception.Response.Close()
        } else {
            $raw = $_.Exception.Message
        }
    }
    if ($actual -eq $ExpectedStatus) {
        Write-Host "[PASS] $Name ($Method $Path -> $actual)" -ForegroundColor Green
        $script:passed++
    } else {
        Write-Host "[FAIL] $Name ($Method $Path -> expected $ExpectedStatus, got $actual) $raw" -ForegroundColor Red
        $script:failed++
    }
}

# Non-destructive gateway, security, and validation smoke checks (no real user data altered)
Invoke-Smoke 'Auth Health'              'GET'  '/auth/otp/test' 200
Invoke-Smoke 'Customer Health'          'GET'  '/customer/test' 200
Invoke-Smoke 'Transaction Health'       'GET'  '/transaction/test' 200
Invoke-Smoke 'Google Config'            'GET'  '/auth/google/config' 200
Invoke-Smoke 'Internal verify-mpin'     'POST' '/auth/internal/verify-mpin' 403 '{"mobileNumber":"9000090001","mpin":"1234"}'
Invoke-Smoke 'Internal user-status'     'GET'  '/auth/internal/user-status?mobileNumber=9000090001' 403
Invoke-Smoke 'Internal session-valid'   'GET'  '/auth/internal/session-valid?mobileNumber=9000090001' 403
Invoke-Smoke 'Internal by-email'        'GET'  '/customer/by-email?email=qa@example.com' 403
Invoke-Smoke 'Internal sync-google'     'POST' '/customer/internal/sync-google' 403 '{"email":"qa@example.com"}'
Invoke-Smoke 'Balance requires JWT'     'GET'  '/transaction/balance' 401 $null @{ 'X-Customer-Id' = '9876543210' }
Invoke-Smoke 'Profile requires JWT'     'GET'  '/customer/profile' 401 $null @{ 'X-Customer-Id' = '9876543210' }
Invoke-Smoke 'Unregistered OTP LOGIN'   'POST' '/auth/otp/send' 404 '{"email":"nonexistent-smoke@example.invalid","purpose":"LOGIN"}'
Invoke-Smoke 'Invalid mobile check'     'GET'  '/auth/check-mobile?mobileNumber=123' 400
Invoke-Smoke 'Unregistered MPIN login'  'POST' '/auth/login' 401 '{"mobileNumber":"9000099999","mpin":"0000"}'

Write-Host ""
Write-Host "SUMMARY: TOTAL=$($passed + $failed) | PASSED=$passed | FAILED=$failed" -ForegroundColor $(if ($failed -eq 0) { 'Green' } else { 'Red' })
if ($failed -gt 0) { exit 1 }
