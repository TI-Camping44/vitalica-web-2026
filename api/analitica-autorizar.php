<?php
/* ============================================================================
   VITALICA — api/analitica-autorizar.php  ·  DARLE PERMISO A LA WEB
   ----------------------------------------------------------------------------
   Una pantalla que se usa UNA vez: conecta el panel con Google Analytics para
   que la pantalla de Analítica traiga los números sola.

   POR QUÉ NO ES UNA LLAVE
   -----------------------
   El camino normal era bajar un archivo .json de una cuenta de servicio. La
   organización camping44.com.py lo tiene prohibido por política
   (iam.disableServiceAccountKeyCreation), y esa política está bien puesta: una
   llave filtrada es una llave que cualquiera usa desde cualquier lado.

   Acá en cambio una persona entra con su cuenta de Google y le concede al
   sitio permiso de SOLO LECTURA sobre Analytics. Google devuelve un "refresh
   token", que es un permiso revocable y atado a esa cuenta: si mañana se quiere
   cortar, se entra a la cuenta de Google → Seguridad → Accesos de terceros y se
   quita. Una llave no se revoca así.

   QUÉ TOCA ESTA PANTALLA
   ----------------------
   Solo api/analytics.ini. Nada más. Y lo único que guarda ahí es el permiso:
   el secreto del cliente lo escribe quien configura, y nunca se muestra de
   vuelta en pantalla.

   SOLO ADMINISTRADOR. Mirar los números es información y lo ve marketing;
   conectar la web a una cuenta de Google es una decisión, y esa la toma quien
   administra.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/sesion.php';
require_once __DIR__ . '/analitica-datos.php';

sesion_exigir_admin();

/* Los permisos se piden desde analitica-datos.php (ANALITICA_SCOPE): los dos
   de solo lectura, Analytics y Search Console. Viven allá porque allá se usan;
   tenerlos escritos en dos lugares terminaría en que se piden unos y se usan
   otros, y eso se nota recién cuando falla una consulta. */

/* --- La dirección de vuelta -------------------------------------------------
   Google exige que coincida EXACTA con la que se cargue en la consola, así que
   se arma desde la petición y se muestra en pantalla para copiarla tal cual.
   Si el sitio está detrás de Cloudflare, el https lo informa la cabecera. */
$esHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
$host    = (string)($_SERVER['HTTP_HOST'] ?? 'vitalica.com.py');
$ruta    = strtok((string)($_SERVER['REQUEST_URI'] ?? '/api/analitica-autorizar.php'), '?');
$VUELTA  = ($esHttps ? 'https://' : 'http://') . $host . $ruta;

$ini     = analitica_ini();
$id      = trim((string)($ini['cliente_id'] ?? ''));
$secreto = trim((string)($ini['cliente_secreto'] ?? ''));
$propiedad = trim((string)($ini['propiedad'] ?? ''));
$yaHay   = trim((string)($ini['refresh'] ?? '')) !== '';

$aviso = '';
$error = '';

/* --- Guardar los datos del cliente ------------------------------------------
   Se escriben en analytics.ini, que está fuera de git y fuera del paquete de
   producción, igual que las credenciales de Odoo. */
if (($_POST['accion'] ?? '') === 'guardar') {
    $nid  = trim((string)($_POST['cliente_id'] ?? ''));
    $nsec = trim((string)($_POST['cliente_secreto'] ?? ''));
    $nprop= preg_replace('/\D+/', '', (string)($_POST['propiedad'] ?? ''));

    if ($nid === '' || $nsec === '' || $nprop === '') {
        $error = 'Faltan datos: hacen falta los tres.';
    } else {
        $lineas = is_readable(ANALITICA_INI)
            ? (file(ANALITICA_INI, FILE_IGNORE_NEW_LINES) ?: [])
            : [];
        $nuevos = [
            'propiedad'       => $nprop,
            'cliente_id'      => '"' . str_replace('"', '', $nid) . '"',
            'cliente_secreto' => '"' . str_replace('"', '', $nsec) . '"',
        ];
        foreach ($nuevos as $clave => $valor) {
            $linea = $clave . ' = ' . $valor;
            $puesta = false;
            foreach ($lineas as $i => $l) {
                if (preg_match('/^\s*' . $clave . '\s*=/', $l)) { $lineas[$i] = $linea; $puesta = true; break; }
            }
            if (!$puesta) $lineas[] = $linea;
        }
        if (@file_put_contents(ANALITICA_INI, implode("\n", $lineas) . "\n", LOCK_EX)) {
            header('Location: analitica-autorizar.php?guardado=1');
            exit;
        }
        $error = 'No se pudo escribir api/analytics.ini. Revisá los permisos de la carpeta.';
    }
}

if (isset($_GET['guardado'])) $aviso = 'Datos guardados. Ahora tocá "Conectar con Google".';

/* --- Ir a pedirle permiso a Google ------------------------------------------
   access_type=offline es lo que hace que Google devuelva el refresh token, y
   prompt=consent lo fuerza aunque la cuenta ya haya autorizado antes: sin eso,
   la segunda vez vuelve sin refresh y la conexión queda a medias. */
if (isset($_GET['ir']) && $id !== '' && $secreto !== '') {
    $estado = bin2hex(random_bytes(16));
    $_SESSION['analitica_estado'] = $estado;
    $url = 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
        'client_id'     => $id,
        'redirect_uri'  => $VUELTA,
        'response_type' => 'code',
        'scope'         => ANALITICA_SCOPE,
        'access_type'   => 'offline',
        'prompt'        => 'consent',
        'state'         => $estado,
    ]);
    header('Location: ' . $url);
    exit;
}

/* --- La vuelta de Google ----------------------------------------------------
   Llega con ?code=. Se cambia por el refresh token del lado del servidor: el
   código viaja por la barra de direcciones, el token no. */
if (isset($_GET['code'])) {
    $estado = (string)($_GET['state'] ?? '');
    if ($estado === '' || !hash_equals((string)($_SESSION['analitica_estado'] ?? ''), $estado)) {
        $error = 'La vuelta de Google no coincide con el pedido. Volvé a empezar.';
    } else {
        unset($_SESSION['analitica_estado']);
        $r = analitica_post('https://oauth2.googleapis.com/token', http_build_query([
            'code'          => (string)$_GET['code'],
            'client_id'     => $id,
            'client_secret' => $secreto,
            'redirect_uri'  => $VUELTA,
            'grant_type'    => 'authorization_code',
        ]), ['Content-Type: application/x-www-form-urlencoded']);

        $d = json_decode((string)$r, true);
        if (is_array($d) && !empty($d['refresh_token'])) {
            if (analitica_guardar_refresh((string)$d['refresh_token'])) {
                header('Location: analitica-autorizar.php?listo=1');
                exit;
            }
            $error = 'Google dio el permiso pero no se pudo guardar en api/analytics.ini.';
        } else {
            /* Sin refresh_token: casi siempre es que la cuenta ya había
               autorizado y Google no lo repite. prompt=consent lo evita, pero
               si igual pasa, se quita el acceso en la cuenta y se reintenta. */
            $error = 'Google no devolvió el permiso renovable. Entrá a tu cuenta de Google → '
                   . 'Seguridad → Accesos de terceros, quitá "Vitalica" y volvé a intentar.';
        }
    }
}

if (isset($_GET['listo'])) { $aviso = '¡Listo! La pantalla de Analítica ya trae los números sola.'; $yaHay = true; }

/* --- ¿Funciona de verdad? ---------------------------------------------------
   No alcanza con tener el permiso guardado: puede estar vencido o sin lectura
   sobre la propiedad. Se prueba una consulta real y se dice qué pasó. */
$prueba = null;
if ($yaHay) {
    $cfg = analitica_config();
    $prueba = ($cfg && analitica_token($cfg)) ? 'ok' : 'falla';
}

$e = fn($t): string => htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8');
?>
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Conectar Analytics · Vitalica</title>
<link rel="icon" href="../favicon.ico" sizes="any">
<style>
  :root{--negro:#0F0F10;--panel:#17181B;--linea:#2A2D33;--naranja:#EF7D2A;
        --naranja-claro:#FFA765;--texto:#F3F4F6;--apagado:#9BA2AD}
  *{box-sizing:border-box}
  body{margin:0;padding:0 0 70px;background:var(--negro);color:var(--texto);
       font:15px/1.65 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
  a{color:var(--naranja-claro)}
  .caja{max-width:780px;margin:0 auto;padding:0 20px}
  .banda{background:linear-gradient(120deg,#121316,#1B1D22 55%,#241A12);
         border-bottom:1px solid var(--linea);padding:28px 0 24px;margin-bottom:26px}
  .banda h1{font-size:13px;letter-spacing:.18em;text-transform:uppercase;
            color:var(--naranja);margin:0 0 6px;font-weight:700}
  .banda p{margin:0;font-size:25px;font-weight:800;letter-spacing:-.02em}
  h2{font-size:12.5px;letter-spacing:.16em;text-transform:uppercase;
     color:var(--apagado);margin:30px 0 12px;font-weight:700}
  .panel{background:var(--panel);border:1px solid var(--linea);border-radius:16px;
         padding:20px 22px;margin-bottom:14px}
  .panel p{margin:0 0 10px}
  .panel p:last-child{margin-bottom:0}
  ol{margin:0;padding-left:20px}
  li{margin-bottom:10px}
  code{font-family:ui-monospace,Consolas,monospace;background:#121316;
       border:1px solid var(--linea);padding:3px 8px;border-radius:6px;
       font-size:13px;color:var(--naranja-claro);word-break:break-all}
  label{display:block;font-size:13px;color:var(--apagado);margin:14px 0 5px}
  input[type=text],input[type=password]{width:100%;padding:11px 13px;border-radius:10px;
       border:1px solid var(--linea);background:#121316;color:var(--texto);
       font:14px ui-monospace,Consolas,monospace}
  input:focus{outline:none;border-color:var(--naranja)}
  button,.boton{display:inline-block;margin-top:16px;padding:11px 20px;border-radius:999px;
         border:0;background:var(--naranja);color:#1A0D03;font-weight:700;font-size:14.5px;
         cursor:pointer;text-decoration:none}
  .boton.gris{background:#24262B;color:var(--texto);border:1px solid var(--linea)}
  .ok{background:#10201A;border:1px solid #1F5240;color:#A9E7C9;border-radius:14px;
      padding:15px 18px;margin-bottom:16px;font-size:14px}
  .mal{background:#231314;border:1px solid #5C2A2D;color:#F0BDC0;border-radius:14px;
       padding:15px 18px;margin-bottom:16px;font-size:14px}
  .nota{color:var(--apagado);font-size:13.5px;line-height:1.6}
</style>
</head>
<body>

<div class="banda">
  <div class="caja">
    <h1>Área interna · Configuración</h1>
    <p>Conectar la web con Google Analytics</p>
  </div>
</div>

<div class="caja">

  <?php if ($aviso): ?><div class="ok"><?= $e($aviso) ?></div><?php endif; ?>
  <?php if ($error): ?><div class="mal"><?= $e($error) ?></div><?php endif; ?>

  <?php if ($prueba === 'ok'): ?>
    <div class="ok">
      <strong>Conectado.</strong> El servidor puede leer la propiedad
      <?= $e($propiedad) ?>. <a href="analitica.php">Ver los números →</a>
    </div>
  <?php elseif ($prueba === 'falla'): ?>
    <div class="mal">
      <strong>Hay un permiso guardado pero Google lo rechaza.</strong>
      Puede ser que lo hayan revocado desde la cuenta, o que esa cuenta no tenga
      lectura sobre la propiedad. Volvé a conectar más abajo.
    </div>
  <?php endif; ?>

  <h2>Qué hay que hacer, una sola vez</h2>
  <div class="panel">
    <ol>
      <li>En <a href="https://console.cloud.google.com/auth/clients?project=vitalica-web-511417"
            target="_blank" rel="noopener">Google Cloud → Clientes</a>, crear un
          <strong>ID de cliente de OAuth</strong> de tipo <strong>Aplicación web</strong>.</li>
      <li>En “URI de redireccionamiento autorizados”, pegar exactamente esto:<br>
          <code><?= $e($VUELTA) ?></code></li>
      <li>Copiar el <strong>ID de cliente</strong> y el <strong>secreto</strong> que aparecen
          al crearlo, y pegarlos acá abajo.</li>
      <li>Tocar <strong>Conectar con Google</strong> y elegir la cuenta que tenga acceso
          a la propiedad de Analytics.</li>
    </ol>
    <p class="nota" style="margin-top:14px">
      El permiso que se concede es solo de lectura de informes. No da acceso al
      correo, ni al Drive, ni a cambiar nada en Analytics. Se puede quitar cuando
      se quiera desde la cuenta de Google, en Seguridad → Accesos de terceros.
    </p>
  </div>

  <h2>Los datos del cliente</h2>
  <form class="panel" method="post" autocomplete="off">
    <input type="hidden" name="accion" value="guardar">

    <label for="propiedad">ID numérico de la propiedad de Analytics</label>
    <input type="text" id="propiedad" name="propiedad" inputmode="numeric"
           value="<?= $e($propiedad !== '' ? $propiedad : '524954337') ?>">

    <label for="cliente_id">ID de cliente</label>
    <input type="text" id="cliente_id" name="cliente_id"
           value="<?= $e($id) ?>" placeholder="…apps.googleusercontent.com">

    <label for="cliente_secreto">Secreto del cliente<?= $secreto !== '' ? ' (ya guardado)' : '' ?></label>
    <input type="password" id="cliente_secreto" name="cliente_secreto"
           value="<?= $e($secreto) ?>" placeholder="GOCSPX-…">

    <button type="submit">Guardar</button>
  </form>

  <?php if ($id !== '' && $secreto !== ''): ?>
    <a class="boton" href="?ir=1">Conectar con Google →</a>
  <?php else: ?>
    <p class="nota">Guardá los tres datos de arriba y aparece el botón para conectar.</p>
  <?php endif; ?>

  <p style="margin-top:28px"><a href="acceso.php">← Volver al menú</a></p>

</div>
</body>
</html>
