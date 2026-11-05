<?php
/* ============================================================================
   VITALICA — api/cupon.php  ·  ¿VALE ESTE CÓDIGO?
   ----------------------------------------------------------------------------
   Lo llama el checkout cuando alguien escribe un cupón y aprieta "Aplicar".

       GET api/cupon.php?codigo=VERANO20&subtotal=450000
       → {"ok":true,"codigo":"VERANO20","descuento":90000,"etiqueta":"20%"}
       → {"ok":false,"error":"vencido","mensaje":"Ese cupón ya venció."}

   La cuenta la hace api/cupones.php, que es el mismo archivo que usa
   api/pedido.php al guardar. Lo que se muestra acá y lo que queda en el pedido
   salen del mismo lugar.

   TOPE, PORQUE ESTO TAMBIÉN SE PUEDE ADIVINAR
   -------------------------------------------
   Un cupón es un código corto. Sin tope, alguien prueba VERANO10, VERANO15,
   VERANO20, NAVIDAD... hasta encontrar uno. Treinta intentos por hora por IP:
   quien tiene su código lo escribe una vez, y quien está probando se queda sin
   turnos enseguida. Los intentos fallidos quedan anotados.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

require_once __DIR__ . '/cupones.php';
/* clientes.php es quien sabe si hay una sesión abierta y con qué lista. Se
   incluye para que cupones_bloqueado_por_lista() pueda preguntarlo: sin esto
   la función se da por vencida y deja pasar el cupón. */
require_once __DIR__ . '/clientes.php';

const CUPON_POR_HORA = 30;

function cupon_responder(array $d, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    cupon_responder(['ok' => false, 'error' => 'metodo'], 405);
}

$codigo   = cupones_limpiar((string)($_GET['codigo'] ?? ''));
$subtotal = (int)($_GET['subtotal'] ?? 0);

/* Quién pregunta, para el "uno por persona". El checkout los manda desde los
   campos que la persona ya llenó —los dos son obligatorios y están más arriba
   en el formulario—, así que el aviso llega mientras todavía está en la
   pantalla y no cuando el pedido ya salió por WhatsApp.

   api/pedido.php vuelve a hacer esta misma verificación al guardar: lo que
   llega acá es lo que el navegador dice, y el navegador se edita. */
$documento = (string)($_GET['documento'] ?? '');
$email     = (string)($_GET['email'] ?? '');

if ($codigo === '') {
    cupon_responder(['ok' => false, 'error' => 'vacio', 'mensaje' => 'Escribí un código.']);
}

/* NO SE SUMAN DOS DESCUENTOS  ·  21/10/2026
   ---------------------------------------------------------------------------
   Antes del tope y antes de mirar el código: a quien ya tiene precios
   acordados se le dice que no, y ni siquiera se le gasta un intento de los
   treinta por hora. No está haciendo nada raro --probablemente le pasaron el
   código de su gimnasio sin saber que ya tiene lista-- así que no corresponde
   tratarlo como a alguien que anda adivinando códigos. */
/* El documento va: el checkout ya lo manda para el "uno por persona", y es el
   mismo con el que se comprueba la lista. */
$bloqueo = cupones_bloqueado_por_lista($documento);
if ($bloqueo !== '') {
    cupon_responder(['ok' => false, 'error' => 'ya_tiene_precio', 'mensaje' => $bloqueo]);
}

/* --- El tope, por IP ------------------------------------------------------- */
$cfgArchivo = __DIR__ . '/config.php';
$cfg = is_readable($cfgArchivo) ? (require $cfgArchivo) : [];
$carpeta = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');

$ip     = (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
$ahora  = time();
$ritmo  = $carpeta . '/ritmo-cupon-' . substr(sha1($ip), 0, 16) . '.txt';
$marcas = [];

if (is_file($ritmo)) {
    $marcas = array_values(array_filter(
        explode(',', (string)@file_get_contents($ritmo)),
        fn($t) => is_numeric($t) && ($ahora - (int)$t) < 3600
    ));
}

if (count($marcas) >= CUPON_POR_HORA) {
    @file_put_contents($carpeta . '/cupones.log',
        date('c') . " · $ip · $codigo · TOPE\n", FILE_APPEND | LOCK_EX);
    cupon_responder(['ok' => false, 'error' => 'tope',
                     'mensaje' => 'Probaste varias veces. Esperá un rato o escribinos.'], 429);
}

$marcas[] = (string)$ahora;
@file_put_contents($ritmo, implode(',', $marcas), LOCK_EX);

/* --- ¿ES UN CUPÓN DE GIMNASIO?  ·  21/10/2026 ------------------------------
   Se mira ANTES que la tabla de cupones, porque estos no están ahí: viven en
   Odoo y bajan por el sync. El 10% se calcula igual, sobre el subtotal, que en
   la web son solo productos —el envío va aparte—, que es justo lo que pide el
   flujo de Odoo: "el 10% es sobre los productos, el delivery no se descuenta".

   Además devuelve el gimnasio y las tres formas de entrega con su costo. Esas
   tres son las de Odoo (x_studio_entrega_cupon) y no las del sitio: un cupón
   de gimnasio no puede combinarse con "envío al interior", porque los catorce
   gimnasios están en Gran Asunción.

   Los Gs. 30.000 del envío a domicilio son el servicio PaP —Punto a Punto— que
   es el que Odoo carga en ese caso. Sale de la configuración y no escrito acá,
   para que se pueda cambiar sin tocar código.
   --------------------------------------------------------------------------- */
$gimnasio = cupones_gym($codigo);
if ($gimnasio !== '') {
    /* ¿Es de staff y quien pregunta está habilitado?  ·  05/11/2026
       Va antes de calcular nada: si no puede usarlo, el número no importa.
       api/pedido.php vuelve a preguntar lo mismo al guardar, porque esto
       llega del navegador y el navegador se edita. */
    $vedado = cupones_staff_bloqueado($codigo, $documento);
    if ($vedado !== '') {
        @file_put_contents($carpeta . '/cupones.log',
            date('c') . " · $ip · $codigo · STAFF-NO-HABILITADO
", FILE_APPEND | LOCK_EX);
        cupon_responder(['ok' => false, 'error' => 'staff', 'mensaje' => $vedado]);
    }

    $pap = (int)($cfg['envio_pap'] ?? 30000);
    /* El porcentaje lo manda Odoo por el sync: 10 los de convenio, 15 los de
       staff. Estaba escrito acá como 0.10 y con dos valores distintos eso
       obliga a tocar código cada vez que cambie uno. */
    $pct  = cupones_gym_porcentaje($codigo);
    $desc = (int)floor($subtotal * $pct / 100);

    cupon_responder([
        'ok'        => true,
        'codigo'    => strtoupper($codigo),
        'descuento' => $desc,
        'etiqueta'  => $pct . '%',
        /* 'gym' es la bandera que el checkout mira para cambiar las opciones
           de entrega. Sin ella trataría este cupón como cualquier otro. */
        'gym'       => true,
        'gimnasio'  => $gimnasio,
        /* El checkout lo usa para decirlo en pantalla: un 15% que aparece sin
           explicación se lee como un error de cuenta. */
        'staff'     => cupones_gym_es_staff($codigo),
        'entregas'  => [
            /* "Lo retirás del gym" y no "lo dejamos en el gimnasio" · 29/10/2026
               Dice quién hace qué. La frase anterior contaba lo que hacemos
               nosotros; esta le dice a la persona lo que tiene que hacer ella,
               que es ir a buscarlo. Pedido de marketing. */
            ['valor' => 'gimnasio', 'texto' => 'En mi gimnasio (' . $gimnasio . ')',
             'detalle' => 'Lo retirás del gym · sin costo de envío', 'costo' => 0],
            ['valor' => 'salon',    'texto' => 'Retiro en Casa Central',
             /* "cuando te avisamos" era una promesa: compromete a escribir en
                todos los retiros. Si alguien pasa y nadie le escribio, el
                sitio quedo debiendo algo. Ver el mismo cambio en checkout.js. */
             'detalle' => 'Pasás a buscarlo por Casa Central', 'costo' => 0],
            /* "Lo llevamos a donde estés" y no "Delivery Punto a Punto"
               · 29/10/2026. Punto a Punto es el nombre del proveedor del
               flete: le dice algo a logística y nada al cliente, que lo que
               quiere saber es si se lo llevan. Pedido de marketing. */
            ['valor' => 'domicilio','texto' => 'A mi dirección',
             'detalle' => 'Lo llevamos a donde estés', 'costo' => $pap],
        ],
    ]);
}

/* --- La respuesta ---------------------------------------------------------- */
$r = cupones_evaluar($codigo, $subtotal, $documento, $email);

/* Solo se anotan los que fallan: los que andan ya quedan en el pedido. Un
   archivo lleno de "VERANO20 ok" no le sirve a nadie; uno con cincuenta
   códigos distintos fallando desde la misma IP, sí. */
if (empty($r['ok'])) {
    @file_put_contents($carpeta . '/cupones.log',
        date('c') . " · $ip · $codigo · " . (string)$r['error'] . "\n",
        FILE_APPEND | LOCK_EX);
}

cupon_responder($r);
