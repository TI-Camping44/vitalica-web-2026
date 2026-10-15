<?php
/* ============================================================================
   VITALICA — api/odoo.php  ·  CREAR PRESUPUESTO EN ODOO
   ----------------------------------------------------------------------------
   Se usa solo si 'odoo.activo' está en true (viene apagado).

   Crea un PRESUPUESTO (sale.order en estado borrador), nunca una venta
   confirmada. La confirmación la hace una persona en Odoo después de hablar
   con el cliente por WhatsApp. Eso es a propósito: la web no sabe si hay
   stock del sabor pedido ni si el cliente va a pagar.

   CÓMO SABE QUÉ PRODUCTO CARGAR
   La página de producto pide sabor y presentación antes de agregar al
   carrito, y el pedido viaja con el código de barras de esa combinación
   exacta (ej. 5901330063985 = Whey Doble Chocolate 700 g). Acá se busca ese
   código en Odoo y se carga la línea correcta, sin adivinar.

   Si alguna vez llega un pedido sin código —un carrito guardado de antes del
   selector— se usa el mapeo de respaldo de abajo. Y si el código no existe en
   Odoo, la línea NO se inventa: queda anotada en el presupuesto para que el
   vendedor la agregue a mano.

   Usa JSON-RPC (no XML-RPC) porque en PHP es HTTP + JSON y no necesita
   ninguna extensión extra. El script de Python usa XML-RPC; son dos puertas
   al mismo Odoo.
   ============================================================================ */

declare(strict_types=1);

/* Mapeo id del sitio → códigos de barra en Odoo.
   Es el mismo MAPEO de sync-odoo-precios.py. Si allá se agrega un producto,
   agregalo también acá. Se pone el código de la presentación más vendida
   primero: es la que se usa cuando el sitio no dice cuál. */
const ODOO_MAPEO = [
    'whey-protein-complex'       => ['5901330063985'],
    'creatine-monohydrate'       => ['5901330026461'],
    'redweiler'                  => ['5901330044861'],
    'knockout-2'                 => ['5901330056291'],
    'beta-alanina-xplode'        => ['5901330077739'],
    'iso-plus-powder'            => ['5901330024214'],
    'vitamin-multiple-sport'     => [],
    'vitamin-multiple-sport-40'  => [],
    'gold-omega-3-sport'         => [],
    'arthroblock-forte'          => [],
];

/**
 * Llama a Odoo por JSON-RPC. Devuelve el resultado o lanza excepción.
 */
/* ---------------------------------------------------------------------------
   EL PUENTE  ·  15/10/2026
   ---------------------------------------------------------------------------
   Este servidor no puede salir a Odoo. Su propio firewall rechaza la conexión
   en 2 ms, antes de que el paquete salga, y SATI no lo va a destrabar.
   Ver api/odoo-diagnostico.php.

   Lo que sí alcanza es Google: `www.google.com` (142.251.150.119) abre sin
   problema, y `script.google.com` (142.250.114.101) está en ese mismo rango y
   también abre. Odoo está en 34.46.110.107, que es Google CLOUD, y eso es lo
   bloqueado.

   Entonces el pedido va por Apps Script, que sí puede hablar con Odoo:

       esta web  ──►  script.google.com  ──►  camping44.odoo.com

   El puente se enciende poniendo 'puente' en el bloque odoo de config.php.
   Vacío, todo sigue yendo directo como siempre: el día que la salida se
   destrabe, se borra esa línea y nada más cambia.

   Se intercepta ACÁ y no en cada función a propósito. Todo lo que habla con
   Odoo —precios, contactos, pedidos— pasa por odoo_llamar(). Poniéndolo en
   este único lugar, todo lo que ya está escrito empieza a funcionar por el
   puente sin tocar una línea más.
   --------------------------------------------------------------------------- */
function odoo_llamar(string $url, array $params, int $timeout = 15) {
    $cfgPuente = odoo_puente();
    if ($cfgPuente['url'] !== '') {
        return odoo_llamar_por_puente($cfgPuente, $params, $timeout);
    }

    $cuerpo = json_encode([
        'jsonrpc' => '2.0',
        'method'  => 'call',
        'params'  => $params,
        'id'      => random_int(1, 999999),
    ]);

    $ch = curl_init(rtrim($url, '/') . '/jsonrpc');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => $cuerpo,
        CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_CONNECTTIMEOUT => 8,
    ]);
    $resp = curl_exec($ch);
    $err  = curl_error($ch);
    curl_close($ch);

    if ($resp === false) throw new RuntimeException('Sin conexión a Odoo: ' . $err);

    $data = json_decode((string)$resp, true);
    if (!is_array($data)) throw new RuntimeException('Odoo respondió algo que no es JSON');
    if (isset($data['error'])) {
        $msg = $data['error']['data']['message'] ?? ($data['error']['message'] ?? 'error desconocido');
        throw new RuntimeException('Odoo: ' . $msg);
    }
    return $data['result'] ?? null;
}

/** La configuración del puente, o url vacía si no está encendido. */
function odoo_puente(): array
{
    static $p = null;
    if ($p !== null) return $p;

    $archivo = __DIR__ . '/config.php';
    $cfg = is_readable($archivo) ? (require $archivo) : [];
    $o = $cfg['odoo'] ?? [];

    $p = [
        'url'    => trim((string)($o['puente'] ?? '')),
        'secreto'=> (string)($o['puente_secreto'] ?? ''),
    ];
    return $p;
}

/**
 * Manda la llamada por Apps Script en vez de a Odoo.
 *
 * Va el mismo `params` que iría a Odoo, tal cual. Apps Script no lo interpreta:
 * valida el secreto, revisa que el modelo y el método estén en su lista blanca
 * y lo reenvía. Así el puente no tiene lógica de negocio que después haya que
 * mantener en dos idiomas.
 *
 * Apps Script contesta con 302 a otra URL de Google —así publica sus web apps—,
 * por eso FOLLOWLOCATION. Sin eso vuelve un HTML de redirección y el json_decode
 * falla con un mensaje que no dice nada.
 */
function odoo_llamar_por_puente(array $puente, array $params, int $timeout)
{
    $ch = curl_init($puente['url']);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => json_encode([
            'secreto' => $puente['secreto'],
            'params'  => $params,
        ]),
        /* El 'Expect:' vacío anula la cabecera Expect: 100-continue que PHP
           agrega solo en los POST. Google no la contesta nunca, así que curl
           se queda esperando hasta agotar el timeout: 30 segundos de espera y
           "Operation timed out with 0 bytes received", con la llamada
           perfectamente bien armada. Costó encontrarlo; no sacar esta línea. */
        CURLOPT_HTTPHEADER     => ['Content-Type: application/json', 'Expect:'],
        /* Apps Script tarda más que Odoo directo: tiene que arrancar, hablar
           con Odoo y volver. Un pedido no se pierde por esperar tres segundos
           de más, pero sí por cortar antes de tiempo. */
        CURLOPT_TIMEOUT        => max($timeout, 30),
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 5,
    ]);
    $resp = curl_exec($ch);
    $err  = curl_error($ch);
    $codigo = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($resp === false) throw new RuntimeException('Sin conexión al puente: ' . $err);

    $data = json_decode((string)$resp, true);
    if (!is_array($data)) {
        throw new RuntimeException('El puente respondió algo que no es JSON (HTTP ' . $codigo . '). '
            . 'Suele ser que la web app de Apps Script no está publicada para "cualquiera".');
    }
    if (isset($data['error'])) {
        throw new RuntimeException('Puente: ' . (string)$data['error']);
    }
    /* El puente devuelve lo mismo que habría devuelto Odoo, ni más ni menos:
       de este lado nadie tiene que saber que hubo un intermediario. */
    return $data['result'] ?? null;
}

function odoo_login(array $c): int {
    $uid = odoo_llamar($c['url'], [
        'service' => 'common',
        'method'  => 'login',
        'args'    => [$c['db'], $c['usuario'], $c['api_key']],
    ]);
    if (!is_int($uid) || $uid <= 0) {
        throw new RuntimeException('Odoo rechazó las credenciales');
    }
    return $uid;
}

function odoo_ejecutar(array $c, int $uid, string $modelo, string $metodo, array $args, array $kwargs = []) {
    return odoo_llamar($c['url'], [
        'service' => 'object',
        'method'  => 'execute_kw',
        'args'    => [$c['db'], $uid, $c['api_key'], $modelo, $metodo, $args, $kwargs],
    ]);
}

/**
 * Crea el presupuesto. Devuelve el id, o false si no se pudo.
 */
function odoo_crear_presupuesto(array $c, array $pedido) {
    $uid = odoo_login($c);

    // --- Cliente: se busca por teléfono o email; si no está, se crea ---
    $cli = $pedido['cliente'];
    $nombreCompleto = trim($cli['nombre'] . ' ' . $cli['apellido']);

    $dominio = [];
    if ($cli['email'] !== '')    $dominio[] = ['email', '=', $cli['email']];
    if ($cli['telefono'] !== '') $dominio[] = ['phone', '=', $cli['telefono']];
    // OR entre las dos condiciones, en la notación polaca que usa Odoo
    if (count($dominio) === 2) array_unshift($dominio, '|');

    $partnerId = null;
    if ($dominio) {
        $hallados = odoo_ejecutar($c, $uid, 'res.partner', 'search', [$dominio], ['limit' => 1]);
        if (is_array($hallados) && $hallados) $partnerId = (int)$hallados[0];
    }
    if ($partnerId === null) {
        /* CÉDULA O RUC  ·  13/10/2026
           ------------------------------------------------------------------
           El RUC va a 'vat', que es el campo de identificación fiscal que
           existe en cualquier Odoo. La cédula NO: en la localización
           paraguaya tiene su propio campo, y escribir en un campo que no
           existe hace fallar el create entero. Hasta confirmar cuál es en
           este Odoo, la cédula viaja en el comentario del contacto: ahí la ve
           quien factura y no rompe nada.

           Cuando se confirme el campo, se cambia acá y en ningún otro lado. */
        $notas = 'Creado automáticamente desde la web (pedido ' . $pedido['numero'] . ')';
        if (($cli['docTipo'] ?? '') === 'ci' && ($cli['documento'] ?? '') !== '') {
            $notas .= "
Cédula: " . $cli['documento'];
        }

        $datosPartner = [
            'name'       => $nombreCompleto !== '' ? $nombreCompleto : 'Cliente web',
            'phone'      => $cli['telefono'],
            'email'      => $cli['email'] ?: false,
            'street'     => $cli['direccion'] ?: false,
            'city'       => $cli['ciudad'] ?: false,
            'comment'    => $notas,
            'company_id' => (int)($c['company_id'] ?? 2),
        ];
        if (($cli['docTipo'] ?? '') === 'ruc' && ($cli['documento'] ?? '') !== '') {
            $datosPartner['vat'] = $cli['documento'];
        }

        $partnerId = (int)odoo_ejecutar($c, $uid, 'res.partner', 'create', [$datosPartner]);
    }

    // --- Líneas del pedido ---
    $lineas = [];
    $sinResolver = [];

    foreach ($pedido['items'] as $it) {
        // El sitio manda el código de barras de la variante exacta que eligió
        // el cliente. Ese es el camino normal desde que existe el selector de
        // sabor y presentación.
        $codigos = [];
        if (!empty($it['variante'])) {
            $codigos[] = $it['variante'];
        } else {
            // Respaldo para pedidos viejos (o si algún día se agrega un
            // producto al sitio sin cargarlo en VITALICA_VARIANTES).
            $codigos = ODOO_MAPEO[$it['id']] ?? [];
        }

        $productId = null;
        foreach ($codigos as $barcode) {
            $r = odoo_ejecutar($c, $uid, 'product.product', 'search', [[['barcode', '=', $barcode]]], ['limit' => 1]);
            if (is_array($r) && $r) { $productId = (int)$r[0]; break; }
        }

        if ($productId === null) {
            // No lo encontramos: no inventamos un producto. Queda anotado y el
            // vendedor lo agrega a mano.
            $texto = $it['cantidad'] . ' x ' . $it['nombre'];
            if (!empty($it['varianteTexto'])) $texto .= ' (' . $it['varianteTexto'] . ')';
            if (!empty($it['variante']))      $texto .= ' [código ' . $it['variante'] . ' no existe en Odoo]';
            $sinResolver[] = $texto;
            continue;
        }

        $lineas[] = [0, 0, [
            'product_id'       => $productId,
            'product_uom_qty'  => $it['cantidad'],
        ]];
    }

    if (!$lineas && !$sinResolver) return false;

    // --- Nota interna: qué pidió el cliente y qué hay que revisar ---
    $nota = [];
    $nota[] = 'PEDIDO WEB ' . $pedido['numero'];
    $nota[] = 'Entrega: ' . ($pedido['entregaLabel'] ?: $pedido['entrega']);
    if ($pedido['entrega'] === 'retiro' && $cli['local']) $nota[] = 'Local de retiro: ' . $cli['local'];
    if ($cli['referencia']) $nota[] = 'Referencia: ' . $cli['referencia'];
    if ($pedido['pagoLabel']) $nota[] = 'Forma de pago elegida: ' . $pedido['pagoLabel'];
    $nota[] = '';
    $nota[] = 'Sabor y presentación los eligió el cliente en la web.';
    $nota[] = 'Confirmar stock por WhatsApp antes de pasar a pedido de venta.';
    if ($sinResolver) {
        $nota[] = '';
        $nota[] = 'NO SE PUDIERON CARGAR (agregar a mano):';
        foreach ($sinResolver as $s) $nota[] = '  - ' . $s;
    }

    $datos = [
        'partner_id' => $partnerId,
        'company_id' => (int)($c['company_id'] ?? 2),
        'origin'     => $pedido['numero'],
        'note'       => implode("\n", $nota),
    ];
    if ($lineas) $datos['order_line'] = $lineas;

    $orderId = odoo_ejecutar($c, $uid, 'sale.order', 'create', [$datos]);
    return is_int($orderId) ? $orderId : false;
}
