<?php
/* ============================================================================
   VITALICA — api/recuperar.php  ·  "OLVIDÉ MI CONTRASEÑA"
   ----------------------------------------------------------------------------
   Dos acciones:

     POST { accion: "pedir",   email }                 → manda el enlace
     POST { accion: "cambiar", token, clave }          → pone la clave nueva

   POR QUÉ EXISTE  ·  21/10/2026
   -----------------------------
   No había forma de recuperar una cuenta. Quien entró con Google nunca tuvo
   el problema —ahí no hay contraseña— pero quien se registró con correo y
   clave y la olvidaba quedaba afuera, sin nada que hacer salvo escribir por
   WhatsApp y pedir que alguien lo resuelva a mano. Y desde que la cuenta es
   lo que destraba el precio acordado, quedar afuera no es una molestia: es
   no poder comprar a su precio.

   LAS CUATRO REGLAS, Y NINGUNA ES DECORATIVA
   ------------------------------------------
   1. LA RESPUESTA ES SIEMPRE LA MISMA. Exista o no la cuenta, contesta
      "si ese correo tiene cuenta, te mandamos el enlace". Si contestara
      distinto, este formulario sería una forma de averiguar quién es cliente
      de Vitalica: se escriben correos en serie y las respuestas dicen cuáles
      existen. Vale para el correo de cualquiera.

   2. EL ENLACE SE GUARDA HASHEADO. Lo que viaja por correo son 32 bytes al
      azar; en la base queda su SHA-256. Un respaldo filtrado no sirve para
      entrar a ninguna cuenta.

   3. UN SOLO USO Y UNA HORA. Un correo se reenvía, una casilla se comparte,
      un navegador queda abierto. Sin esto, el enlace sigue abriendo la
      cuenta cada vez que alguien lo encuentra.

   4. AL CAMBIAR LA CLAVE SE CIERRAN TODAS LAS SESIONES. Si alguien entró con
      la contraseña vieja, el cambio tiene que echarlo. Si no, cambiar la
      clave porque sospechás que alguien entró no sirve de nada: el que
      estaba adentro sigue adentro.

   LO QUE ESTE ARCHIVO NO HACE
   ---------------------------
   No toca las cuentas de Google. Quien entró con Google no tiene contraseña
   que restablecer, y ponerle una sería crearle una puerta que no pidió. A
   esos se les dice que entren con Google, que es lo que ya les funciona.
   ============================================================================ */

declare(strict_types=1);

require_once __DIR__ . '/clientes.php';
require_once __DIR__ . '/correo.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

/* Cuánto vive el enlace. Una hora: suficiente para ir al correo y volver,
   corto para que uno olvidado en la bandeja no siga sirviendo mañana. */
const RECUPERAR_HORAS = 1;

/* Tope de pedidos por hora. Por IP y por cuenta: el primero frena a quien
   dispara contra muchos correos, el segundo a quien le llena la bandeja a
   una persona. Cinco es de sobra para alguien que se equivocó de correo. */
const RECUPERAR_POR_HORA = 5;

function recuperar_responder(array $d, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    recuperar_responder(['ok' => false, 'error' => 'metodo'], 405);
}

$crudo = file_get_contents('php://input');
$entra = json_decode((string)$crudo, true);
if (!is_array($entra)) $entra = $_POST;

$accion = (string)($entra['accion'] ?? '');
$cfg    = require __DIR__ . '/config.php';

/* ---------------------------------------------------------------------------
   El tope, con el mismo mecanismo de archivos que usa api/ruc.php.
   Se hace con archivos y no con la base a propósito: si la base está caída,
   el tope tiene que seguir existiendo igual.
   --------------------------------------------------------------------------- */
function recuperar_ritmo_supera(string $llave): bool
{
    $cfg = require __DIR__ . '/config.php';
    $carpeta = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');
    if (!is_dir($carpeta)) @mkdir($carpeta, 0750, true);

    $arch  = $carpeta . '/ritmo-reset-' . substr(sha1($llave), 0, 16) . '.txt';
    $ahora = time();
    $marcas = [];

    if (is_file($arch)) {
        $marcas = array_values(array_filter(
            explode(',', (string)@file_get_contents($arch)),
            fn($t) => is_numeric($t) && ($ahora - (int)$t) < 3600
        ));
    }

    if (count($marcas) >= RECUPERAR_POR_HORA) return true;

    $marcas[] = (string)$ahora;
    @file_put_contents($arch, implode(',', $marcas), LOCK_EX);
    return false;
}

/* ===========================================================================
   PEDIR EL ENLACE
   =========================================================================== */
if ($accion === 'pedir') {

    $email = clientes_email((string)($entra['email'] ?? ''));

    /* La misma frase para todos los caminos de abajo. Se escribe una vez para
       que no se pueda desalinear sin querer: dos textos distintos, aunque
       sean parecidos, ya dicen cuál cuenta existe. */
    $mismaRespuesta = ['ok' => true,
        'mensaje' => 'Si ese correo tiene una cuenta, te mandamos un enlace para '
                   . 'poner una contraseña nueva. Revisá también el spam.'];

    if ($email === '' || !clientes_email_valido($email)) {
        recuperar_responder($mismaRespuesta);
    }

    /* El tope se cobra ANTES de mirar si la cuenta existe, y el 429 es el
       único caso en que la respuesta cambia. Es información sobre quien
       pregunta, no sobre quién tiene cuenta. */
    if (recuperar_ritmo_supera('ip:' . clientes_ip())
        || recuperar_ritmo_supera('mail:' . $email)) {
        recuperar_responder(['ok' => false,
            'error' => 'tope',
            'mensaje' => 'Pediste el enlace varias veces. Esperá una hora o escribinos '
                       . 'por WhatsApp y lo resolvemos.'], 429);
    }

    try {
        $c = db_fila('SELECT id, email, nombre, hash, google_id, estado FROM clientes WHERE email = ?',
                     [$email]);
    } catch (Throwable $e) {
        $c = null;
    }

    /* Cuenta que no existe, cuenta dada de baja, o cuenta de Google sin
       contraseña: en los tres casos se contesta lo mismo y no se manda nada.

       Lo de Google merece un párrafo. Esa cuenta no tiene contraseña, así que
       no hay nada que restablecer. Podríamos mandarle un enlace y dejar que
       se cree una, y es tentador porque "es más cómodo". No se hace: le
       estaríamos creando una segunda puerta a una cuenta que hoy solo se abre
       con Google, y nadie pidió esa puerta. Si alguna vez la quiere, que la
       cree desde adentro de su cuenta, con la sesión abierta. */
    $esGoogleSinClave = $c
        && trim((string)($c['google_id'] ?? '')) !== ''
        && trim((string)($c['hash'] ?? '')) === '';

    if (!$c || (string)($c['estado'] ?? '') !== 'activo' || $esGoogleSinClave) {
        recuperar_responder($mismaRespuesta);
    }

    /* 32 bytes al azar. Lo que viaja; lo que se guarda es su huella. */
    $token  = bin2hex(random_bytes(32));
    $huella = hash('sha256', $token);

    try {
        /* Los pedidos anteriores de esta cuenta que siguen vivos se marcan
           usados. Si pidió tres enlaces porque no le llegaba, que valga el
           último: tener tres abiertos a la vez multiplica por tres las
           chances de que uno quede dando vueltas en una bandeja. */
        db_consulta("UPDATE claves_reset SET usado = ? WHERE cliente_id = ? AND usado IS NULL",
                    [db_ahora(), (int)$c['id']]);

        db_consulta("INSERT INTO claves_reset (cliente_id, huella, creado, expira, ip)
                     VALUES (?, ?, ?, ?, ?)",
                    [(int)$c['id'], $huella, db_ahora(),
                     date('Y-m-d H:i:s', time() + RECUPERAR_HORAS * 3600),
                     clientes_ip()]);
    } catch (Throwable $e) {
        /* Sin base no hay enlace. Se contesta lo mismo igual: que la base
           esté caída no es algo que este formulario tenga que contar. */
        recuperar_responder($mismaRespuesta);
    }

    /* El enlace. Va a cuenta.html, que es la misma pantalla donde entra y se
       registra: una pantalla menos que mantener, y el token se reconoce por
       el parámetro. */
    $base = rtrim((string)($cfg['sitio_url'] ?? 'https://vitalica.com.py'), '/');
    $enlace = $base . '/cuenta.html?clave=' . $token;

    $nombre = trim((string)($c['nombre'] ?? '')) ?: 'Hola';
    $texto =
        $nombre . ",\n\n" .
        "Pediste poner una contraseña nueva en tu cuenta de Vitalica.\n\n" .
        "Entrá acá y elegí la nueva:\n" . $enlace . "\n\n" .
        "El enlace sirve UNA sola vez y vence en una hora.\n\n" .
        "Si no fuiste vos, no hace falta que hagas nada: tu contraseña sigue\n" .
        "siendo la de siempre y este enlace vence solo.\n\n" .
        "Vitalica — Representante exclusivo de Olimp Sport Nutrition en Paraguay\n";

    /* CON DISEÑO, Y NO POR ESTÉTICA  ·  corregido el 21/10/2026
       --------------------------------------------------------------------
       Esto salía solo en texto plano, con el argumento de que un enlace y
       cuatro renglones no ganan nada con diseño. Era un error. Un correo
       pelado con un enlace larguísimo es exactamente lo que parece un
       phishing, y este es justo el correo donde le pedimos a alguien que
       cambie su contraseña: si se ve poco confiable, o lo ignora, o lo marca
       como spam y de paso ensucia la reputación del dominio.

       Va con la misma cara que el correo del pedido, así quien ya recibió uno
       reconoce el segundo.

       El texto plano NO se tira: enviarMail manda los dos formatos juntos
       (multipart/alternative) y el programa de correo elige. Quien bloquea
       HTML sigue viendo el enlace. */
    $htmlClave = '';
    $plantilla = __DIR__ . '/plantilla-clave.html';
    if (is_readable($plantilla)) {
        $e = fn($t) => htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8');
        $horas = RECUPERAR_HORAS === 1 ? 'una hora' : (RECUPERAR_HORAS . ' horas');
        $htmlClave = strtr((string)file_get_contents($plantilla), [
            '{{NOMBRE}}' => $e($nombre),
            /* El enlace va en un href y también como texto visible. En los dos
               casos escapado: el token es hexadecimal y no trae nada raro, pero
               escapar lo que entra a un HTML no se decide caso por caso. */
            '{{ENLACE}}' => $e($enlace),
            '{{HORAS}}'  => $e($horas),
        ]);
    }

    enviarMail($cfg, (string)$c['email'], 'Poné una contraseña nueva — Vitalica',
               $texto, '', $htmlClave);

    recuperar_responder($mismaRespuesta);
}

/* ===========================================================================
   CAMBIAR LA CONTRASEÑA CON EL ENLACE
   =========================================================================== */
if ($accion === 'cambiar') {

    $token = preg_replace('/[^a-f0-9]/', '', strtolower((string)($entra['token'] ?? '')));
    $clave = (string)($entra['clave'] ?? '');

    /* 64 y no 128: random_bytes(32) en hexadecimal son 64 caracteres. La
       primera version pedia 128 y rechazaba TODOS los enlaces, incluido el
       que acababa de mandar. Lo encontro la prueba de punta a punta. */
    if (strlen($token) !== 64) {
        recuperar_responder(['ok' => false,
            'error' => 'token',
            'mensaje' => 'Ese enlace no sirve. Pedí uno nuevo.'], 400);
    }

    /* La contraseña se revisa con la misma función que el registro. Si acá
       fuera más permisivo, el restablecimiento sería la forma de poner una
       clave que el registro no acepta. */
    $malaClave = clientes_revisar_clave($clave);
    if ($malaClave !== '') {
        recuperar_responder(['ok' => false, 'error' => 'clave', 'mensaje' => $malaClave], 400);
    }

    $huella = hash('sha256', $token);

    try {
        $f = db_fila("SELECT id, cliente_id, expira, usado FROM claves_reset WHERE huella = ?",
                     [$huella]);
    } catch (Throwable $e) {
        recuperar_responder(['ok' => false, 'error' => 'base',
            'mensaje' => 'No se pudo guardar. Probá de nuevo en un rato.'], 500);
    }

    /* Las tres razones por las que un enlace no vale se contestan igual: que
       no exista, que ya se haya usado y que haya vencido. Distinguirlas le
       diría a quien prueba enlaces al azar cuándo acertó uno real. */
    $noVale = !$f
           || $f['usado'] !== null
           || strtotime((string)$f['expira']) < time();

    if ($noVale) {
        recuperar_responder(['ok' => false,
            'error' => 'token',
            'mensaje' => 'Ese enlace ya no sirve: se usó o venció. Pedí uno nuevo.'], 400);
    }

    try {
        /* El orden importa. Primero se marca usado CON LA CONDICIÓN de que
           siga sin usar: si dos pedidos llegan a la vez —doble clic, dos
           pestañas— solo uno de los dos va a tocar una fila, y el otro se va
           sin cambiar nada. Comprobar y después escribir sin condición deja
           esa ventana abierta. */
        $st = db_consulta("UPDATE claves_reset SET usado = ? WHERE id = ? AND usado IS NULL",
                          [db_ahora(), (int)$f['id']]);

        /* rowCount() y no el statement: db_consulta() devuelve un PDOStatement,
           que como objeto siempre es verdadero. Comprobarlo a secas dejaba el
           control de doble uso sin hacer nada. */
        if ($st->rowCount() === 0) {
            recuperar_responder(['ok' => false, 'error' => 'token',
                'mensaje' => 'Ese enlace ya no sirve: se usó o venció. Pedí uno nuevo.'], 400);
        }

        db_consulta("UPDATE clientes SET hash = ? WHERE id = ?",
                    [password_hash($clave, PASSWORD_DEFAULT), (int)$f['cliente_id']]);

        /* Afuera todas las sesiones abiertas, incluida la de quien está
           cambiando la clave: entra de nuevo con la nueva y así queda claro
           que funcionó. */
        clientes_sesion_cerrar_todo((int)$f['cliente_id']);

        /* Y los intentos fallidos de ingreso, que si no lo dejan frenado con
           su contraseña nueva recién puesta. */
        $c = db_fila('SELECT email FROM clientes WHERE id = ?', [(int)$f['cliente_id']]);
        /* 'correo:' es la llave exacta que usa clientes_ingresar(). Con otro
           prefijo esto limpiaria un contador que no existe y la persona
           seguiria frenada con su contrasena recien puesta. */
        if ($c) clientes_limpiar_intentos('correo:' . clientes_email((string)$c['email']));

    } catch (Throwable $e) {
        recuperar_responder(['ok' => false, 'error' => 'base',
            'mensaje' => 'No se pudo guardar. Probá de nuevo en un rato.'], 500);
    }

    recuperar_responder(['ok' => true,
        'mensaje' => 'Listo. Entrá con tu contraseña nueva.']);
}

recuperar_responder(['ok' => false, 'error' => 'accion'], 400);
