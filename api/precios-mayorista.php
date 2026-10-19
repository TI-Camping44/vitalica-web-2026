<?php
/* ============================================================================
   VITALICA — api/precios-mayorista.php  ·  LA LISTA DE CADA MAYORISTA
   ----------------------------------------------------------------------------
   Devuelve los precios mayoristas del cliente que está en sesión. Nada más.

   POR QUÉ EXISTE ESTE ARCHIVO Y NO ESTÁN EN precios.js
   ----------------------------------------------------
   Los precios minoristas viven en assets/js/precios.js, un archivo público
   que cualquiera abre escribiendo la dirección. Para el precio de góndola
   está perfecto: es el que figura en la vidriera.

   Con el mayorista no se puede hacer lo mismo. Si viajara en el JS lo vería
   el cliente que paga precio de lista —y la próxima vez pide el otro— y lo
   vería la competencia, que con eso conoce el margen. Por eso salen de acá,
   consultando la sesión en el servidor, donde el navegador no puede mentir.

   QUÉ CONTESTA
   ------------
   · Sin sesión, o con sesión de minorista: { mayorista: false }.
     No es un error ni un 403. Un 403 en la consola del navegador de un
     cliente común se ve como si el sitio estuviera roto, y además confirma
     que la lista existe. "No sos mayorista" es toda la verdad que hace falta.

   · Con sesión de mayorista: { mayorista: true, lista, precios: {...} }
     donde precios es, por código de barras, los cortes por cantidad
     ordenados de menor a mayor:

        "5901330063985": [ {desde:1, precio:248000},
                           {desde:6, precio:240000},
                           {desde:12,precio:232000} ]

   NO SE CACHEA. Cache-Control: no-store, igual que cuenta.php. Un proxy o
   un CDN que guarde esta respuesta se la serviría al visitante siguiente, y
   ese visitante no es el mismo cliente.
   ============================================================================ */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/clientes.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function precios_may_responder(array $d): void
{
    echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/* Solo lectura: no hay nada que escribir acá y aceptar POST sería abrir una
   puerta sin motivo. */
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    precios_may_responder(['mayorista' => false]);
}

$cliente = clientes_actual();

/* Solo 'aprobado'. 'pendiente' todavía no es mayorista: mientras Diego no
   diga que sí, el comercio ve los mismos precios que cualquiera. Dar la
   lista a quien la pidió y después quitársela si lo rechazan es peor que
   hacerlo esperar. */
/* Antes de decir que no: si en Odoo ya tiene lista acordada y el correo
   coincide, se le aplica sola y no hace falta que nadie apruebe nada. La
   decisión comercial ya estaba tomada; el panel es para cuando no existe.
   Ver clientes_mayorista_desde_odoo(). */
if ($cliente && ($cliente['mayorista'] ?? 'no') !== 'aprobado') {
    $auto = clientes_mayorista_desde_odoo($cliente);
    if ($auto !== '') {
        $cliente['mayorista']  = 'aprobado';
        $cliente['lista_odoo'] = $auto;
    }
}

if (!$cliente || ($cliente['mayorista'] ?? 'no') !== 'aprobado') {
    precios_may_responder(['mayorista' => false]);
}

/* La lista propia del cliente, o la general si no tiene una.
   Se consulta por nombre de lista y no por cliente: así dos mayoristas con
   las mismas condiciones comparten filas en vez de duplicarlas. */
$lista = trim((string)($cliente['lista_odoo'] ?? ''));
if ($lista === '') $lista = 'general';

$filas = db_filas(
    'SELECT codigo, desde, precio
       FROM precios_mayorista
      WHERE lista = ?
      ORDER BY codigo ASC, desde ASC',
    [$lista]);

/* Si la lista propia todavía no se cargó, se cae a la general antes que
   dejar al mayorista mirando precios de góndola. Un mayorista que ve el
   precio minorista llama por teléfono; es mejor que eso no pase por una
   lista a medio cargar. */
if (!$filas && $lista !== 'general') {
    $lista = 'general';
    $filas = db_filas(
        'SELECT codigo, desde, precio
           FROM precios_mayorista
          WHERE lista = ?
          ORDER BY codigo ASC, desde ASC',
        ['general']);
}

$precios = [];
foreach ($filas as $f) {
    $codigo = (string)$f['codigo'];
    if (!isset($precios[$codigo])) $precios[$codigo] = [];
    $precios[$codigo][] = [
        'desde'  => (int)$f['desde'],
        'precio' => (int)$f['precio'],
    ];
}

precios_may_responder([
    'mayorista' => true,
    'lista'     => $lista,
    /* El nombre va para poder saludarlo distinto; el email y el teléfono no
       hacen falta para pintar precios y no tienen por qué viajar. */
    'nombre'    => (string)($cliente['nombre'] ?? ''),
    'precios'   => $precios ?: new stdClass(),
]);
