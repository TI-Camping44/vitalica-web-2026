<?php
/* ============================================================================
   VITALICA — herramientas/sync-precios.php  ·  PRECIOS Y STOCK DESDE ODOO
   ----------------------------------------------------------------------------
   Reescribe assets/js/precios.js leyendo el precio público y el stock de Odoo,
   usando odoo-mapeo.json para saber qué código de barras pertenece a qué
   producto del sitio.

       php -d curl.cainfo=<ca-bundle> herramientas/sync-precios.php

   POR QUÉ ESTÁ EN PHP Y NO EN PYTHON
   Lo mismo ya existía en sync-odoo-precios.py, y dejó de correr el 21/08/2026.
   En esta máquina no hay Python instalado, así que el script quedó mudo: nadie
   se enteró de que la sincronización estaba parada hasta que se revisó a mano
   siete semanas después. (Por suerte ningún precio había cambiado, pero eso
   fue suerte.) PHP ya está acá —lo usa todo el sitio— y además corre en el
   servidor, así que esto se puede programar para que ande solo.

   El de Python se deja donde está: es la referencia del formato y genera el
   mismo archivo. Si algún día vuelve a haber Python, los dos sirven.

   SOLO LEE DE ODOO. No escribe nada en el ERP. Lo único que modifica es
   assets/js/precios.js.
   ============================================================================ */
declare(strict_types=1);

$raiz = dirname(__DIR__);
require_once $raiz . '/api/odoo.php';

/* Credenciales: el .ini del script de precios es el único que las tiene
   completas. api/config.php tiene el bloque de Odoo vacío salvo la url. */
$ini = $raiz . '/odoo-credenciales.ini';
if (!is_file($ini)) { fwrite(STDERR, "Falta odoo-credenciales.ini\n"); exit(1); }
$c = [];
foreach (file($ini) as $l) {
    $l = trim($l);
    if ($l === '' || $l[0] === ';' || $l[0] === '#' || $l[0] === '[') continue;
    if (!str_contains($l, '=')) continue;
    [$k, $v] = explode('=', $l, 2);
    $c[trim($k)] = trim($v);
}

$mapeo = json_decode(file_get_contents($raiz . '/odoo-mapeo.json'), true);
if (!is_array($mapeo)) { fwrite(STDERR, "odoo-mapeo.json ilegible\n"); exit(1); }

$codigos = [];
foreach ($mapeo as $cods) { foreach ($cods as $cod) { $codigos[] = (string)$cod; } }

$uid   = odoo_login($c);
$prods = odoo_ejecutar($c, $uid, 'product.product', 'search_read',
    [[['barcode', 'in', $codigos]]],
    ['fields' => ['name', 'barcode', 'list_price', 'qty_available'], 'limit' => 1000]);

$porCodigo = [];
foreach ($prods as $p) { $porCodigo[(string)$p['barcode']] = $p; }

$precios = []; $desde = []; $stock = [];
$precioVar = []; $stockVar = [];
$faltantes = [];

foreach ($mapeo as $id => $cods) {
    $valores = []; $sumaStock = 0;
    foreach ($cods as $cod) {
        $cod = (string)$cod;
        $p = $porCodigo[$cod] ?? null;
        if (!$p) { $faltantes[] = "$id -> $cod"; continue; }

        $v = (int)round((float)$p['list_price']);
        $s = (int)round((float)($p['qty_available'] ?? 0));

        $precioVar[$cod] = $v;
        $stockVar[$cod]  = $s;
        $sumaStock += $s;

        /* QUÉ CUENTA PARA EL "DESDE Gs." DE LA TARJETA
           ------------------------------------------------------------------
           Dos cosas quedan afuera del cálculo, y las dos siguen teniendo su
           precio en la tabla por código, que es la que usa el selector de la
           ficha. Afuera del promedio, no afuera del sitio.

           1) Los cargados en 0 o 1 Gs. No son precios: son cargas a medias en
              el ERP. Si contaran, la tarjeta diría "Desde Gs. 1".

           2) LOS SOBRES. Decisión de Diego del 8/10/2026: el sobre va dentro
              del producto como una presentación más, pero la tarjeta sigue
              diciendo "Desde Gs. 330.000" y no 20.000. El "Desde" habla de
              las presentaciones normales; el sobre es la muestra, y al
              elegirlo en el selector aparece su precio real.

              Se reconocen por el nombre en Odoo, que es donde está el dato de
              verdad: todos se llaman "... Sachet ...". No por el precio ni
              por el tamaño, que son cosas que cambian. */
        $esSobre = (bool)preg_match('/sachet|sobre/i', (string)$p['name']);
        if ($v > 1 && !$esSobre) { $valores[] = $v; }
    }
    if (!$valores) { $faltantes[] = "$id -> sin ningun precio valido"; continue; }

    $precios[$id] = min($valores);
    $desde[$id]   = count(array_unique($valores)) > 1;
    $stock[$id]   = $sumaStock;
}

/** Escribe un bloque window.X = { ... }; con las claves entre comillas. */
function bloque(string $nombre, array $datos, bool $booleano = false): string {
    $lineas = [];
    foreach ($datos as $k => $v) {
        $lineas[] = '  "' . $k . '": ' . ($booleano ? ($v ? 'true' : 'false') : (string)$v);
    }
    return 'window.' . $nombre . " = {\r\n" . implode(",\r\n", $lineas) . "\r\n};\r\n";
}

$cabecera =
"/* GENERADO POR herramientas/sync-precios.php — NO EDITAR A MANO */\r\n" .
"/* Sincronizado desde Odoo el " . date('d/m/Y H:i') . ". NO EDITAR A MANO:\r\n" .
"   este archivo se reescribe entero y cualquier cambio manual se pierde.\r\n" .
"   Los precios se cambian en Odoo.\r\n" .
"\r\n" .
"   PRECIO = el más bajo entre las variantes (sabores y tamaños), salteando\r\n" .
"            las que están cargadas en 0 o 1 Gs, que no son precios.\r\n" .
"   DESDE  = true si las variantes tienen precios distintos, para que el\r\n" .
"            sitio muestre \"Desde Gs. X\" y no mienta.\r\n" .
"\r\n" .
"   Las dos tablas _VARIANTE van por código de barras y las usa el selector\r\n" .
"   de sabor/presentación de la página de producto. Tienen que coincidir con\r\n" .
"   VITALICA_VARIANTES de data.js. */\r\n";

$salida = $cabecera
    . bloque('VITALICA_PRECIOS', $precios)
    . bloque('VITALICA_PRECIO_DESDE', $desde, true)
    . bloque('VITALICA_STOCK', $stock)
    . bloque('VITALICA_PRECIOS_VARIANTE', $precioVar)
    . bloque('VITALICA_STOCK_VARIANTE', $stockVar);

file_put_contents($raiz . '/assets/js/precios.js', $salida);

echo "precios.js reescrito: ", count($precios), " productos, ", count($precioVar), " variantes\n";
if ($faltantes) {
    echo "\nOJO, estos códigos del mapeo no están en Odoo o no tienen precio:\n";
    foreach ($faltantes as $f) { echo "  - $f\n"; }
}
