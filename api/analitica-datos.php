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

/* Los dos permisos que se piden, los dos de solo lectura.
   - analytics.readonly  : los informes de la propiedad (quién entró).
   - webmasters.readonly : Search Console (qué buscaron ANTES de entrar).
   Van juntos en una sola autorización: pedirlos de a uno obligaría a la
   persona a pasar dos veces por la pantalla de Google. */
const ANALITICA_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'
                      . ' https://www.googleapis.com/auth/webmasters.readonly';

/* El sitio tal como lo nombra Search Console. "sc-domain:" es la propiedad de
   dominio, que cubre www y sin www, http y https. Se puede cambiar desde
   analytics.ini si algún día la propiedad pasa a ser por prefijo de URL. */
const ANALITICA_SITIO = 'sc-domain:vitalica.com.py';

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
            /* El sitio de Search Console va al lado de la propiedad porque son
               la misma decisión: qué web se está mirando. */
            'sitio'     => trim((string)($ini['sitio'] ?? '')) ?: ANALITICA_SITIO,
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

const ANALITICA_MESES = [1 => 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
                         'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/**
 * Los últimos N meses, del más nuevo al más viejo, para el selector.
 *
 * La etiqueta lleva el año SOLO cuando no es el año en curso. Doce botones que
 * dicen "Octubre 2026, Septiembre 2026, Agosto 2026…" repiten el mismo 2026
 * doce veces y no entran en una fila; "Octubre, Septiembre, Agosto… Diciembre
 * 25" dice lo mismo y se lee de un golpe.
 */
function analitica_meses(int $cuantos = 12): array
{
    $hoy = new DateTimeImmutable('first day of this month');
    $anioActual = $hoy->format('Y');
    $lista = [];
    for ($i = 0; $i < $cuantos; $i++) {
        $m = $hoy->modify("-$i month");
        $nombre = ANALITICA_MESES[(int)$m->format('n')];
        $lista[] = [
            'clave'    => $m->format('Y-m'),
            'texto'    => $nombre . ' ' . $m->format('Y'),
            'etiqueta' => $m->format('Y') === $anioActual ? $nombre : ($nombre . ' ' . $m->format('y')),
        ];
    }
    return $lista;
}

/**
 * Qué período se está mirando, a partir de lo que vino por la barra de
 * direcciones. Devuelve fechas en YYYY-MM-DD, que es lo que pide la API.
 *
 * CONTRA QUÉ SE COMPARA
 * ---------------------
 * Un mes a medio terminar comparado contra un mes entero da una caída que no
 * existe. Por eso, cuando se mira un mes, se compara contra EL MISMO TRAMO del
 * mes anterior: del 1 al 12 de octubre contra el 1 al 12 de septiembre. Cuando
 * se miran "los últimos N días", se compara contra los N días de antes.
 */
function analitica_periodo(array $get): array
{
    $hoy = new DateTimeImmutable('today');

    $mes = (string)($get['mes'] ?? '');
    if (preg_match('/^(\d{4})-(\d{2})$/', $mes, $m)) {
        $ini = new DateTimeImmutable(sprintf('%04d-%02d-01', (int)$m[1], (int)$m[2]));
        $fin = $ini->modify('last day of this month');
        if ($fin > $hoy) $fin = $hoy;          // el mes en curso llega hasta hoy
        if ($ini > $hoy) { $ini = $hoy; $fin = $hoy; }

        $dia = (int)$fin->format('j');
        $pIni = $ini->modify('-1 month');
        $largoPrev = (int)$pIni->modify('last day of this month')->format('j');
        $pFin = $pIni->modify('+' . (min($dia, $largoPrev) - 1) . ' day');

        return [
            'clave'  => 'm' . $ini->format('Y-m'),
            'modo'   => 'mes',
            'mes'    => $ini->format('Y-m'),
            'titulo' => ANALITICA_MESES[(int)$ini->format('n')] . ' ' . $ini->format('Y'),
            'desde'  => $ini->format('Y-m-d'),
            'hasta'  => $fin->format('Y-m-d'),
            'pDesde' => $pIni->format('Y-m-d'),
            'pHasta' => $pFin->format('Y-m-d'),
            'pTitulo'=> ANALITICA_MESES[(int)$pIni->format('n')],
        ];
    }

    $dias = (int)($get['dias'] ?? 30);
    if (!in_array($dias, [7, 30, 90], true)) $dias = 30;
    $ini  = $hoy->modify('-' . ($dias - 1) . ' day');
    $pFin = $ini->modify('-1 day');
    $pIni = $pFin->modify('-' . ($dias - 1) . ' day');

    return [
        'clave'  => 'd' . $dias,
        'modo'   => 'dias',
        'dias'   => $dias,
        'titulo' => 'Últimos ' . $dias . ' días',
        'desde'  => $ini->format('Y-m-d'),
        'hasta'  => $hoy->format('Y-m-d'),
        'pDesde' => $pIni->format('Y-m-d'),
        'pHasta' => $pFin->format('Y-m-d'),
        'pTitulo'=> 'los ' . $dias . ' días anteriores',
    ];
}

/**
 * Le pregunta a Search Console. Es OTRA API que la de Analytics, con otra
 * dirección y otro permiso, pero el mismo token sirve: los dos scopes se
 * conceden juntos en analitica-autorizar.php.
 *
 * Devuelve null si falla, y eso incluye el caso normal de que el permiso se
 * haya concedido antes de que existiera esta sección: ahí Google responde 403
 * y la pantalla muestra el aviso de volver a conectar, en vez de romperse.
 */
function analitica_busqueda(array $cfg, string $token, array $cuerpo): ?array
{
    $sitio = $cfg['sitio'] ?? ANALITICA_SITIO;
    $r = analitica_post(
        'https://searchconsole.googleapis.com/webmasters/v3/sites/'
            . rawurlencode($sitio) . '/searchAnalytics/query',
        json_encode($cuerpo),
        ['Authorization: Bearer ' . $token, 'Content-Type: application/json']
    );
    $d = json_decode((string)$r, true);
    return is_array($d) ? $d : null;
}

/** Las filas de un informe, ya masticadas: [[dimensión, número], ...]. */
function analitica_filas(?array $inf, int $cuantas = 0): array
{
    $out = [];
    foreach (($inf['rows'] ?? []) as $r) {
        $out[] = [
            'clave'  => (string)($r['dimensionValues'][0]['value'] ?? '—'),
            'numero' => (int)($r['metricValues'][0]['value'] ?? 0),
        ];
        if ($cuantas && count($out) >= $cuantas) break;
    }
    return $out;
}

/**
 * Todo lo que muestra la pantalla, para un período.
 *
 * Son ocho consultas a Google. Parece mucho, pero se piden una vez por hora y
 * después salen de la caché: el costo real es una vez por hora, no una vez por
 * visita. Si alguna secundaria falla, su sección queda vacía y el resto sigue;
 * solo los totales son imprescindibles.
 */
function analitica_resumen(array $periodo, bool $forzar = false): array
{
    $cfg = analitica_config();
    if (!$cfg) return ['estado' => 'sin-credencial'];

    /* Caché por período: "octubre" y "últimos 7 días" son informes distintos y
       pisarse uno al otro daría números que no corresponden al rótulo. */
    $llave = $periodo['clave'];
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

    $rango  = [['startDate' => $periodo['desde'],  'endDate' => $periodo['hasta']]];
    $rangoP = [['startDate' => $periodo['pDesde'], 'endDate' => $periodo['pHasta']]];

    $METRICAS = [
        ['name' => 'activeUsers'],
        ['name' => 'newUsers'],
        ['name' => 'sessions'],
        ['name' => 'userEngagementDuration'],
        ['name' => 'screenPageViews'],
    ];

    $tot = analitica_informe($cfg, $token, ['dateRanges' => $rango,  'metrics' => $METRICAS]);
    if (!$tot) {
        if (is_array($guardado)) { $v = $guardado['datos']; $v['viejo'] = true; return $v; }
        return ['estado' => 'error'];
    }
    $totP = analitica_informe($cfg, $token, ['dateRanges' => $rangoP, 'metrics' => $METRICAS]);

    /* De dónde viene la gente. */
    $fue = analitica_informe($cfg, $token, [
        'dateRanges' => $rango,
        'dimensions' => [['name' => 'sessionSourceMedium']],
        'metrics'    => [['name' => 'sessions']],
        'orderBys'   => [['metric' => ['metricName' => 'sessions'], 'desc' => true]],
        'limit'      => 8,
    ]);

    /* Día por día, para el gráfico de barras. Ordenado por fecha, no por valor. */
    $dia = analitica_informe($cfg, $token, [
        'dateRanges' => $rango,
        'dimensions' => [['name' => 'date']],
        'metrics'    => [['name' => 'sessions']],
        'orderBys'   => [['dimension' => ['dimensionName' => 'date']]],
        'limit'      => 100,
    ]);

    /* Qué miran. */
    $pag = analitica_informe($cfg, $token, [
        'dateRanges' => $rango,
        'dimensions' => [['name' => 'pageTitle']],
        'metrics'    => [['name' => 'screenPageViews']],
        'orderBys'   => [['metric' => ['metricName' => 'screenPageViews'], 'desc' => true]],
        'limit'      => 8,
    ]);

    /* Con qué entran. */
    $dis = analitica_informe($cfg, $token, [
        'dateRanges' => $rango,
        'dimensions' => [['name' => 'deviceCategory']],
        'metrics'    => [['name' => 'sessions']],
        'orderBys'   => [['metric' => ['metricName' => 'sessions'], 'desc' => true]],
    ]);

    /* Desde dónde. */
    $ciu = analitica_informe($cfg, $token, [
        'dateRanges' => $rango,
        'dimensions' => [['name' => 'city']],
        'metrics'    => [['name' => 'activeUsers']],
        'orderBys'   => [['metric' => ['metricName' => 'activeUsers'], 'desc' => true]],
        'limit'      => 7,
    ]);

    /* Qué hacen. De acá sale el número que de verdad importa: los pedidos por
       WhatsApp, que es el evento que el sitio dispara al apretar "Pedir". */
    $eve = analitica_informe($cfg, $token, [
        'dateRanges' => $rango,
        'dimensions' => [['name' => 'eventName']],
        'metrics'    => [['name' => 'eventCount']],
        'orderBys'   => [['metric' => ['metricName' => 'eventCount'], 'desc' => true]],
        'limit'      => 20,
    ]);

    /* Con qué palabras nos buscan. Esto NO sale de Analytics: Analytics empieza
       a contar cuando la persona ya entró, y acá interesa lo que pasó antes.

       Search Console tarda dos o tres días en consolidar, así que los últimos
       días del período pueden venir cortos. Es así para todos y no se arregla:
       lo que no se hace es disimularlo. */
    $bus    = analitica_busqueda($cfg, $token, [
        'startDate'  => $periodo['desde'],
        'endDate'    => $periodo['hasta'],
        'dimensions' => ['query'],
        'rowLimit'   => 10,
    ]);
    $busTot = analitica_busqueda($cfg, $token, [
        'startDate' => $periodo['desde'],
        'endDate'   => $periodo['hasta'],
        'rowLimit'  => 1,
    ]);

    $leer = function (?array $inf): array {
        $f = $inf['rows'][0]['metricValues'] ?? [];
        $n = fn($i) => isset($f[$i]['value']) ? (float)$f[$i]['value'] : 0.0;
        $usuarios = (int)$n(0);
        return [
            'usuarios'  => $usuarios,
            'nuevos'    => (int)$n(1),
            'sesiones'  => (int)$n(2),
            /* Google devuelve el total de segundos de interacción. El número
               que se mira es el promedio POR USUARIO, que es como viene en el
               informe mensual. Sin usuarios no se divide por cero. */
            'tiempoSeg' => $usuarios > 0 ? (int)round($n(3) / $usuarios) : 0,
            'vistas'    => (int)$n(4),
        ];
    };

    $datos = [
        'estado'   => 'ok',
        'periodo'  => $periodo,
        'cuando'   => date('d/m/Y H:i'),
        'totales'  => $leer($tot),
        'previos'  => $totP ? $leer($totP) : null,
        'fuentes'  => [],
        'diario'   => [],
        'paginas'  => analitica_filas($pag),
        'equipos'  => analitica_filas($dis),
        'ciudades' => analitica_filas($ciu),
        'eventos'  => analitica_filas($eve),
        'busquedas'=> [],
        /* null = Search Console no contestó. Es distinto de [] (contestó y no
           hay datos todavía), y la pantalla dice una cosa u otra. */
        'buscado'  => null,
    ];

    foreach (($bus['rows'] ?? []) as $r) {
        $datos['busquedas'][] = [
            'texto'        => (string)($r['keys'][0] ?? '—'),
            'clics'        => (int)($r['clicks'] ?? 0),
            'impresiones'  => (int)($r['impressions'] ?? 0),
            /* La posición media viene con decimales. Un 7,4 y un 7 dicen lo
               mismo para decidir algo, pero el decimal deja ver si se está
               moviendo de a poco. */
            'posicion'     => round((float)($r['position'] ?? 0), 1),
        ];
    }

    if (is_array($busTot)) {
        $f = $busTot['rows'][0] ?? [];
        $datos['buscado'] = [
            'clics'       => (int)($f['clicks'] ?? 0),
            'impresiones' => (int)($f['impressions'] ?? 0),
            'posicion'    => round((float)($f['position'] ?? 0), 1),
        ];
    }

    foreach (($fue['rows'] ?? []) as $r) {
        $datos['fuentes'][] = [
            'fuente'   => (string)($r['dimensionValues'][0]['value'] ?? '—'),
            'sesiones' => (int)($r['metricValues'][0]['value'] ?? 0),
        ];
    }

    foreach (($dia['rows'] ?? []) as $r) {
        $f = (string)($r['dimensionValues'][0]['value'] ?? '');   // YYYYMMDD
        if (strlen($f) !== 8) continue;
        $datos['diario'][] = [
            'fecha'    => substr($f, 6, 2) . '/' . substr($f, 4, 2),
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

/**
 * La variación contra el período anterior, lista para mostrar.
 * Devuelve null cuando no hay con qué comparar: inventar un "+100 %" porque
 * antes no había nada es peor que no decir nada.
 */
function analitica_variacion(?int $ahora, ?int $antes): ?array
{
    if ($ahora === null || $antes === null || $antes <= 0) return null;
    $p = ($ahora - $antes) / $antes * 100;
    return [
        'signo' => $p > 0.5 ? 'sube' : ($p < -0.5 ? 'baja' : 'igual'),
        'texto' => ($p > 0 ? '+' : '') . number_format($p, $p > -10 && $p < 10 ? 1 : 0, ',', '.') . ' %',
    ];
}

/** El número de un evento puntual dentro de la lista, o 0. */
function analitica_evento(array $eventos, string $nombre): int
{
    foreach ($eventos as $e) {
        if ($e['clave'] === $nombre) return $e['numero'];
    }
    return 0;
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
