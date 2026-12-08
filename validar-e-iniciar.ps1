$ErrorActionPreference = "Stop"

$projectRoot = $PSScriptRoot
$frontRoot = Join-Path $projectRoot "front"
$buildRoot = Join-Path $env:TEMP "fusca80-build"
$validationDataFile = Join-Path $env:TEMP ("fusca80-validation-" + [guid]::NewGuid().ToString("N") + ".properties")
$java = Get-Command java -ErrorAction SilentlyContinue
$javac = Get-Command javac -ErrorAction SilentlyContinue

if (-not $java -or -not $javac) {
    throw "Java e javac sao necessarios. Instale um JDK e tente novamente."
}

$dataFile = Join-Path $frontRoot "parts-data.js"
$data = Get-Content -LiteralPath $dataFile -Raw -Encoding UTF8
$partsMatch = [regex]::Match($data, '(?s)rawParts:\s*\[(?<body>.*?)\],\s*links:')
$linksMatch = [regex]::Match($data, '(?s)links:\s*\[(?<body>.*?)\],\s*categories:')
$symptomsMatch = [regex]::Match($data, '(?s)symptoms:\s*\[(?<body>.*?)\],\s*descriptions:')
$descriptionsMatch = [regex]::Match($data, '(?s)descriptions:\s*\{(?<body>.*?)\n\s*\}\s*\n\};')

if (-not $partsMatch.Success -or -not $linksMatch.Success -or
    -not $symptomsMatch.Success -or -not $descriptionsMatch.Success) {
    throw "Nao foi possivel validar a estrutura do catalogo em front\parts-data.js."
}

$partIds = @([regex]::Matches($partsMatch.Groups["body"].Value, '(?m)^\s*\["([^"]+)"') |
    ForEach-Object { $_.Groups[1].Value })
$partIdSet = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
foreach ($partId in $partIds) {
    if (-not $partIdSet.Add($partId)) {
        throw "ID de peca duplicado no catalogo: $partId"
    }
}

if ($partIds.Count -eq 0) {
    throw "O catalogo nao contem pecas."
}

$references = @()
$references += [regex]::Matches($linksMatch.Groups["body"].Value, '\["([^"]+)"\s*,\s*"([^"]+)"\]') |
    ForEach-Object { @($_.Groups[1].Value, $_.Groups[2].Value) }
$references += [regex]::Matches($symptomsMatch.Groups["body"].Value, 'parts:\s*\[([^\]]*)\]') |
    ForEach-Object { [regex]::Matches($_.Groups[1].Value, '"([^"]+)"') | ForEach-Object { $_.Groups[1].Value } }
foreach ($reference in $references) {
    if (-not $partIdSet.Contains($reference)) {
        throw "Referencia a peca inexistente no catalogo: $reference"
    }
}

$descriptionIds = @([regex]::Matches($descriptionsMatch.Groups["body"].Value, '(?m)^\s*(?:"([^"]+)"|([A-Za-z0-9_-]+)):\s*"') |
    ForEach-Object { if ($_.Groups[1].Success) { $_.Groups[1].Value } else { $_.Groups[2].Value } })
foreach ($partId in $partIds) {
    if ($descriptionIds -notcontains $partId) {
        throw "A peca '$partId' nao possui descricao."
    }
}
foreach ($descriptionId in $descriptionIds) {
    if (-not $partIdSet.Contains($descriptionId)) {
        throw "Descricao sem peca correspondente no catalogo: $descriptionId"
    }
}
Write-Output "PASS catalogo: $($partIds.Count) pecas, descricoes e referencias conferidas."

$htmlFiles = Get-ChildItem -LiteralPath $frontRoot -Filter "*.html" -File
foreach ($htmlFile in $htmlFiles) {
    $html = Get-Content -LiteralPath $htmlFile.FullName -Raw -Encoding UTF8
    foreach ($match in [regex]::Matches($html, '(?i)(?:src|href)\s*=\s*"([^"]+)"')) {
        $reference = $match.Groups[1].Value
        if ($reference -match '^(?:https?:|mailto:|#|javascript:)') {
            continue
        }
        $relativePath = ($reference -split '[?#]', 2)[0]
        if ($relativePath -and -not (Test-Path -LiteralPath (Join-Path $frontRoot $relativePath) -PathType Leaf)) {
            throw "Arquivo referenciado por $($htmlFile.Name) nao encontrado: $relativePath"
        }
    }
}
Write-Output "PASS paginas: referencias locais dos $($htmlFiles.Count) arquivos HTML conferidas."

New-Item -ItemType Directory -Force -Path $buildRoot | Out-Null
$javaSources = @(
    (Join-Path $projectRoot "back\BackServer.java"),
    (Join-Path $projectRoot "back\GrafoFuscaDetalhado.java"),
    (Join-Path $projectRoot "back\PecaFusca.java"),
    (Join-Path $projectRoot "back\VerificadorFusca1980Extremo.java")
)
& $javac.Source -encoding UTF-8 -d $buildRoot $javaSources
if ($LASTEXITCODE -ne 0) {
    throw "Falha ao compilar o backend Java."
}
Write-Output "PASS compilacao Java."

$graphOutput = (& $java.Source -cp $buildRoot back.VerificadorFusca1980Extremo) -join "`n"
$visitedParts = [regex]::Matches($graphOutput, '(?m)^\[\d+\]').Count
if ($LASTEXITCODE -ne 0 -or $visitedParts -ne $partIds.Count) {
    throw "O verificador do grafo analisou $visitedParts de $($partIds.Count) pecas."
}
Write-Output "PASS grafo: $visitedParts pecas verificadas."

$port = 8080
if ($env:PORT) {
    $parsedPort = 0
    if (-not [int]::TryParse($env:PORT, [ref]$parsedPort) -or $parsedPort -lt 1 -or $parsedPort -gt 65535) {
        throw "A variavel PORT deve ser um numero entre 1 e 65535."
    }
    $port = $parsedPort
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
try {
    $listener.Start()
} catch {
    throw "A porta $port ja esta em uso. Feche o servidor existente ou escolha outra porta com `$env:PORT."
} finally {
    $listener.Stop()
}

$baseUrl = "http://127.0.0.1:$port"
$buildArgument = '"' + $buildRoot + '"'
$previousPort = $env:PORT
$previousDataFile = $env:FUSCA_DATA_FILE
$env:PORT = [string]$port
$env:FUSCA_DATA_FILE = $validationDataFile
$serverProcess = $null
$keepServerRunning = $false
$serviceId = "validator-" + [guid]::NewGuid().ToString("N")
$reminderId = "validator-" + [guid]::NewGuid().ToString("N")
$serviceCreated = $false
$reminderCreated = $false
$partChanged = $false
$odometerChanged = $false
$previousPart = $null
$previousOdometer = ""

function ConvertTo-FormBody {
    param([System.Collections.IDictionary]$Values)
    return (($Values.GetEnumerator() | ForEach-Object {
        [uri]::EscapeDataString([string]$_.Key) + "=" + [uri]::EscapeDataString([string]$_.Value)
    }) -join "&")
}

function Send-TestPost {
    param([string]$Path, [System.Collections.IDictionary]$Values)
    Invoke-RestMethod -Uri "$baseUrl$Path" -Method Post `
        -ContentType "application/x-www-form-urlencoded; charset=UTF-8" `
        -Body (ConvertTo-FormBody $Values) | Out-Null
}

try {
    $serverProcess = Start-Process -FilePath $java.Source `
        -ArgumentList @("-cp", $buildArgument, "back.BackServer") `
        -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru

    $ready = $false
    $deadline = (Get-Date).AddSeconds(20)
    while ((Get-Date) -lt $deadline) {
        if ($serverProcess.HasExited) {
            throw "O servidor Java encerrou durante a inicializacao."
        }
        try {
            $state = Invoke-RestMethod -Uri "$baseUrl/api/state" -TimeoutSec 2
            $ready = $true
            break
        } catch {
            Start-Sleep -Milliseconds 300
        }
    }
    if (-not $ready) {
        throw "O servidor nao respondeu em ate 20 segundos."
    }
    Write-Output "PASS inicializacao do backend."

    foreach ($htmlFile in $htmlFiles) {
        $response = Invoke-WebRequest -Uri "$baseUrl/$($htmlFile.Name)" -UseBasicParsing -TimeoutSec 5
        if ($response.StatusCode -ne 200) {
            throw "$($htmlFile.Name) respondeu HTTP $($response.StatusCode)."
        }
    }
    Write-Output "PASS paginas: $($htmlFiles.Count) respostas HTTP 200."

    $previousPart = $state.parts.bateria
    if (-not $previousPart) {
        $previousPart = @{
            status = "operational"
            note = ""
            reference = ""
            quantity = ""
            unitCost = ""
            inventoryNote = ""
        }
    }
    $previousOdometer = [string]$state.currentOdometer
    $partChanged = $true
    $partNote = "Validacao automatica temporaria"
    Send-TestPost "/api/parts/bateria" @{
        status = "inspection"
        note = $partNote
        reference = [string]$previousPart.reference
        quantity = [string]$previousPart.quantity
        unitCost = [string]$previousPart.unitCost
        inventoryNote = [string]$previousPart.inventoryNote
    }
    $state = Invoke-RestMethod -Uri "$baseUrl/api/state"
    if ($state.parts.bateria.status -ne "inspection" -or $state.parts.bateria.note -ne $partNote) {
        throw "A gravacao de ficha de peca nao passou."
    }
    Write-Output "PASS API: gravacao e leitura de ficha."

    $odometerChanged = $true
    Send-TestPost "/api/odometer" @{ value = "123456" }
    $state = Invoke-RestMethod -Uri "$baseUrl/api/state"
    if ([string]$state.currentOdometer -ne "123456") {
        throw "A gravacao do odometro nao passou."
    }
    Write-Output "PASS API: gravacao e leitura do odometro."

    $serviceCreated = $true
    Send-TestPost "/api/services" @{
        id = $serviceId
        date = (Get-Date -Format "yyyy-MM-dd")
        odometer = "123456"
        description = "Validacao automatica temporaria"
    }
    $state = Invoke-RestMethod -Uri "$baseUrl/api/state"
    if (-not ($state.services | Where-Object { $_.id -eq $serviceId })) {
        throw "A gravacao de servico nao passou."
    }
    Invoke-RestMethod -Uri "$baseUrl/api/services/$serviceId" -Method Delete | Out-Null
    $serviceCreated = $false
    $state = Invoke-RestMethod -Uri "$baseUrl/api/state"
    if ($state.services | Where-Object { $_.id -eq $serviceId }) {
        throw "A remocao de servico nao passou."
    }
    Write-Output "PASS API: criacao, leitura e remocao de servico."

    $reminderCreated = $true
    Send-TestPost "/api/reminders" @{
        id = $reminderId
        title = "Validacao automatica temporaria"
        partId = "bateria"
        dueDate = ""
        dueOdometer = "123456"
        done = "false"
    }
    Send-TestPost "/api/reminders/$reminderId" @{
        done = "true"
    }
    $state = Invoke-RestMethod -Uri "$baseUrl/api/state"
    $reminder = $state.reminders | Where-Object { $_.id -eq $reminderId }
    if (-not $reminder -or -not $reminder.done) {
        throw "A criacao ou atualizacao de lembrete nao passou."
    }
    Invoke-RestMethod -Uri "$baseUrl/api/reminders/$reminderId" -Method Delete | Out-Null
    $reminderCreated = $false
    $state = Invoke-RestMethod -Uri "$baseUrl/api/state"
    if ($state.reminders | Where-Object { $_.id -eq $reminderId }) {
        throw "A remocao de lembrete nao passou."
    }
    Write-Output "PASS API: criacao, atualizacao e remocao de lembrete."

    Send-TestPost "/api/parts/bateria" @{
        status = [string]$previousPart.status
        note = [string]$previousPart.note
        reference = [string]$previousPart.reference
        quantity = [string]$previousPart.quantity
        unitCost = [string]$previousPart.unitCost
        inventoryNote = [string]$previousPart.inventoryNote
    }
    $partChanged = $false
    Send-TestPost "/api/odometer" @{ value = $previousOdometer }
    $odometerChanged = $false

    if ($serverProcess -and -not $serverProcess.HasExited) {
        Stop-Process -Id $serverProcess.Id -Force
        $serverProcess.WaitForExit()
    }
    $serverProcess = $null
    if (Test-Path -LiteralPath $validationDataFile) {
        Remove-Item -LiteralPath $validationDataFile -Force
    }
    if ($null -eq $previousDataFile) {
        Remove-Item Env:\FUSCA_DATA_FILE -ErrorAction SilentlyContinue
    } else {
        $env:FUSCA_DATA_FILE = $previousDataFile
    }

    $serverProcess = Start-Process -FilePath $java.Source `
        -ArgumentList @("-cp", $buildArgument, "back.BackServer") `
        -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru
    $ready = $false
    $deadline = (Get-Date).AddSeconds(20)
    while ((Get-Date) -lt $deadline) {
        if ($serverProcess.HasExited) {
            throw "O servidor principal encerrou durante a inicializacao."
        }
        try {
            Invoke-RestMethod -Uri "$baseUrl/api/state" -TimeoutSec 2 | Out-Null
            $ready = $true
            break
        } catch {
            Start-Sleep -Milliseconds 300
        }
    }
    if (-not $ready) {
        throw "O servidor principal nao respondeu em ate 20 segundos."
    }

    $keepServerRunning = $true
    Write-Output ""
    Write-Output "Validacao concluida. Fusca 80 disponivel em $baseUrl"
} finally {
    if ($serviceCreated -and $serverProcess -and -not $serverProcess.HasExited) {
        try { Invoke-RestMethod -Uri "$baseUrl/api/services/$serviceId" -Method Delete | Out-Null }
        catch { Write-Warning "Nao foi possivel remover o servico temporario: $serviceId" }
    }
    if ($reminderCreated -and $serverProcess -and -not $serverProcess.HasExited) {
        try { Invoke-RestMethod -Uri "$baseUrl/api/reminders/$reminderId" -Method Delete | Out-Null }
        catch { Write-Warning "Nao foi possivel remover o lembrete temporario: $reminderId" }
    }
    if ($partChanged -and $previousPart -and $serverProcess -and -not $serverProcess.HasExited) {
        try {
            Send-TestPost "/api/parts/bateria" @{
                status = [string]$previousPart.status
                note = [string]$previousPart.note
                reference = [string]$previousPart.reference
                quantity = [string]$previousPart.quantity
                unitCost = [string]$previousPart.unitCost
                inventoryNote = [string]$previousPart.inventoryNote
            }
        } catch {
            Write-Warning "Nao foi possivel restaurar a ficha original da bateria."
        }
    }
    if ($odometerChanged -and $serverProcess -and -not $serverProcess.HasExited) {
        try { Send-TestPost "/api/odometer" @{ value = $previousOdometer } }
        catch { Write-Warning "Nao foi possivel restaurar a quilometragem original." }
    }
    if (-not $keepServerRunning -and $serverProcess) {
        $runningProcess = Get-Process -Id $serverProcess.Id -ErrorAction SilentlyContinue
        if ($runningProcess) {
            Stop-Process -Id $serverProcess.Id -Force
        }
    }
    if (Test-Path -LiteralPath $validationDataFile) {
        Remove-Item -LiteralPath $validationDataFile -Force
    }
    if ($null -eq $previousPort) {
        Remove-Item Env:\PORT -ErrorAction SilentlyContinue
    } else {
        $env:PORT = $previousPort
    }
    if ($null -eq $previousDataFile) {
        Remove-Item Env:\FUSCA_DATA_FILE -ErrorAction SilentlyContinue
    } else {
        $env:FUSCA_DATA_FILE = $previousDataFile
    }
}
