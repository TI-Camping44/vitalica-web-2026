<?php
/* ============================================================================
   VITALICA — api/stock-gimnasio.php  ·  ¿ESTÁ EN EL GIMNASIO?
   ----------------------------------------------------------------------------
   Lo llama el checkout cuando alguien elige "Entrega en el gimnasio" y cada
   vez que cambia el carrito.

       POST api/stock-gimnasio.php
       {"gimnasio":"CG Performance",
        "items":[{"codigo":"5901330081", "nombre":"Flex Xplode", "cantidad":2}]}

       → {"ok":true, "sabe":true, "almacen":25,
          "stock":{"5901330081":0, "5901330098":4},
          "faltan":[{"codigo":"5901330081","nombre":"Flex Xplode",
                     "pedidas":2,"libres":0}]}

   'stock' viene completo —todo lo que ese gimnasio tiene— y no solo lo del
   carrito, a propósito: con eso el checkout arma solo la lista de "otro sabor
   disponible acá" sin una segunda llamada, cruzando contra el catálogo que ya
   tiene cargado.

   ESTO AVISA, NO DECIDE. La que decide es la misma cuenta corriendo dentro de
   api/pedido.php, con el archivo trabado y apartando en el mismo movimiento.
   Acá no se aparta nada: alguien mirando el checkout no tiene por qué dejar
   mercadería tomada.

   'sabe' en false significa "no se pudo verificar" —no hay archivo, está
   viejo, o no sabemos de qué almacén es ese gimnasio—. El checkout, en ese
   caso, no muestra ningún aviso y deja comprar. Ver api/stock-stands.php.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

require_once __DIR__ . '/stock-stands.php';

function stockgim_responder(array $d, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    stockgim_responder(['ok' => false, 'error' => 'metodo'], 405);
}

$cuerpo = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($cuerpo)) {
    stockgim_responder(['ok' => false, 'error' => 'cuerpo_invalido'], 400);
}

$gimnasio = trim(mb_substr((string)($cuerpo['gimnasio'] ?? ''), 0, 120));

/* El nombre no se valida contra una lista nuestra: se busca en el archivo que
   publica el puente, que sale de los programas de Odoo. Un nombre que no esté
   ahí devuelve almacén 0 y el caso es "no sé nada", que no bloquea. */
$aid = stock_gim_almacen_de($gimnasio);
$pub = stock_gim_publicado();

if ($aid <= 0 || !$pub || !empty($pub['viejo'])) {
    stockgim_responder([
        'ok'    => true,
        'sabe'  => false,
        'viejo' => (bool)($pub['viejo'] ?? false),
        'gimnasio' => $gimnasio,
        'almacen'  => $aid,
        'stock'  => (object)[],
        'faltan' => [],
    ]);
}

$items = [];
foreach ((array)($cuerpo['items'] ?? []) as $it) {
    if (!is_array($it)) continue;
    $cod  = preg_replace('/[^0-9A-Za-z\-]/', '', (string)($it['codigo'] ?? ''));
    $cant = (int)($it['cantidad'] ?? 0);
    if ($cod === '' || $cant < 1 || $cant > 999) continue;
    $items[] = ['codigo'   => mb_substr($cod, 0, 40),
                'nombre'   => trim(mb_substr((string)($it['nombre'] ?? ''), 0, 120)),
                'cantidad' => $cant];
}

$disponible = stock_gim_disponible($aid);

stockgim_responder([
    'ok'       => true,
    'sabe'     => true,
    'viejo'    => false,
    'gimnasio' => $gimnasio,
    'almacen'  => $aid,
    'generado' => (string)($pub['generado'] ?? ''),
    'stock'    => $disponible ?: (object)[],
    'faltan'   => stock_gim_faltantes($items, $disponible),
]);
