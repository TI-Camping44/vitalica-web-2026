<?php
/* ============================================================================
   VITALICA — api/guardar-sitio.php  ·  PUBLICAR LA CONFIGURACIÓN DEL SITIO
   ----------------------------------------------------------------------------
   Recibe lo que armó el panel de administrador y lo deja publicado para
   todos los visitantes.

   QUÉ PROBLEMA RESUELVE
   ---------------------
   El panel guardaba en localStorage, o sea en la memoria del navegador de
   quien lo usaba. Los cambios se veían en esa computadora y en ninguna otra:
   el resto del mundo seguía viendo el sitio como estaba. Por eso el panel
   decía DEMO.

   Para publicar de verdad había que tocar Exportar, mandarle el archivo a
   quien programa y esperar a que lo suba. Es exactamente la dependencia que
   habíamos sacado del blog y que acá seguía.

   DÓNDE QUEDA GUARDADO, Y POR QUÉ EN DOS LADOS
   --------------------------------------------
     api/almacen/overrides.json       el original. Es el que se edita.
     assets/js/data-overrides.js      lo que lee el sitio. Se regenera solo.

   Es el mismo criterio que el blog. El sitio podría leer el JSON con una
   consulta, pero entonces cada página dependería de que PHP conteste antes
   de poder dibujarse, y si el servidor tarda, el visitante ve el sitio sin
   configurar durante un instante. Escribiendo también el .js, la
   configuración viaja como un archivo estático más.

   DOS CAPAS, Y EL ORDEN IMPORTA
   -----------------------------
     1. Lo PUBLICADO (este archivo)   lo ve todo el mundo
     2. Lo LOCAL (localStorage)       lo ve solo quien está probando

   Se aplica primero lo publicado y después lo local, así quien está
   configurando ve sus cambios sin guardar por encima de lo que ya está
   publicado. "Restablecer" borra solo la capa local: nunca despublica.
   ============================================================================ */

/* ⚠️ ESTE ARCHIVO NO PUEDE LLAMARSE config-ALGO.php
   ----------------------------------------------------------------------------
   Se llamaba api/config-sitio.php y el servidor lo bloqueaba. No PHP: Apache,
   antes de ejecutar nada, con un 403 de cuerpo vacío.

   Cómo se descubrió (2/10/2026): pidiendo por HTTP un archivo que NO EXISTE.
     api/config-inventado.php  ->  403     (si fuera inexistente, sería 404)
     api/sitio-config.php      ->  404
   O sea que el bloqueo es por el NOMBRE, y engancha todo lo que empiece con
   "config". El .htaccess de este proyecto no hace eso —su regla está anclada
   en ^config\.php$— así que viene del hosting o de un .htaccess viejo que
   quedó en el servidor.

   Consecuencia: publicar desde el panel NUNCA funcionó en producción. Se
   arreglaron cuatro bugs de las etiquetas creyendo que el problema era ese, y
   lo era, pero por debajo el endpoint ni se ejecutaba. Marketing veía "no se
   pudo publicar" sin que hubiera nada roto del lado de PHP.

   Por eso el nombre nuevo no empieza con "config". Si algún día hay que
   agregar otro endpoint de configuración, tampoco: guardar-, publicar-,
   ajustes- sirven. Y ante un 403 raro, probar primero con un nombre
   inexistente: distingue "no existe" de "está bloqueado" en diez segundos.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/sesion.php';

/* --- EL PORTERO CONTESTA JSON, NO HTML ------------------------------------
   sesion_exigir_admin() está pensado para una página: si no hay sesión manda
   un Location al login, y si no sos administrador imprime una pantalla de
   "sin permiso". Las dos cosas son correctas para un navegador y venenosas
   para este archivo, que lo llama el panel con fetch() esperando JSON.

   Qué pasaba (2/10/2026): a quien se le vencía la sesión con el panel
   abierto, al tocar Publicar le llegaba HTML, r.json() reventaba, caía en el
   catch genérico y leía "No se pudo hablar con el servidor. ¿Seguís
   conectado?". El servidor contestaba perfecto; el problema era que contestaba
   en otro idioma. Dos personas perdieron cambios creyendo que se habían
   publicado.

   Ahora el error dice qué pasó y el panel lo puede mostrar tal cual.
   -------------------------------------------------------------------------- */
header('Content-Type: application/json; charset=utf-8');

/* NO CACHEAR. La respuesta del GET lleva el token de formulario, que vale
   para una sesión. Sin esta línea el navegador se guardaba esa respuesta y
   seguía mandando el MISMO token después de cerrar e iniciar sesión de
   nuevo, con lo cual publicar fallaba para siempre y volver a entrar no
   arreglaba nada. */
header('Cache-Control: no-store');

if (!sesion_activa()) {
    http_response_code(401);
    echo json_encode([
        'ok'    => false,
        'error' => 'Se cerró tu sesión por inactividad. Entrá de nuevo y volvé a publicar; '
                 . 'lo que editaste sigue guardado en esta computadora.',
        'motivo' => 'sin-sesion',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}
if (!sesion_es_admin()) {
    http_response_code(403);
    echo json_encode([
        'ok'    => false,
        'error' => 'Tu usuario no es administrador, así que no puede publicar cambios del sitio. '
                 . 'Pedile a un administrador que lo haga o que te cambie el permiso.',
        'motivo' => 'sin-permiso',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

/* CUANTO ACEPTA ESTE SERVIDOR, DE VERDAD  ·  05/11/2026
   ---------------------------------------------------------------------------
   Acá decía 3 MB, escrito a mano. Era mentira: Hostipy corta en 1 MB, y lo
   corta ANTES de que PHP vea nada, contestando un 413 en HTML que este
   archivo nunca llega a producir.

   Lo encontró Martín publicando cuatro fotos nuevas en "¿Qué querés lograr?":
   el envío pesaba 1,4 MB, el panel lo dejó pasar porque avisaba recién a los
   2,6 MB, y el servidor lo rechazó. Medido contra produccion el 5/11:

       1000 KB -> llega a PHP
       1200 KB -> 413 del servidor web

   Un número escrito a mano no puede saber en qué servidor va a correr. Ahora
   se lee de la configuración de PHP, que es la que manda, con un margen para
   las cabeceras y la cookie. Si mañana el hosting sube el tope, esto lo
   acompaña solo; si lo baja, también.

   El GET devuelve este número para que el panel avise con el tope de verdad
   en lugar de con uno inventado. */
function cfg_bytes_ini(string $clave): int
{
    $v = trim((string)ini_get($clave));
    if ($v === '') return 0;
    $n = (int)$v;
    switch (strtolower(substr($v, -1))) {
        case 'g': $n *= 1024; // y sigue
        case 'm': $n *= 1024; // y sigue
        case 'k': $n *= 1024;
    }
    return $n;
}

function cfg_tope(): int
{
    $p = cfg_bytes_ini('post_max_size');
    if ($p <= 0) $p = 1024 * 1024;        // sin dato, se supone lo peor
    return max(128 * 1024, $p - 64 * 1024);
}


$RAIZ      = dirname(__DIR__);
$ARCHIVO   = __DIR__ . '/almacen/overrides.json';
$PUBLICADO = $RAIZ . '/assets/js/data-overrides.js';

/* Solo estas claves de primer nivel. No es paranoia: lo que entra acá se
   escribe en un .js que ejecutan TODAS las páginas del sitio. Si un día el
   panel manda una clave de más por un error, mejor que se pierda a que
   termine publicada.

   ⚠️ SI AGREGÁS UNA SECCIÓN AL PANEL, AGREGALA TAMBIÉN ACÁ.
   'campanas' faltaba desde que existe la sección "Etiquetas y promociones".
   El efecto: marketing elegía la etiqueta, tocaba Publicar, el panel decía
   "✓ Publicado"... y el servidor tiraba esos datos a la basura sin avisar,
   porque la clave no estaba en esta lista. Nadie podía darse cuenta: la
   respuesta era un éxito. Corregido el 2/10/2026, junto con el aviso de
   abajo para que no vuelva a pasar en silencio. */
const CFG_CLAVES = ['config', 'hero', 'productos', 'tiendas', 'campanas',
                    'embajadores', 'ciencia', 'popups', 'catalogo', 'variantes',
                    /* 04/11/2026: las metas de "¿Qué querés lograr?". Las
                       encontró Facundo queriendo cambiarlas y no pudiendo:
                       no estaban en el panel ni, por lo tanto, acá. */
                    'metas', 'guias', 'galeria', 'combos',
                    'precauciones', 'fichasTecnicas',
                    /* 12/11/2026: la ficha nueva estilo BPN. 'fotosFicha'
                       lleva ademas la clave _activos, que es la lista de
                       productos que la tienen prendida. */
                    'fotosFicha', 'fotosEntreno'];

header('Content-Type: application/json; charset=utf-8');

/* --- Token de formulario ---------------------------------------------------
   Sin esto, alcanza con que alguien con la sesión abierta visite una página
   preparada para que su navegador publique cambios sin que se entere. */
if (empty($_SESSION['cfg_token'])) {
    $_SESSION['cfg_token'] = bin2hex(random_bytes(16));
}

function cfg_responder(array $d, int $codigo = 200): never
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/* --- GET: devuelve lo publicado y el token -------------------------------- */
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    $actual = is_file($ARCHIVO) ? (string)@file_get_contents($ARCHIVO) : '{}';
    $datos  = json_decode($actual, true);
    cfg_responder([
        'ok'        => true,
        'token'     => $_SESSION['cfg_token'],
        'overrides' => is_array($datos) ? $datos : new stdClass(),
        'publicado' => is_file($ARCHIVO) ? gmdate('c', (int)filemtime($ARCHIVO)) : null,
        /* El tope de ESTE servidor, para que el panel avise con el numero
           real. Antes el panel llevaba el suyo escrito a mano y dejaba pasar
           envios que el servidor iba a rechazar. */
        'tope'      => cfg_tope(),
    ]);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    cfg_responder(['ok' => false, 'error' => 'Método no permitido.'], 405);
}

/* EL CUERPO PUEDE VENIR COMO ARCHIVO, Y NO ES UN CAPRICHO  ·  05/11/2026
   ---------------------------------------------------------------------------
   Publicar dejo de funcionar y durante dos dias no supimos por que: el
   hosting devolvia 403 antes de que PHP existiera, sin explicacion.

   La causa, aislada partiendo el borrador en pedazos: el filtro de seguridad
   del hosting convierte "¼" en "<" y "¾" en ">" --0xBC y 0xBE contra 0x3C y
   0x3E, es el mismo byte sin el bit alto-- y donde la guia de Redweiler dice
   "¼ medida ... ¾ medida" el filtro lee una etiqueta HTML disfrazada y lo
   rechaza como intento de ataque. Tan agresivo que "¼b¾" lo bloquea aunque
   "<b>" de verdad lo deje pasar.

   Escapar a ¼ no sirve: el filtro tambien decodifica JSON. Lo que si
   sirve es que el cuerpo NO sea un JSON a sus ojos. Probado contra
   produccion, las tres pasan: multipart con el JSON como archivo, base64
   adentro de un JSON, y el mismo JSON declarado text/plain.

   Se eligio el multipart. La de base64 engorda un tercio --el borrador de
   627 KB queda en 838 y el tope son 960--, y la de text/plain depende de que
   el filtro siga sin mirar ese tipo de contenido, que es suerte y no diseño.
   Mandar el payload como archivo es ademas lo que estos filtros excluyen a
   proposito de su inspeccion.

   SE SIGUE ACEPTANDO php://input para no romper nada: un panel viejo que
   todavia mande el JSON derecho sigue publicando, solo que volveria a chocar
   con el filtro si el texto tiene esas fracciones. */
$crudo = '';
if (!empty($_FILES['payload']['tmp_name']) && is_uploaded_file($_FILES['payload']['tmp_name'])) {
    $crudo = (string)@file_get_contents($_FILES['payload']['tmp_name']);
} else {
    $crudo = (string)file_get_contents('php://input');
}

if (strlen($crudo) > cfg_tope()) {
    cfg_responder(['ok' => false,
        'error' => 'Lo que mandaste pesa ' . round(strlen($crudo) / 1024) . ' KB y este '
                 . 'servidor acepta hasta ' . round(cfg_tope() / 1024) . ' KB. '
                 . 'Casi siempre es una imagen: subila más chica. '
                 . 'No se publicó nada y tus cambios siguen guardados.'], 413);
}

$entra = json_decode($crudo, true);
if (!is_array($entra)) {
    cfg_responder(['ok' => false, 'error' => 'No se entendió lo que llegó.'], 400);
}

if (!hash_equals((string)$_SESSION['cfg_token'], (string)($entra['token'] ?? ''))) {
    cfg_responder(['ok' => false,
        'error' => 'La sesión venció. Recargá la página y volvé a publicar.'], 403);
}

/* --- Publicar o despublicar ------------------------------------------------ */
$ov = $entra['overrides'] ?? null;
if (!is_array($ov)) $ov = [];

$limpio = [];
foreach (CFG_CLAVES as $k) {
    if (isset($ov[$k])) $limpio[$k] = $ov[$k];
}

/* Lo que llegó y no está en la lista blanca se descarta —esa es la idea—,
   pero descartarlo EN SILENCIO fue el bug de 'campanas': el panel festejaba
   un "Publicado" que no había publicado nada. Si sobra una clave, la
   respuesta lo dice y el panel lo muestra. Mejor un aviso raro que una
   mentira prolija. */
$ignoradas = array_values(array_diff(array_keys($ov), CFG_CLAVES));

$dir = dirname($ARCHIVO);
if (!is_dir($dir) && !@mkdir($dir, 0775, true)) {
    cfg_responder(['ok' => false, 'error' => 'No pude crear la carpeta de guardado.'], 500);
}

$json = json_encode($limpio, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if ($json === false) {
    cfg_responder(['ok' => false, 'error' => 'No pude convertir la configuración.'], 500);
}

if (@file_put_contents($ARCHIVO, $json, LOCK_EX) === false) {
    cfg_responder(['ok' => false,
        'error' => 'No pude guardar. Revisá los permisos de api/almacen.'], 500);
}

/* El .js se arma con json_encode y no pegando texto: un apóstrofo en el
   nombre de una tienda alcanzaría para romper todas las páginas del sitio. */
$cab = "/* ==========================================================================\n"
     . "   VITALICA — data-overrides.js  ·  CONFIGURACIÓN PUBLICADA\n"
     . "   --------------------------------------------------------------------------\n"
     . "   GENERADO POR api/guardar-sitio.php. No editar a mano: se sobrescribe entero\n"
     . "   cada vez que alguien publica desde el panel de administrador.\n"
     . "   El original está en api/almacen/overrides.json.\n"
     . "   Se carga ANTES que data.js, que es quien lo aplica.\n"
     . "   Última publicación: " . date('d/m/Y H:i') . "\n"
     . "   ========================================================================== */\n"
     . "window.VITALICA_OVERRIDES = ";

if (@file_put_contents($PUBLICADO, $cab . $json . ";\n", LOCK_EX) === false) {
    cfg_responder(['ok' => false,
        'error' => 'Guardé los cambios pero no pude publicarlos. '
                 . 'Revisá los permisos de assets/js.'], 500);
}

$quien = sesion_usuario();
cfg_responder([
    'ok'        => true,
    'publicado' => gmdate('c'),
    'por'       => $quien['nombre'] ?? '',
    'peso'      => strlen($json),
    'ignoradas' => $ignoradas,
]);
