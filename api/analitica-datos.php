<?php
/* ============================================================================
   VITALICA — api/analitica-datos.php  ·  TRAER LOS NÚMEROS DE GOOGLE
   ----------------------------------------------------------------------------
   Habla con la API de datos de Google Analytics 4 y devuelve los números que
   marketing mira todos los meses, para mostrarlos DENTRO del panel en vez de
   mandarlos a la pantalla de Google.

   CÓMO SE AUTENTICA, SIN NINGUNA LIBRERÍA
   ---------------------------------------
   Google pide un token OAuth2. Para un servidor que actúa por su cuenta —sin
   una persona que apriete "permitir"— el camino es una CUENTA DE SERVICIO:

     1) Se arma un JWT con los datos de la cuenta de servicio.
     2) Se firma con su clave privada (RS256). Para eso alcanza openssl, que
        ya está habilitado en el php.ini de este servidor.
     3) Se cambia ese JWT por un token en oauth2.googleapis.com.
     4) Con el token se pide el informe.

   Son cuarenta líneas y cero dependencias. La alternativa era instalar el SDK
   de Google con Composer, que en un cPanel compartido es pedir problemas.

   LA CREDENCIAL NO VIVE ACÁ NI EN GIT
   -----------------------------------
   El archivo .json que entrega Google es una llave: con eso se leen los datos
   de la cuenta. Va en api/analytics-credenciales.json, que está excluido del
   paquete de producción y del repositorio, igual que odoo-credenciales.ini.
   Se sube una sola vez por cPanel.

   SE CACHEA UNA HORA
   ------------------
   La API tiene cupo diario y el panel se abre muchas veces por día. Además,
   los números de Analytics no cambian de un minuto al otro: mirar el mismo
   dato quince veces no lo hace más cierto. Si la consulta falla, se sigue
   mostrando lo último que se pudo traer, con la fecha a la vista: un número
   de ayer sirve, una pantalla en blanco no.
   ============================================================================ */

declare(strict_types=1);

const ANALITICA_INI    = __DIR__ . '/analytics.ini';
const ANALITICA_CACHE  = __DIR__ . '/almacen/analitica-cache.json';
const ANALITICA_MINUTOS = 60;

/** Lee analytics.ini crudo. Devuelve [] si no está o no se puede leer. */
function analitica_ini(): array
{
    if (!is_readable(ANALITICA_INI)) return [];
    $ini = parse_ini_file(ANALITICA_INI, false, INI_SCANNER_TYPED);
    return is_array($ini) ? $ini : [];
}

/**
 * La configuración, o null si todavía no se puede hablar con Google.
 *
 * HAY DOS MANERAS DE ENTRAR, Y LAS DOS VALEN
 * ------------------------------------------
 *  - 'servicio': el .json de una cuenta de servicio. Es el camino corto, pero
 *    camping44.com.py tiene una política de organización que prohíbe crear esas
 *    llaves (iam.disableServiceAccountKeyCreation), así que hoy no se puede.
 *  - 'oauth': un permiso de solo lectura que una persona concede UNA vez desde
 *    analitica-autorizar.php. Google devuelve un "refresh token" que no vence
 *    mientras no se revoque, y con él el servidor pide tokens de una hora. No
 *    crea ninguna llave, así que la política no lo bloquea.
 *
 * Si están los dos, gana el .json: es el que no depende de la cuenta de nadie.
 */
function analitica_config(): ?array
{
    $ini = analitica_ini();
    if (!$ini) return null;

    $propiedad = trim((string)($ini['propiedad'] ?? ''));
    if ($propiedad === '') return null;

    /* --- Camino 1: cuenta de servicio --- */
    $claveRuta = trim((string)($ini['credenciales'] ?? ''));
    if ($claveRuta === '') $claveRuta = __DIR__ . '/analytics-credenciales.json';
    if (is_readable($claveRuta)) {
        $json = json_decode((string)file_get_contents($claveRuta), true);
        if (is_array($json) && !empty($json['client_email']) && !empty($json['private_key'])) {
            return [
                'propiedad' => $propiedad,
                'modo'      => 'servicio',
                'email'     => (string)$json['client_email'],
                'clave'     => (string)$json['private_key'],
            ];
        }
    }

    /* --- Camino 2: autorización de una persona --- */
    $id      = trim((string)($ini['cliente_id'] ?? ''));
    $secreto = trim((string)($ini['cliente_secreto'] ?? ''));
    $refresh = trim((string)($ini['refresh'] ?? ''));
    if ($id !== '' && $secreto !== '' && $refresh !== '') {
        return [
            'propiedad' => $propiedad,
            'modo'      => 'oauth',
            'id'        => $id,
            'secreto'   => $secreto,
            'refresh'   => $refresh,
        ];
    }

    return null;
}

/**
 * Guarda el refresh token en analytics.ini sin pisar lo demás.
 *
 * Se reescribe el archivo entero porque parse_ini_file no conserva comentarios
 * ni orden, y este archivo lo edita una persona por cPanel: devolverle un
 * archivo distinto del que escribió es la forma más rápida de que deje de
 * entenderlo. Por eso se trabaja sobre las líneas de texto.
 */
function analitica_guardar_refresh(string $refresh): bool
{
    if ($refresh === '') return false;

    $lineas = is_readable(ANALITICA_INI)
        ? (file(ANALITICA_INI, FILE_IGNORE_NEW_LINES) ?: [])
        : [];

    $nueva = 'refresh = "' . str_replace('"', '', $refresh) . '"';
    $puesta = false;
    foreach ($lineas as $i => $l) {
        if (preg_match('/^\s*refresh\s*=/', $l)) { $lineas[$i] = $nueva; $puesta = true; break; }
    }
    if (!$puesta) $lineas[] = $nueva;

    return (bool)@file_put_contents(ANALITICA_INI, implode("\n", $lineas) . "\n", LOCK_EX);
}

/** base64 para URL, que es lo que pide JWT: sin +, sin / y sin relleno. */
function analitica_b64(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

/** Un token de acceso de una hora, por el camino que corresponda. */
function analitica_token(array $cfg): ?string
{
    if (($cfg['modo'] ?? '') === 'oauth') {
        /* El refresh token ya es el permiso: se cambia por un token corto.
           No hay firma ni JWT que armar. */
        $r = analitica_post('https://oauth2.googleapis.com/token', http_build_query([
            'grant_type'    => 'refresh_token',
            'refresh_token' => $cfg['refresh'],
            'client_id'     => $cfg['id'],
            'client_secret' => $cfg['secreto'],
        ]), ['Content-Type: application/x-www-form-urlencoded']);

        $d = json_decode((string)$r, true);
        return (is_array($d) && !empty($d['access_token'])) ? (string)$d['access_token'] : null;
    }

    $ahora = time();
    $cabecera = analitica_b64(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
    $cuerpo   = analitica_b64(json_encode([
        'iss'   => $cfg['email'],
        'scope' => 'https://www.googleapis.com/auth/analytics.readonly',
        'aud'   => 'https://oauth2.googleapis.com/token',
        /* Una hora es el máximo que acepta Google. Como el token se usa en el
           acto y no se guarda, el riesgo de que quede dando vueltas es nulo. */
        'exp'   => $ahora + 3600,
        'iat'   => $ahora,
    ]));

    $firma = '';
    if (!openssl_sign($cabecera . '.' . $cuerpo, $firma, $cfg['clave'], 'sha256WithRSAEncryption')) {
        return null;
    }
    $jwt = $cabecera . '.' . $cuerpo . '.' . analitica_b64($firma);

    $r = analitica_post('https://oauth2.googleapis.com/token', http_build_query([
        'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        'assertion'  => $jwt,
    ]), ['Content-Type: application/x-www-form-urlencoded']);

    $d = json_decode((string)$r, true);
    return (is_array($d) && !empty($d['access_token'])) ? (string)$d['access_token'] : null;
}

/** POST con curl. Devuelve el cuerpo o null. */
function analitica_post(string $url, string $cuerpo, array $cabeceras)
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => $cuerpo,
        CURLOPT_HTTPHEADER     => $cabeceras,
        CURLOPT_RETURNTRANSFER => true,
        /* Diez segundos. El panel es una pantalla que alguien está mirando:
           si Google tarda más, es mejor mostrar el dato cacheado que dejarlo
           esperando delante de una pantalla en blanco. */
        CURLOPT_TIMEOUT        => 10,
        CURLOPT_CONNECTTIMEOUT => 5,
    ]);
    $r = curl_exec($ch);
    $codigo = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return ($codigo >= 200 && $codigo < 300) ? $r : null;
}

/** Pide un informe a GA4. */
function analitica_informe(array $cfg, string $token, array $cuerpo): ?array
{
    $r = analitica_post(
        'https://analyticsdata.googleapis.com/v1beta/properties/' . rawurlencode($cfg['propiedad']) . ':runReport',
        json_encode($cuerpo),
        ['Authorization: Bearer ' . $token, 'Content-Type: application/json']
    );
    $d = json_decode((string)$r, true);
    return is_array($d) ? $d : null;
}

/**
 * Los números del período. Devuelve:
 *   ['estado' => 'ok'|'sin-credencial'|'error', 'cuando' => ..., 'totales' => [...], 'fuentes' => [...]]
 *
 * $dias: cuántos días hacia atrás. 30 por defecto, que es como se lee el mes.
 */
function analitica_resumen(int $dias = 30, bool $forzar = false): array
{
    $cfg = analitica_config();
    if (!$cfg) return ['estado' => 'sin-credencial'];

    /* Caché primero. Se guarda por cantidad de días, porque "últimos 7" y
       "últimos 30" son informes distintos y pisarse uno al otro daría números
       que no corresponden al rótulo. */
    $llave = 'd' . $dias;
    $cache = is_readable(ANALITICA_CACHE)
        ? (json_decode((string)file_get_contents(ANALITICA_CACHE), true) ?: [])
        : [];

    $guardado = $cache[$llave] ?? null;
    if (!$forzar && is_array($guardado) &&
        (time() - (int)($guardado['ts'] ?? 0)) < ANALITICA_MINUTOS * 60) {
        return $guardado['datos'];
    }

    $token = analitica_token($cfg);
    if (!$token) {
        /* Sin token: si hay algo guardado, eso. Un número de ayer con la fecha
           a la vista es mejor que una pantalla que dice "error". */
        if (is_array($guardado)) {
            $viejo = $guardado['datos'];
            $viejo['viejo'] = true;
            return $viejo;
        }
        return ['estado' => 'error'];
    }

    $rango = [['startDate' => $dias . 'daysAgo', 'endDate' => 'today']];

    $tot = analitica_informe($cfg, $token, [
        'dateRanges' => $rango,
        'metrics'    => [
            ['name' => 'activeUsers'],
            ['name' => 'newUsers'],
            ['name' => 'sessions'],
            ['name' => 'userEngagementDuration'],
        ],
    ]);

    $fue = analitica_informe($cfg, $token, [
        'dateRanges' => $rango,
        'dimensions' => [['name' => 'sessionSourceMedium']],
        'metrics'    => [['name' => 'sessions']],
        'orderBys'   => [['metric' => ['metricName' => 'sessions'], 'desc' => true]],
        'limit'      => 8,
    ]);

    if (!$tot) {
        if (is_array($guardado)) { $v = $guardado['datos']; $v['viejo'] = true; return $v; }
        return ['estado' => 'error'];
    }

    $fila = $tot['rows'][0]['metricValues'] ?? [];
    $n = fn($i) => isset($fila[$i]['value']) ? (float)$fila[$i]['value'] : 0.0;

    $usuarios = (int)$n(0);
    $segundos = $n(3);

    $datos = [
        'estado'  => 'ok',
        'dias'    => $dias,
        'cuando'  => date('d/m/Y H:i'),
        'totales' => [
            'usuarios'  => $usuarios,
            'nuevos'    => (int)$n(1),
            'sesiones'  => (int)$n(2),
            /* Google devuelve el total de segundos de interacción. El número
               que se mira es el promedio POR USUARIO, que es como viene en el
               informe mensual. Sin usuarios no se divide por cero. */
            'tiempoSeg' => $usuarios > 0 ? (int)round($segundos / $usuarios) : 0,
        ],
        'fuentes' => [],
    ];

    foreach (($fue['rows'] ?? []) as $r) {
        $datos['fuentes'][] = [
            'fuente'   => (string)($r['dimensionValues'][0]['value'] ?? '—'),
            'sesiones' => (int)($r['metricValues'][0]['value'] ?? 0),
        ];
    }

    /* Guardar. Si la carpeta no existe o no se puede escribir, no es motivo
       para romper la pantalla: se devuelve el dato igual y la próxima vez se
       vuelve a pedir. */
    $cache[$llave] = ['ts' => time(), 'datos' => $datos];
    @mkdir(dirname(ANALITICA_CACHE), 0775, true);
    @file_put_contents(ANALITICA_CACHE, json_encode($cache), LOCK_EX);

    return $datos;
}

/** "1 min 39 s", que es como lo lee una persona. */
function analitica_duracion(int $seg): string
{
    if ($seg <= 0) return '—';
    $m = intdiv($seg, 60);
    $s = $seg % 60;
    return $m > 0 ? ($m . ' min ' . $s . ' s') : ($s . ' s');
}

/** 18234 -> "18 mil". Los informes de marketing se leen así. */
function analitica_corto(int $n): string
{
    if ($n >= 1000000) return rtrim(rtrim(number_format($n / 1000000, 1, ',', ''), '0'), ',') . ' M';
    if ($n >= 1000)    return number_format($n / 1000, 0, ',', '') . ' mil';
    return (string)$n;
}
