<?php
/* ============================================================================
   VITALICA — herramientas/sync-mayorista.php  ·  LISTAS DE PRECIOS MAYORISTAS
   ----------------------------------------------------------------------------
   Lee de Odoo las listas Retail 1, Retail 2, Retail 3 y Embajadores, y escribe
   api/datos-mayorista.php con lo que encontró.

       php -d curl.cainfo=<ca-bundle> herramientas/sync-mayorista.php

   POR QUÉ CORRE ACÁ Y NO EN EL SERVIDOR
   -------------------------------------
   Lo escribí primero como una pantalla del servidor (api/odoo-sync.php), y el
   15/10/2026 chocó con esto:

       Failed to connect to camping44.odoo.com port 443: Connection refused

   El hosting rechaza las conexiones salientes hacia Odoo —la rechaza su propio
   firewall, en 2 ms, antes de que el paquete salga— y eso no se arregla desde
   el código. Esta máquina sí llega a Odoo, así que el trabajo se hace acá,
   igual que sync-precios.php, que viene andando así desde hace meses.

   El archivo generado viaja en el paquete de producción como cualquier otro, y
   desde api/odoo-sync.php se revisa y se guarda en la base. La revisión sigue
   existiendo a propósito: estos son los precios que un comercio va a pagar, y
   una lista a medio cargar en Odoo se ve en dos segundos en una tabla y no se
   ve nunca si el sync escribe directo.

   SOLO LEE DE ODOO. No escribe nada en el ERP.
   ============================================================================ */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit("Esto se corre desde la consola, no desde el navegador.\n");
}

$raiz = dirname(__DIR__);
require_once $raiz . '/api/odoo-precios.php';

/* Las credenciales salen del mismo .ini que usa sync-precios.php: vive solo en
   esta máquina, está excluido del git y nunca se sube al hosting. En
   api/config.php del servidor también están cargadas, pero allá no sirven de
   nada mientras el firewall siga cerrado. */
$ini = $raiz . '/odoo-credenciales.ini';
if (!is_file($ini)) {
    fwrite(STDERR, "Falta odoo-credenciales.ini\n");
    exit(1);
}

$cfg = [];
foreach (file($ini) as $l) {
    $l = trim($l);
    if ($l === '' || $l[0] === ';' || $l[0] === '#' || $l[0] === '[') continue;
    if (!str_contains($l, '=')) continue;
    [$k, $v] = explode('=', $l, 2);
    $cfg[trim($k)] = trim($v);
}

echo "Leyendo listas de Odoo...\n";

$r = odoo_precios_leer($cfg);

if (empty($r['ok'])) {
    fwrite(STDERR, "ERROR: " . $r['error'] . "\n");
    exit(1);
}

$filas = $r['filas'];

if (!$filas) {
    fwrite(STDERR,
        "Las listas existen pero no tienen ninguna regla de precio fijo que se\n" .
        "pueda traer. O están vacías, o calculan el precio con un porcentaje o\n" .
        "una fórmula sobre otra lista, que es lo que esto no trae.\n");
    /* Se corta antes de escribir: un archivo vacío, subido y guardado, borra
       los precios que hoy están en la web. Mejor dejar lo que había. */
    exit(1);
}

/* --- El archivo -----------------------------------------------------------
   Es PHP y no JSON ni JS a propósito. Vive dentro de public_html y estos
   precios no son públicos: si alguien pide la dirección en el navegador, un
   archivo que solo hace `return [...]` no imprime absolutamente nada, mientras
   que un .json o un .js se leerían enteros.
   -------------------------------------------------------------------------- */

$cuando = date('d/m/Y H:i');

$php  = "<?php\n";
$php .= "/* GENERADO POR herramientas/sync-mayorista.php — NO EDITAR A MANO\n";
$php .= "   Leído de Odoo el $cuando. Este archivo se reescribe entero y\n";
$php .= "   cualquier cambio manual se pierde. Los precios se cambian en Odoo.\n\n";
$php .= "   No imprime nada si se lo pide por el navegador: solo devuelve un\n";
$php .= "   array a quien lo incluya desde PHP. Lo lee api/odoo-sync.php. */\n\n";
$php .= "return " . var_export([
    'generado' => date('Y-m-d H:i:s'),
    'listas'   => $r['listas'],
    'filas'    => $filas,
], true) . ";\n";

$destino = $raiz . '/api/datos-mayorista.php';
if (file_put_contents($destino, $php) === false) {
    fwrite(STDERR, "No se pudo escribir $destino\n");
    exit(1);
}

/* --- Lo que se ve en la consola -------------------------------------------
   Un resumen por lista, para darse cuenta ahí mismo de que una lista vino con
   tres productos cuando tendría que tener cuarenta.
   -------------------------------------------------------------------------- */

$porLista = [];
foreach ($filas as $f) {
    $porLista[$f['lista']] = ($porLista[$f['lista']] ?? 0) + 1;
}

echo "\napi/datos-mayorista.php reescrito: " . count($filas) . " precios\n\n";
foreach ($porLista as $lista => $cuantos) {
    printf("  %-14s %3d precios\n", $lista, $cuantos);
}

if (!empty($r['avisos'])) {
    echo "\nAvisos:\n";
    foreach ($r['avisos'] as $a) echo "  · $a\n";
}

if (!empty($r['salteadas'])) {
    /* Agrupadas por motivo: treinta líneas que dicen lo mismo no se leen. */
    $porMotivo = [];
    foreach ($r['salteadas'] as $s) {
        $k = $s['lista'] . ' · ' . $s['motivo'];
        $porMotivo[$k] = ($porMotivo[$k] ?? 0) + 1;
    }
    arsort($porMotivo);
    echo "\n" . count($r['salteadas']) . " reglas que no se trajeron:\n";
    foreach ($porMotivo as $texto => $cuantas) {
        echo "  · $texto" . ($cuantas > 1 ? " ($cuantas veces)" : '') . "\n";
    }
    echo "\n  No es un error: son reglas que no se pueden traducir sin arriesgarse\n";
    echo "  a mostrar un precio distinto del que factura Odoo. Si alguna tenía\n";
    echo "  que estar, hay que cargarla en Odoo como precio fijo sobre el producto.\n";
}

echo "\nAhora subí api/datos-mayorista.php con el paquete y entrá a\n";
echo "api/odoo-sync.php para revisarlos y guardarlos.\n";
