# =============================================================================
#  VITALICA - probar-gimnasio-nuevo.ps1  ·  ¿LA WEB YA TOMA ESTE GIMNASIO?
# -----------------------------------------------------------------------------
#  Se corre DESPUÉS de activar los programas de cupón en Odoo y cargarles la
#  sucursal de entrega, y después de correr puenteSyncCupones a mano.
#
#  SOLO LEE. No crea pedidos, no toca Odoo y no escribe nada en el servidor.
#  Las dos cosas que no se pueden comprobar desde acá --que el pedido entre en
#  Odoo con el almacén correcto, y que el gimnasio aparezca en el panel-- las
#  dice al final, para hacerlas a mano.
#
#  Sirve para cualquier gimnasio nuevo, no solo para Mburucuya: los valores por
#  defecto son los de Mburucuya y se cambian con parámetros.
#
#  Uso:
#      .\herramientas\probar-gimnasio-nuevo.ps1
#      .\herramientas\probar-gimnasio-nuevo.ps1 -Gimnasio "OTRO GYM" -CodigoMiembros OTROGYM -CodigoStaff OTROGYMSTA -Almacen 38
#
#  OJO CON EL TOPE DE INTENTOS: api/cupon.php acepta 30 consultas por hora por
#  IP para que nadie adivine códigos. Este script hace dos. Si lo corrés muchas
#  veces seguidas te vas a quedar sin turnos y los cupones van a dar "invalido"
#  aunque estén bien.
# =============================================================================

param(
    [string] $Gimnasio       = 'MBURUCUYA FITNESS CENTER',
    [string] $CodigoMiembros = 'MBURUCUYAFIT',
    [string] $CodigoStaff    = 'MBURUCUYAFITSTA',
    [int]    $Almacen        = 37,
    [int]    $PorcMiembros   = 10,
    [int]    $PorcStaff      = 15,
    [string] $Sitio          = 'https://vitalica.com.py'
)

$ErrorActionPreference = 'Stop'
$bien = 0
$mal  = 0

function Resultado {
    param([string] $Que, [bool] $Ok, [string] $Detalle = '')
    if ($Ok) {
        $script:bien++
        Write-Host ("  OK   " + $Que) -ForegroundColor Green
    } else {
        $script:mal++
        Write-Host ("  MAL  " + $Que + $(if ($Detalle) { "  ->  $Detalle" } else { '' })) -ForegroundColor Red
    }
}

function Titulo { param([string] $T) Write-Host ''; Write-Host "=== $T ===" -ForegroundColor Cyan }

Write-Host ''
Write-Host "Gimnasio : $Gimnasio"
Write-Host "Almacen  : $Almacen"
Write-Host "Sitio    : $Sitio"

# -----------------------------------------------------------------------------
# 1 y 2 · Los cupones. Salen del archivo que publica puenteSyncCupones, así que
#         si acá fallan es que el sync todavía no corrió o que el programa sigue
#         archivado / sin sucursal de entrega.
# -----------------------------------------------------------------------------
function ProbarCupon {
    param([string] $Codigo, [int] $Porcentaje, [bool] $EsStaff)

    Titulo "Cupon $Codigo ($Porcentaje%)"
    try {
        $u = "$Sitio/api/cupon.php?codigo=$([uri]::EscapeDataString($Codigo))&subtotal=300000"
        $r = Invoke-RestMethod -Uri $u -Method Get -TimeoutSec 30
    } catch {
        Resultado "la web contesta" $false $_.Exception.Message
        return
    }

    Resultado "el cupon es valido" ([bool]$r.ok) $(if (-not $r.ok) { "$($r.error): $($r.mensaje)" })
    if (-not $r.ok) { return }

    Resultado "lo reconoce como de gimnasio" ([bool]$r.gym)
    Resultado "el nombre del gimnasio es el esperado" ($r.gimnasio -eq $Gimnasio) "devolvio '$($r.gimnasio)'"
    Resultado "el descuento es $Porcentaje%" ($r.etiqueta -eq "$Porcentaje%") "devolvio '$($r.etiqueta)'"
    Resultado "la marca de staff es la correcta" ([bool]$r.staff -eq $EsStaff) "devolvio staff=$($r.staff)"

    # Las tres entregas del flujo de convenio. Sin ellas el checkout no cambia
    # las opciones y el cupón se trata como uno cualquiera.
    $valores = @($r.entregas | ForEach-Object { $_.valor })
    foreach ($v in @('gimnasio', 'salon', 'domicilio')) {
        Resultado "ofrece la entrega '$v'" ($valores -contains $v) "llegaron: $($valores -join ', ')"
    }

    $enGym = $r.entregas | Where-Object { $_.valor -eq 'gimnasio' } | Select-Object -First 1
    if ($enGym) {
        Resultado "retirar en el gimnasio no cuesta envio" ([int]$enGym.costo -eq 0) "costo=$($enGym.costo)"
        Resultado "el texto nombra al gimnasio" ($enGym.texto -like "*$Gimnasio*") "texto='$($enGym.texto)'"
    }
}

ProbarCupon -Codigo $CodigoMiembros -Porcentaje $PorcMiembros -EsStaff $false
ProbarCupon -Codigo $CodigoStaff    -Porcentaje $PorcStaff    -EsStaff $true

# -----------------------------------------------------------------------------
# 3 · El stock del stand. Sale de datos-stock-stands.json, que publica
#     puenteSyncStockStands cada quince minutos. El nombre del gimnasio viaja
#     ahí dentro leyendo x_studio_almacen_del_gimnasio de los programas, así que
#     esto recien funciona cuando los programas estan ACTIVOS.
# -----------------------------------------------------------------------------
Titulo "Stock del stand"
try {
    $cuerpo = @{ gimnasio = $Gimnasio; items = @() } | ConvertTo-Json -Compress
    $s = Invoke-RestMethod -Uri "$Sitio/api/stock-gimnasio.php" -Method Post `
                           -ContentType 'application/json' -Body $cuerpo -TimeoutSec 30
} catch {
    Resultado "la web contesta" $false $_.Exception.Message
    $s = $null
}

if ($s) {
    Resultado "sabe de que almacen es este gimnasio" ([bool]$s.sabe) `
              $(if (-not $s.sabe) { 'devolvio sabe=false: el programa sigue archivado, sin sucursal de entrega, o el sync de stands no corrio todavia' })
    if ($s.sabe) {
        Resultado "el almacen es el $Almacen" ([int]$s.almacen -eq $Almacen) "devolvio $($s.almacen)"
        $cuantos = 0
        if ($s.stock) { $cuantos = ($s.stock.PSObject.Properties | Measure-Object).Count }
        Write-Host "       productos con stock libre en el stand: $cuantos"
        if ($cuantos -eq 0) {
            Write-Host "       (normal si el traslado desde VI-CC sigue en borrador)" -ForegroundColor DarkGray
        }
        Write-Host "       archivo generado: $($s.generado)"
    }
}

# -----------------------------------------------------------------------------
Write-Host ''
Write-Host ('-' * 72)
Write-Host ("BIEN: $bien   MAL: $mal") -ForegroundColor $(if ($mal -eq 0) { 'Green' } else { 'Red' })
Write-Host ''
Write-Host 'LO QUE ESTE SCRIPT NO PUEDE COMPROBAR, Y HAY QUE MIRAR A MANO:' -ForegroundColor Yellow
Write-Host ''
Write-Host '  1. El gimnasio en el PANEL. La lista de "Entregar en mi gimnasio" para'
Write-Host '     quien NO usa cupon sale del panel, cargada a mano, no de Odoo. Si'
Write-Host "     `"$Gimnasio`" no esta ahi, ese camino no funciona"
Write-Host '     y el nombre tiene que coincidir EXACTO con el de la cuenta del socio.'
Write-Host ''
Write-Host '  2. El pedido en Odoo. Hacer un pedido web con el cupon y entrega en el'
Write-Host "     gimnasio, y confirmar en la cotizacion que el deposito sea el $Almacen"
Write-Host '     y que este tildado "Venta de Gimnasio". Sin ese tilde la regla 57 de'
Write-Host '     Odoo pisa el almacen y manda todo a Casa Central.'
Write-Host ''
exit $(if ($mal -eq 0) { 0 } else { 1 })
