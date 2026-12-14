#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [Console]::OutputEncoding

function Test-PrivateIPv4 {
    param([string]$Address)

    $parsed = $null
    if (-not [System.Net.IPAddress]::TryParse($Address, [ref]$parsed) -or
        $parsed.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) {
        return $false
    }

    $octets = $parsed.GetAddressBytes()
    return (
        $octets[0] -eq 10 -or
        ($octets[0] -eq 172 -and $octets[1] -ge 16 -and $octets[1] -le 31) -or
        ($octets[0] -eq 192 -and $octets[1] -eq 168)
    )
}

function Get-PrimaryLanAddress {
    $defaultRoute = Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' -PolicyStore ActiveStore -ErrorAction SilentlyContinue |
        Sort-Object -Property @{ Expression = { [long]$_.RouteMetric + [long]$_.InterfaceMetric } }, InterfaceIndex |
        Select-Object -First 1
    if (-not $defaultRoute) {
        throw '找不到 IPv4 預設閘道。請確認電腦已連上家中 Wi-Fi 或網路線。'
    }

    $address = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $defaultRoute.InterfaceIndex -ErrorAction SilentlyContinue |
        Where-Object { $_.AddressState -eq 'Preferred' -and -not $_.SkipAsSource -and (Test-PrivateIPv4 $_.IPAddress) } |
        Select-Object -First 1 -ExpandProperty IPAddress
    if (-not $address) {
        throw ('主要網卡「{0}」沒有可用的私人 IPv4。請確認電腦已連上家中網路。' -f $defaultRoute.InterfaceAlias)
    }

    return $address
}

try {
    $lanAddress = Get-PrimaryLanAddress
    $port = 8788
    $baseUrl = 'http://{0}:{1}' -f $lanAddress, $port
    $gameUrl = "$baseUrl/magic-game-world/games/toy-rally/"

    $service = $null
    try {
        $service = Invoke-RestMethod -Uri "$baseUrl/lan-info" -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 2
    } catch {
        # 啟動前此網址通常還沒有服務。
    }

    Write-Host "家用備用網址：$gameUrl"
    Write-Host '請先讓手機與這台電腦連上相同的家用網路。'
    $node = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $node) {
        throw '找不到 Node.js。請先安裝 Node.js 22.12 以上再啟動。'
    }
    $project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
    Push-Location -LiteralPath $project
    try {
        $server = 'games/toy-rally/server'
        $needsDependencies = -not (Test-Path -LiteralPath "$server/node_modules/ws/package.json" -PathType Leaf) -or
            -not (Test-Path -LiteralPath "$server/node_modules/qrcode/package.json" -PathType Leaf)
        $needsBuild = -not (Test-Path -LiteralPath 'dist/games/toy-rally/js/home-link.js' -PathType Leaf)
        if (($needsDependencies -or $needsBuild) -and -not (Get-Command npm.cmd -CommandType Application -ErrorAction SilentlyContinue)) {
            throw '找不到 npm，無法安裝連線依賴或建置遊戲。'
        }
        if ($needsDependencies) {
            Write-Host '正在安裝家用連線需要的套件…'
            npm.cmd --prefix $server ci
            if ($LASTEXITCODE -ne 0) {
                throw '連線套件安裝失敗，請查看上方的 npm 訊息。'
            }
        }
        if ($needsBuild) {
            if (-not (Test-Path -LiteralPath 'games/magic-worker/node_modules/vite/package.json') -or
                -not (Test-Path -LiteralPath 'games/magic-rpg/node_modules/vite/package.json')) {
                Write-Host '首次建置，正在準備遊戲套件和車聲…'
                npm.cmd run setup
                if ($LASTEXITCODE -ne 0) {
                    throw '初始化失敗，請確認已安裝 FFmpeg，並查看上方的 npm 訊息。'
                }
            }
            Write-Host '正在建置遊戲…'
            npm.cmd run build
            if ($LASTEXITCODE -ne 0) {
                throw '遊戲建置失敗，請查看上方的 npm 訊息。'
            }
        }

        & $node.Source "$server/pair.mjs" $lanAddress
        if ($service.url -ceq $gameUrl) {
            Write-Host '玩具飛車隊家用連線已在執行。'
            $answer = Read-Host '按 Enter 保持運作，或輸入 S 關閉連線並結束所有好友房'
            if ($answer -eq 'S') {
                $listener = Get-NetTCPConnection -LocalAddress $lanAddress -LocalPort $port -State Listen
                $process = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $listener.OwningProcess)
                $arguments = " games/toy-rally/server/lan.mjs --host $lanAddress --port $port"
                if ($process.Name -ne 'node.exe' -or -not $process.CommandLine.EndsWith($arguments)) {
                    throw '無法確認服務來源，已保留連線。請在原啟動視窗按 Ctrl+C。'
                }
                Stop-Process -Id $process.ProcessId -ErrorAction Stop
                Write-Host '玩具飛車隊家用連線已關閉。'
            }
            return
        }
        Write-Host '按 Ctrl+C 關閉連線。'
        & $node.Source "$server/lan.mjs" --host $lanAddress --port $port
        if ($LASTEXITCODE -ne 0) {
            throw '連線服務啟動失敗，請查看上方的訊息。'
        }
    } finally {
        Pop-Location
    }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
