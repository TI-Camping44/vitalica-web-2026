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
        $pedido['descuento'] = (int)floor($pedido['subtotal'] * cupones_gym_porcentaje($codigoCupon) / 100);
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

function cuerpoTexto(array $pe): string {
    $L = [];
    $L[] = 'PEDIDO ' . $pe['numero'];
    $L[] = 'Recibido: ' . date('d/m/Y H:i');
    $L[] = '';
    $L[] = 'PRODUCTOS';
    foreach ($pe['items'] as $it) {
        $linea = '  ' . $it['cantidad'] . ' x ' . $it['nombre'];
        if (!empty($it['varianteTexto'])) $linea .= ' (' . $it['varianteTexto'] . ')';
        $L[] = $linea . '   ' . moneda($it['subtotal']);
    }
    $L[] = '';
    $L[] = 'Subtotal: ' . moneda($pe['subtotal']);
    if (!empty($pe['cupon'])) {
        $L[] = 'Cupón ' . $pe['cupon'] . ': -' . moneda($pe['descuento']);
    }
    if (!empty($pe['cuponRechazado'])) {
        $L[] = 'Cupón NO aplicado: ' . $pe['cuponRechazado'];
    }
    $L[] = 'Envio:    ' . moneda($pe['envio']);
    $L[] = 'TOTAL:    ' . moneda($pe['total']);
    $L[] = '';
    $L[] = 'CLIENTE';
    $L[] = '  ' . $pe['cliente']['nombre'] . ' ' . $pe['cliente']['apellido'];
    $L[] = '  WhatsApp: ' . $pe['cliente']['telefono'];
    if ($pe['cliente']['email']) $L[] = '  Email: ' . $pe['cliente']['email'];
    $L[] = '';
    $L[] = 'ENTREGA';
    $L[] = '  ' . ($pe['entregaLabel'] ?: $pe['entrega']);
    if ($pe['entrega'] === 'retiro') {
        if ($pe['cliente']['local']) $L[] = '  Local: ' . $pe['cliente']['local'];
    } else {
        if ($pe['cliente']['ciudad'])     $L[] = '  Ciudad: ' . $pe['cliente']['ciudad'];
        if ($pe['cliente']['direccion'])  $L[] = '  Direccion: ' . $pe['cliente']['direccion'];
        if ($pe['cliente']['referencia']) $L[] = '  Referencia: ' . $pe['cliente']['referencia'];
    }
    if ($pe['pagoLabel']) {
        $L[] = '';
        $L[] = 'FORMA DE PAGO';
        $L[] = '  ' . $pe['pagoLabel'];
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

/* Con tarjeta no sale ninguno de los dos correos todavia: ver la nota de
   $esTarjeta mas arriba. Los manda bancard-confirmar.php cuando el pago entra. */
foreach (($esTarjeta ? [] : (array)($cfg['emails_equipo'] ?? [])) as $dest) {
    $asunto = 'Pedido web ' . $numero . ' — ' . $cliente['nombre'] . ' ' . $cliente['apellido'];
    if (enviarMail($cfg, $dest, $asunto, $texto, $cliente['email'])) {
        $avisoEquipo = true;
    } else {
        anotarLog($carpeta, 'Falló el aviso al equipo (' . $dest . ') del pedido ' . $numero);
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
        'asunto' => 'Pedido web ' . $numero . ' — ' . $cliente['nombre'] . ' ' . $cliente['apellido']
                  . ' (pagado con tarjeta)',
        'texto'  => $texto,
        'responder' => $cliente['email'],
    ];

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
