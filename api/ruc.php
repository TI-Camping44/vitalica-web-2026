<?php
/* ============================================================================
   VITALICA — api/ruc.php  ·  ¿ESTE RUC YA ES CLIENTE?
   ----------------------------------------------------------------------------
   Lo llama el formulario de registro y el checkout cuando alguien termina de
   escribir un RUC. Si está en la copia de Odoo, devuelve razón social, ciudad
   y dirección para que el formulario se complete solo.

       GET api/ruc.php?ruc=80012345-6
       → {"ok":true,"hay":true,"nombre":"...","ciudad":"...","direccion":"..."}
       → {"ok":true,"hay":false}

   POR QUÉ ESTO TIENE TOPE Y REGISTRO
   ----------------------------------
   En el momento en que esto contesta, quien pregunta es un desconocido: está
   en el formulario de registro, todavía no tiene cuenta. Si devolviera todo y
   sin límite, la web sería un buscador de clientes de Vitalica: se escriben
   RUC en serie y sale la cartera entera. Los RUC no son secretos, están
   impresos en cada factura.

   Las tres reglas que lo hacen aceptable:

     1. SOLO RUC, NUNCA CÉDULA. La copia ni siquiera tiene las cédulas: se
        descartan al generarla (ver herramientas/sync-clientes.php). Un RUC es
        una empresa; una cédula es una persona.

     2. SOLO LO COMERCIAL. Razón social, ciudad y dirección: lo que la empresa
        tiene impreso en su propia factura. Email y teléfono no están en la
        copia, así que no pueden salir de acá ni por error.

     3. TOPE Y REGISTRO. Cinco consultas por hora por IP. Un cliente usa una.
        Quien barre RUC choca con el tope en el primer minuto, y queda anotado.

   Si alguna vez se destraba la salida a Odoo, lo único que cambia es de dónde
   sale el dato: las tres reglas siguen valiendo igual.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
/* Que no quede cacheada ni en el navegador ni en un intermedio: la respuesta
   depende de quién pregunta y cuántas veces preguntó. */
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

/* DOS TOPES, Y EL QUE IMPORTA ES EL DIARIO  ·  15/10/2026
   ---------------------------------------------------------------------------
   El de por hora es para que nadie dispare en ráfaga. Se probó con cinco y era
   demasiado poco: alguien que se equivoca en un dígito, corrige, y después
   vuelve en el checkout, ya gastó tres o cuatro sin hacer nada raro.

   El de por día es el que de verdad frena un barrido, y se agregó cuando la
   copia pasó a incluir a las personas físicas. Solo con el tope por hora,
   alguien paciente saca 480 fichas por día y en once días tiene la base. Con
   60 por día son tres meses desde la misma IP, cada consulta escrita con IP y
   RUC en ruc-consultas.log.

   Un cliente de verdad usa una o dos por visita. Nunca va a ver estos números. */
const RUC_POR_HORA = 20;
const RUC_POR_DIA  = 60;

function ruc_responder(array $d, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}

/* LA HORA DEL REGISTRO, EN HORA DE ACÁ  ·  30/10/2026
   ---------------------------------------------------------------------------
   Esto decía date('c'), y el servidor corre en UTC: cada línea quedaba
   anotada tres horas adelantada. Es el mismo error que el 29/10 hizo que un
   corte de cobros dijera que un pago de las 18:52 había entrado a las 21:52.

   Un registro que se mira cuando algo anduvo mal es justo donde la hora tiene
   que estar bien: si alguien barre RUC a las once de la noche, estas líneas
   son la única forma de saber cuándo fue. */
function ruc_cuando(): string
{
    try {
        return (new DateTimeImmutable('now', new DateTimeZone('America/Asuncion')))->format('c');
    } catch (Throwable $e) {
        return date('c');
    }
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    ruc_responder(['ok' => false, 'error' => 'metodo'], 405);
}

/* --- El RUC que preguntan --------------------------------------------------
   Se normaliza igual que al generar la copia; si no tiene forma de RUC, se
   contesta "no hay" sin mirar nada ni gastar una consulta del tope. Una cédula
   cae acá y se va sin tocar el archivo.
   --------------------------------------------------------------------------- */
$pedido = (string)($_GET['ruc'] ?? '');
$pedido = preg_replace('/[^0-9\-]/', '', strtoupper(trim($pedido)));

/* Dos formas válidas, y el índice que se usa depende de cuál llegó:

     80003723-5  → RUC con guión, se busca en 'rucs'
     4696950     → cédula pelada, se busca en 'ci'

   La cédula entra porque un unipersonal tiene RUC igual a su cédula más el
   verificador, y en el formulario elige "Cédula" y escribe el número sin
   guión. Sin esto, la mitad de los clientes elige la opción que no encuentra
   nada. */
$ruc   = '';
$clave = '';
$indice = '';

if (preg_match('/^(\d{5,10})-(\d)$/', $pedido, $m)) {
    $ruc    = $m[1] . '-' . $m[2];
    $clave  = $ruc;
    $indice = 'rucs';
} elseif (preg_match('/^\d{5,10}$/', $pedido)) {
    $ruc    = $pedido;
    $clave  = $pedido;
    $indice = 'ci';
} else {
    ruc_responder(['ok' => true, 'hay' => false]);
}

/* EL DÍGITO PEGADO AL NÚMERO  ·  03/11/2026
   ---------------------------------------------------------------------------
   El primer cliente real que facturó por la web escribió su RUC como lo tiene
   en la constancia: 801352614, de corrido. Eso llega acá con forma de cédula
   de nueve dígitos: ni la copia de clientes ni el padrón lo encuentran, y
   aguas abajo se le termina calculando un verificador a un número que ya lo
   traía.

   El arreglo de verdad está en el formulario, que ahora lo separa antes de
   mandarlo. Esto es la red de abajo: vale para los otros formularios que
   consultan este mismo endpoint y para cualquier cosa que lo llame mañana.

   VA ACÁ Y NO MÁS ABAJO. La primera versión lo puso después de buscar el
   cliente en la copia de Odoo, y llegaba tarde: esa búsqueda ya se había
   hecho con la clave equivocada. Se normaliza apenas se interpreta el pedido,
   antes de buscar nada.

   Dos señales, y tienen que darse las dos: más de 8 dígitos --los 896.332 RUC
   del padrón tienen exactamente 8 de base, ninguno nueve-- y que el último sea
   el verificador válido del resto. */
function ruc_dv_calculado(string $base): int
{
    $total = 0; $k = 2;
    for ($i = strlen($base) - 1; $i >= 0; $i--) {
        if ($k > 11) $k = 2;
        $total += (int)$base[$i] * $k;
        $k++;
    }
    $r = $total % 11;
    return ($r === 0 || $r === 1) ? 0 : 11 - $r;
}

if ($indice === 'ci' && strlen($clave) > 8) {
    $sinUltimo = substr($clave, 0, -1);
    if ((string)ruc_dv_calculado($sinUltimo) === substr($clave, -1)) {
        /* Era un RUC entero. Se reinterpreta como tal: así lo encuentran las
           dos búsquedas y el verificador que se devuelve es el suyo, no uno
           calculado sobre un número que no existe. */
        $ruc    = $sinUltimo . '-' . substr($clave, -1);
        $clave  = $ruc;
        $indice = 'rucs';
    }
}

/* --- Dónde anotar ----------------------------------------------------------
   La misma carpeta donde ya viven los pedidos: está fuera de public_html y con
   permisos resueltos. Si no se puede escribir, se sigue igual: quedarse sin
   autocompletado porque falló un log sería peor que el log.
   --------------------------------------------------------------------------- */
$cfgArchivo = __DIR__ . '/config.php';
$cfg = is_readable($cfgArchivo) ? (require $cfgArchivo) : [];
$carpeta = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');

$ip = (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');

/* --- El tope ---------------------------------------------------------------
   Un archivo por IP con las marcas de tiempo de la última hora. Mismo mecanismo
   que usa api/pedido.php, que viene andando sin problemas.
   --------------------------------------------------------------------------- */
$ahora  = time();
$ritmo  = $carpeta . '/ritmo-ruc-' . substr(sha1($ip), 0, 16) . '.txt';
$marcas = [];

/* Se guardan las marcas del último día, no de la última hora: con las del día
   se calculan los dos topes del mismo archivo. Son 60 números como mucho. */
if (is_file($ritmo)) {
    $marcas = array_values(array_filter(
        explode(',', (string)@file_get_contents($ritmo)),
        fn($t) => is_numeric($t) && ($ahora - (int)$t) < 86400
    ));
}

$ultimaHora = count(array_filter($marcas, fn($t) => ($ahora - (int)$t) < 3600));

if ($ultimaHora >= RUC_POR_HORA || count($marcas) >= RUC_POR_DIA) {
    @file_put_contents($carpeta . '/ruc-consultas.log',
        ruc_cuando() . " · $ip · $ruc · TOPE ("
        . ($ultimaHora >= RUC_POR_HORA ? 'por hora' : 'por día') . ")\n",
        FILE_APPEND | LOCK_EX);
    ruc_responder(['ok' => false, 'error' => 'tope',
                   'mensaje' => 'Probaste varias veces. Cargá los datos a mano y seguí.'], 429);
}

$marcas[] = (string)$ahora;
@file_put_contents($ritmo, implode(',', $marcas), LOCK_EX);

/* --- La copia --------------------------------------------------------------
   Desde el 19/10/2026 la trae Apps Script solo, todos los días, y se guarda
   como JSON fuera de public_html. Antes la generaba Facundo en su máquina y
   la subía; mientras existan las dos, api/datos-fuente.php decide cuál usar.

   Si no hay ninguna, no es un error que haya que mostrarle a nadie: el
   formulario simplemente no se autocompleta.
   --------------------------------------------------------------------------- */
require_once __DIR__ . '/datos-fuente.php';
$datos = fuente_clientes();

if (!$datos) {
    @file_put_contents($carpeta . '/ruc-consultas.log',
        ruc_cuando() . " · $ip · $ruc · SIN COPIA\n", FILE_APPEND | LOCK_EX);
    ruc_responder(['ok' => true, 'hay' => false]);
}

$fila = $datos[$indice][$clave] ?? null;

/* Si escribió la cédula pelada y no está en ese índice, puede ser una empresa
   cuyo RUC empieza con ese número. No cuesta nada mirar. */
if (!$fila && $indice === 'ci' && is_array($datos)) {
    foreach (['-0','-1','-2','-3','-4','-5','-6','-7','-8','-9'] as $v) {
        if (isset($datos['rucs'][$clave . $v])) { $fila = $datos['rucs'][$clave . $v]; break; }
    }
}

/* --- Y SI NO ES CLIENTE, EL PADRÓN DE LA DNIT  ·  30/10/2026 ---------------
   ---------------------------------------------------------------------------
   Hasta hoy la respuesta terminaba acá: si el RUC no estaba entre los 8.555
   contactos de Odoo, no se autocompletaba nada. La queja fue literal: "¿por
   qué si es un RUC que no está en Odoo no autocompleta?". Y tenía razón: el
   que todavía no es cliente es justo el que queremos que compre.

   Ahora se mira el listado público de la DNIT —896 mil RUC activos, con razón
   social y dígito verificador— que vive en dos archivos al lado de la copia de
   Odoo. Ver api/padron-ruc.php.

   SE INTENTÓ PRIMERO POR ODOO Y NO SE PUDO. Odoo tiene un botón "Obtener
   nombre DNIT" que hace exactamente esto. Se investigó el 30/10/2026: pide el
   certificado digital de firma electrónica desbloqueado con su contraseña, y
   además habría que pasar por el puente de Apps Script, que tarda entre 4 y 14
   segundos. Guardar la contraseña de la llave que firma las facturas para
   completar un campo de un formulario no se justifica. El padrón tarda 0,2 ms.

   NO ES LO MISMO QUE SER CLIENTE, Y LA RESPUESTA LO DICE. Del padrón salen
   solo el nombre y el dígito: ciudad y dirección no están ahí, y 'especial' es
   false porque un precio acordado solo existe si hay ficha en Odoo. Por eso
   viaja 'fuente', y la pantalla puede decir una cosa a un cliente y otra a
   quien todavía no lo es.

   SOBRE LA PRIVACIDAD. El padrón incluye personas físicas, no solo empresas.
   Pero es un listado que la DNIT publica para que cualquiera se lo descargue
   entero: acá no se revela nada que no esté ya disponible. Los topes por IP y
   el registro de más arriba siguen valiendo igual, y son los que impiden que
   esto se use para barrer.
   --------------------------------------------------------------------------- */
require_once __DIR__ . '/padron-ruc.php';

/* La llave del padrón es el número sin el verificador. */
$base = $indice === 'rucs' ? explode('-', $clave)[0] : $clave;

$delPadron = !$fila ? padron_buscar($carpeta, $base) : null;

/* EL DÍGITO VERIFICADOR, TAMBIÉN PARA LOS QUE SÍ SON CLIENTES.
   La copia de Odoo guarda el RUC con guión —"80003723-5"— así que de ahí sale
   solo. Pero quien eligió "Cédula" se buscó por el número pelado y no hay de
   dónde sacarlo: para ese caso se mira el padrón, que cuesta 0,2 ms. Así el
   cuadrito del verificador se completa siempre que se pueda. */
$dv = '';
if ($fila) {
    if ($indice === 'rucs' && strpos($clave, '-') !== false) {
        $dv = substr($clave, strpos($clave, '-') + 1);
    } else {
        $enPadron = padron_buscar($carpeta, $base);
        if ($enPadron) $dv = $enPadron['dv'];
    }
} elseif ($delPadron) {
    $dv = $delPadron['dv'];
}

@file_put_contents($carpeta . '/ruc-consultas.log',
    ruc_cuando() . " · $ip · $ruc · "
    . ($fila ? 'cliente' : ($delPadron ? 'padrón DNIT' : 'no existe')) . "\n",
    FILE_APPEND | LOCK_EX);

if (!$fila && !$delPadron) ruc_responder(['ok' => true, 'hay' => false]);

if (!$fila) {
    ruc_responder([
        'ok'        => true,
        'hay'       => true,
        'nombre'    => $delPadron['nombre'],
        /* El número YA NORMALIZADO. Si llegó con el verificador pegado, acá
           sale la base sola y el formulario puede corregir su cuadrito. */
        'ruc'       => $base,
        'dv'        => $dv,
        'ciudad'    => '',
        'direccion' => '',
        'especial'  => false,
        'fuente'    => 'dnit',
    ]);
}

/* Se nombran los campos uno por uno y no se devuelve $fila entera. Si algún día
   alguien agrega el teléfono a la copia, acá no sale solo.

   EL PRECIO ESPECIAL VIAJA COMO UN SÍ O UN NO  ·  19/10/2026
   ---------------------------------------------------------------------------
   Pidieron que si el RUC ya es cliente con lista asignada, la web le muestre
   su precio. La lista está en la copia —Diego Kemper tiene Retail 3— y sale
   devolverla gratis. No se devuelve, y el motivo es concreto:

   un RUC está impreso en todas las facturas de esa empresa. Si escribirlo
   alcanza para ver su precio, cualquiera escribe el RUC de un comercio
   conocido y se lleva la tabla de precios de Vitalica. Y si el checkout
   además se lo aplica, no lo mira: COMPRA a ese precio. Un número que está
   en cualquier factura se convierte en un descuento del 30%.

   Tampoco viaja el NOMBRE de la lista: "Retail 3" ya dice que es el mejor
   precio de los tres.

   Entonces viaja un booleano. Con eso la web le puede decir "tenés precio
   especial, entrá a tu cuenta" —que es cierto, es útil, y lo lleva al lugar
   donde sí se le puede mostrar el número porque ahí demostró quién es. */
ruc_responder([
    'ok'        => true,
    'hay'       => true,
    'nombre'    => (string)($fila['n'] ?? ''),
    'ruc'       => $base,
    'dv'        => $dv,
    'ciudad'    => (string)($fila['c'] ?? ''),
    'direccion' => (string)($fila['d'] ?? ''),
    'especial'  => trim((string)($fila['l'] ?? '')) !== '',
    'fuente'    => 'clientes',
]);
