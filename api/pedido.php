<?php
/* ============================================================================
   VITALICA — api/pedido.php  ·  RECIBE Y GUARDA UN PEDIDO
   ----------------------------------------------------------------------------
   Qué hace, en orden:
     1) Valida que el pedido venga del sitio y tenga sentido
     2) Lo guarda en un archivo (una línea por pedido)
     3) Le avisa al equipo por email
     4) Le manda copia al cliente, si dejó email
     5) Si Odoo está activado, crea el presupuesto (viene apagado)

   QUÉ NO HACE: no cobra. No toca tarjetas. El pago se sigue cerrando por
   WhatsApp con un asesor.

   PRINCIPIO DE DISEÑO — esto NUNCA puede frenar una venta.
   Si el guardado falla, si el mail no sale, si Odoo no responde: el pedido
   igual se da por recibido y el cliente sigue a WhatsApp. Los errores se
   anotan en el log, no se le muestran al cliente. Perder una venta porque
   el servidor de correo estaba caído sería el peor negocio posible.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

// ---------------------------------------------------------------------------
// Configuración
// ---------------------------------------------------------------------------
$rutaConfig = __DIR__ . '/config.php';
if (!file_exists($rutaConfig)) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'sin_configurar']);
    exit;
}
$cfg = require $rutaConfig;

// ---------------------------------------------------------------------------
// Solo POST
// ---------------------------------------------------------------------------
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'metodo_no_permitido']);
    exit;
}

// ---------------------------------------------------------------------------
// Origen permitido
// Sin esto, cualquier sitio podría mandar pedidos falsos a este endpoint.
// ---------------------------------------------------------------------------
$origen = $_SERVER['HTTP_ORIGIN'] ?? '';
$permitidos = $cfg['origenes_permitidos'] ?? [];

/* Si el servidor ES la máquina de desarrollo, se aceptan también los orígenes
   locales. Así se puede probar todo con "php -S localhost:8080" sin tener que
   tocar la lista de orígenes ni, peor, desactivar el control y olvidarse
   prendido en producción.

   Esto NO abre un agujero: la excepción depende de que el SERVIDOR sea
   localhost. En vitalica.com.py el host es el dominio real, así que un
   Origin: http://localhost sigue siendo rechazado igual que antes. */
$host = strtolower(explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]);
if (in_array($host, ['localhost', '127.0.0.1', '::1'], true)) {
    $permitidos[] = 'http://localhost:' . ($_SERVER['SERVER_PORT'] ?? '80');
    $permitidos[] = 'http://127.0.0.1:' . ($_SERVER['SERVER_PORT'] ?? '80');
}

if ($origen !== '' && !in_array($origen, $permitidos, true)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'origen_no_permitido', 'origen' => $origen]);
    exit;
}
if ($origen !== '') {
    header('Access-Control-Allow-Origin: ' . $origen);
}

// ---------------------------------------------------------------------------
// Carpeta de almacenamiento
// ---------------------------------------------------------------------------
$carpeta = $cfg['carpeta_pedidos'] ?: (__DIR__ . '/almacen');
if (!is_dir($carpeta)) {
    @mkdir($carpeta, 0750, true);
}

function anotarLog(string $carpeta, string $texto): void {
    @file_put_contents(
        $carpeta . '/errores.log',
        '[' . date('Y-m-d H:i:s') . '] ' . $texto . "\n",
        FILE_APPEND | LOCK_EX
    );
}

// ---------------------------------------------------------------------------
// Freno de spam por IP
// ---------------------------------------------------------------------------
$limite = (int)($cfg['limite_por_hora'] ?? 20);
if ($limite > 0) {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    $archivoRitmo = $carpeta . '/ritmo-' . md5($ip) . '.txt';
    $ahora = time();
    $marcas = [];
    if (file_exists($archivoRitmo)) {
        $marcas = array_filter(
            explode(',', (string)@file_get_contents($archivoRitmo)),
            fn($t) => is_numeric($t) && ($ahora - (int)$t) < 3600
        );
    }
    if (count($marcas) >= $limite) {
        http_response_code(429);
        echo json_encode(['ok' => false, 'error' => 'demasiados_pedidos']);
        exit;
    }
    $marcas[] = (string)$ahora;
    @file_put_contents($archivoRitmo, implode(',', $marcas), LOCK_EX);
}

// ---------------------------------------------------------------------------
// Leer y validar el pedido
// ---------------------------------------------------------------------------
$crudo = file_get_contents('php://input');
if ($crudo === false || strlen($crudo) > 100000) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'cuerpo_invalido']);
    exit;
}
$p = json_decode($crudo, true);
if (!is_array($p)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'json_invalido']);
    exit;
}

function limpiar($v, int $max = 200): string {
    if (!is_scalar($v)) return '';
    $s = trim((string)$v);
    $s = preg_replace('/[\r\n\t]+/', ' ', $s) ?? '';
    return mb_substr($s, 0, $max);
}

$numero = limpiar($p['numero'] ?? '', 40);
// El número lo propone el navegador. Si no viene o viene raro, lo hacemos acá:
// nunca confiar en que el cliente mandó algo con el formato correcto.
if (!preg_match('/^VIT-\d{6}-\d{4}$/', $numero)) {
    $numero = 'VIT-' . date('ymd') . '-' . str_pad((string)random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
}

/* Cédula o RUC. La regla de qué es válido vive en clientes.php y se usa la
   misma acá: tener dos validaciones distintas para el mismo dato termina en
   que la cuenta acepta un RUC que el pedido rechaza. */
require_once __DIR__ . '/clientes.php';
$doc = clientes_documento(limpiar($p['docTipo'] ?? '', 4), limpiar($p['documento'] ?? '', 24));
/* Si viene mal escrito NO se frena el pedido: es un dato opcional y perder una
   venta por un guión faltante sería absurdo. Se guarda vacío y queda a la
   vista en el panel que no lo tenemos. */
if (isset($doc['error'])) $doc = ['tipo' => '', 'numero' => ''];

$cliente = [
    'nombre'     => limpiar($p['nombre'] ?? '', 80),
    'apellido'   => limpiar($p['apellido'] ?? '', 80),
    'telefono'   => limpiar($p['telefono'] ?? '', 40),
    'email'      => filter_var(trim((string)($p['email'] ?? '')), FILTER_VALIDATE_EMAIL) ?: '',
    'ciudad'     => limpiar($p['ciudad'] ?? '', 80),
    'direccion'  => limpiar($p['direccion'] ?? '', 200),
    'referencia' => limpiar($p['referencia'] ?? '', 200),
    'local'      => limpiar($p['local'] ?? '', 120),
    'docTipo'    => $doc['tipo'],
    'documento'  => $doc['numero'],
];

if ($cliente['nombre'] === '' || $cliente['telefono'] === '') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'faltan_datos']);
    exit;
}

$items = [];
foreach ((array)($p['items'] ?? []) as $it) {
    if (!is_array($it)) continue;
    $cant = (int)($it['cantidad'] ?? 0);
    if ($cant < 1 || $cant > 999) continue;
    // 'variante' es el código de barras de la combinación exacta de sabor y
    // presentación. Es lo que permite crear la línea correcta en Odoo.
    $variante = preg_replace('/[^0-9A-Za-z\-]/', '', (string)($it['variante'] ?? '')) ?: null;
    $items[] = [
        'id'            => limpiar($it['id'] ?? '', 60),
        'nombre'        => limpiar($it['nombre'] ?? '', 120),
        'variante'      => $variante ? mb_substr($variante, 0, 40) : null,
        'varianteTexto' => limpiar($it['varianteTexto'] ?? '', 80),
        'cantidad'      => $cant,
        'subtotal'      => is_numeric($it['subtotal'] ?? null) ? (float)$it['subtotal'] : null,
    ];
}
if (!$items) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'pedido_vacio']);
    exit;
}

$pedido = [
    'numero'    => $numero,
    'fecha'     => date('c'),
    'cliente'   => $cliente,
    'items'     => $items,
    'entrega'   => limpiar($p['entrega'] ?? '', 40),
    /* CUAL DE LAS TRES ENTREGAS DEL CUPON  ·  21/10/2026
       'gimnasio' | 'salon' | 'domicilio', o vacio si el pedido no lleva cupon
       de convenio. Es el valor que el puente escribe en x_studio_entrega_cupon,
       y de el dependen en Odoo la direccion de entrega, la modalidad, el
       almacen y la linea de delivery. Se guarda tal cual y no se deduce de
       'entrega': un pedido viejo no lo trae, y deducirlo seria inventarlo. */
    'entregaCupon'   => limpiar($p['entregaCupon'] ?? '', 16),
    'gimnasioCupon'  => limpiar($p['gimnasioCupon'] ?? '', 80),
    'entregaLabel' => limpiar($p['entregaLabel'] ?? '', 80),
    /* SE LE OFRECIO EL CUPON Y SIGUIO IGUAL  ·  25/11/2026
       'si' = el checkout le mostro el aviso y apreto "Seguir sin cupon".
       'no' = la entrega es en gimnasio y no hay cupon, pero no consta que
              haya visto el aviso --por ejemplo un pedido armado a mano--.
       ''   = no aplica: hay cupon, o la entrega no es en gimnasio.
       Sirve para distinguir "no se le dijo" de "se le dijo y no quiso",
       que es la diferencia entre un error nuestro y una decision suya. */
    'sinCuponAvisado' => limpiar($p['sinCuponAvisado'] ?? '', 4),
    /* EL CLIENTE ELIGIO ESPERAR LA REPOSICION  ·  28/11/2026
       'si' = el checkout le mostro que en ese gimnasio no hay lo que pide y
              apreto "Esperar la proxima reposicion".
       ''   = no aplica, o no eligio nada.
       Sin esto, un pedido de gimnasio al que le falta stock se rechaza. No es
       el navegador el que decide si hay: es el que cuenta si al cliente se le
       dijo y aun asi quiso. Lo que hay lo cuenta el servidor mas abajo. */
    'stockEspera' => limpiar($p['stockEspera'] ?? '', 4),
    'pago'      => limpiar($p['pago'] ?? '', 40),
    'pagoLabel' => limpiar($p['pagoLabel'] ?? '', 80),
    'subtotal'  => is_numeric($p['subtotal'] ?? null) ? (float)$p['subtotal'] : null,
    'envio'     => is_numeric($p['envio'] ?? null) ? (float)$p['envio'] : null,
    'total'     => is_numeric($p['total'] ?? null) ? (float)$p['total'] : null,
    'ip'        => $_SERVER['REMOTE_ADDR'] ?? '',
];

/* --- ¿ESTE PEDIDO SE PAGA CON TARJETA?  ·  23/10/2026 ----------------------
   Con tarjeta, este archivo deja de ser el final del camino y pasa a ser la
   mitad. Hasta hoy un pedido entraba y ya estaba: se guardaba, se avisaba por
   correo y se encolaba para Odoo. Con Bancard eso no se puede, porque en este
   momento TODAVIA NO HAY PLATA. El cliente recien va a cargar la tarjeta.

   Entonces el pedido nace esperando, y lo que sigue --el correo al equipo, el
   correo al cliente y la cola hacia Odoo-- queda retenido hasta que Bancard
   confirme. De eso se encarga api/bancard-confirmar.php.

   POR QUE IMPORTA RETENER CADA UNA:

   El correo al equipo, porque si no, a cada carrito abandonado en el
   formulario de la tarjeta le llega un "nuevo pedido" que nadie pidio. El
   equipo aprende a ignorarlos y el dia que entre uno de verdad tambien lo
   ignora.

   El correo al cliente, porque decirle "recibimos tu pedido" a alguien que
   abandono el pago es prometerle algo que no existe.

   Y la cola de Odoo, porque Mario terminaria con presupuestos de pagos que
   nunca ocurrieron, limpiandolos a mano.

   El pedido igual se guarda en el .jsonl y en la base. Eso no se retiene
   nunca: si algo sale mal a partir de aca, queremos el rastro. */
$esTarjeta = ($pedido['pago'] === 'tarjeta');
$pedido['estadoPago'] = $esTarjeta ? 'esperando' : 'no-aplica';

/* --- EL CUPÓN SE VUELVE A EVALUAR ACÁ  ·  15/10/2026 ------------------------
   El navegador manda el código, nunca el descuento. Lo que llegue como 'total'
   es lo que vio el cliente y sirve para comparar, pero el número que vale es
   el que sale de esta cuenta: mismo archivo —api/cupones.php— que usó
   api/cupon.php para mostrarlo, sobre el subtotal que llegó acá.

   Si el cupón no existe, venció o no llega al mínimo, el pedido entra igual
   SIN descuento. Rechazarlo entero sería perder una venta por un código mal
   escrito, y el vendedor lo ve en el panel con la nota de qué pasó.
   --------------------------------------------------------------------------- */
$codigoCupon = strtoupper(preg_replace('/[^A-Za-z0-9\-_]/', '',
                                       (string)($p['cupon'] ?? '')));
$pedido['cupon']     = '';
$pedido['descuento'] = 0;

if ($codigoCupon !== '' && $pedido['subtotal'] !== null) {
    require_once __DIR__ . '/cupones.php';
    /* El documento y el correo salen del pedido ya normalizado, no de lo que
       mandó el navegador suelto: es lo mismo que queda guardado y lo mismo que
       va a ver quien atienda. */
    $docCupon  = (string)($cliente['documento'] ?? '');
    $mailCupon = (string)($cliente['email'] ?? '');

    /* La misma regla que api/cupon.php, y acá es la que manda: lo de allá es
       para que la persona lo vea mientras compra, pero el navegador se edita.
       Si alguien con lista acordada manda el cupón igual, el pedido se guarda
       sin descuento. */
    /* EL CUPON DE GIMNASIO NO ESTA EN LA TABLA DE CUPONES  ·  21/10/2026
       --------------------------------------------------------------------
       Vive en Odoo y baja por el sync; cupones_evaluar() no lo va a encontrar
       nunca. Pero el descuento hay que contarlo IGUAL acá, aunque sea Odoo
       quien lo aplique: de este total sale el correo de confirmacion y el
       mensaje de WhatsApp. Si la web guardara el pedido sin descuento, el
       cliente recibiria un correo con el precio entero y Odoo le cobraria el
       10% menos. El numero equivocado llega igual, solo cambia para que lado.

       El 10% va sobre el subtotal, que en la web son solo productos --el envio
       va aparte--, que es exactamente la regla de Odoo: "el 10% es sobre los
       productos, el delivery no se descuenta".

       La linea de descuento NO se manda a Odoo: la pone la regla 57, atada al
       programa del gimnasio, que es lo que el tablero de comisiones lee para
       pagarle al gym. Ver api/cola.php y el puente. */
    $gimCupon = cupones_gym($codigoCupon);

    /* El motivo viaja con el rechazo. Si no, en el pedido queda "no aplica" y
       quien atiende no sabe si el cupon estaba vencido, ya usado, o si no se
       sumo porque el cliente ya tiene precios acordados --que es lo unico de
       los tres que hay que explicarle al cliente--. */
    $bloqueoLista = cupones_bloqueado_por_lista($docCupon);

    /* ¿CÓDIGO DE STAFF Y PERSONA HABILITADA?  ·  05/11/2026
       -------------------------------------------------------------------
       ESTA es la verificación que cuenta. La de api/cupon.php muestra el
       descuento mientras la persona completa el formulario, y lo que llega
       de allá sale del navegador, que se edita. Un 15% regalado por confiar
       en el navegador no se recupera después.

       Se usa el documento que vino en ESTE pedido, no el que se consultó
       antes: entre una cosa y la otra se puede haber cambiado. */
    $bloqueoStaff = cupones_staff_bloqueado($codigoCupon, $docCupon);

    if ($gimCupon !== '' && $bloqueoLista === '' && $bloqueoStaff === '') {
        $pedido['cupon']     = strtoupper($codigoCupon);
        /* El porcentaje sale del sync: 10 los de convenio, 15 los de staff.
           Lo que vale es lo que dice el programa de Odoo, no un número
           escrito acá. */
        /* EL 10% NO SE SUMA AL BLACK FRIDAY  ·  25/11/2026
           La base es el subtotal MENOS lo que ya esta en promocion. Fuera de
           una promocion las dos cosas son el mismo numero y esto se comporta
           igual que siempre. Ver cupones_base_sin_promo(). */
        $baseCupon = cupones_base_del_cupon($items);
        $pedido['baseCupon'] = (int)round($baseCupon);
        $pedido['descuento'] = (int)floor($baseCupon * cupones_gym_porcentaje($codigoCupon) / 100);
        $pedido['total']     = $pedido['subtotal'] - $pedido['descuento']
                             + (float)($pedido['envio'] ?? 0);
        $pedido['cuponGimnasio'] = $gimCupon;
        /* No se marca el uso: cupones_marcar_uso() escribe contra la tabla
           local, y estos codigos no estan ahi. Ademas son de uso ilimitado por
           definicion --los comparten todos los socios del gimnasio--. */
        $ev = ['ok' => false, 'yaResuelto' => true];
    } else {
        /* Tres motivos distintos y cada uno se dice distinto, porque quien
           atiende el pedido tiene que saber cual fue: uno se le explica al
           cliente, otro se revisa con el gimnasio, el tercero es un codigo
           que no sirve. */
        if ($bloqueoStaff !== '') {
            $ev = ['ok' => false, 'mensaje' => 'código de staff y la persona no está habilitada'];
        } elseif ($bloqueoLista !== '') {
            $ev = ['ok' => false, 'mensaje' => 'ya tiene precios acordados, no se suma'];
        } else {
            $ev = cupones_evaluar($codigoCupon, (int)round($pedido['subtotal']),
                                  $docCupon, $mailCupon);
        }
    }

    if (!empty($ev['ok'])) {
        $pedido['cupon']     = (string)$ev['codigo'];
        $pedido['descuento'] = (int)$ev['descuento'];

        /* Y LO MISMO PARA CUALQUIER OTRO CUPON  ·  25/11/2026
           cupones_evaluar() calcula sobre el subtotal entero, incluida la
           compra minima, y esta bien que lo haga: un pedido de Black Friday
           vale lo que vale para llegar al minimo. Lo que no puede es
           descontar sobre lo que ya tiene el 25% adentro, asi que el
           descuento se achica en la misma proporcion que la parte no
           promocionada. Fuera de una promocion la proporcion es 1 y no
           cambia nada. */
        if ($pedido['subtotal'] > 0) {
            $baseOtros = cupones_base_del_cupon($items);
            if ($baseOtros < $pedido['subtotal']) {
                $pedido['baseCupon'] = (int)round($baseOtros);
                $pedido['descuento'] = (int)floor(
                    $pedido['descuento'] * ($baseOtros / $pedido['subtotal'])
                );
            }
        }
        $pedido['total']     = $pedido['subtotal'] - $pedido['descuento']
                             + (float)($pedido['envio'] ?? 0);
        cupones_marcar_uso($pedido['cupon'], $docCupon, $mailCupon, (string)$pedido['numero']);
    } elseif (empty($ev['yaResuelto'])) {
        /* Queda escrito para quien atienda: el cliente lo escribió y va a
           preguntar por qué no se lo tomaron. */
        $pedido['cuponRechazado'] = $codigoCupon . ' — ' . (string)($ev['mensaje'] ?? 'no aplica');

        /* Y SE REHACE EL TOTAL  ·  21/10/2026
           -----------------------------------------------------------------
           Esto faltaba desde que existe el cupón, y recién se vio probando el
           bloqueo por lista de precios. El total solo se recalculaba cuando el
           cupón se ACEPTABA; si se rechazaba --vencido, ya usado, por debajo
           del mínimo, o ahora por tener precios acordados-- quedaba el que
           mandó el navegador, que ya venía con el descuento restado.

           El resultado era un pedido que se contradice solo: descuento 0 y un
           total que tiene un descuento adentro. Y no se quedaba en el archivo:
           ese total es el que sale en el correo de confirmación. El cliente
           leía 322.000, Odoo facturaba 355.000, y la diferencia aparecía en el
           mostrador.

           Se guarda aparte lo que el navegador dijo. Si algún día no coinciden
           por otro motivo, tener los dos números es lo que permite entender
           cuál se rompió. */
        $pedido['totalQueVioElCliente'] = $pedido['total'];
        $pedido['descuento'] = 0;
        if (is_numeric($pedido['subtotal'])) {
            $pedido['total'] = $pedido['subtotal'] + (float)($pedido['envio'] ?? 0);
        }
    }
}

/* ===========================================================================
   LA ENTREGA Y EL ENVIO LOS DECIDE EL SERVIDOR  ·  25/11/2026
   ---------------------------------------------------------------------------
   LO QUE PASO (pedido VIT-261124-8329, 24/11/2026)
   Un socio de GTC-Fernando Zona Sur eligio "Entrega en el gimnasio" sin cupon.
   El pedido llego a Odoo diciendo "Entrega en el gimnasio" A SECAS --sin decir
   cual-- con la direccion de la casa del cliente como destino y envio 0. Nadie
   podia saber de que stand salia: la entrega se armo desde Casa Central y hubo
   que cancelarla y rehacerla a mano al dia siguiente.

   La causa es que hasta hoy ESTE ARCHIVO creia todo lo que mandaba el
   navegador: 'entrega', 'entregaLabel' y 'envio' entraban tal cual, y el
   nombre del gimnasio solo aparecia si venia un cupon de convenio. El
   navegador si mandaba el gimnasio de la cuenta --en 'gimnasio'-- pero nadie
   lo leia.

   DE ACA EN ADELANTE EL NAVEGADOR PROPONE Y EL SERVIDOR DISPONE. Lo que
   manda es lo que se calcula aca, y es lo mismo que va al correo, al
   comprobante, a Bancard y a Odoo: una sola cuenta, hecha una sola vez.

   POR QUE SE PUEDE RECHAZAR SIN MIEDO
   Esto corre ANTES de que Bancard cobre: con tarjeta, el pedido nace en
   'esperando-pago' y recien despues el cliente carga la tarjeta. Un rechazo
   aca es un cartel en pantalla, no un cobro a medias. Por eso una entrega en
   gimnasio que no se puede resolver se rechaza en vez de dejarse pasar: el
   cliente corrige y vuelve, que es mucho mejor que un pedido que nadie sabe
   donde entregar.
   =========================================================================== */

/** Lo que marketing publico desde el panel. Es la misma fuente que ve el
 *  navegador en data-overrides.js, leida del original.
 *  Vacio si el archivo no esta: ahi mandan los valores de fabrica de abajo. */
function pedido_config_publicada(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;

    $cache = [];
    $f = __DIR__ . '/almacen/overrides.json';
    if (is_readable($f)) {
        $j = json_decode((string)@file_get_contents($f), true);
        if (is_array($j) && isset($j['config']) && is_array($j['config'])) {
            $cache = $j['config'];
        }
    }
    return $cache;
}

/* Los gimnasios con convenio, por nombre. El nombre ES la llave: es lo que
   guarda la cuenta del cliente y lo que compara el checkout. */
function pedido_gimnasios_convenio(): array
{
    $out = [];
    foreach ((array)(pedido_config_publicada()['gimnasios'] ?? []) as $g) {
        $n = trim((string)($g['nombre'] ?? ''));
        if ($n !== '') $out[] = $n;
    }
    return $out;
}

/* Cuanto cuesta el envio de verdad, segun la forma de entrega.
   Los valores salen de lo publicado; si no hay nada publicado, de los mismos
   numeros que tiene data.js de fabrica. Que esten en dos lados es incomodo
   --el 30/10 se cambio uno y no el otro, y el sitio cobro Gs. 5.000 de menos
   durante un mes-- pero el servidor no puede leer un .js, asi que el valor de
   respaldo tiene que estar escrito en PHP en alguna parte. */
function pedido_costo_envio(string $entrega, array $cfg): ?int
{
    $pub = pedido_config_publicada()['envio'] ?? [];
    $ga  = (int)($pub['granAsuncion'] ?? 30000);
    $int = (int)($pub['interior']     ?? 40000);
    $pap = (int)($cfg['envio_pap']    ?? 30000);

    switch ($entrega) {
        /* Sin envio: el cliente va a buscarlo. 'gimnasio' y 'salon' son del
           flujo de cupon; 'retiro' es el de siempre. */
        case 'gimnasio':
        case 'salon':
        case 'retiro':        return 0;
        /* Punto a Punto, el que cobra Odoo cuando un pedido con cupon va a la
           casa del cliente. */
        case 'domicilio':     return $pap;
        case 'gran-asuncion': return $ga;
        case 'interior':      return $int;
    }
    return null;
}

$entregasValidas = ['gran-asuncion', 'interior', 'retiro', 'gimnasio', 'salon', 'domicilio'];

if (!in_array($pedido['entrega'], $entregasValidas, true)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'entrega_invalida',
        'mensaje' => 'No reconocemos esa forma de entrega. Volvé a elegirla, por favor.']);
    exit;
}

/* --- EL GIMNASIO, EN ORDEN DE CONFIANZA -----------------------------------
   1) El del cupon. Es el mas fuerte porque Odoo lo vuelve a verificar contra
      el programa de lealtad cuando el puente crea la venta.
   2) El guardado en la cuenta, PERO solo si sigue teniendo convenio. Se
      compara contra la lista publicada y no contra lo que diga la cuenta: si
      marketing saca un gimnasio del acuerdo, el beneficio se corta solo.
   No hay una tercera. Si no sale de ninguna de las dos, no sabemos a donde
   mandar el pedido y no se acepta. */
$pedido['gimnasio'] = '';

if ($pedido['entrega'] === 'gimnasio') {
    if ($codigoCupon !== '') {
        /* El require va aca y no se da por hecho: el bloque del cupon de mas
           arriba solo lo carga si ademas hay subtotal, y un pedido sin
           subtotal con cupon dejaria esta llamada sin funcion. */
        require_once __DIR__ . '/cupones.php';
        $pedido['gimnasio'] = cupones_gym($codigoCupon);
    }

    if ($pedido['gimnasio'] === '') {
        $suCuenta = clientes_actual();
        $suGim    = trim((string)($suCuenta['gimnasio'] ?? ''));
        if ($suGim !== '' && in_array($suGim, pedido_gimnasios_convenio(), true)) {
            $pedido['gimnasio'] = $suGim;
        }
    }

    if ($pedido['gimnasio'] === '') {
        anotarLog($carpeta, 'Pedido ' . $numero . ' pedia entrega en gimnasio y no se pudo '
            . 'resolver cual. Cupon: "' . $codigoCupon . '".');
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'gimnasio_desconocido',
            'mensaje' => 'Para que te lo dejemos en el gimnasio necesitamos saber en cuál. '
                       . 'Escribí el código de tu gimnasio, o elegí otra forma de entrega.']);
        exit;
    }
}

/* --- EL ENVIO SE RECALCULA SIEMPRE ----------------------------------------
   No se mira lo que vino. Se guarda aparte para poder comparar despues: si
   alguna vez no coinciden, tener los dos numeros es lo que permite entender
   cual de los dos se rompio. Es la misma idea que 'totalQueVioElCliente'. */
$envioQueVino = $pedido['envio'];
$envioReal    = pedido_costo_envio($pedido['entrega'], $cfg);

if ($envioReal !== null) {
    $pedido['envio'] = (float)$envioReal;
    if ($envioQueVino !== null && (float)$envioQueVino !== (float)$envioReal) {
        $pedido['envioQueVioElCliente'] = $envioQueVino;
        anotarLog($carpeta, 'Pedido ' . $numero . ': el navegador dijo envio '
            . $envioQueVino . ' y corresponde ' . $envioReal . ' (' . $pedido['entrega'] . ').');
    }
}

/* --- LA ETIQUETA TAMBIEN LA ESCRIBE EL SERVIDOR ---------------------------
   'entregaLabel' es lo que termina en la nota de Odoo y en el correo. Que la
   escribiera el navegador es justamente lo que dejo "Entrega en el gimnasio"
   sin nombre: la version del navegador solo agrega el gimnasio cuando hay
   cupon. Aca se arma con el gimnasio ya resuelto, venga de donde venga. */
$etiquetas = [
    'gran-asuncion' => 'Envío a Gran Asunción',
    'interior'      => 'Envío al interior del país',
    'retiro'        => 'Retiro en nuestro local',
    'salon'         => 'Retiro en Casa Central',
    'domicilio'     => 'Envío a domicilio (Punto a Punto)',
    'gimnasio'      => 'Entrega en el gimnasio',
];
$pedido['entregaLabel'] = $etiquetas[$pedido['entrega']];
if ($pedido['entrega'] === 'gimnasio' && $pedido['gimnasio'] !== '') {
    $pedido['entregaLabel'] .= ' ' . $pedido['gimnasio'];
}

/* --- LA DIRECCION DE CASA NO ES EL DESTINO ---------------------------------
   Con gimnasio, salon o retiro el pedido NO va a la casa del cliente. Dejarla
   en el destino fue lo que hizo que la nota de Odoo dijera "Entrega en el
   gimnasio — San Roque Gonzalez de Santacruz casi Soldado Ovelar": la
   direccion particular de alguien que iba a retirar en el gym.

   Se MUEVE, no se borra: queda en 'direccionCuenta' porque sigue siendo el
   dato de contacto de esa persona y a veces hace falta para ubicarla.

   SOLO 'gimnasio', a proposito. 'retiro' y 'salon' tambien son retiros, pero
   esos ya tienen su propio camino en los correos y en la nota desde antes, y
   ahi la direccion nunca se uso como destino. Tocarlos no arregla nada y les
   cambiaria el correo al equipo sin motivo. */
if ($pedido['entrega'] === 'gimnasio') {
    foreach (['direccion', 'ciudad', 'referencia'] as $campo) {
        if (!empty($pedido['cliente'][$campo])) {
            $pedido['cliente'][$campo . 'Cuenta'] = $pedido['cliente'][$campo];
            $pedido['cliente'][$campo] = '';
        }
    }
}

/* El total se rehace con el envio ya corregido. Si no, quedaria el que mando
   el navegador y volveriamos al problema de siempre: un pedido que se
   contradice solo. */
if (is_numeric($pedido['subtotal'])) {
    $pedido['total'] = (float)$pedido['subtotal']
                     - (float)($pedido['descuento'] ?? 0)
                     + (float)($pedido['envio'] ?? 0);
}

/* --- QUE TARIFA LE CORRESPONDE A ESTE PEDIDO ------------------------------
   --------------------------------------------------------------------------
   Hasta hoy el puente no le ponia tarifa al pedido, asi que se la ponia Odoo
   solo, leyendo la ficha del cliente. El 30/11 el pedido VIT-261130-7480
   salio en "Embajadores" porque ese cliente la tenia cargada, cuando la web
   le habia cobrado el precio de Black Friday de la tarifa Publico.

   No cobraba de mas --desde el 28/11 la linea va con el precio exacto y el
   descuento en cero-- pero la cabecera del pedido decia una cosa y la linea
   otra, y alguien tenia que corregirlo a mano cada vez.

   LA DECIDE LA WEB, QUE ES QUIEN COBRO. Si el cliente tiene lista mayorista
   acordada en Odoo, esa; si no, Publico, que es con la que el sitio calcula
   todos sus precios y la unica que entra en las promociones.

   VIAJA EL NOMBRE Y NO EL ID. Un id escrito a mano se rompe el dia que
   alguien rehaga las tarifas y nadie se entera hasta que sale una factura
   mal. El puente ya busca "Publico" por nombre para el sync de precios, asi
   que es la misma llave que ya se usa.

   Si el nombre no existe en Odoo, el puente no escribe nada y el pedido entra
   como entraba hasta ayer. Nunca peor. */
$cuentaTarifa = clientes_actual();
$listaOdoo    = trim((string)($cuentaTarifa['lista_odoo'] ?? ''));
$pedido['listaPrecios'] = (clientes_es_mayorista($cuentaTarifa) && $listaOdoo !== '')
    ? $listaOdoo
    : 'Público';

/* --- EL STOCK DEL GIMNASIO, LA REVISION QUE MANDA -------------------------
   --------------------------------------------------------------------------
   El 27/11 el pedido VIT-261127-9761 se llevo las 2 unidades de Flex Xplode
   Grapefruit que habia en CG Performance, y cuatro minutos despues entro
   VIT-261127-1237 pidiendo lo mismo en el mismo gimnasio. Odoo mostraba 2 "a
   mano" pero 0 disponibles: las dos ya estaban reservadas para el primero.
   Nadie se entero hasta que el segundo cliente fue a buscarlo.

   Esta es la unica revision que decide. El checkout ya le aviso al cliente
   con los mismos numeros, pero eso es un cartel en pantalla: lo que mande el
   navegador no se mira. Aca se vuelve a contar y, en el mismo movimiento y
   con el archivo trabado, se aparta lo que este pedido se lleva. Hacerlo en
   dos pasos --mirar y despues apartar-- es el agujero mismo: dos pedidos a la
   vez verian los dos el mismo numero.

   NO SE BLOQUEA CUANDO NO SE SABE. Si el archivo del puente no esta, esta
   viejo o no sabemos de que almacen es ese gimnasio, el pedido entra marcado
   'no-verificado' y queda escrito en el log. Perder una venta porque no se
   pudo leer un archivo seria peor que el problema que esto arregla.

   LA ULTIMA PALABRA NO ES ESTA: el puente vuelve a mirar contra Odoo en vivo
   justo antes de crear el sale.order, porque esto no ve lo que se vendio en
   el mostrador del propio gimnasio. Ahi ya no se puede preguntar nada --el
   cliente se fue, y si pago con tarjeta ya pago-- asi que lo que hace es
   escribirlo en la nota del pedido. Ver puenteAvisoStockGimnasio_. */
$pedido['stockGimnasio'] = '';
$pedido['stockFalta']    = [];

if ($pedido['entrega'] === 'gimnasio') {
    require_once __DIR__ . '/stock-stands.php';

    /* 'variante' es el codigo de barras, que es con lo que el puente publica
       el stock y con lo que despues se crea la linea en Odoo. Es la misma
       llave de punta a punta. */
    $itemsStock = [];
    foreach ($pedido['items'] as $it) {
        $itemsStock[] = [
            'codigo'   => (string)($it['variante'] ?? ''),
            'nombre'   => (string)($it['nombre'] ?? ''),
            'cantidad' => (int)($it['cantidad'] ?? 0),
        ];
    }

    $quiereEsperar = ($pedido['stockEspera'] === 'si');
    $rev = stock_gim_tomar($pedido['gimnasio'], $itemsStock, $numero, $quiereEsperar);

    if (!$rev['sabe']) {
        $pedido['stockGimnasio'] = 'no-verificado';
        anotarLog($carpeta, 'Pedido ' . $numero . ': no se pudo verificar el stock de "'
            . $pedido['gimnasio'] . '" (' . ($rev['viejo'] ? 'archivo viejo' : 'sin almacen')
            . '). Entra igual, hay que revisarlo.');

    } elseif ($rev['faltan']) {
        if (!$quiereEsperar) {
            /* 409 y no 400: el pedido esta bien armado, lo que cambio es el
               mundo. El checkout distingue los dos para saber si tiene que
               corregir un campo o mostrar las opciones de sin stock. */
            anotarLog($carpeta, 'Pedido ' . $numero . ' rechazado: sin stock en "'
                . $pedido['gimnasio'] . '" de ' . count($rev['faltan']) . ' producto(s).');
            http_response_code(409);
            echo json_encode([
                'ok' => false, 'error' => 'sin_stock_gimnasio',
                'gimnasio' => $pedido['gimnasio'],
                'faltan'   => $rev['faltan'],
                'mensaje'  => 'En ' . $pedido['gimnasio'] . ' ya no queda lo que pediste. '
                            . 'Elegí otro sabor, esperá la próxima reposición o cambiá '
                            . 'la forma de entrega.',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $pedido['stockGimnasio'] = 'espera-reposicion';
        $pedido['stockFalta']    = $rev['faltan'];
        anotarLog($carpeta, 'Pedido ' . $numero . ': el cliente eligio esperar la '
            . 'reposicion en "' . $pedido['gimnasio'] . '" de '
            . count($rev['faltan']) . ' producto(s).');

    } else {
        $pedido['stockGimnasio'] = 'ok';
    }
}

// ---------------------------------------------------------------------------
// 1) Guardar — un archivo por mes, un pedido por línea (formato JSONL).
//    Se elige así y no una base de datos porque no necesita instalar nada,
//    se abre con cualquier editor y se puede importar a Excel sin drama.
// ---------------------------------------------------------------------------
$guardado = false;
$archivo = $carpeta . '/pedidos-' . date('Y-m') . '.jsonl';
$linea = json_encode($pedido, JSON_UNESCAPED_UNICODE) . "\n";
if (@file_put_contents($archivo, $linea, FILE_APPEND | LOCK_EX) !== false) {
    $guardado = true;
} else {
    anotarLog($carpeta, 'No se pudo escribir el pedido ' . $numero . ' en ' . $archivo);
}

// ---------------------------------------------------------------------------
// 2) y 3) Emails
// ---------------------------------------------------------------------------
function moneda(?float $v): string {
    return $v === null ? 'a confirmar' : 'Gs. ' . number_format($v, 0, ',', '.');
}

/* ===========================================================================
   EL AVISO AL EQUIPO  ·  rehecho el 13/11/2026
   ---------------------------------------------------------------------------
   Formato pedido por Jhamyl (correo del 04/11/2026, reenviado por Sergio). El
   anterior listaba los datos; este dice QUE HAY QUE HACER y pone arriba lo que
   se necesita para hacerlo. El orden no es estetico: es el orden en que se
   trabaja un pedido --que hago, esta pagado, a quien llamo, que lleva, como lo
   facturo, donde lo dejo--.

   SOLO SE ESCRIBE LO QUE TENEMOS. Dos cosas que pidio Jhamyl no estan: la
   franja horaria y quien recibe. No es que no se manden: el checkout no las
   pregunta, asi que no existen en ningun lado. Para ponerlas hay que agregar
   los campos a la pantalla de pagar primero.

   Tampoco va el numero de cotizacion de Odoo. Cuando este correo sale, el
   pedido todavia no entro a Odoo: lo sube el puente desde Apps Script hasta un
   minuto despues, y el numero recien existe ahi. Ponerlo obligaria a retener
   el aviso hasta que Odoo conteste, y un aviso que llega tarde por un dato
   accesorio es peor que un aviso sin ese dato.
   =========================================================================== */

/** El telefono como lo marca uno, y como lo entiende WhatsApp. */
function telefonoInternacional(string $tel): string {
    $d = preg_replace('/\D+/', '', $tel);
    if (strlen($d) === 10 && str_starts_with($d, '0')) return '595' . substr($d, 1);
    if (strlen($d) === 9  && $d[0] === '9')            return '595' . $d;
    if (str_starts_with($d, '595'))                    return $d;
    return $d;
}

/** Renglon con puntitos, como en el modelo que paso Jhamyl. */
function renglon(string $izq, string $der, int $ancho = 46): string {
    $falta = $ancho - mb_strlen($izq) - mb_strlen($der);
    return '  ' . $izq . ' ' . str_repeat('.', max(2, $falta)) . ' ' . $der;
}

/* QUE HAY QUE HACER CON ESTE PEDIDO. Sale del medio de pago y de la entrega,
   que son los dos unicos datos que cambian el trabajo que viene despues. */
function accionDelPedido(array $pe): string {
    $retira = in_array($pe['entrega'], ['retiro', 'salon'], true);
    $gym    = ($pe['entrega'] === 'gimnasio');
    if ($pe['pago'] === 'transferencia') {
        return 'Confirmar que la transferencia entro y despues '
             . ($retira ? 'preparar el pedido para que lo retiren' : 'coordinar la entrega');
    }
    if ($pe['pago'] === 'tarjeta') {
        if ($gym)    return 'Avisar al gimnasio que el pedido esta pago y va para alla';
        if ($retira) return 'Preparar el pedido para que lo retiren (hoy)';
        return 'Coordinar la entrega con el cliente (hoy)';
    }
    return $retira
        ? 'Confirmar el pedido con el cliente y prepararlo para el retiro'
        : 'Confirmar el pedido con el cliente y coordinar la entrega';
}

/* COMO ESTA EL PAGO. Con tarjeta queda a medias a proposito: cuando se escribe
   este texto Bancard todavia no contesto. La linea la completa
   bancard-confirmar.php cambiando esta misma frase por la definitiva, con el
   numero de autorizacion. Si ese reemplazo fallara, el correo sale igual y lo
   que dice sigue siendo cierto. */
const PAGO_ESPERANDO = '  Tarjeta - esperando la confirmacion de Bancard';

function bloquePago(array $pe): string {
    if ($pe['pago'] === 'tarjeta')       return PAGO_ESPERANDO;
    if ($pe['pago'] === 'transferencia') return '  Transferencia - FALTA confirmar que entro';
    return '  ' . ($pe['pagoLabel'] ?: 'A coordinar') . ' - se cobra al entregar';
}

/* EL ASUNTO DICE LO QUE HAY QUE SABER SIN ABRIR EL CORREO  ·  13/11/2026
   -------------------------------------------------------------------------
   Antes decia "Pedido web VIT-... - Nombre Apellido". Con la bandeja llena,
   eso obliga a abrir cada uno para saber cual esta pagado y cual no.
   Ahora: MEDIO - ESTADO - numero - total - como se entrega. Lo pidio Jhamyl
   asi y tiene razon: los cuatro datos con los que se decide cual se atiende
   primero entran en un renglon. */
function asuntoDelAviso(array $pe, bool $pagado = false): string {
    $medios = [
        'tarjeta'       => 'TARJETA',
        'transferencia' => 'TRANSFERENCIA',
        'efectivo'      => 'EFECTIVO',
    ];
    $medio = $medios[$pe['pago']] ?? mb_strtoupper($pe['pagoLabel'] ?: 'A COORDINAR');

    if ($pagado)                             $estado = 'PAGADO';
    elseif ($pe['pago'] === 'tarjeta')       $estado = 'ESPERANDO PAGO';
    elseif ($pe['pago'] === 'transferencia') $estado = 'A CONFIRMAR';
    else                                     $estado = 'A COBRAR';

    $comoLlega = ['retiro'    => 'Retiro',
                  'salon'     => 'Retiro en Casa Central',
                  'gimnasio'  => 'Gimnasio',
                  'domicilio' => 'Envio a domicilio'];
    $entrega = $comoLlega[$pe['entrega']] ?? 'Envio';

    return $medio . ' - ' . $estado . ' · ' . $pe['numero']
         . ' · ' . moneda($pe['total']) . ' · ' . $entrega;
}

function cuerpoTexto(array $pe): string {
    $c = $pe['cliente'];
    $nombre = trim($c['nombre'] . ' ' . $c['apellido']);
    $L = [];

    $L[] = 'ACCION';
    $L[] = '  ' . accionDelPedido($pe);
    $L[] = '';
    $L[] = 'PAGO';
    $L[] = bloquePago($pe);
    $L[] = '';
    $L[] = 'CONTACTAR';
    $L[] = '  ' . $nombre;
    if ($c['telefono']) {
        $L[] = '  ' . $c['telefono'];
        $L[] = '  https://wa.me/' . telefonoInternacional($c['telefono']);
    }
    if ($c['email']) $L[] = '  ' . $c['email'];
    $L[] = '';

    $L[] = 'PEDIDO ' . $pe['numero'] . '   (recibido ' . date('d/m/Y H:i') . ')';
    foreach ($pe['items'] as $it) {
        $izq = $it['cantidad'] . ' x ' . $it['nombre'];
        if (!empty($it['varianteTexto'])) $izq .= ' (' . $it['varianteTexto'] . ')';
        $L[] = renglon($izq, moneda($it['subtotal']));
    }
    $L[] = renglon('Subtotal', moneda($pe['subtotal']));
    /* El "ninguno" va escrito. Que falte la linea del descuento y que no haya
       descuento se ven igual, y el que lee tiene que adivinar cual de las dos
       es. Dicho, no hay nada que adivinar. */
    $L[] = renglon('Descuento / cupon',
        !empty($pe['cupon']) ? $pe['cupon'] . '  -' . moneda($pe['descuento']) : 'ninguno');
    if (!empty($pe['cuponRechazado'])) {
        $L[] = '  (!) Cupon NO aplicado: ' . $pe['cuponRechazado'];
    }
    $L[] = renglon('Comunidad', !empty($pe['gimnasioCupon']) ? $pe['gimnasioCupon'] : 'ninguna');
    $L[] = renglon('Envio', moneda($pe['envio']));
    $L[] = renglon('TOTAL', moneda($pe['total']));
    $L[] = '';

    /* LO QUE HACE FALTA PARA FACTURAR, JUNTO Y EN UN SOLO LUGAR. El CI/RUC ya
       lo pedimos en el checkout desde siempre; lo que faltaba era mandarlo, y
       por eso habia que ir a buscarlo a otro lado para armar la factura. */
    $L[] = 'FACTURA';
    $L[] = '  Nombre / Razon social: ' . $nombre;
    $L[] = '  CI / RUC: ' . ($c['documento'] ?: 'NO LO DEJO');
    if ($c['direccion']) $L[] = '  Direccion: ' . $c['direccion'];
    if ($c['telefono'])  $L[] = '  Telefono: ' . $c['telefono'];
    $L[] = '';

    $L[] = 'ENTREGA';
    $L[] = '  ' . ($pe['entregaLabel'] ?: $pe['entrega']);
    if (in_array($pe['entrega'], ['retiro', 'salon'], true)) {
        if ($c['local']) $L[] = '  Local: ' . $c['local'];
    } else {
        $donde = trim($c['direccion'] . ($c['ciudad'] ? ', ' . $c['ciudad'] : ''));
        if ($c['ciudad'])     $L[] = '  Ciudad: ' . $c['ciudad'];
        if ($c['direccion'])  $L[] = '  Direccion: ' . $c['direccion'];
        if ($c['referencia']) $L[] = '  Referencia: ' . $c['referencia'];
        /* El mapa se arma con la direccion que escribio el cliente. No siempre
           cae en el punto exacto --depende de como la escribio-- pero deja al
           repartidor en la cuadra, que es mas de lo que tenia. */
        if ($donde !== '') {
            $L[] = '  Mapa: https://www.google.com/maps/search/?api=1&query='
                 . rawurlencode($donde);
        }
    }

    return implode("\n", $L);
}

/* enviarMail() vive en api/correo.php desde el 21/10/2026: la necesita
   tambien el restablecimiento de contrasena. Ver ese archivo. */
require_once __DIR__ . '/correo.php';

/* ---------------------------------------------------------------------------
   CORREO DE CONFIRMACIÓN PARA EL CLIENTE (HTML)
   ---------------------------------------------------------------------------
   El diseño NO está acá: está en plantilla-correo.html, que es HTML común y se
   puede editar sin saber PHP. Esta función solo reemplaza lo que va entre
   llaves dobles.

   Se separó a propósito: así el correo se puede abrir en el navegador para ver
   cómo queda, cambiar un texto o un color no obliga a tocar código, y no hay
   riesgo de romper el PHP por editar el diseño.

   Si la plantilla no existe, devuelve cadena vacía y el correo sale igual en
   texto plano. Nunca deja al cliente sin confirmación.
   --------------------------------------------------------------------------- */
function cuerpoHtmlCliente(array $pe, array $cfg): string {
    $ruta = __DIR__ . '/plantilla-correo.html';
    if (!file_exists($ruta)) return '';
    $tpl = (string)@file_get_contents($ruta);
    if ($tpl === '') return '';

    /* EL COMENTARIO QUE DOCUMENTA LAS LLAVES SE VA ANTES DEL REEMPLAZO · 23/10/2026
       Arriba de la plantilla hay un comentario que lista {{NUMERO}}, {{FILAS}}
       y las demas para que se entienda que hace cada una. Como el reemplazo es
       un strtr sobre todo el archivo, tambien las llenaba ahi: cada correo
       salia con la tabla de productos y los datos del cliente duplicados
       dentro de un comentario invisible. Se borran solo los comentarios que
       contienen llaves, asi los que explican el diseno quedan y los
       condicionales de Outlook --<!--[if mso]-->-- no se tocan, porque no
       llevan llaves. */
    $tpl = (string)preg_replace_callback('/<!--.*?-->/s',
        fn($m) => strpos($m[0], '{{') === false ? $m[0] : '', $tpl);

    $e  = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
    $gs = fn($v) => $v === null ? 'a confirmar' : 'Gs. ' . number_format($v, 0, ',', '.');
    $cli = $pe['cliente'];

    // Filas de productos
    $filas = '';
    foreach ($pe['items'] as $it) {
        $variante = !empty($it['varianteTexto'])
            ? '<div style="color:#565C66;font-size:13px;margin-top:2px">' . $e($it['varianteTexto']) . '</div>'
            : '';
        $filas .=
            '<tr>' .
              '<td style="padding:12px 0;border-bottom:1px solid #E6E8EC;color:#16191D;font-size:15px">' .
                '<strong>' . (int)$it['cantidad'] . '&times;</strong> ' . $e($it['nombre']) . $variante .
              '</td>' .
              '<td style="padding:12px 0;border-bottom:1px solid #E6E8EC;text-align:right;white-space:nowrap;color:#16191D;font-size:15px">' .
                $e($gs($it['subtotal'])) .
              '</td>' .
            '</tr>';
    }

    // Entrega
    if (($pe['entrega'] ?? '') === 'retiro') {
        $entrega = '<strong>' . $e($pe['entregaLabel']) . '</strong>';
        if (!empty($cli['local'])) $entrega .= '<br>' . $e($cli['local']);
    } else {
        $entrega = '<strong>' . $e($pe['entregaLabel']) . '</strong><br>' .
                   $e($cli['direccion']) . '<br>' . $e($cli['ciudad']);
        if (!empty($cli['referencia'])) $entrega .= '<br><em>' . $e($cli['referencia']) . '</em>';
    }

    /* EL DESCUENTO TENIA QUE ESTAR EN EL HTML  ·  23/10/2026
       --------------------------------------------------------------------
       Lo vio Facundo en un correo que le llego: decia Subtotal 490.000,
       Envio 0 y Total 441.000. Los numeros no cerraban por 49.000, que era
       justo el 10% del cupon.

       La version en texto plano del correo si lo mostraba --y lo sigue
       mostrando-- pero la plantilla HTML no tenia el renglon, y el HTML es lo
       que ve cualquiera que abra el correo. Un comprobante cuyos numeros no
       suman parece un error o, peor, parece que estamos escondiendo algo.

       La fila entera se arma aca y no en la plantilla: cuando no hay cupon,
       no queda un renglon vacio ni un "Gs. 0" que no significa nada. */
    $filaDesc = '';
    $desc = (int)($pe['descuento'] ?? 0);
    if ($desc > 0) {
        $nombreCupon = $pe['cupon'] ? ' ' . $e($pe['cupon']) : '';
        $filaDesc =
            '<tr>' .
              '<td style="padding:0 0 4px;color:#1F7A3D;font-size:14px">Descuento' . $nombreCupon . '</td>' .
              '<td style="padding:0 0 4px;text-align:right;color:#1F7A3D;font-size:14px">&minus;' .
                $e($gs((float)$desc)) . '</td>' .
            '</tr>';
    }

    return strtr($tpl, [
        '{{NUMERO}}'   => $e($pe['numero']),
        '{{NOMBRE}}'   => $e($cli['nombre']),
        '{{FILAS}}'    => $filas,
        '{{SUBTOTAL}}' => $e($gs($pe['subtotal'])),
        '{{FILA_DESCUENTO}}' => $filaDesc,
        '{{ENVIO}}'    => $e($gs($pe['envio'])),
        '{{TOTAL}}'    => $e($gs($pe['total'])),
        '{{ENTREGA}}'  => $entrega,
        '{{PAGO}}'     => $e($pe['pagoLabel'] ?: 'A coordinar'),
        '{{WHATSAPP}}' => $e($cfg['whatsapp_link'] ?? '#'),
    ]);
}

$texto = cuerpoTexto($pedido);
$avisoEquipo = false;

/* --- EL AVISO DE LO QUE HAY QUE GESTIONAR  ·  12/11/2026 -------------------
   Dos pedidos de los que entran necesitan que alguien haga algo a mano: la
   transferencia --confirmar que la plata entro-- y el punto a punto
   --pedirlo--. El resto se despacha sin tramite.

   QUIEN ES ESE ALGUIEN NO SE ESCRIBE ACA. Era Osmar y desde el 16/12/2026 es
   Julia, y el sitio no se entero de ninguna de las dos cosas: la direccion
   sale de 'emails_gestion' en config.php. Esto es a proposito -- que cambie
   la persona no deberia ser un cambio de codigo.

   El aviso al equipo de abajo va a UNA casilla compartida y lleva todos los
   pedidos; este va aparte, solo con estos dos casos, a 'emails_gestion'. No
   se toca el otro: sacar al que gestiona de la casilla compartida es cosa del
   administrador del correo, no del sitio.

   EL PUNTO A PUNTO SE RECONOCE DE DOS FORMAS, porque hay dos caminos:
     sin cupon   'entrega' es 'gran-asuncion'
     con cupon   'entrega' queda en gimnasio/salon/domicilio y el valor se
                 copia en 'entregaCupon'; el que va por PaP es 'domicilio'
   El 'interior' NO es punto a punto: ese va con el delivery comun.

   Se decide con los ID, no con las etiquetas. La etiqueta la puede reescribir
   marketing desde el panel y el dia que diga "Envio a GA" esto se apagaria
   sin que nadie se entere. Es el mismo error que tuvo el puente con el PaP. */
$motivosGestion = [];
if ($pedido['pago'] === 'transferencia')  $motivosGestion[] = 'transferencia';
if ($pedido['entrega'] === 'gran-asuncion'
    || ($pedido['entregaCupon'] ?? '') === 'domicilio') $motivosGestion[] = 'punto a punto';

$asuntoGestion = $motivosGestion
    ? 'Gestionar ' . implode(' y ', $motivosGestion) . ' — pedido web ' . $numero
      . ' — ' . $cliente['nombre'] . ' ' . $cliente['apellido']
    : '';

/* Con tarjeta no sale ninguno de los dos correos todavia: ver la nota de
   $esTarjeta mas arriba. Los manda bancard-confirmar.php cuando el pago entra. */
foreach (($esTarjeta ? [] : (array)($cfg['emails_equipo'] ?? [])) as $dest) {
    $asunto = asuntoDelAviso($pedido);
    if (enviarMail($cfg, $dest, $asunto, $texto, $cliente['email'])) {
        $avisoEquipo = true;
    } else {
        anotarLog($carpeta, 'Falló el aviso al equipo (' . $dest . ') del pedido ' . $numero);
    }
}

/* El aviso de gestion sale por el mismo camino y con la misma espera: con
   tarjeta todavia no hay plata, asi que lo manda bancard-confirmar.php. */
if ($asuntoGestion !== '' && !$esTarjeta) {
    foreach ((array)($cfg['emails_gestion'] ?? []) as $dest) {
        if (!enviarMail($cfg, $dest, $asuntoGestion, $texto, $cliente['email'])) {
            anotarLog($carpeta, 'Falló el aviso de gestión (' . $dest . ') del pedido ' . $numero);
        }
    }
}

/* --- LOS CORREOS SE ESCRIBEN SIEMPRE; SOLO EL ENVIO ESPERA  ·  23/10/2026 ---
   Con tarjeta el pedido todavia no esta pagado, asi que estos correos no
   salen ahora. Pero armarlos ACA y no despues tiene una razon concreta: toda
   la informacion --los items con sus variantes, el cupon ya evaluado, la
   direccion, el total definitivo-- esta viva en este archivo y en ningun otro.
   Reconstruirla desde la confirmacion de Bancard significaria volver a leerla
   de algun lado y volver a equivocarse en los mismos lugares.

   Entonces se escriben igual y, si el pedido espera pago, se guardan en
   almacen/por-avisar/<numero>.json. Cuando Bancard confirme, lo unico que
   queda por hacer es mandarlos tal cual quedaron. */
$porAvisar = [];

if (!empty($cfg['avisar_cliente']) && $cliente['email'] !== '') {
    // Versión en texto plano: la misma información, para clientes de correo
    // que no muestran HTML. Va siempre junto con la versión con diseño.
    $cuerpoCliente =
        'Hola ' . $cliente['nombre'] . ",\n\n" .
        "Recibimos tu pedido. Un asesor te va a escribir por WhatsApp para confirmar\n" .
        "disponibilidad y coordinar la entrega.\n\n" .
        "IMPORTANTE: este correo no es un comprobante de pago. Tu pedido queda\n" .
        "confirmado cuando hablemos y acordemos el pago. Todavía no se cobró nada.\n\n" .
        $texto . "\n\n" .
        "Si algo no coincide, respondé este correo o escribinos por WhatsApp.\n\n" .
        "Vitalica — Representante exclusivo de Olimp Sport Nutrition en Paraguay\n" .
        "Los suplementos no sustituyen una alimentación equilibrada.\n";

    // El link de WhatsApp se arma acá para que el HTML no tenga que saber
    // de dónde sale el número.
    $cfgMail = $cfg;
    $waNum = preg_replace('/\D/', '', (string)($cfg['whatsapp'] ?? '595976383922'));
    $cfgMail['whatsapp_link'] = 'https://wa.me/' . $waNum . '?text=' .
        rawurlencode('Hola Vitalica! Consulto por mi pedido ' . $numero . '.');

    $htmlCliente = cuerpoHtmlCliente($pedido, $cfgMail);

    if ($esTarjeta) {
        $porAvisar['cliente'] = [
            'para'   => $cliente['email'],
            'asunto' => 'Tu pedido ' . $numero . ' — Vitalica',
            'texto'  => $cuerpoCliente,
            'html'   => $htmlCliente,
        ];
    } elseif (!enviarMail($cfgMail, $cliente['email'], 'Tu pedido ' . $numero . ' — Vitalica',
                          $cuerpoCliente, '', $htmlCliente)) {
        anotarLog($carpeta, 'Falló la copia al cliente del pedido ' . $numero);
    }
}

/* El aviso al equipo, guardado del mismo modo. */
if ($esTarjeta) {
    $porAvisar['equipo'] = [
        'para'   => array_values((array)($cfg['emails_equipo'] ?? [])),
        'asunto' => asuntoDelAviso($pedido, true),
        'texto'  => $texto,
        'responder' => $cliente['email'],
    ];

    /* Con tarjeta el unico motivo posible es el punto a punto: si pago con
       tarjeta, no pago por transferencia. Igual se arma con la misma lista de
       motivos y no a mano, para que el dia que entre un tercer motivo no haya
       que acordarse de este rincon. */
    if ($asuntoGestion !== '') {
        $porAvisar['gestion'] = [
            'para'   => array_values((array)($cfg['emails_gestion'] ?? [])),
            'asunto' => $asuntoGestion . ' (pagado con tarjeta)',
            'texto'  => $texto,
            'responder' => $cliente['email'],
        ];
    }

    $dirAvisos = $carpeta . '/por-avisar';
    if (!is_dir($dirAvisos)) @mkdir($dirAvisos, 0750, true);
    /* El nombre del archivo sale del numero de pedido, que es nuestro y tiene
       formato fijo. Igual se le sacan las barras y los puntos: un nombre de
       archivo armado con algo que vino de afuera es como se escapan de una
       carpeta, y aunque aca no venga de afuera, la costumbre vale. */
    $nombreAviso = preg_replace('/[^A-Za-z0-9\-]/', '', $numero);
    if ($nombreAviso !== '') {
        @file_put_contents($dirAvisos . '/' . $nombreAviso . '.json',
            json_encode($porAvisar, JSON_UNESCAPED_UNICODE));
    }
}

// ---------------------------------------------------------------------------
// 4) Odoo (viene apagado — ver la nota en config.ejemplo.php)
// ---------------------------------------------------------------------------
$odooOk = null;
if (!$esTarjeta && !empty($cfg['odoo']['activo'])) {
    try {
        require_once __DIR__ . '/odoo.php';
        $odooOk = odoo_crear_presupuesto($cfg['odoo'], $pedido);
        if ($odooOk === false) anotarLog($carpeta, 'Odoo rechazó el pedido ' . $numero);
    } catch (Throwable $e) {
        $odooOk = false;
        anotarLog($carpeta, 'Odoo falló en ' . $numero . ': ' . $e->getMessage());
    }
}

// ---------------------------------------------------------------------------
// 4) Anotarlo en la base, para que aparezca en "Mis pedidos"
// ---------------------------------------------------------------------------
//    El pedido sigue guardandose en el .jsonl de arriba, que es el original y
//    el que abre el equipo. Esto es un indice aparte: lo minimo para poder
//    listar los pedidos de alguien sin recorrer archivos mes por mes.
//
//    POR QUE VA ENVUELTO EN UN try QUE SE TRAGA TODO
//    Porque el pedido YA ESTA GUARDADO y el correo YA SALIO. Si la base
//    estuviera caida, dejar que reviente acá significaria devolverle un error
//    a alguien cuyo pedido si entro, y que probablemente lo vuelva a hacer.
//    Un pedido duplicado es peor que no verlo en "Mis pedidos".
//
//    cliente_id sale de la sesion, NO de lo que mande el navegador. Si viniera
//    del formulario, cualquiera podria mandar el id de otro y meterle un
//    pedido en la cuenta.
$enBase = false;
/* Con tarjeta, el id de esta fila es ADEMAS el numero de operacion que se le
   manda a Bancard: tiene que ser un entero, unico, y apuntar a algo que ya
   existe y que el cliente no eligio. El numero lindo --VIT-261023-1234-- es
   texto y no sirve para eso; se lo sigue viendo el cliente, pero Bancard ve
   este id. Ver api/bancard-pagar.php. */
$pedidoId = 0;
try {
    require_once __DIR__ . '/clientes.php';

    $quien = clientes_actual();
    $resumen = [];
    foreach ($items as $it) {
        $resumen[] = (int)($it['cantidad'] ?? 1) . ' x ' . (string)($it['nombre'] ?? '');
    }

    db_consulta(
        /* odoo_estado = 'pendiente' entra acá y no por omisión de la columna:
           el valor por omisión es '' justamente para que los pedidos viejos no
           se manden a Odoo cuando la columna se crea. Lo que hace que un
           pedido entre en la cola es haber pasado por este INSERT. */
        'INSERT INTO pedidos (numero, cliente_id, email, total, estado, resumen,
                              odoo_estado, creado)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
            $numero,
            $quien ? (int)$quien['id'] : null,
            // El correo se guarda igual aunque no haya cuenta: si esa persona
            // se registra despues con el mismo correo, sus pedidos viejos
            // aparecen solos.
            mb_strtolower($cliente['email']),
            (int)round((float)($pedido['total'] ?? 0)),
            /* 'esperando-pago' es lo que lo mantiene fuera de todo hasta que
               Bancard confirme. bancard-confirmar.php lo pasa a 'pagado' o a
               'rechazado' segun como venga el aviso. */
            $esTarjeta ? 'esperando-pago' : 'nuevo',
            mb_substr(implode(' · ', $resumen), 0, 2000),
            /* Y vacio, no 'pendiente': vacio significa "no entra en la cola".
               Lo pone en 'pendiente' la confirmacion del pago, y recien ahi
               el pedido viaja a Odoo. */
            $esTarjeta ? '' : 'pendiente',
            db_ahora(),
        ]);
    $pedidoId = db_ultimo_id();
    $enBase = true;
} catch (Throwable $e) {
    anotarLog($carpeta, 'No se pudo indexar ' . $numero . ' en la base: ' . $e->getMessage());
}

// ---------------------------------------------------------------------------
// Respuesta — siempre ok. El cliente sigue a WhatsApp pase lo que pase.
// ---------------------------------------------------------------------------
echo json_encode([
    'ok'       => true,
    'numero'   => $numero,
    'guardado' => $guardado,
    'avisado'  => $avisoEquipo,
    'odoo'     => $odooOk,
    'enBase'   => $enBase,
    /* Para el checkout cuando se paga con tarjeta: con este id le pide a
       api/bancard-pagar.php que abra el pago. Si la base fallo viene en 0 y
       el checkout tiene que avisar que no se puede pagar con tarjeta ahora
       --no mandarlo igual, que seria cobrar sin pedido al que atribuirlo. */
    'pedidoId'   => $pedidoId,
    'esperaPago' => $esTarjeta,
], JSON_UNESCAPED_UNICODE);
