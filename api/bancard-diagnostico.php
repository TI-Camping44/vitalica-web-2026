<?php
/* ============================================================================
   VITALICA — api/bancard-diagnostico.php  ·  ¿PODEMOS HABLARLE AL vPOS?
   ----------------------------------------------------------------------------
   POR QUE EXISTE Y POR QUE VA PRIMERO

   El ambiente de pruebas de Bancard atiende en https://vpos.infonet.com.py:8888
   --puerto 8888, no 443--. Los hosting compartidos suelen dejar salir solo por
   80 y 443, y si este servidor bloquea el 8888 no se puede certificar desde
   aca: habria que meter un puente, como el que ya tenemos para Odoo. Eso
   cambia el diseño entero, asi que se comprueba ANTES de escribir el resto.

   Prueba, en orden: que la configuracion este cargada, que el nombre resuelva,
   que el puerto 8888 acepte conexiones, que el 443 tambien (de control, para
   distinguir "esta cerrado el 8888" de "no hay salida a internet"), y por
   ultimo un single_buy de verdad contra staging.

   NO IMPRIME NINGUNA CLAVE. De la publica muestra los primeros 6 caracteres
   para poder cotejar que sea la que corresponde, y de la privada solo cuantos
   caracteres tiene. Nada mas.

   OJO: el single_buy de prueba crea un pedido de pago real en staging. No
   mueve plata --es el ambiente de pruebas-- y ademas sirve: marca el primer
   item de la lista de test del portal ("Recibir creacion de pago").

   COMO SE LLAMA
     https://vitalica.com.py/api/bancard-diagnostico.php?clave=LA_QUE_ESTA_EN_CONFIG

   Sin la clave correcta devuelve 404, como si el archivo no existiera: no hay
   nada que ganar sabiendo que esta aca. Esto es temporal, para la integracion;
   cuando Bancard quede andando, se borra.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: text/plain; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');

$rutaConfig = __DIR__ . '/config.php';
if (!file_exists($rutaConfig)) { http_response_code(500); echo "sin config.php\n"; exit; }
$cfg = require $rutaConfig;

require_once __DIR__ . '/bancard.php';
$b = bancard_cfg($cfg);

/* La puerta. Si la clave de diagnostico no esta configurada, esto no se abre
   ni con la clave correcta: no queremos que exista un endpoint abierto porque
   alguien se olvido de completar un campo. */
$clave = (string)($_GET['clave'] ?? '');
if ($b['diagnostico_clave'] === '' || !hash_equals($b['diagnostico_clave'], $clave)) {
    http_response_code(404);
    echo "Not Found\n";
    exit;
}

function linea(string $titulo, string $estado, string $detalle = ''): void {
    echo str_pad($titulo, 26) . $estado . ($detalle !== '' ? '   ' . $detalle : '') . "\n";
}

echo "DIAGNOSTICO BANCARD vPOS\n";
echo str_repeat('=', 64) . "\n";
echo 'Fecha:  ' . date('Y-m-d H:i:s') . "\n";
echo 'PHP:    ' . PHP_VERSION . ' (' . PHP_SAPI . ")\n";
echo 'cURL:   ' . (function_exists('curl_version')
        ? (curl_version()['version'] . ' / ' . curl_version()['ssl_version'])
        : 'NO DISPONIBLE') . "\n";
echo str_repeat('-', 64) . "\n";

/* --- 1) La configuracion --------------------------------------------------- */
linea('Entorno', $b['entorno']);
linea('Clave publica',
    $b['clave_publica'] !== '' ? 'OK' : 'FALTA',
    $b['clave_publica'] !== ''
        ? (substr($b['clave_publica'], 0, 6) . '…  (' . strlen($b['clave_publica']) . ' caracteres, se esperan 32)')
        : '');
linea('Clave privada',
    $b['clave_privada'] !== '' ? 'OK' : 'FALTA',
    $b['clave_privada'] !== ''
        ? ('(' . strlen($b['clave_privada']) . ' caracteres, se esperan 40)')
        : '');

/* A quien se le avisa de cada cobro. Se muestran recortados: alcanza para
   reconocer la casilla sin publicar las direcciones del equipo. */
$avisos = (array)($cfg['bancard']['emails_tarjeta'] ?? []);
$recortados = array_map(function ($m) {
    $m = (string)$m;
    $at = strpos($m, '@');
    return $at === false ? substr($m, 0, 3) . '…'
        : substr($m, 0, min(4, $at)) . '…' . substr($m, $at);
}, $avisos);
linea('Avisos de cobro',
    $avisos ? 'OK' : 'SIN CONFIGURAR',
    $avisos ? implode(', ', $recortados) : '(nadie recibe el aviso de conciliacion)');

if (!bancard_configurado($b)) {
    echo "\nFaltan las claves en api/config.php. Lo demas no se puede probar.\n";
    exit;
}

/* --- 2) El nombre resuelve -------------------------------------------------
   Si esto falla no es cosa de puertos: el servidor no tiene DNS de salida. */
$ip = gethostbyname('vpos.infonet.com.py');
linea('DNS vpos.infonet', $ip !== 'vpos.infonet.com.py' ? 'OK' : 'FALLA', $ip);

/* --- 3) Los puertos --------------------------------------------------------
   El 443 va de control: si el 8888 esta cerrado pero el 443 abre, el problema
   es el puerto. Si los dos cierran, no hay salida a internet y el problema es
   otro. */
function probarPuerto(string $host, int $puerto): array {
    $t0 = microtime(true);
    $fp = @fsockopen($host, $puerto, $errno, $errstr, 8);
    $ms = (int)round((microtime(true) - $t0) * 1000);
    if ($fp) { fclose($fp); return [true, $ms . ' ms']; }
    return [false, trim($errno . ' ' . $errstr)];
}

[$ok443,  $d443]  = probarPuerto('vpos.infonet.com.py', 443);
[$ok2053, $d2053] = probarPuerto('vpos.infonet.com.py', 2053);
[$ok8888, $d8888] = probarPuerto('vpos.infonet.com.py', 8888);
linea('Puerto 443 (control)',  $ok443  ? 'ABIERTO' : 'CERRADO', $d443);
linea('Puerto 2053 (pista)',   $ok2053 ? 'ABIERTO' : 'CERRADO', $d2053);
linea('Puerto 8888 (staging)', $ok8888 ? 'ABIERTO' : 'CERRADO', $d8888);

if (!$ok8888) {
    /* A QUIEN HAY QUE PEDIRSELO  ·  23/10/2026
       --------------------------------------------------------------
       El 2053 esta ahi para contestar una sola pregunta: ¿el servidor no sale
       por puertos raros, o es el destino el que no los atiende?

       vpos.infonet.com.py esta detras de Cloudflare, y Cloudflare solo
       atiende HTTPS en una lista corta de puertos. El 2053 esta en esa lista;
       el 8888 no. Entonces:

         2053 abre y 8888 no  -> el servidor SI sale por puertos raros. El que
                                 no atiende es Cloudflare. Pedirselo a Bancard,
                                 no a Hostipy.
         ninguno de los dos   -> el servidor solo sale por 80 y 443. Es el
                                 cortafuegos de Hostipy. Pedirselo a ellos.

       Sin esta distincion se pierde un dia preguntandole al que no es. */
    echo "\n" . str_repeat('!', 64) . "\n";
    echo "EL PUERTO 8888 ESTA CERRADO.\n\n";
    if (!$ok443) {
        echo "Y el 443 tampoco abre: no es un tema de puertos, este servidor no\n"
           . "sale a internet hacia ese destino.\n";
    } elseif ($ok2053) {
        echo "PERO EL 2053 SI ABRE.\n\n"
           . "O sea que el servidor sale por puertos no estandar sin problema.\n"
           . "El que no atiende el 8888 es el destino: vpos.infonet.com.py esta\n"
           . "detras de Cloudflare y el 8888 no es uno de los puertos que\n"
           . "Cloudflare atiende.\n\n"
           . ">>> HAY QUE PREGUNTARLE A BANCARD, NO A HOSTIPY.\n";
    } else {
        echo "El 2053 tampoco abre, y el 443 si.\n\n"
           . "O sea que este servidor solo sale por los puertos web de siempre.\n"
           . "Eso es el cortafuegos de salida del servidor.\n\n"
           . ">>> HAY QUE PEDIRSELO A HOSTIPY.\n";
    }
    echo str_repeat('!', 64) . "\n\n";
}

/* --- 3.5) Mirar una operacion que YA se pago --------------------------------
   Con ?operacion=NNN se saltea todo lo de abajo y se trabaja sobre un pago que
   ya existe. Es lo que hace falta despues de pagar con una tarjeta de prueba:
   los casilleros "Recibimos pedido de confirmacion del comercio" y "Recibir
   rollback" piden una transaccion APROBADA, y hasta que alguien no pague no
   hay ninguna.

   Primero se consulta y despues se revierte, nunca al reves: revertir primero
   dejaria la consulta mirando algo ya cancelado. */
$operacion = (int)($_GET['operacion'] ?? 0);
if ($operacion > 0) {
    echo str_repeat('-', 64) . "\n";
    echo "Operacion $operacion — consulta y reversa\n\n";

    $c = bancard_consultar($b, $operacion);
    linea('Consulta', $c['ok'] ? 'SUCCESS' : 'ERROR', $c['error']);
    echo '    ' . substr(json_encode($c['datos'], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 0, 900) . "\n\n";

    $v = bancard_rollback($b, $operacion);
    linea('Reversa', $v['ok'] ? 'SUCCESS' : 'ERROR', $v['error']);
    echo '    ' . substr(json_encode($v['datos'], JSON_UNESCAPED_UNICODE), 0, 400) . "\n";

    echo "\nSi las dos dieron SUCCESS, en el portal tendrian que quedar tildados\n";
    echo "'Recibimos pedido de confirmacion del comercio' y 'Recibir rollback'.\n";
    exit;
}

/* --- 4) Un single_buy de verdad --------------------------------------------
   Lo unico que prueba la cadena completa: TLS, la clave publica, el token
   armado con la privada y el formato del importe. Si esto contesta success,
   la integracion es posible y lo demas es escribir codigo.

   El shop_process_id sale del reloj para que nunca se repita: Bancard rechaza
   un id ya usado. */
echo str_repeat('-', 64) . "\n";
$procesoId = (int)('9' . substr((string)time(), -9));   // 10 digitos, de los 15 que acepta
echo "single_buy de prueba   shop_process_id = $procesoId   monto = 1000\n\n";

$r = bancard_single_buy(
    $b,
    $procesoId,
    1000,
    'Prueba integracion',
    'https://vitalica.com.py/checkout.html'
);

linea('HTTP', (string)$r['http']);
linea('Resultado', $r['ok'] ? 'SUCCESS' : 'ERROR', $r['error']);
if ($r['ok']) {
    linea('process_id', 'OK', $r['process_id']);
    echo "\n";
    echo "LISTO: el servidor puede crear pagos en el vPOS de staging.\n";
    echo "Tambien quedo marcado 'Recibir creacion de pago' en la lista de test.\n";

    /* --- Las otras dos operaciones ------------------------------------------
       Ya que el pago quedo creado, se aprovecha para ejercitar la consulta y
       la reversa. Las dos estan en la lista de test de la certificacion y no
       hacen falta pantallas para probarlas: son llamadas nuestras.

       EL ORDEN NO ES CAPRICHOSO. Primero se pregunta como quedo --tiene que
       decir que todavia nadie pago-- y despues se revierte. Al reves estariamos
       consultando algo ya cancelado.

       Y la reversa ademas limpia: cada corrida de este diagnostico deja un
       pago pendiente en staging, y revertirlo es lo que corresponde hacer con
       una compra que el cliente nunca completo. Es exactamente el caso
       "transacciones abandonadas o no culminadas por el usuario" del manual. */
    echo "\n" . str_repeat('-', 64) . "\n";
    echo "Las otras dos operaciones, sobre ese mismo pago\n\n";

    $c = bancard_consultar($b, $procesoId);
    linea('Consulta', $c['ok'] ? 'SUCCESS' : 'ERROR', $c['error']);
    if (!$c['ok']) {
        echo '    ' . substr(json_encode($c['datos'], JSON_UNESCAPED_UNICODE), 0, 220) . "\n";
    }

    $v = bancard_rollback($b, $procesoId);
    /* PaymentNotFoundError no es una falla: el manual dice que cuando el
       cliente no llego a pagar, esa es la respuesta correcta. */
    $noPago = strpos($v['error'], 'PaymentNotFound') !== false;
    linea('Reversa', $v['ok'] ? 'SUCCESS' : ($noPago ? 'OK (nadie pago)' : 'ERROR'), $v['error']);
    if (!$v['ok'] && !$noPago) {
        echo '    ' . substr(json_encode($v['datos'], JSON_UNESCAPED_UNICODE), 0, 220) . "\n";
    }

    echo "\nMira la lista de test del portal: con esto tendrian que tildarse\n";
    echo "'Recibimos pedido de confirmacion del comercio' y 'Recibir rollback'.\n";
} else {
    echo "\nRespuesta cruda de Bancard:\n";
    echo substr(json_encode($r['datos'], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 0, 1200) . "\n";
    echo "\nSi dice InvalidTokenError, el problema es la clave privada o el\n";
    echo "formato del importe. Si dice InvalidPublicKeyError, es la publica.\n";
}
