<?php
/* ============================================================================
   VITALICA — api/subir-imagen.php  ·  LAS FOTOS DEL PANEL, COMO ARCHIVO
   ----------------------------------------------------------------------------
   Recibe UNA imagen del panel de configuración, la guarda en
   assets/img/panel/ y devuelve su ruta. El panel guarda esa ruta en el campo,
   no la imagen.

   POR QUÉ EXISTE ESTE ARCHIVO  ·  05/11/2026
   ----------------------------------------------------------------------------
   Hasta hoy las imágenes del panel viajaban ADENTRO de la configuración, como
   texto data:. Eso tenía tres consecuencias, y las tres se juntaron el 5/11
   cuando Martín quiso cambiar las cuatro fotos de "¿Qué querés lograr?":

     1. El envío de publicar pasó de unos KB a 1,4 MB, y este servidor corta
        en 1 MB. El rechazo lo da el servidor web antes de que PHP exista, en
        HTML, sin explicación posible.

     2. El base64 infla un tercio: una foto de 750 KB ocupa 1 MB de texto.
        Se paga ese peaje en cada publicación, aunque la foto no haya
        cambiado, porque la configuración viaja entera cada vez.

     3. La misma foto se reescribía en data-overrides.js en cada publicación,
        y ese archivo lo descarga TODA página del sitio. Cuatro fotos adentro
        es un megabyte que carga cada visitante.

   Con la foto como archivo, el envío de publicar vuelve a pesar unos KB y la
   imagen se descarga una sola vez, cacheada, como cualquier otra del sitio.

   LO QUE SE VALIDA, Y POR QUÉ ASÍ
   ----------------------------------------------------------------------------
   No se mira el tipo que declara el navegador: se puede inventar. Se abre el
   archivo con getimagesize(), que falla si no es una imagen de verdad, y la
   extensión sale de lo que el archivo ES, no de cómo se llamaba.

   El nombre lo pone el servidor. El del archivo original no se usa nunca:
   un nombre de archivo es texto que mandó alguien de afuera.

   La carpeta lleva un .htaccess que apaga PHP. Si algún día se colara algo
   que no es una imagen, no se ejecuta.
   ============================================================================ */

declare(strict_types=1);

require_once __DIR__ . '/sesion.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function img_responder(array $d, int $codigo = 200): never
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/* La misma puerta que guardar-sitio.php: quien no puede publicar tampoco
   tiene por qué dejar archivos en el servidor. */
if (!sesion_activa()) {
    img_responder([
        'ok'     => false,
        'error'  => 'Se cerró tu sesión. Entrá de nuevo y volvé a subir la imagen.',
        'motivo' => 'sin-sesion',
    ], 401);
}
if (!sesion_es_admin()) {
    img_responder([
        'ok'     => false,
        'error'  => 'Tu usuario no es administrador, así que no puede subir imágenes del sitio.',
        'motivo' => 'sin-permiso',
    ], 403);
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    img_responder(['ok' => false, 'error' => 'Método no permitido.'], 405);
}

$RAIZ    = dirname(__DIR__);
$DESTINO = $RAIZ . '/assets/img/panel';

/* Tope propio, por debajo del de PHP. Una foto del panel ya viene achicada a
   1200 px desde el navegador; 4 MB es holgado para cualquier logo o portada y
   sigue dejando aire para las cabeceras. */
const IMG_MAX = 4 * 1024 * 1024;

$f = $_FILES['foto'] ?? null;

if (!is_array($f) || ($f['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
    img_responder(['ok' => false, 'error' => 'No llegó ninguna imagen.'], 400);
}
if (($f['error'] ?? 1) !== UPLOAD_ERR_OK) {
    /* UPLOAD_ERR_INI_SIZE y UPLOAD_ERR_FORM_SIZE son "pesa de más"; el resto
       son fallas del camino. Se distinguen porque lo que hay que hacer es
       distinto: una se arregla con otra foto, la otra reintentando. */
    $grande = in_array((int)$f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true);
    img_responder(['ok' => false, 'error' => $grande
        ? 'La imagen pesa más de lo que acepta el servidor. Probá con una más chica.'
        : 'La imagen no llegó completa. Probá de nuevo.'], 400);
}
if (($f['size'] ?? 0) > IMG_MAX) {
    img_responder(['ok' => false,
        'error' => 'La imagen pesa ' . round(((int)$f['size']) / 1024) . ' KB y el tope son '
                 . round(IMG_MAX / 1024) . ' KB.'], 413);
}
if (!is_uploaded_file((string)($f['tmp_name'] ?? ''))) {
    img_responder(['ok' => false, 'error' => 'Archivo inválido.'], 400);
}

$info = @getimagesize((string)$f['tmp_name']);
if ($info === false) {
    img_responder(['ok' => false, 'error' => 'Ese archivo no es una imagen.'], 400);
}
$ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$info[2]] ?? '';
if ($ext === '') {
    img_responder(['ok' => false, 'error' => 'Solo se aceptan JPG, PNG o WEBP.'], 400);
}

if (!is_dir($DESTINO) && !@mkdir($DESTINO, 0775, true)) {
    img_responder(['ok' => false, 'error' => 'No pude crear assets/img/panel.'], 500);
}

/* EL GUARDIA DE LA CARPETA, SIN php_flag  ·  05/11/2026
   ---------------------------------------------------------------------------
   La primera version de este archivo escribia "php_flag engine off", copiado
   de blog-datos.php. En este hosting eso NO se puede: php_flag es una
   directiva de mod_php, y acá PHP corre por FPM. Apache devuelve 500 para
   TODO lo que haya en la carpeta.

   Resultado: las cuatro fotos que subio Martin se guardaron bien y ninguna
   abria. El error no estaba en las fotos sino en el .htaccess que las
   acompanaba, y lo puse yo.

   RemoveHandler y RemoveType son de mod_mime y si estan permitidas. Hacen lo
   mismo que importa: que un .php en esta carpeta se sirva como texto en vez
   de ejecutarse. La proteccion de verdad igual es la de mas arriba: solo
   entra lo que getimagesize() reconoce como imagen.

   SE REESCRIBE SI ESTA EL php_flag. Asi, subir una foto nueva repara una
   carpeta que quedo rota, sin que nadie tenga que entrar por FTP. */
$guardia = $DESTINO . '/.htaccess';
$contenido = "# Imágenes subidas desde el panel de configuración.
"
           . "# Nada de acá se ejecuta: solo se sirve como archivo.
"
           . "RemoveHandler .php .phtml .php3 .php4 .php5 .php7 .php8 .phps
"
           . "RemoveType .php .phtml .php3 .php4 .php5 .php7 .php8 .phps
";

$viejo = is_file($guardia) ? (string)@file_get_contents($guardia) : '';
if ($viejo === '' || strpos($viejo, 'php_flag') !== false) {
    @file_put_contents($guardia, $contenido);
}

$nombre = date('Ymd') . '-' . bin2hex(random_bytes(6)) . '.' . $ext;
if (!@move_uploaded_file((string)$f['tmp_name'], $DESTINO . '/' . $nombre)) {
    img_responder(['ok' => false,
        'error' => 'No pude guardar la imagen. Revisá los permisos de assets/img/panel.'], 500);
}

img_responder([
    'ok'     => true,
    'ruta'   => 'assets/img/panel/' . $nombre,
    'ancho'  => (int)$info[0],
    'alto'   => (int)$info[1],
    'peso'   => (int)$f['size'],
]);
