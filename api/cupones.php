<?php
/* ============================================================================
   VITALICA — api/cupones.php  ·  LOS CUPONES, DE UN SOLO LADO
   ----------------------------------------------------------------------------
   Toda la lógica de cupones vive acá: validar, calcular el descuento y
   anotar el uso. La pantalla de administración y el endpoint público solo
   llaman a estas funciones.

   Está separado del endpoint a propósito. El cálculo del descuento tiene que
   dar lo mismo cuando lo pide el navegador para mostrarlo y cuando lo recalcula
   el servidor al guardar el pedido. Dos copias de esa cuenta es la forma segura
   de que un día el cliente vea un precio y el pedido quede con otro.

   NO SE CONFÍA EN LO QUE MANDA EL NAVEGADOR
   -----------------------------------------
   El descuento que el checkout muestra es informativo. El que vale es el que
   recalcula api/pedido.php con estas mismas funciones sobre el subtotal que él
   mismo calculó. Si alguien edita el JavaScript y manda "descuento: 500.000",
   el pedido guardado no lo tiene.
   ============================================================================ */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

/** El código tal como se guarda y se compara: sin espacios y en mayúsculas. */
function cupones_limpiar(string $c): string
{
    $c = strtoupper(trim($c));
    return preg_replace('/[^A-Z0-9\-_]/', '', $c);
}

/**
 * El documento reducido a lo que identifica a la persona: solo los dígitos, y
 * sin el verificador si vino con guión.
 *
 * Por qué así: en Paraguay el RUC de una persona física es su cédula más un
 * dígito. La misma persona escribe "4696950" en un pedido y "4696950-0" en el
 * siguiente, y son el mismo. Comparando el texto tal cual, el cupón de un solo
 * uso se usaría dos veces sin que nadie hiciera trampa.
 *
 * Para una empresa pasa lo mismo: 80003723-5 y 80003723 quedan iguales.
 */
function cupones_persona(string $documento): string
{
    $d = preg_replace('/[^0-9\-]/', '', trim($documento));
    if ($d === '') return '';
    // Con guión: lo de adelante es el número; el verificador se descarta.
    if (str_contains($d, '-')) $d = explode('-', $d)[0];
    $d = preg_replace('/\D/', '', $d);
    return $d !== '' ? $d : '';
}

/**
 * ¿Esta persona ya usó este cupón?
 *
 * Mira por documento y, si no hay, por correo. Devuelve false ante cualquier
 * duda —sin tabla, sin base, sin datos— porque frenar una venta por un error
 * de infraestructura es peor que dejar pasar un cupón repetido.
 */
function cupones_ya_uso(string $codigo, string $documento, string $email): bool
{
    $codigo = cupones_limpiar($codigo);
    $doc    = cupones_persona($documento);
    $mail   = mb_strtolower(trim($email));
    if ($codigo === '' || ($doc === '' && $mail === '')) return false;

    try {
        if ($doc !== '') {
            $n = (int)db_valor('SELECT COUNT(*) FROM cupones_usos WHERE codigo = ? AND documento = ?',
                               [$codigo, $doc]);
            if ($n > 0) return true;
        }
        if ($mail !== '') {
            $n = (int)db_valor('SELECT COUNT(*) FROM cupones_usos WHERE codigo = ? AND email = ?',
                               [$codigo, $mail]);
            if ($n > 0) return true;
        }
    } catch (Throwable $e) {
        return false;
    }
    return false;
}

/**
 * Busca el cupón y dice si se puede usar para esta compra.
 *
 * Devuelve:
 *   ['ok' => true,  'cupon' => [...], 'descuento' => 12345, 'etiqueta' => '15%']
 *   ['ok' => false, 'error' => 'no_existe'|'vencido'|'agotado'|'minimo', 'mensaje' => '...']
 *
 * El subtotal va en guaraníes enteros, SIN el envío: un cupón descuenta
 * producto, no flete. Si descontara sobre el total, un cupón del 20% estaría
 * regalando parte del envío y eso sale del margen sin que nadie lo decida.
 */
/**
 * ¿Esta persona ya tiene un precio acordado? Entonces el cupón no corre.
 *
 * POR QUÉ  ·  21/10/2026
 * ----------------------
 * Lo marcó Facundo al cargar los 14 cupones de gimnasio: "el Sr. Diego ya
 * tiene un descuento porque tiene otra lista de precio, no le debería dejar
 * colocar el cupón del gimnasio porque tendría un 10% más otra vez".
 *
 * Tiene razón y no es un detalle. Una lista como Retail 3 ya es un precio
 * negociado; el 10% del gimnasio encima es un segundo descuento sobre el
 * primero, y nadie lo autorizó. Peor: el cliente lo ve aplicado en pantalla,
 * compra, y el descuento aparece recién cuando alguien revisa por qué ese
 * pedido salió más barato de lo que debía.
 *
 * QUIÉN QUEDA AFUERA, EXACTAMENTE
 * -------------------------------
 * Solo quien está comprando CON SU SESIÓN ABIERTA y tiene lista asignada. Y
 * eso no es una limitación, es la definición: el precio especial únicamente
 * se muestra con la sesión abierta (ver api/precios-mayorista.php). Quien
 * compra como invitado está pagando precio de góndola aunque en Odoo tenga
 * lista, así que su cupón es legítimo y se le aplica.
 *
 * Devuelve el motivo para mostrar, o '' si puede usar el cupón.
 */
/**
 * ¿Es un cupón de convenio con un gimnasio? Devuelve el gimnasio, o '' si no.
 *
 * POR QUÉ NO VIVEN EN LA TABLA cupones  ·  21/10/2026
 * ---------------------------------------------------
 * Los otros cupones los carga Vitalica en el panel y existen solo acá. Estos
 * no: existen en Odoo como loyalty.program con "Sucursal de entrega", y ahí es
 * donde el tablero de comisiones los reconoce para pagarle al gimnasio.
 *
 * Si se copiaran a la tabla cupones, la web aplicaría el 10% y el descuento
 * llegaría a Odoo como una línea genérica [DESCUENTO], sin programa. El socio
 * se lleva su descuento y el gimnasio no cobra su comisión, porque la venta no
 * queda atribuida a nadie. Eso fue exactamente lo que pasó el 21/10 cuando se
 * cargaron los 14 códigos a mano: funcionaban, y estaban mal.
 *
 * Entonces se validan contra la copia que baja del sync (api/datos.php, tipo
 * 'cupones') y el pedido se arma en Odoo como lo armaría un vendedor. Ver
 * TI-0067.
 *
 * El id del programa NO sale de esta función: lo necesita el puente, no el
 * navegador. Quien lo precise lo busca con cupones_gym_programa().
 */
function cupones_gym(string $codigo): string
{
    $c = cupones_gym_ficha($codigo);
    return $c ? (string)($c['gimnasio'] ?? '') : '';
}

/** El id del programa en Odoo, para el puente. 0 si no es un cupón de gym. */
function cupones_gym_programa(string $codigo): int
{
    $c = cupones_gym_ficha($codigo);
    return $c ? (int)($c['programa'] ?? 0) : 0;
}

function cupones_gym_ficha(string $codigo): ?array
{
    /* Odoo distingue mayúsculas: GTCLUQ vale, gtcluq no. La copia se guarda en
       mayúsculas y acá se compara igual, así que lo que escriba el cliente en
       minúsculas igual encuentra su cupón. */
    $cod = strtoupper(preg_replace('/[^A-Za-z0-9\-]/', '', $codigo));
    if ($cod === '') return null;

    require_once __DIR__ . '/datos-fuente.php';
    $lista = fuente_cupones_gym();
    $f = $lista[$cod] ?? null;
    return is_array($f) ? $f : null;
}

/* ===========================================================================
   CUPONES DE STAFF  ·  05/11/2026
   ---------------------------------------------------------------------------
   Son cupones de gimnasio con dos diferencias: descuentan 15% en vez de 10%,
   y solo los puede usar gente concreta, marcada en su contacto de Odoo con la
   etiqueta "Staff gimnasio".

   POR QUÉ LA WEB TIENE QUE CONTROLARLO
   Odoo no puede. Se verificó el 5/11: loyalty.rule solo filtra por producto
   --product_domain-- y no tiene forma de limitar un código a ciertos
   contactos. Si la web no controla, el código funciona para cualquiera que lo
   tenga, y un código corto circula solo.

   EL GIMNASIO NO SE VERIFICA, Y ES A PROPÓSITO
   La idea original era que el staff de GTC Luque pudiera usar solo GTCLUQSTA.
   No se puede hoy: de los 14 gimnasios con convenio, 6 no existen en la lista
   x_gimnasios que tienen cargada los contactos --Villa Elisa, Asunción Centro,
   Fernando Norte, Fernando Sur, RM Lambaré-- y Mariscal figura con otro
   nombre. Atar el control a ese campo dejaría afuera al staff de seis
   gimnasios sin que nadie entienda por qué.

   Entonces la marca manda: quien está en la lista puede usar un código de
   staff. Cuál use decide a qué gimnasio se le atribuye la venta, y eso lo
   resuelve Odoo con el programa. Cuando x_gimnasios esté completo se puede
   ajustar acá y en el puente, en un solo lugar cada uno.
   =========================================================================== */

/** ¿Este código es de staff? */
function cupones_gym_es_staff(string $codigo): bool
{
    $c = cupones_gym_ficha($codigo);
    return $c ? !empty($c['staff']) : false;
}

/**
 * Qué porcentaje descuenta este cupón de gimnasio.
 *
 * Lo manda Odoo por el sync. El 10% estaba escrito a mano en api/cupon.php y
 * con dos porcentajes distintos eso obliga a tocar código cada vez que cambie
 * uno. Si no vino nada se usa 10, que es lo que tenían los catorce.
 */
function cupones_gym_porcentaje(string $codigo): int
{
    $c = cupones_gym_ficha($codigo);
    $p = $c ? (int)($c['porcentaje'] ?? 0) : 0;
    return ($p > 0 && $p <= 100) ? $p : 10;
}

/**
 * ¿Esta persona puede usar este cupón de staff?
 *
 * Devuelve '' si puede, o el motivo para mostrar.
 *
 * ANTE LA DUDA SE NIEGA, al revés que cupones_ya_uso(). Allá, ante un error de
 * infraestructura, dejar pasar un cupón repetido es más barato que frenar una
 * venta. Acá no: dejar pasar significa regalar un 15% a cualquiera que tenga
 * el código. Si la lista no bajó o llegó vacía, el código no funciona y
 * alguien se entera enseguida; es el error que se arregla, no el que se paga.
 */
function cupones_staff_bloqueado(string $codigo, string $documento): string
{
    if (!cupones_gym_es_staff($codigo)) return '';

    $doc = cupones_persona($documento);
    if ($doc === '') {
        return 'Ese código es para el staff. Completá tu cédula o RUC para poder usarlo.';
    }

    $c = cupones_gym_ficha($codigo);
    $lista = is_array($c['documentos'] ?? null) ? $c['documentos'] : [];
    if (!$lista) {
        return 'Ese código es para el staff y todavía no hay nadie habilitado. '
             . 'Avisanos y lo revisamos.';
    }

    foreach ($lista as $d) {
        if (cupones_persona((string)$d) === $doc) return '';
    }

    /* No se dice "no estás en la lista de staff": eso le confirmaría a
       cualquiera que el código existe y que hay una lista. Se dice lo mismo
       que para un código que no sirve. */
    return 'Ese código no corresponde a esta compra.';
}

function cupones_bloqueado_por_lista(string $documento = ''): string
{
    /* EL DOCUMENTO TAMBIEN CUENTA, NO SOLO LA SESION  ·  21/10/2026
       --------------------------------------------------------------------
       La primera version miraba unicamente si habia sesion abierta con lista
       asignada. Facundo la probo de otra forma: como invitado, escribio el
       RUC de Diego, el sitio le contesto "Tenes precio especial acordado con
       Vitalica" --porque api/ruc.php lo reconoce-- y el cupon siguio
       aplicado igual. La misma pantalla afirmando las dos cosas.

       En plata, EN LA WEB, no era doble descuento: como invitado los precios
       que se muestran son los publicos. Pero el pedido llega a Odoo a nombre
       de un contacto que si tiene Retail 3, y ahi el 10% queda sobre un
       precio ya negociado.

       Asi que se mira igual que lo mira ruc.php: si ese documento tiene lista
       en la copia de Odoo, el cupon no corre. No se filtra nada nuevo --ruc.php
       ya contesta ese booleano-- y no se le abre la puerta a nadie: escribir
       el RUC de otro solo sirve para QUITARSE un descuento, nunca para
       conseguirlo. */
    $doc = preg_replace('/[^0-9\-]/', '', (string)$documento);
    if ($doc !== '') {
        require_once __DIR__ . '/datos-fuente.php';
        $copia = fuente_clientes();
        if ($copia) {
            $f = $copia['rucs'][$doc] ?? ($copia['ci'][explode('-', $doc)[0]] ?? null);

            /* Y SI ESCRIBIO EL NUMERO PELADO, igual que hace api/ruc.php.
               Sin esto el bloqueo se salteaba escribiendo "3199062" en vez de
               "3199062-2": la ficha vive bajo el RUC con guion, y buscar solo
               por el numero no la encontraba. Lo encontro la prueba.

               Es el mismo criterio que cupones_persona() usa para el "uno por
               persona": el dígito verificador no hace a otra persona. */
            if (!is_array($f) && preg_match('/^\d{5,10}$/', $doc)) {
                foreach (['-0','-1','-2','-3','-4','-5','-6','-7','-8','-9'] as $v) {
                    if (isset($copia['rucs'][$doc . $v])) { $f = $copia['rucs'][$doc . $v]; break; }
                }
            }
            if (is_array($f) && trim((string)($f['l'] ?? '')) !== '') {
                return 'Ese RUC ya tiene precios acordados con Vitalica, así que este '
                     . 'cupón no se suma. Entrá a tu cuenta y vas a ver tu precio aplicado '
                     . 'en todo el sitio.';
            }
        }
    }

    /* Sin sesión no hay precio especial que proteger. Se pregunta primero
       porque es el caso de la mayoría y evita tocar la base. */
    if (!function_exists('clientes_actual')) return '';

    try {
        $c = clientes_actual();
    } catch (Throwable $e) {
        /* Si no se puede saber, se deja pasar el cupón. Es a propósito: un
           error de base no tiene por qué negarle un descuento a alguien que
           lo tiene bien ganado. El riesgo del otro lado --un mayorista que
           aprovecha justo ese momento-- es chico y queda registrado en el
           pedido, donde se ve que tenía lista y cupón a la vez. */
        return '';
    }

    if (!$c) return '';
    if ((string)($c['mayorista'] ?? 'no') !== 'aprobado') return '';
    if (trim((string)($c['lista_odoo'] ?? '')) === '') return '';

    /* No se nombra la lista. Quien está comprando ya ve sus precios; repetir
       "Retail 3" acá no agrega nada y lo pone por escrito en una pantalla
       que alguien puede estar mirando al lado. */
    return 'Ya tenés precios acordados con Vitalica, así que este cupón no se '
         . 'suma: el descuento ya está en los precios que ves.';
}

function cupones_evaluar(string $codigo, int $subtotal,
                         string $documento = '', string $email = ''): array
{
    $codigo = cupones_limpiar($codigo);
    if ($codigo === '') {
        return ['ok' => false, 'error' => 'no_existe', 'mensaje' => 'Escribí un código.'];
    }

    try {
        $c = db_fila('SELECT * FROM cupones WHERE codigo = ? AND activo = 1', [$codigo]);
    } catch (Throwable $e) {
        /* Sin base, o sin la tabla todavía: el checkout sigue andando sin
           cupones, que es lo único que no puede fallar. */
        return ['ok' => false, 'error' => 'no_existe', 'mensaje' => 'Ese código no existe.'];
    }

    /* Mismo mensaje para "no existe" y "está desactivado". Decir cuál es
       permitiría averiguar qué códigos existieron probando de a uno. */
    if (!$c) {
        return ['ok' => false, 'error' => 'no_existe', 'mensaje' => 'Ese código no existe o ya no está vigente.'];
    }

    $hoy = date('Y-m-d H:i:s');
    if (!empty($c['desde']) && $hoy < (string)$c['desde']) {
        return ['ok' => false, 'error' => 'vencido', 'mensaje' => 'Ese cupón todavía no empezó.'];
    }
    if (!empty($c['hasta']) && $hoy > (string)$c['hasta']) {
        return ['ok' => false, 'error' => 'vencido', 'mensaje' => 'Ese cupón ya venció.'];
    }

    $max = (int)$c['usos_max'];
    if ($max > 0 && (int)$c['usos'] >= $max) {
        return ['ok' => false, 'error' => 'agotado', 'mensaje' => 'Ese cupón ya se usó todas las veces.'];
    }

    /* Uno por persona. Va antes del mínimo a propósito: a quien ya lo usó hay
       que decirle eso y no "te faltan Gs. 50.000", que lo haría agregar
       productos para después chocarse con esto igual. */
    if ((int)($c['una_vez'] ?? 1) === 1 && cupones_ya_uso($codigo, $documento, $email)) {
        return ['ok' => false, 'error' => 'usado',
                'mensaje' => 'Ese cupón ya lo usaste. Es uno por persona.'];
    }

    $minimo = (int)$c['minimo'];
    if ($minimo > 0 && $subtotal < $minimo) {
        return ['ok' => false, 'error' => 'minimo',
                'mensaje' => 'Ese cupón aplica a partir de Gs. ' . number_format($minimo, 0, ',', '.') . '.'];
    }

    $descuento = cupones_descuento($c, $subtotal);
    if ($descuento <= 0) {
        return ['ok' => false, 'error' => 'no_existe', 'mensaje' => 'Ese cupón no aplica a esta compra.'];
    }

    return [
        'ok'        => true,
        'codigo'    => (string)$c['codigo'],
        'descuento' => $descuento,
        'etiqueta'  => cupones_etiqueta($c),
    ];
}

/** Cuánto descuenta, en guaraníes enteros. Nunca más que el propio subtotal. */
function cupones_descuento(array $c, int $subtotal): int
{
    $valor = (int)$c['valor'];
    if ($valor <= 0 || $subtotal <= 0) return 0;

    $d = ((string)$c['tipo'] === 'monto')
        ? $valor
        : (int)floor($subtotal * $valor / 100);

    /* Un cupón de Gs. 100.000 sobre una compra de Gs. 80.000 no puede dejar el
       total en negativo ni regalar el envío. Descuenta hasta donde llega. */
    return max(0, min($d, $subtotal));
}

/** Cómo se nombra en la pantalla y en el mensaje de WhatsApp. */
function cupones_etiqueta(array $c): string
{
    return ((string)$c['tipo'] === 'monto')
        ? 'Gs. ' . number_format((float)$c['valor'], 0, ',', '.')
        : (int)$c['valor'] . '%';
}

/**
 * Anota que se usó. Se llama recién cuando el pedido se guardó de verdad, no
 * cuando el cliente escribe el código: si contara al escribirlo, diez personas
 * mirando un cupón de un solo uso lo agotarían sin comprar nada.
 */
function cupones_marcar_uso(string $codigo, string $documento = '',
                            string $email = '', string $pedido = ''): void
{
    $codigo = cupones_limpiar($codigo);
    if ($codigo === '') return;
    try {
        db_consulta('UPDATE cupones SET usos = usos + 1 WHERE codigo = ?', [$codigo]);

        /* Y quién lo usó, para el "uno por persona". Va en la misma función
           para que no exista forma de contar el uso global y olvidarse de
           anotar la persona: ese olvido no se nota hasta que alguien canjea
           el mismo cupón cinco veces. */
        db_consulta(
            'INSERT INTO cupones_usos (codigo, documento, email, pedido, cuando)
             VALUES (?, ?, ?, ?, ?)',
            [$codigo, cupones_persona($documento), mb_strtolower(trim($email)),
             mb_substr(trim($pedido), 0, 40), db_ahora()]);
    } catch (Throwable $e) { /* que no se anote el uso nunca frena un pedido */ }
}
