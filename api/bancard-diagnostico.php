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
[$ok8888, $d8888] = probarPuerto('vpos.infonet.com.py', 8888);
linea('Puerto 443 (control)',  $ok443  ? 'ABIERTO' : 'CERRADO', $d443);
linea('Puerto 8888 (staging)', $ok8888 ? 'ABIERTO' : 'CERRADO', $d8888);

if (!$ok8888) {
    echo "\n" . str_repeat('!', 64) . "\n";
    echo "EL PUERTO 8888 ESTA CERRADO.\n";
    echo $ok443
        ? "El 443 abre, asi que hay internet: lo que falta es permiso de salida\n"
          . "por el 8888. Hay que pedirselo a Hostipy; si no lo habilitan, la\n"
          . "integracion tiene que pasar por un puente.\n"
        : "El 443 tampoco abre: no es un tema de puertos, este servidor no sale\n"
          . "a internet hacia ese destino.\n";
    echo str_repeat('!', 64) . "\n\n";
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
} else {
    echo "\nRespuesta cruda de Bancard:\n";
    echo substr(json_encode($r['datos'], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 0, 1200) . "\n";
    echo "\nSi dice InvalidTokenError, el problema es la clave privada o el\n";
    echo "formato del importe. Si dice InvalidPublicKeyError, es la publica.\n";
}
