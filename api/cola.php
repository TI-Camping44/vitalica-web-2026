<?php
/* ============================================================================
   VITALICA — api/cola.php  ·  LOS PEDIDOS QUE ESPERAN IR A ODOO
   ----------------------------------------------------------------------------
   Lo llama el Apps Script cada cinco minutos. Tres acciones:

       GET  ?accion=pendientes&secreto=...   → los pedidos sin mandar
       POST  accion=hecho   numero, odoo_id  → quedó creado en Odoo
       POST  accion=error   numero, nota     → falló, y por qué

   POR QUÉ LA FLECHA VA AL REVÉS
   -----------------------------
   Lo natural sería que la web le avise a Odoo cuando entra un pedido. No se
   puede: este servidor no sale a Odoo, y el puente por Apps Script tarda entre
   4 y 14 segundos sin forma de predecir cuál toca. Medido:

       4,0 s   14,4 s   11,5 s   13,1 s   4,4 s

   Un cliente apretando "comprar" no puede quedar esperando eso, y el hosting
   además corta las conexiones salientes largas. Así que el pedido se guarda y
   listo —eso tarda milisegundos y nunca falla— y es Apps Script el que viene a
   buscar lo pendiente.

   Lo que se gana: nadie espera, la lentitud de Google deja de importar, y si
   Odoo está caído el pedido no se pierde: queda en la cola y entra en la
   pasada siguiente.
   Lo que se paga: el pedido aparece en Odoo hasta cinco minutos después. Para
   un pedido que igual se confirma por WhatsApp, eso no es nada.

   SEGURIDAD
   ---------
   Mismo secreto que el puente. Sin él esto no contesta nada, porque lo que
   devuelve son pedidos con nombre, teléfono y dirección de clientes reales.
   El secreto viaja en el cuerpo del POST, nunca en la URL: las URLs quedan
   escritas en los registros del servidor.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

require_once __DIR__ . '/db.php';

function cola_responder(array $d, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}

$cfgArchivo = __DIR__ . '/config.php';
$cfg = is_readable($cfgArchivo) ? (require $cfgArchivo) : [];
$esperado = (string)($cfg['odoo']['puente_secreto'] ?? '');
$carpeta  = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');

/* El cuerpo viene como JSON. Si no hay cuerpo —un GET suelto— queda vacío y
   la comprobación del secreto lo rechaza igual. */
$entra = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($entra)) $entra = [];

$secreto = (string)($entra['secreto'] ?? '');
$accion  = (string)($entra['accion'] ?? '');

if ($esperado === '' || !hash_equals($esperado, $secreto)) {
    cola_responder(['ok' => false, 'error' => 'No autorizado'], 403);
}

/* ---------------------------------------------------------------------------
   Los pedidos completos viven en los .jsonl de la carpeta de pedidos; la base
   solo tiene el resumen y el estado. Para armar un pedido en Odoo hacen falta
   las líneas, así que se lee el archivo.
   --------------------------------------------------------------------------- */
function cola_leer_archivo(string $carpeta): array
{
    $p = [];
    foreach (glob($carpeta . '/pedidos-*.jsonl') ?: [] as $a) {
        foreach (file($a, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $l) {
            $x = json_decode($l, true);
            if (is_array($x) && !empty($x['numero'])) $p[(string)$x['numero']] = $x;
        }
    }
    return $p;
}

switch ($accion) {

    case 'pendientes': {
        /* De a diez por pasada. Apps Script tiene seis minutos de ejecución y
           cada pedido son dos o tres llamadas a Odoo; con diez va holgado y
           si hay más, entran en la pasada siguiente, cinco minutos después. */
        $filas = db_filas(
            "SELECT numero FROM pedidos
              WHERE odoo_estado IN ('pendiente', 'error')
              ORDER BY creado ASC
              LIMIT 10");

        if (!$filas) cola_responder(['ok' => true, 'pedidos' => []]);

        $archivo = cola_leer_archivo($carpeta);
        $salida  = [];

        foreach ($filas as $f) {
            $n = (string)$f['numero'];
            $p = $archivo[$n] ?? null;
            if (!$p) {
                /* Está en la base pero no en el archivo. No se puede armar sin
                   las líneas, y reintentarlo para siempre llenaría el registro
                   de ruido: se marca y se sigue. */
                db_consulta("UPDATE pedidos SET odoo_estado = 'error', odoo_nota = ? WHERE numero = ?",
                            ['No está el detalle en la carpeta de pedidos.', $n]);
                continue;
            }

            /* Se manda lo que hace falta para armar la venta, y nada más. El
               pedido guardado tiene más campos —referencia de entrega, notas,
               la IP— que no van a Odoo y no tienen por qué salir de acá. */
            $c = (array)($p['cliente'] ?? []);
            $salida[] = [
                'numero'   => $n,
                'fecha'    => (string)($p['fecha'] ?? ''),
                'cliente'  => [
                    'nombre'    => trim((string)($c['nombre'] ?? '') . ' ' . (string)($c['apellido'] ?? '')),
                    'email'     => (string)($c['email'] ?? ''),
                    'telefono'  => (string)($c['telefono'] ?? ''),
                    'docTipo'   => (string)($c['docTipo'] ?? ''),
                    'documento' => (string)($c['documento'] ?? ''),
                    'ciudad'    => (string)($c['ciudad'] ?? ''),
                    'direccion' => (string)($c['direccion'] ?? ''),
                ],
                /* 'variante' es el código de barras, que es la llave con la que
                   Odoo encuentra el producto: el id interno del sitio no
                   significa nada allá. El precio unitario se calcula acá y no
                   en Apps Script, para que el redondeo ocurra una sola vez y
                   en el mismo lugar que el resto de las cuentas. */
                'items'    => array_map(function ($it) {
                    $cant = max(1, (int)($it['cantidad'] ?? 1));
                    $sub  = (float)($it['subtotal'] ?? 0);
                    return [
                        'codigo'      => (string)($it['variante'] ?? ''),
                        'nombre'      => (string)($it['nombre'] ?? ''),
                        'detalle'     => (string)($it['varianteTexto'] ?? ''),
                        'cantidad'    => $cant,
                        'subtotal'    => $sub,
                        'precio_unit' => $sub > 0 ? round($sub / $cant, 2) : 0,
                    ];
                }, (array)($p['items'] ?? [])),
                'entrega'  => (string)($p['entregaLabel'] ?? ''),
                'pago'     => (string)($p['pagoLabel'] ?? ''),
                'cupon'    => (string)($p['cupon'] ?? ''),
                'descuento'=> (int)($p['descuento'] ?? 0),
                'subtotal' => (float)($p['subtotal'] ?? 0),
                'envio'    => (float)($p['envio'] ?? 0),
                'total'    => (float)($p['total'] ?? 0),
            ];
        }

        cola_responder(['ok' => true, 'pedidos' => $salida]);
    }

    case 'hecho': {
        $numero = preg_replace('/[^A-Za-z0-9\-]/', '', (string)($entra['numero'] ?? ''));
        $odooId = (int)($entra['odoo_id'] ?? 0);
        if ($numero === '') cola_responder(['ok' => false, 'error' => 'Falta el número'], 400);

        /* Se guarda también el NOMBRE del presupuesto —S01073— y no solo el id
           interno. El id es lo que devuelve Odoo al crear, pero nadie busca por
           ese número: en Odoo se busca por S01073. La primera vez el panel
           habría mostrado "22993" y el vendedor no lo habría encontrado. */
        $nombre = mb_substr(trim((string)($entra['odoo_nombre'] ?? '')), 0, 255);

        db_consulta("UPDATE pedidos SET odoo_estado = 'hecho', odoo_id = ?, odoo_nota = ?
                      WHERE numero = ?", [$odooId, ($nombre !== '' ? $nombre : null), $numero]);
        cola_responder(['ok' => true]);
    }

    case 'error': {
        $numero = preg_replace('/[^A-Za-z0-9\-]/', '', (string)($entra['numero'] ?? ''));
        $nota   = mb_substr(trim((string)($entra['nota'] ?? '')), 0, 255);
        if ($numero === '') cola_responder(['ok' => false, 'error' => 'Falta el número'], 400);

        /* Queda en 'error' pero se vuelve a intentar: la mayoría de los fallos
           son pasajeros. Lo que cambia es que la nota queda a la vista. */
        db_consulta("UPDATE pedidos SET odoo_estado = 'error', odoo_nota = ? WHERE numero = ?",
                    [$nota, $numero]);
        cola_responder(['ok' => true]);
    }
}

cola_responder(['ok' => false, 'error' => 'Acción desconocida'], 400);
