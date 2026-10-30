<?php
/* ============================================================================
   VITALICA — api/bancard-pagar.php  ·  ARRANCA UN PAGO CON TARJETA
   ----------------------------------------------------------------------------
   Lo llama nuestro propio checkout. Le pide a Bancard que abra un pago y
   devuelve el process_id, que es con lo que el navegador levanta el iframe
   donde el cliente carga la tarjeta.

   EL IMPORTE NO VIENE DEL NAVEGADOR. NUNCA.
   ----------------------------------------------------------------------------
   Esta es la regla que ordena todo el archivo. Si aceptaramos un "amount" de
   quien llama, cualquiera podria abrir la consola del navegador, cambiar
   330000 por 1000 y pagar un suplemento al precio de un chicle. El pedido se
   busca en nuestra base por su id y el monto sale de ahi.

   Es tambien la razon de que el numero de operacion sea el id de la fila:
   Bancard pide un entero y nosotros necesitamos que ese entero apunte a algo
   que ya existe y que el cliente no eligio.

   MODO PRUEBA
   ----------------------------------------------------------------------------
   Para certificar hace falta pagar de verdad con una tarjeta de prueba, y para
   eso hace falta un pago que no depende de ningun pedido real. Ese modo existe
   y esta limitado por donde unico corresponde: SOLO funciona con entorno
   'staging'. En produccion no hay forma de activarlo, ni con el parametro
   puesto. No es una contraseña que se pueda filtrar: es que el codigo no lo
   permite.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');

$rutaConfig = __DIR__ . '/config.php';
if (!file_exists($rutaConfig)) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'sin_configurar']);
    exit;
}
$cfg = require $rutaConfig;

require_once __DIR__ . '/bancard.php';
$b = bancard_cfg($cfg);

if (!bancard_configurado($b)) {
    http_response_code(503);
    echo json_encode(['ok' => false, 'error' => 'bancard_sin_claves']);
    exit;
}

$entrada = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($entrada)) $entrada = [];
$esPrueba = !empty($entrada['prueba']) || isset($_GET['prueba']);

/* --- El sitio de donde salen las vueltas -----------------------------------
   return_url es a donde Bancard manda al cliente cuando termina. OJO: tambien
   lo manda ahi cuando la tarjeta es RECHAZADA, asi que esa pagina no puede dar
   nada por hecho; tiene que preguntar antes de felicitar a nadie. */
$sitio = 'https://' . ($_SERVER['HTTP_HOST'] ?? 'vitalica.com.py');

if ($esPrueba) {
    /* --- Modo prueba ---------------------------------------------------------
       En staging entra cualquiera: ahi no hay plata de por medio.

       EN PRODUCCION HACE FALTA LA CLAVE  ·  30/10/2026
       ----------------------------------------------------------------------
       Antes esto estaba cerrado en produccion, y el motivo era bueno: una
       puerta que cobra sin pedido no puede quedar abierta a cualquiera.

       Pero dejo sin forma de probar lo unico que NO se puede probar de otra
       manera: que las claves de produccion anden y que Bancard de verdad
       golpee nuestra URL de confirmacion. La alternativa era cobrarse a uno
       mismo un pedido entero --360.000 en la primera prueba-- y eso termina
       en que no se prueba.

       Con la clave, el cobro de prueba es de Gs. 1.000 y lo dispara solo
       quien tiene el config.php del servidor. Es la misma clave que protege
       api/bancard-diagnostico.php: una sola cosa que cuidar, no dos.

       Y el riesgo de que se filtre es chico y al reves de lo habitual: quien
       la use se estaria cobrando a si mismo Gs. 1.000 a favor de Vitalica. */
    if ($b['entorno'] !== 'staging') {
        $clave = (string)($entrada['clave'] ?? $_GET['clave'] ?? '');
        if ($b['diagnostico_clave'] === '' || !hash_equals($b['diagnostico_clave'], $clave)) {
            http_response_code(403);
            echo json_encode(['ok' => false, 'error' => 'prueba_necesita_clave']);
            exit;
        }
    }
    /* El numero de operacion sale del reloj: Bancard rechaza uno repetido y
       aca no hay fila de pedido de donde sacarlo. Los ids reales son chicos
       --autoincrementales-- asi que empezar en 9 no pisa ninguno. */
    $procesoId = (int)('9' . substr((string)time(), -9));
    $monto     = 1000;
    $detalle   = 'Prueba Vitalica';
    $volverA   = $sitio . '/prueba-bancard.html?volvio=1';

} else {
    /* --- Un pedido de verdad ------------------------------------------------ */
    $procesoId = (int)($entrada['pedido'] ?? 0);
    if ($procesoId <= 0) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'falta_el_pedido']);
        exit;
    }

    try {
        require_once __DIR__ . '/db.php';
        $pedido = db_fila('SELECT id, numero, total, estado FROM pedidos WHERE id = ?', [$procesoId]);
    } catch (Throwable $e) {
        http_response_code(503);
        echo json_encode(['ok' => false, 'error' => 'base_no_disponible']);
        exit;
    }

    if (!$pedido) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'pedido_inexistente']);
        exit;
    }

    /* Un pedido ya pagado no se vuelve a cobrar. Parece obvio; es justo el
       tipo de cosa que pasa cuando alguien recarga la pagina de pago. */
    if ($pedido['estado'] === 'pagado') {
        http_response_code(409);
        echo json_encode(['ok' => false, 'error' => 'ya_estaba_pagado',
                          'numero' => $pedido['numero']]);
        exit;
    }

    $monto = (int)$pedido['total'];
    if ($monto <= 0) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'pedido_sin_total']);
        exit;
    }

    /* String (20) y lo ve el cliente en el resumen de su tarjeta. El numero
       lindo entra justo: VIT-261021-9898 son 15 caracteres. */
    $detalle = mb_substr((string)$pedido['numero'], 0, 20);
    /* Vuelven los dos datos porque api/bancard-estado.php pide los dos: el id
       solo seria un autoincremental que se puede adivinar contando. */
    $volverA = $sitio . '/checkout.html?pago=' . rawurlencode((string)$pedido['numero'])
             . '&pedido=' . $procesoId;
}

$r = bancard_single_buy($b, $procesoId, $monto, $detalle, $volverA);

if (!$r['ok'] || $r['process_id'] === '') {
    /* El motivo se registra entero del lado del servidor y al navegador le
       llega solo que no se pudo. Los mensajes de Bancard nombran claves y
       operaciones: no son para mostrarle a un cliente. */
    $carpeta = $cfg['carpeta_pedidos'] ?: (__DIR__ . '/almacen');
    /* HORA DE ASUNCION  ·  30/10/2026
       Esto decia date() y el servidor corre en UTC. api/bancard-confirmar.php
       ya se habia corregido, asi que el MISMO archivo quedaba escrito con dos
       relojes distintos: una linea de las 15:33 aparecia como 18:33 al lado de
       otra de las 14:23 que si era la hora de aca. Para reconstruir un cobro
       eso es peor que no tener la hora. */
    try {
        $cuando = (new DateTimeImmutable('now', new DateTimeZone('America/Asuncion')))->format('Y-m-d H:i:s');
    } catch (Throwable $e) {
        $cuando = date('Y-m-d H:i:s');
    }
    @file_put_contents($carpeta . '/bancard.log',
        '[' . $cuando . '] NO SE PUDO ABRIR EL PAGO · operacion '
        . $procesoId . ' · ' . $monto . ' · ' . $r['error'] . "\n",
        FILE_APPEND | LOCK_EX);

    http_response_code(502);
    echo json_encode(['ok' => false, 'error' => 'bancard_no_acepto']);
    exit;
}

echo json_encode([
    'ok'         => true,
    'process_id' => $r['process_id'],
    'operacion'  => $procesoId,
    'monto'      => $monto,
    /* El navegador necesita saber de donde cargar el javascript del iframe, y
       eso cambia entre staging y produccion. Que lo diga el servidor evita
       tener la direccion escrita en dos lados. */
    'iframe_js'  => bancard_base($b) . '/checkout/javascript/dist/bancard-checkout-4.0.0.js',
], JSON_UNESCAPED_SLASHES);
