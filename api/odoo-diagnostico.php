<?php
/* ============================================================================
   VITALICA — api/odoo-diagnostico.php  ·  POR QUÉ NO SALE A ODOO
   ----------------------------------------------------------------------------
   El 15/10/2026 odoo-sync.php devolvió:

       Failed to connect to camping44.odoo.com port 443: Connection refused

   Ese error ocurre ANTES de mandar usuario y clave: la conexión no llegó a
   abrirse. Desde la oficina el mismo host responde 200 en menos de un
   segundo, así que Odoo está bien y el que no puede salir es este servidor.

   Desde afuera las tres causas posibles se ven iguales:
     a) el hosting bloquea las salidas,
     b) el hosting resuelve camping44.odoo.com a otra IP,
     c) Odoo rechaza la IP del hosting.

   Esta página las separa, porque la prueba la corre el servidor mismo:
   resuelve el nombre, intenta el TCP pelado, y repite todo contra dos hosts
   de control que sabemos que funcionan (Google, que es a donde ya sale la
   analítica). Si Google anda y Odoo no, es (b) o (c). Si no sale a ninguno,
   es (a) y hay que hablar con el hosting.

   SOLO ADMINISTRADOR, y no muestra ninguna credencial: de config.php lee la
   url y nada más, para saber a qué host apuntar.

   Se puede borrar cuando el problema esté resuelto.
   ============================================================================ */

declare(strict_types=1);
require_once __DIR__ . '/sesion.php';

sesion_exigir_admin();

$cfgArchivo = __DIR__ . '/config.php';
$cfg  = is_readable($cfgArchivo) ? (require $cfgArchivo) : [];
$url  = (string)($cfg['odoo']['url'] ?? 'https://camping44.odoo.com');

/* Del config sale SOLO el host. La clave no se lee, no se muestra y no viaja
   a ninguna parte: lo que falla acá es la red, no la autenticación. */
$hostOdoo = parse_url($url, PHP_URL_HOST) ?: 'camping44.odoo.com';

/* Los dos de control. googleapis.com es exactamente a donde ya sale la
   analítica todos los días, así que si ese falla, lo que se rompió es la
   salida entera y no tiene nada que ver con Odoo. */
/* La cuarta fila es la que decide, y se agregó el 15/10/2026 después de la
   primera corrida. Ahí se vio que los dos controles habían salido por IPv6
   (2001:4860:...) y Odoo por IPv4, porque camping44.odoo.com no tiene AAAA:
   solo existe en IPv4. O sea que los controles nunca probaron el camino que
   Odoo está obligado a usar, y no probaban nada.

   Esta fila fuerza a Google por IPv4. Si también se cae, lo que está cortado
   es la salida IPv4 entera y Odoo es solo el primero que se nota. */
$objetivos = [
    [$hostOdoo,            'Odoo',                       false],
    ['www.googleapis.com', 'Google APIs (control)',      false],
    ['www.google.com',     'Google (control)',           false],
    ['www.google.com',     'Google forzado a IPv4',      true],
];

/* Un destino cualquiera, por ?host=loquesea. Se agregó el 15/10/2026 para
   probar dónde vive n8n sin tener que armar un paquete nuevo cada vez: si
   n8n también está en una nube bloqueada, el plan B no existe y conviene
   saberlo antes de montarlo.

   Se limpia a conciencia. Esto corre dentro del servidor y le dice a qué
   dirección conectarse: aceptar cualquier cosa sería dejar que alguien con
   sesión de admin lo use para golpear puertas ajenas desde nuestra IP.
   Solo nombre de host -letras, números, puntos y guiones- y solo el 443.
   Nada de IPs sueltas, ni puertos, ni rutas, ni esquemas. */
$hostLibre = trim((string)($_GET['host'] ?? ''));
if ($hostLibre !== '') {
    $hostLibre = preg_replace('~^[a-z]+://~i', '', $hostLibre);  // por si pegan la URL entera
    $hostLibre = explode('/', $hostLibre)[0];
    $hostLibre = explode(':', $hostLibre)[0];

    /* La última etiqueta tiene que ser un dominio de verdad —letras— y no
       números. Sin eso pasaban las IPs: 127.0.0.1, 10.0.0.1, 192.168.44.13 y,
       la peor, 169.254.169.254, que es el punto de metadatos de las nubes y en
       muchos hostings devuelve credenciales.

       Esta pantalla pide sesión de administrador, así que no es una puerta
       abierta. Pero convierte al servidor en una herramienta para mirar la red
       interna del hosting, y eso no es lo que vino a hacer: lo suyo es
       responder si se llega a Odoo. */
    $valido = (bool)preg_match('/^(?=.{1,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
                             . '(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*'
                             . '\.[a-z]{2,63}$/i', $hostLibre);

    /* Y aunque el nombre sea válido, puede apuntar a una dirección interna:
       cualquiera registra un dominio que resuelve a 127.0.0.1. Se comprueba
       contra dónde apunta de verdad, no contra cómo se escribe. */
    if ($valido) {
        $ip = gethostbyname($hostLibre);
        if ($ip !== $hostLibre && !filter_var($ip, FILTER_VALIDATE_IP,
                FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            $valido = false;
        }
    }

    if ($valido) $objetivos[] = [$hostLibre, 'Lo que pediste', false];
    else         $hostLibre = '';
}

/* ---------------------------------------------------------------------------
   Las tres pruebas por host. Cada una responde una pregunta distinta y por
   eso están separadas: el nombre resuelve, el TCP abre, el HTTPS contesta.
   --------------------------------------------------------------------------- */

function prueba_dns(string $host): array
{
    $t = microtime(true);
    $ip = gethostbyname($host);
    $ms = (int)round((microtime(true) - $t) * 1000);

    // gethostbyname devuelve el nombre tal cual cuando no pudo resolver.
    if ($ip === $host) return ['ok' => false, 'texto' => 'no resuelve', 'ms' => $ms];
    return ['ok' => true, 'texto' => $ip, 'ms' => $ms];
}

function prueba_tcp(string $host, bool $forzarV4 = false, int $puerto = 443): array
{
    /* Forzar IPv4 es conectarse a la IP literal: gethostbyname solo devuelve
       registros A, nunca AAAA. Sin esto fsockopen elige el camino que quiera
       -y elige IPv6 cuando existe-, que es justo lo que ocultó el problema. */
    $destino = $forzarV4 ? gethostbyname($host) : $host;

    $t = microtime(true);
    $errno = 0; $errstr = '';
    /* fsockopen a secas: sin TLS, sin HTTP. Si esto abre, el camino existe y
       lo que falle después es del otro lado. */
    $s = @fsockopen($destino, $puerto, $errno, $errstr, 8);
    $ms = (int)round((microtime(true) - $t) * 1000);

    if ($s) { fclose($s); return ['ok' => true, 'texto' => 'abre', 'ms' => $ms]; }
    return ['ok' => false, 'texto' => trim("$errstr (errno $errno)"), 'ms' => $ms];
}

function prueba_https(string $host, bool $forzarV4 = false): array
{
    if (!function_exists('curl_init')) {
        return ['ok' => false, 'texto' => 'curl no está instalado', 'ms' => 0];
    }
    $t = microtime(true);
    $ch = curl_init('https://' . $host . '/');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_NOBODY         => true,
        CURLOPT_TIMEOUT        => 12,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => false,
    ]);
    if ($forzarV4) curl_setopt($ch, CURLOPT_IPRESOLVE, CURL_IPRESOLVE_V4);
    curl_exec($ch);
    $codigo = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $ipReal = (string)curl_getinfo($ch, CURLINFO_PRIMARY_IP);
    $error  = curl_error($ch);
    curl_close($ch);
    $ms = (int)round((microtime(true) - $t) * 1000);

    if ($codigo > 0) {
        return ['ok' => true, 'texto' => 'HTTP ' . $codigo . ' desde ' . $ipReal, 'ms' => $ms];
    }
    return ['ok' => false, 'texto' => $error ?: 'sin respuesta', 'ms' => $ms];
}

$filas = [];
foreach ($objetivos as [$host, $etiqueta, $v4]) {
    $filas[] = [
        'etiqueta' => $etiqueta,
        'host'     => $host,
        'dns'      => prueba_dns($host),
        'tcp'      => prueba_tcp($host, $v4),
        'https'    => prueba_https($host, $v4),
    ];
}

/* La IP con la que este servidor sale a internet. Es el dato que pide el
   hosting cuando uno reclama, y el que habría que desbloquear en Odoo si el
   problema fuera del lado de ellos. Si no sale a internet, queda vacío y eso
   ya es una respuesta. */
$ipSalida = '';
if (function_exists('curl_init')) {
    $ch = curl_init('https://api.ipify.org');
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10,
                            CURLOPT_CONNECTTIMEOUT => 6]);
    $r = curl_exec($ch);
    curl_close($ch);
    if (is_string($r) && filter_var(trim($r), FILTER_VALIDATE_IP)) $ipSalida = trim($r);
}

/* Algunos hostings obligan a salir por un proxy y lo dejan en el entorno.
   Si existe y el código no lo usa, "Connection refused" es exactamente lo
   que se ve. */
$proxys = [];
foreach (['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'no_proxy'] as $v) {
    $x = getenv($v);
    if ($x !== false && $x !== '') $proxys[$v] = $x;
}

/* El veredicto, para no hacerle leer una tabla a quien solo quiere saber a
   quién reclamar. */
$odooAnda   = $filas[0]['https']['ok'];
$googleAnda = $filas[1]['https']['ok'] || $filas[2]['https']['ok'];
$v4Anda     = $filas[3]['https']['ok'];

if ($odooAnda) {
    $veredicto = ['ok', 'El servidor sí llega a Odoo.',
        'La conexión funciona. Si odoo-sync.php sigue fallando, el problema pasó a ser de usuario, base o clave, no de red.'];
} elseif (!$googleAnda) {
    $veredicto = ['mal', 'Este servidor no sale a internet.',
        'Fallan Odoo y los dos controles. El hosting está bloqueando las conexiones salientes: hay que pedirles que habiliten el puerto 443 saliente para esta cuenta.'];
} elseif (!$v4Anda) {
    /* El caso real del 15/10/2026. No es un bloqueo contra Odoo: es que por
       IPv4 no sale nada, y Odoo es el único destino que no tiene IPv6 para
       esquivarlo. Se nombra así de explícito porque es lo que hay que
       pedirle al hosting, y pedir otra cosa hace perder días. */
    $veredicto = ['mal', 'Este servidor no tiene salida por IPv4.',
        'Google funciona por IPv6 pero se cae forzado a IPv4, igual que Odoo. '
        . 'camping44.odoo.com existe solo en IPv4, así que no tiene por dónde salir. '
        . 'Al hosting hay que pedirle que habilite las conexiones salientes IPv4 al '
        . 'puerto 443 para esta cuenta: no es un problema de Odoo.'];
} elseif (!$filas[0]['dns']['ok']) {
    $veredicto = ['mal', 'El servidor no resuelve el nombre de Odoo.',
        'Sale a internet pero no sabe a qué IP es camping44.odoo.com. Es un problema de DNS del hosting.'];
} elseif (!$filas[0]['tcp']['ok']) {
    $veredicto = ['mal', 'Odoo rechaza la conexión de este servidor.',
        'Sale a internet y resuelve bien el nombre, pero al abrir el puerto 443 le cierran la puerta. O el hosting filtra ese destino en particular, o Odoo tiene bloqueada la IP de salida que figura abajo.'];
} else {
    $veredicto = ['mal', 'La conexión abre pero el HTTPS falla.',
        'Mirá el detalle de la fila de Odoo: ahí está el error exacto de TLS.'];
}

$e  = fn($t): string => htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8');
?>
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Diagnóstico de salida a Odoo · Vitalica</title>
<link rel="icon" href="../favicon.ico" sizes="any">
<style>
  :root{--papel:#F5F7F9;--tarjeta:#fff;--tinta:#10131A;--suave:#5A626E;
        --linea:#DCE1E7;--naranja:#C85F13;--verde:#1F7A52;--rojo:#B3402F}
  *{box-sizing:border-box}
  body{margin:0;padding:0 0 70px;background:var(--papel);color:var(--tinta);
       font:15px/1.6 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
  .caja{max-width:880px;margin:0 auto;padding:36px 20px}
  h1{font-size:23px;margin:0 0 4px}
  .sub{color:var(--suave);font-size:14px;margin:0 0 24px}
  .sub a{color:var(--naranja)}
  h2{font-size:16px;margin:28px 0 10px}
  .panel{background:var(--tarjeta);border:1px solid var(--linea);border-radius:12px;
         padding:18px 20px;margin-bottom:14px}
  .aviso{border-radius:10px;padding:14px 16px;margin-bottom:16px;font-size:14px}
  .aviso--mal{background:#FBECE9;border:1px solid #E7B8AF;color:#8A2E22}
  .aviso--ok{background:#E8F4EE;border:1px solid #9FD3BA;color:#14543A}
  table{width:100%;border-collapse:collapse;font-size:14px}
  th,td{padding:9px 12px;text-align:left;border-bottom:1px solid #EEF1F4;
        vertical-align:top}
  th{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--suave)}
  .si{color:var(--verde);font-weight:700}
  .no{color:var(--rojo);font-weight:700}
  .ms{color:var(--suave);font-size:12.5px}
  code{font-family:ui-monospace,Consolas,monospace;background:#EEF1F4;padding:2px 6px;
       border-radius:4px;font-size:13px}
  .nota{color:var(--suave);font-size:13.5px;line-height:1.55}
</style>
</head>
<body>
<div class="caja">

  <h1>Por qué no sale a Odoo</h1>
  <p class="sub">
    <a href="acceso.php">← Menú</a> ·
    <a href="odoo-sync.php">Precios de Odoo</a> ·
    Las pruebas las corre este servidor, no tu navegador.
  </p>

  <form method="get" class="panel" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
    <label for="host" style="font-size:14px">Probar otro destino:</label>
    <input id="host" name="host" type="text" value="<?= $e($hostLibre) ?>"
           placeholder="n8n.midominio.com"
           style="flex:1;min-width:220px;padding:9px 12px;border:1px solid var(--linea);
                  border-radius:8px;font:inherit">
    <button type="submit" style="padding:10px 18px;border-radius:999px;border:0;
            background:#24262B;color:#fff;font-weight:700;cursor:pointer">Probar</button>
  </form>

  <div class="aviso aviso--<?= $veredicto[0] === 'ok' ? 'ok' : 'mal' ?>">
    <strong><?= $e($veredicto[1]) ?></strong><br><?= $e($veredicto[2]) ?>
  </div>

  <div class="panel" style="padding:0;overflow:auto">
    <table>
      <tr><th>Destino</th><th>Nombre → IP</th><th>Puerto 443</th><th>HTTPS</th></tr>
      <?php foreach ($filas as $f): ?>
        <tr>
          <td><strong><?= $e($f['etiqueta']) ?></strong><br>
              <span class="ms"><?= $e($f['host']) ?></span></td>
          <?php foreach (['dns', 'tcp', 'https'] as $k): ?>
            <td>
              <span class="<?= $f[$k]['ok'] ? 'si' : 'no' ?>"><?= $f[$k]['ok'] ? '✓' : '✗' ?></span>
              <?= $e($f[$k]['texto']) ?>
              <br><span class="ms"><?= $e($f[$k]['ms']) ?> ms</span>
            </td>
          <?php endforeach; ?>
        </tr>
      <?php endforeach; ?>
    </table>
  </div>

  <h2>Datos para reclamar</h2>
  <div class="panel">
    <p class="nota">
      IP con la que este servidor sale a internet:
      <?php if ($ipSalida): ?><code><?= $e($ipSalida) ?></code><?php
            else: ?><strong>no se pudo averiguar</strong> — que es otra señal de que
            no hay salida<?php endif; ?>
    </p>
    <?php if ($proxys): ?>
      <p class="nota">Este hosting tiene proxy configurado en el entorno. Si obliga a
        salir por ahí, cualquier conexión directa da justamente
        «Connection refused»:</p>
      <?php foreach ($proxys as $k => $v): ?>
        <p class="nota"><code><?= $e($k) ?></code> = <code><?= $e($v) ?></code></p>
      <?php endforeach; ?>
    <?php else: ?>
      <p class="nota">No hay proxy configurado en el entorno del servidor.</p>
    <?php endif; ?>
    <p class="nota">
      cURL: <?= function_exists('curl_init') ? 'disponible' : '<strong>no está instalado</strong>' ?> ·
      allow_url_fopen: <?= ini_get('allow_url_fopen') ? 'sí' : 'no' ?>
    </p>
  </div>

  <p class="nota">Esta página se puede borrar cuando el problema esté resuelto.
    No muestra claves, pero no hace falta que siga existiendo.</p>

</div>
</body>
</html>
