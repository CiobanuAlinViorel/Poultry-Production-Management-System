# Authorization smoke test against the local gateway (stack up, see docs/RUNNING-ON-WINDOWS.md).
# Prereqs: admin@ppms.local (SYSTEM_ADMIN) and farm.manager@ppms.local, both with password Admin123!.
# Idempotent: the first run creates the fixtures below, later runs reuse them (creates then answer 409/400/422):
#   farms SMOKE-OWN and SMOKE-OTHER (county Cluj), hatchery SMOKE-HATCH, breed SMOKE-BREED,
#   and a FARM_MANAGER assignment on SMOKE-OWN for farm.manager@ppms.local.
# Prints expected vs actual for every check; exits with code 1 if any check fails.
$ErrorActionPreference = 'Stop'
$gw = 'http://localhost:8080'
$script:failed = 0

function Api($token, $method, $path, $body) {
  $a = @('-s', '-w', "`n%{http_code}", '-X', $method, "$gw$path", '-H', 'Content-Type: application/json')
  if ($token) { $a += @('-H', "Authorization: Bearer $token") }
  if ($body) { $a += @('-d', '@-'); $out = ($body | & curl.exe @a) } else { $out = (& curl.exe @a) }
  $lines = @($out -split "`n")
  $raw = if ($lines.Length -gt 1) { $lines[0..($lines.Length - 2)] -join "`n" } else { '' }
  $json = $null
  if ($raw) { try { $json = $raw | ConvertFrom-Json } catch { } }
  return @{ code = $lines[-1].Trim(); raw = $raw; json = $json }
}

function Check($label, $expected, $actual) {
  $ok = @("$expected" -split '\|') -contains "$actual"
  if (-not $ok) { $script:failed++ }
  "{0,-72} {1,-9} {2,-9} {3}" -f $label, $expected, $actual, $(if ($ok) { 'ok' } else { 'FAIL' })
}

function Login($email) {
  $body = @{ email = $email; password = 'Admin123!'; deviceId = 'smoke' } | ConvertTo-Json -Compress
  foreach ($i in 1..3) {
    $r = Api $null POST '/api/identity/auth/login' $body
    if ($r.json.accessToken) { return $r.json }
    Start-Sleep 2
  }
  throw "login failed for $email"
}

function Claims($jwt) {
  $p = $jwt.Split('.')[1].Replace('-', '+').Replace('_', '/')
  switch ($p.Length % 4) { 2 { $p += '==' } 3 { $p += '=' } }
  return [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p)) | ConvertFrom-Json
}

function Emails($r) { return @($r.json.content | ForEach-Object { $_.email }) }

"{0,-72} {1,-9} {2,-9} {3}" -f 'check', 'expected', 'actual', ''

# ---------------------------------------------------------------- fixtures (admin)
$admin = Login 'admin@ppms.local'
$A = $admin.accessToken
$ownBody = '{"code":"SMOKE-OWN","name":"Smoke own farm","county":"Cluj"}'
$otherBody = '{"code":"SMOKE-OTHER","name":"Smoke other farm","county":"Cluj"}'
Check 'ADMIN POST /api/farm/farms SMOKE-OWN (409 = exists)' '201|409' (Api $A POST '/api/farm/farms' $ownBody).code
Check 'ADMIN POST /api/farm/farms SMOKE-OTHER (409 = exists)' '201|409' (Api $A POST '/api/farm/farms' $otherBody).code
$farms = @((Api $A GET '/api/farm/farms').json)
$ownId = ($farms | Where-Object { $_.code -eq 'SMOKE-OWN' }).id
$otherId = ($farms | Where-Object { $_.code -eq 'SMOKE-OTHER' }).id
if (-not $ownId -or -not $otherId) { throw 'smoke farms not found' }

$fm = @((Api $A GET '/api/identity/users?q=farm.manager%40ppms.local').json.content) | Where-Object { $_.email -eq 'farm.manager@ppms.local' }
if (-not $fm) { throw 'farm.manager@ppms.local not found (see script header)' }
$asg = "{`"userId`":`"$($fm.id)`",`"roleCode`":`"FARM_MANAGER`",`"scopeType`":`"FARM`",`"scopeId`":`"$ownId`",`"reason`":`"authz smoke`"}"
Check 'ADMIN POST assignment FARM_MANAGER@SMOKE-OWN (422 = exists)' '201|422' (Api $A POST '/api/admin/access/assignments' $asg).code

# ---------------------------------------------------------------- JWT grants
$farm = Login 'farm.manager@ppms.local'
$F = $farm.accessToken
$ag = @((Claims $A).grants)
Check 'ADMIN JWT grants = one GLOBAL grant with "*"' 'True' ($ag.Count -eq 1 -and $ag[0].scopeType -eq 'GLOBAL' -and @($ag[0].perms) -contains '*')
$fg = @((Claims $F).grants) | Where-Object { $_.scopeType -eq 'FARM' -and $_.scopeId -eq $ownId }
Check 'FARM_MGR JWT has FARM grant on SMOKE-OWN with farm:site:read' 'True' ([bool]$fg -and @($fg.perms) -contains 'farm:site:read')
$refreshed = (Api $null POST '/api/identity/auth/refresh' "{`"refreshToken`":`"$($farm.refreshToken)`"}").json
$rg = @((Claims $refreshed.accessToken).grants) | Where-Object { $_.scopeType -eq 'FARM' -and $_.scopeId -eq $ownId }
Check 'FARM_MGR JWT keeps the grant after /auth/refresh' 'True' ([bool]$rg)
if ($refreshed.accessToken) { $F = $refreshed.accessToken }

# ---------------------------------------------------------------- module gates
foreach ($c in @(
  @('/api/farm/farms', 200, 200),
  @('/api/hatchery/sites', 200, 403),
  @('/api/parent-flock/sites', 200, 403),
  @('/api/slaughterhouse/sites', 200, 403),
  @('/api/reporting/sites', 200, 200),
  @('/api/admin/employees', 200, 403),
  @('/api/admin/breeds', 200, 200),
  @('/api/admin/settings/definitions', 200, 200),
  @('/api/admin/access/roles', 200, 403),
  @('/api/identity/users', 200, 403)
)) {
  Check "ADMIN    GET $($c[0])" $c[1] (Api $A GET $c[0]).code
  Check "FARM_MGR GET $($c[0])" $c[2] (Api $F GET $c[0]).code
}

# ---------------------------------------------------------------- writes with valid bodies
$hatch = '{"code":"SMOKE-HATCH","name":"Smoke hatchery","county":"Cluj","weeklySetCapacity":1000}'
$breed = '{"code":"SMOKE-BREED","name":"Smoke breed","kind":"BROILER","active":true}'
Check 'FARM_MGR POST /api/farm/farms (new site needs a GLOBAL grant)' 403 (Api $F POST '/api/farm/farms' $otherBody).code
Check 'ADMIN    POST /api/hatchery/sites SMOKE-HATCH (409 = exists)' '200|409' (Api $A POST '/api/hatchery/sites' $hatch).code
Check 'FARM_MGR POST /api/hatchery/sites' 403 (Api $F POST '/api/hatchery/sites' $hatch).code
Check 'ADMIN    POST /api/admin/breeds SMOKE-BREED (400 = exists)' '201|400' (Api $A POST '/api/admin/breeds' $breed).code
Check 'FARM_MGR POST /api/admin/breeds' 403 (Api $F POST '/api/admin/breeds' $breed).code

# ---------------------------------------------------------------- site scope
$visible = @((Api $F GET '/api/farm/farms').json | ForEach-Object { $_.id })
$mine = @((Claims $F).grants | Where-Object { $_.scopeType -eq 'FARM' } | ForEach-Object { $_.scopeId })
Check 'FARM_MGR farm list contains SMOKE-OWN' 'True' ($visible -contains $ownId)
Check 'FARM_MGR farm list holds only farms of his grants' 'True' (@($visible | Where-Object { $mine -notcontains $_ }).Count -eq 0)
Check 'FARM_MGR GET  /api/farm/farms/{SMOKE-OWN}' 200 (Api $F GET "/api/farm/farms/$ownId").code
Check 'FARM_MGR GET  /api/farm/farms/{SMOKE-OTHER}' 403 (Api $F GET "/api/farm/farms/$otherId").code
Check 'FARM_MGR PUT  /api/farm/farms/{SMOKE-OTHER}' 403 (Api $F PUT "/api/farm/farms/$otherId" $otherBody).code
Check 'FARM_MGR GET  /api/farm/farms/{SMOKE-OTHER}/houses' 403 (Api $F GET "/api/farm/farms/$otherId/houses").code
Check 'FARM_MGR GET  /api/farm/farms/{SMOKE-OWN}/houses' 200 (Api $F GET "/api/farm/farms/$ownId/houses").code
Check 'ADMIN    GET  /api/farm/farms/{SMOKE-OTHER} (admin sees every site)' 200 (Api $A GET "/api/farm/farms/$otherId").code
$rnd = [guid]::NewGuid()
Check 'ADMIN    GET  /api/farm/lots/{random}/daily-sheets' 404 (Api $A GET "/api/farm/lots/$rnd/daily-sheets").code
Check 'FARM_MGR GET  /api/farm/lots/{random}/daily-sheets' 404 (Api $F GET "/api/farm/lots/$rnd/daily-sheets").code
Check 'ADMIN    POST /api/parent-flock/flocks/{random}/close' 404 (Api $A POST "/api/parent-flock/flocks/$rnd/close").code

# ---------------------------------------------------------------- settings (writes need GLOBAL admin:setting:write)
$def = @((Api $A GET '/api/admin/settings/definitions').json) | Where-Object { $_.scopeable } | Select-Object -First 1
$key = $def.key
$current = (Api $A GET "/api/admin/settings/$key`?scopeType=GLOBAL").raw
$put = @{ scopeType = 'GLOBAL'; value = $current; reason = 'authz smoke (same value)' } | ConvertTo-Json -Compress
$putOwn = @{ scopeType = 'FARM'; scopeId = $ownId; value = $current; reason = 'authz smoke' } | ConvertTo-Json -Compress
Check "FARM_MGR PUT  settings/$key GLOBAL" 403 (Api $F PUT "/api/admin/settings/$key" $put).code
Check "FARM_MGR PUT  settings/$key FARM/{own farm}" 403 (Api $F PUT "/api/admin/settings/$key" $putOwn).code
Check "ADMIN    PUT  settings/$key GLOBAL (value unchanged)" 204 (Api $A PUT "/api/admin/settings/$key" $put).code
Check "FARM_MGR GET  settings/$key/history" 403 (Api $F GET "/api/admin/settings/$key/history?scopeType=GLOBAL").code
Check "ADMIN    GET  settings/$key/history" 200 (Api $A GET "/api/admin/settings/$key/history?scopeType=GLOBAL").code
Check 'FARM_MGR GET  settings?scopeType=FARM&scopeId={own} (effective)' 200 (Api $F GET "/api/admin/settings?scopeType=FARM&scopeId=$ownId").code

# ---------------------------------------------------------------- user filters
$r = Api $A GET '/api/identity/users?roleCode=SYSTEM_ADMIN&size=100'
Check 'users?roleCode=SYSTEM_ADMIN has admin, not farm.manager' 'True' ((Emails $r) -contains 'admin@ppms.local' -and (Emails $r) -notcontains 'farm.manager@ppms.local')
$r = Api $A GET '/api/identity/users?withoutRoles=true&size=100'
Check 'users?withoutRoles=true has neither admin nor farm.manager' 'True' ($r.code -eq '200' -and (Emails $r) -notcontains 'admin@ppms.local' -and (Emails $r) -notcontains 'farm.manager@ppms.local')
$r = Api $A GET "/api/identity/users?scopeType=FARM&scopeId=$ownId&size=100"
Check 'users?scopeType=FARM&scopeId={own} has farm.manager only' 'True' ((Emails $r) -contains 'farm.manager@ppms.local' -and (Emails $r) -notcontains 'admin@ppms.local')
foreach ($i in 1..15) {
  if (@((Api $A GET '/api/admin/access/sites?scopeType=FARM').json | Where-Object { $_.siteId -eq $ownId -or $_.id -eq $ownId })) { break }
  Start-Sleep 2
}
$r = Api $A GET '/api/identity/users?county=Cluj&size=100'
Check 'users?county=Cluj has farm.manager (site directory via Kafka)' 'True' ((Emails $r) -contains 'farm.manager@ppms.local')
$r = Api $A GET '/api/identity/users?county=Nowhere'
Check 'users?county=Nowhere is empty' '0' $r.json.totalElements

""
if ($script:failed) { "FAILED: $($script:failed) check(s)"; exit 1 }
"All checks passed."
