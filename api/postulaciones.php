<?php
/* ============================================================================
   VITALICA — api/postulaciones.php  ·  RECIBE LAS POSTULACIONES
   ----------------------------------------------------------------------------
   Lo llama el formulario de trabaja-con-nosotros.html. Guarda el CV, anota la
   postulación y le avisa a selección por correo.

       POST (multipart/form-data)  →  {"ok":true}

   DÓNDE QUEDA EL CV Y POR QUÉ
   ---------------------------
   En la carpeta de datos, dentro de 'cv/'. Esa carpeta NO es alcanzable desde
   internet: está cubierta por el .htaccess que ya protege los pedidos y las
   fichas de clientes (verificado: devuelve 403).

   Además el archivo se guarda con un nombre inventado por nosotros, no con el
   que trajo la persona. Dos motivos:

     · Si algún día ese .htaccess se rompe, un nombre como
       "cv-20261030-a7f3c9e1b2d4.pdf" no se adivina. "Juan-Perez-CV.pdf" sí.
     · El nombre original puede traer cualquier cosa --barras, puntos,
       caracteres de control-- y un nombre de archivo que viene de afuera es
       una de las formas más viejas de escribir donde no corresponde.

   El nombre original se guarda igual, pero como TEXTO en el registro, no como
   nombre de archivo. Sirve para mostrarlo y no puede hacer daño ahí.

   ESTO SON DATOS PERSONALES, NO UN PEDIDO
   ---------------------------------------
   Un CV tiene nombre, teléfono, dirección, a veces foto y fecha de nacimiento.
   No viaja como adjunto a ninguna casilla: el correo a selección lleva los
   datos de contacto y un enlace al panel, y el archivo se descarga desde ahí,
   después de iniciar sesión. Un adjunto se reenvía, se queda en la bandeja de
   cualquiera y termina en lugares que nadie controla.

   POR QUÉ HAY TOPE POR IP
   -----------------------
   Es un formulario público que acepta archivos. Sin tope, alguien llena el
   disco en una tarde. Cinco por hora es de sobra: nadie se postula seis veces.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

require_once __DIR__ . '/correo.php';

const POST_MAX_BYTES  = 5 * 1024 * 1024;   // 5 MB
const POST_POR_HORA   = 5;
const POST_POR_DIA    = 10;

/* Se aceptan por EXTENSIÓN y además se comprueba el tipo real del archivo.
   La extensión la elige quien sube; el tipo real sale de mirar el contenido. */
const POST_FORMATOS = [
    'pdf'  => ['application/pdf'],
    'doc'  => ['application/msword', 'application/CDFV2'],
    'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document',
               'application/zip'],
];

/**
 * EL TOPE DE VERDAD, NO EL QUE NOS GUSTARÍA  ·  30/10/2026
 * ---------------------------------------------------------------------------
 * Nosotros prometemos cinco megas, pero PHP tiene la última palabra con
 * upload_max_filesize y post_max_size, y en un hosting compartido esos valores
 * los pone el proveedor: en la máquina donde se probó esto el tope era 2 MB.
 *
 * Si el mensaje de error nombrara nuestro número cuando el servidor corta más
 * abajo, la persona achicaría el PDF a cuatro megas, volvería a fallar y no
 * entendería por qué. Así que el número que se le muestra sale de preguntarle
 * al servidor, no de lo que nos gustaría que fuera.
 *
 * De post_max_size se descuenta un poco: ahí entra TODO el formulario --los
 * campos, los límites del multipart--, no solo el archivo.
 */
function post_bytes_ini(string $clave): int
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

function post_tope_real(): int
{
    $topes = [POST_MAX_BYTES];
    if ($u = post_bytes_ini('upload_max_filesize')) $topes[] = $u;
    if ($p = post_bytes_ini('post_max_size'))       $topes[] = $p - 64 * 1024;
    return max(64 * 1024, min($topes));
}

/** "5 MB", "2 MB", "1,5 MB" — para decírselo a una persona, no a un log. */
function post_tope_legible(): string
{
    $mb = post_tope_real() / (1024 * 1024);
    $txt = ($mb >= 10 || $mb == (int)$mb) ? (string)(int)$mb : number_format($mb, 1, ',', '');
    return $txt . ' MB';
}

function post_responder(array $d, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}

/** La hora de acá, no la del servidor. Ver api/aviso-cobro.php. */
function post_cuando(string $formato = 'c'): string
{
    try {
        return (new DateTimeImmutable('now', new DateTimeZone('America/Asuncion')))->format($formato);
    } catch (Throwable $e) {
        return date($formato);
    }
}

/* Un GET contesta cuál es el tope de verdad, para que la página lo diga bien.
   Antes era un 405 seco. No se filtra nada: es una restricción del formulario
   que el visitante va a descubrir igual en cuanto intente subir algo. Que la
   etiqueta diga "hasta 5 MB" cuando el servidor corta en 2 es hacerle perder
   el viaje a alguien con una conexión de datos. */
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    post_responder(['ok' => true, 'tope' => post_tope_legible(), 'topeBytes' => post_tope_real()]);
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    post_responder(['ok' => false, 'error' => 'metodo'], 405);
}

$cfgArchivo = __DIR__ . '/config.php';
$cfg = is_readable($cfgArchivo) ? (require $cfgArchivo) : [];
$carpeta = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');
$dirCv   = $carpeta . '/cv';

/* --- El tope, por IP -------------------------------------------------------
   Mismo mecanismo que api/ruc.php: un archivo por IP con las marcas de la
   última jornada. La IP se guarda resumida, no entera: alcanza para contar y
   no deja un registro de quién miró qué.
   --------------------------------------------------------------------------- */
$ip     = (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
$ahora  = time();
$ritmo  = $carpeta . '/ritmo-cv-' . substr(sha1($ip), 0, 16) . '.txt';
$marcas = [];

if (is_file($ritmo)) {
    $marcas = array_values(array_filter(
        explode(',', (string)@file_get_contents($ritmo)),
        fn($t) => is_numeric($t) && ($ahora - (int)$t) < 86400
    ));
}
$ultimaHora = count(array_filter($marcas, fn($t) => ($ahora - (int)$t) < 3600));

if ($ultimaHora >= POST_POR_HORA || count($marcas) >= POST_POR_DIA) {
    post_responder(['ok' => false, 'error' => 'tope',
        'mensaje' => 'Recibimos varias postulaciones desde tu conexión. Probá más tarde o escribinos por WhatsApp.'], 429);
}

/* --- Los datos -------------------------------------------------------------
   Se recortan a lo que entra en el registro y se limpian los saltos de línea
   de los campos de una sola línea: un nombre con un salto adentro rompe
   cualquier listado después.
   --------------------------------------------------------------------------- */
$limpio = function (string $campo, int $largo, bool $unaLinea = true): string {
    $v = trim((string)($_POST[$campo] ?? ''));
    if ($unaLinea) $v = preg_replace('/[\r\n\t]+/', ' ', $v);
    /* Caracteres de control fuera: no se ven y ensucian el archivo. */
    $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $v);
    return mb_substr((string)$v, 0, $largo);
};

$nombre    = $limpio('nombre', 80);
$apellido  = $limpio('apellido', 80);
$email     = mb_strtolower($limpio('email', 190));
$telefono  = $limpio('telefono', 32);
$ciudad    = $limpio('ciudad', 80);
$puesto    = $limpio('puesto', 80);
$mensaje   = $limpio('mensaje', 1500, false);

if ($nombre === '' || $apellido === '' || $telefono === '') {
    post_responder(['ok' => false, 'error' => 'faltan',
        'mensaje' => 'Faltan el nombre, el apellido o el teléfono.'], 400);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    post_responder(['ok' => false, 'error' => 'email',
        'mensaje' => 'Revisá el correo: no parece una dirección válida.'], 400);
}

/* --- El CV -----------------------------------------------------------------
   Puede no venir: alguien que se postula desde el teléfono quizá no tenga el
   archivo a mano, y perder esa postulación por eso sería peor que recibirla
   sin CV. Si viene, se revisa en serio.
   --------------------------------------------------------------------------- */
$archivo   = '';     // el nombre con el que queda guardado
$archivoOrig = '';   // el que trajo la persona, solo como texto

$f = $_FILES['cv'] ?? null;
if ($f && (int)($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {

    $err = (int)$f['error'];
    if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) {
        post_responder(['ok' => false, 'error' => 'grande',
            'mensaje' => 'El archivo pesa más de ' . post_tope_legible() . '. Probá con un PDF más liviano.'], 400);
    }
    if ($err !== UPLOAD_ERR_OK || !is_uploaded_file((string)$f['tmp_name'])) {
        post_responder(['ok' => false, 'error' => 'subida',
            'mensaje' => 'No pudimos recibir el archivo. Probá de nuevo.'], 400);
    }
    if ((int)$f['size'] > post_tope_real()) {
        post_responder(['ok' => false, 'error' => 'grande',
            'mensaje' => 'El archivo pesa más de ' . post_tope_legible() . '. Probá con un PDF más liviano.'], 400);
    }

    $archivoOrig = mb_substr(preg_replace('/[\x00-\x1F\x7F]/u', '', (string)$f['name']), 0, 120);
    $ext = mb_strtolower((string)pathinfo($archivoOrig, PATHINFO_EXTENSION));

    if (!isset(POST_FORMATOS[$ext])) {
        post_responder(['ok' => false, 'error' => 'formato',
            'mensaje' => 'El CV tiene que ser PDF, DOC o DOCX.'], 400);
    }

    /* EL TIPO REAL, NO EL QUE DICE EL NOMBRE. Cambiarle la extensión a un
       archivo es gratis; que el contenido coincida, no. Si finfo no está
       disponible en el servidor se sigue con la extensión: es menos, pero
       quedarse sin postulaciones por eso sería peor. */
    if (function_exists('finfo_open')) {
        $fi = finfo_open(FILEINFO_MIME_TYPE);
        $real = $fi ? (string)finfo_file($fi, (string)$f['tmp_name']) : '';
        if ($fi) finfo_close($fi);
        if ($real !== '' && !in_array($real, POST_FORMATOS[$ext], true)) {
            post_responder(['ok' => false, 'error' => 'formato',
                'mensaje' => 'El archivo no parece ser un ' . mb_strtoupper($ext) . ' de verdad.'], 400);
        }
    }

    if (!is_dir($dirCv) && !@mkdir($dirCv, 0750, true)) {
        post_responder(['ok' => false, 'error' => 'carpeta',
            'mensaje' => 'No pudimos guardar el archivo. Escribinos por WhatsApp.'], 500);
    }

    /* El nombre lo inventamos nosotros. Ver el encabezado. */
    try {
        $azar = bin2hex(random_bytes(8));
    } catch (Throwable $e) {
        $azar = bin2hex((string)mt_rand(100000, 999999) . (string)$ahora);
    }
    $archivo = 'cv-' . post_cuando('Ymd-His') . '-' . $azar . '.' . $ext;

    if (!@move_uploaded_file((string)$f['tmp_name'], $dirCv . '/' . $archivo)) {
        post_responder(['ok' => false, 'error' => 'guardar',
            'mensaje' => 'No pudimos guardar el archivo. Escribinos por WhatsApp.'], 500);
    }
    @chmod($dirCv . '/' . $archivo, 0640);
}

/* --- Se anota --------------------------------------------------------------
   Un .jsonl, igual que los pedidos: una línea por postulación, y el archivo
   no se reescribe nunca. El estado --visto, contactado, descartado-- va aparte
   en postulaciones-estados.json, para que el registro original quede intacto.
   --------------------------------------------------------------------------- */
try {
    $id = bin2hex(random_bytes(6));
} catch (Throwable $e) {
    $id = substr(sha1($email . $ahora), 0, 12);
}

$fila = [
    'id'        => $id,
    'fecha'     => post_cuando('c'),
    'nombre'    => $nombre,
    'apellido'  => $apellido,
    'email'     => $email,
    'telefono'  => $telefono,
    'ciudad'    => $ciudad,
    'puesto'    => $puesto,
    'mensaje'   => $mensaje,
    'archivo'   => $archivo,
    'archivoOriginal' => $archivoOrig,
];

if (!is_dir($carpeta)) @mkdir($carpeta, 0750, true);
$ok = @file_put_contents($carpeta . '/postulaciones.jsonl',
        json_encode($fila, JSON_UNESCAPED_UNICODE) . "\n",
        FILE_APPEND | LOCK_EX);

if ($ok === false) {
    /* Si no se pudo anotar, se borra el CV: un archivo suelto que no figura en
       ningún registro no lo va a ver nadie y queda ocupando lugar para
       siempre. */
    if ($archivo !== '') @unlink($dirCv . '/' . $archivo);
    post_responder(['ok' => false, 'error' => 'guardar',
        'mensaje' => 'No pudimos registrar tu postulación. Escribinos por WhatsApp.'], 500);
}

$marcas[] = (string)$ahora;
@file_put_contents($ritmo, implode(',', $marcas), LOCK_EX);

/* --- Y se avisa ------------------------------------------------------------
   El correo lleva los datos de contacto y un enlace al panel. El CV no viaja
   adjunto: ver el encabezado.
   --------------------------------------------------------------------------- */
$para = (array)($cfg['postulaciones']['emails'] ?? ['seleccion@vitalica.com.py']);
$sitio = 'https://' . ($_SERVER['HTTP_HOST'] ?? 'vitalica.com.py');

$L = [];
$L[] = 'Entró una postulación por la web.';
$L[] = '';
$L[] = 'Nombre     ' . $nombre . ' ' . $apellido;
$L[] = 'Correo     ' . $email;
$L[] = 'Teléfono   ' . $telefono;
if ($ciudad !== '') $L[] = 'Ciudad     ' . $ciudad;
if ($puesto !== '') $L[] = 'Interesa   ' . $puesto;
$L[] = 'Fecha      ' . post_cuando('d/m/Y H:i');
$L[] = '';
$L[] = $archivo !== '' ? 'Adjuntó su CV (' . ($archivoOrig ?: 'archivo') . ').'
                       : 'No adjuntó CV.';
$L[] = '';
if ($mensaje !== '') { $L[] = 'Escribió:'; $L[] = $mensaje; $L[] = ''; }
$L[] = 'El CV se descarga desde el panel, después de iniciar sesión:';
$L[] = $sitio . '/api/rrhh.php';
$L[] = '';
$L[] = 'No viaja adjunto a propósito: un CV tiene datos personales y un';
$L[] = 'adjunto se reenvía y queda en bandejas que nadie controla.';

$asunto = 'Postulación · ' . $nombre . ' ' . $apellido . ($puesto !== '' ? ' · ' . $puesto : '');

foreach ($para as $dest) {
    try { enviarMail($cfg, (string)$dest, $asunto, implode("\n", $L), $email); }
    catch (Throwable $e) { /* la postulación ya quedó guardada: el correo es el aviso, no el dato */ }
}

post_responder(['ok' => true,
    'mensaje' => '¡Gracias! Recibimos tu postulación. Si tu perfil encaja con una búsqueda, te escribimos.']);
