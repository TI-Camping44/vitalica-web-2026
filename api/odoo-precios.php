<?php
/* ============================================================================
   VITALICA — api/odoo-precios.php  ·  TRAER LAS LISTAS DE PRECIOS DE ODOO
   ----------------------------------------------------------------------------
   Lee las listas de precios de Vitalica en Odoo y las guarda en la tabla
   precios_mayorista, que es de donde la web saca el precio que ve un comercio
   aprobado.

   SOLO LEE. Este archivo no escribe NADA en Odoo: hace search_read sobre tres
   modelos y escribe en nuestra propia base. Por eso no está atado al
   interruptor 'activo' de config.php, que es otra cosa: ese prende la creación
   de PRESUPUESTOS cuando entra un pedido, y eso sí escribe en el ERP.

   Separarlos es a propósito. Traer precios y crear presupuestos tienen riesgos
   muy distintos, y meterlos en el mismo interruptor obliga a aceptar los dos
   para tener uno.

   QUÉ ENTIENDE Y QUÉ NO
   ---------------------
   Una lista de precios de Odoo puede calcular el precio de tres maneras:
   fijo, un porcentaje sobre otra lista, o una fórmula con redondeos y topes.
   Acá se traen SOLO las reglas de precio fijo.

   No es pereza: una fórmula depende de la lista base, que a su vez puede
   depender de otra, y replicar esa cadena en PHP significa que el día que
   alguien la cambie en Odoo la web va a mostrar otro número que el que
   factura. Mejor traer lo que se puede afirmar y DECIR cuántas reglas se
   saltearon, que mostrar un precio inventado con cara de exacto.

   EL CÓDIGO DE BARRAS ES LA LLAVE
   -------------------------------
   La web identifica cada variante por su código de barras, no por el id de
   Odoo. Un id es un número interno que no significa nada fuera del ERP; el
   código de barras está impreso en el producto y es el mismo en los dos lados.
   Una regla sobre un producto sin código de barras no se puede aplicar, y se
   informa.
   ============================================================================ */

declare(strict_types=1);

require_once __DIR__ . '/odoo.php';
require_once __DIR__ . '/db.php';

/* Las listas que la web ofrece asignar. Tiene que coincidir con la de
   mayoristas.php: si acá entra una lista que allá no se puede elegir, se
   traen precios que nadie va a poder usar. */
const ODOO_PRECIOS_LISTAS = ['Retail 1', 'Retail 2', 'Retail 3', 'Embajadores'];

/**
 * Lee las listas y devuelve lo que encontró, SIN tocar la base.
 *
 * Devuelve:
 *   ['ok' => true, 'filas' => [...], 'listas' => [...], 'salteadas' => [...], 'avisos' => [...]]
 *   ['ok' => false, 'error' => '...']
 *
 * Que la lectura y el guardado estén separados no es un capricho: deja mirar
 * los precios ANTES de que entren a la web, que es la única forma de darse
 * cuenta de que una lista estaba a la mitad o con un cero de más.
 */
function odoo_precios_leer(array $cfg): array
{
    if (($cfg['url'] ?? '') === '' || ($cfg['db'] ?? '') === '' ||
        ($cfg['usuario'] ?? '') === '' || ($cfg['api_key'] ?? '') === '') {
        return ['ok' => false, 'error' => 'Faltan las credenciales de Odoo en api/config.php.'];
    }

    try {
        $uid = odoo_login($cfg);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => 'No se pudo entrar a Odoo: ' . $e->getMessage()];
    }

    $empresa = (int)($cfg['company_id'] ?? 2);

    /* --- 1) Las listas, por nombre ---------------------------------------
       Se filtran por company_id para no traerse las de Camping 44, que viven
       en el mismo Odoo. Sin ese filtro aparecen listas de caza y pesca. */
    $listas = odoo_ejecutar($cfg, $uid, 'product.pricelist', 'search_read',
        [[['company_id', '=', $empresa], ['name', 'in', ODOO_PRECIOS_LISTAS]]],
        ['fields' => ['id', 'name', 'currency_id']]);

    if (!is_array($listas)) {
        return ['ok' => false, 'error' => 'Odoo no devolvió las listas de precios.'];
    }
    if (!$listas) {
        return ['ok' => false, 'error' =>
            'No se encontró ninguna de las listas ' . implode(', ', ODOO_PRECIOS_LISTAS) .
            ' para la empresa ' . $empresa . '. Revisá los nombres en Odoo.'];
    }

    $avisos = [];
    $porId  = [];
    foreach ($listas as $l) {
        /* La moneda viene como [id, "PYG"] o [id, "USD - Venta"]. Si no es
           guaraníes se avisa y se saltea: la web cobra en Gs y mezclar
           monedas sin conversión es la forma más cara de equivocarse. */
        $moneda = is_array($l['currency_id'] ?? null) ? (string)($l['currency_id'][1] ?? '') : '';
        if ($moneda !== '' && stripos($moneda, 'PYG') === false) {
            $avisos[] = 'Se salteó "' . $l['name'] . '": está en ' . $moneda . ', no en guaraníes.';
            continue;
        }
        $porId[(int)$l['id']] = (string)$l['name'];
    }
    if (!$porId) return ['ok' => false, 'error' => 'Ninguna lista quedó en guaraníes.', 'avisos' => $avisos];

    /* --- 2) Las reglas de esas listas ------------------------------------- */
    $items = odoo_ejecutar($cfg, $uid, 'product.pricelist.item', 'search_read',
        [[['pricelist_id', 'in', array_keys($porId)]]],
        ['fields' => ['id', 'pricelist_id', 'applied_on', 'product_id', 'product_tmpl_id',
                      'min_quantity', 'compute_price', 'fixed_price', 'date_start', 'date_end']]);

    if (!is_array($items)) {
        return ['ok' => false, 'error' => 'Odoo no devolvió las reglas de las listas.'];
    }

    /* --- 3) Los códigos de barras --------------------------------------- */
    $idsProducto = [];
    $idsPlantilla = [];
    foreach ($items as $it) {
        if (is_array($it['product_id'] ?? null))      $idsProducto[]  = (int)$it['product_id'][0];
        if (is_array($it['product_tmpl_id'] ?? null)) $idsPlantilla[] = (int)$it['product_tmpl_id'][0];
    }

    $codigoDe = [];   // id de product.product -> código de barras
    if ($idsProducto) {
        $prods = odoo_ejecutar($cfg, $uid, 'product.product', 'search_read',
            [[['id', 'in', array_values(array_unique($idsProducto))]]],
            ['fields' => ['id', 'barcode', 'display_name']]);
        foreach ((array)$prods as $p) {
            $codigoDe[(int)$p['id']] = ['codigo' => (string)($p['barcode'] ?: ''),
                                        'nombre' => (string)($p['display_name'] ?? '')];
        }
    }

    /* Una regla puede estar puesta sobre la PLANTILLA (el producto sin
       distinguir sabor) en vez de sobre la variante. En ese caso el precio
       vale para todas sus variantes, así que se buscan todas. */
    $variantesDe = [];
    if ($idsPlantilla) {
        $vars = odoo_ejecutar($cfg, $uid, 'product.product', 'search_read',
            [[['product_tmpl_id', 'in', array_values(array_unique($idsPlantilla))]]],
            ['fields' => ['id', 'barcode', 'display_name', 'product_tmpl_id']]);
        foreach ((array)$vars as $v) {
            $tid = is_array($v['product_tmpl_id'] ?? null) ? (int)$v['product_tmpl_id'][0] : 0;
            if (!$tid) continue;
            $variantesDe[$tid][] = ['codigo' => (string)($v['barcode'] ?: ''),
                                    'nombre' => (string)($v['display_name'] ?? '')];
        }
    }

    /* --- 4) Armar las filas ---------------------------------------------- */
    $filas = [];
    $salteadas = [];
    $hoy = date('Y-m-d');

    foreach ($items as $it) {
        $lista = $porId[(int)(is_array($it['pricelist_id']) ? $it['pricelist_id'][0] : 0)] ?? '';
        if ($lista === '') continue;

        $como = (string)($it['compute_price'] ?? '');
        if ($como !== 'fixed') {
            $salteadas[] = ['lista' => $lista, 'motivo' => 'calcula el precio por ' . ($como ?: 'un método desconocido')];
            continue;
        }

        /* Reglas con vigencia vencida o todavía no empezada: no se traen. Una
           promo de marzo no tiene por qué aparecer en octubre. */
        $desdeF = (string)($it['date_start'] ?? '');
        $hastaF = (string)($it['date_end'] ?? '');
        if ($desdeF !== '' && substr($desdeF, 0, 10) > $hoy) {
            $salteadas[] = ['lista' => $lista, 'motivo' => 'todavía no empieza (' . substr($desdeF, 0, 10) . ')'];
            continue;
        }
        if ($hastaF !== '' && substr($hastaF, 0, 10) < $hoy) {
            $salteadas[] = ['lista' => $lista, 'motivo' => 'ya venció (' . substr($hastaF, 0, 10) . ')'];
            continue;
        }

        $precio = (float)($it['fixed_price'] ?? 0);
        if ($precio <= 0) {
            $salteadas[] = ['lista' => $lista, 'motivo' => 'precio en cero'];
            continue;
        }
        $desde = max(1, (int)($it['min_quantity'] ?? 1));

        $aplicadas = [];
        $aplicaA = (string)($it['applied_on'] ?? '');
        if (is_array($it['product_id'] ?? null)) {
            $pid = (int)$it['product_id'][0];
            if (isset($codigoDe[$pid])) $aplicadas[] = $codigoDe[$pid];
        } elseif (is_array($it['product_tmpl_id'] ?? null)) {
            $tid = (int)$it['product_tmpl_id'][0];
            foreach ($variantesDe[$tid] ?? [] as $v) $aplicadas[] = $v;
        } else {
            /* Reglas globales o por categoría: no se traen. Un porcentaje
               sobre "todo el catálogo" habría que aplicarlo producto por
               producto, y ahí volvemos al problema de las fórmulas. */
            $salteadas[] = ['lista' => $lista, 'motivo' => 'está puesta sobre ' .
                ($aplicaA === '2_product_category' ? 'una categoría entera' : 'todo el catálogo')];
            continue;
        }

        foreach ($aplicadas as $a) {
            if ($a['codigo'] === '') {
                $salteadas[] = ['lista' => $lista,
                                'motivo' => '"' . $a['nombre'] . '" no tiene código de barras en Odoo'];
                continue;
            }
            $filas[] = [
                'lista'  => $lista,
                'codigo' => $a['codigo'],
                'desde'  => $desde,
                'precio' => (int)round($precio),
                'nombre' => $a['nombre'],
            ];
        }
    }

    return ['ok' => true, 'filas' => $filas, 'listas' => array_values($porId),
            'salteadas' => $salteadas, 'avisos' => $avisos];
}

/**
 * Guarda en precios_mayorista lo que devolvió odoo_precios_leer().
 *
 * Borra y vuelve a escribir cada lista que vino con datos, dentro de una
 * transacción. Se hace así y no actualizando fila por fila porque un precio
 * que se BORRÓ en Odoo tiene que desaparecer de la web, y actualizando nunca
 * desaparece: quedaría vivo un precio que el ERP ya no reconoce.
 *
 * Solo se tocan las listas que vinieron con filas. Si una lista no trajo nada
 * —porque fallo la consulta o porque la vaciaron por error— se deja como
 * estaba: vaciar los precios de un comercio por un error de red sería peor
 * que tenerlos un día desactualizados.
 */
function odoo_precios_guardar(array $filas): array
{
    if (!$filas) return ['ok' => false, 'error' => 'No hay filas para guardar.'];

    $porLista = [];
    foreach ($filas as $f) $porLista[$f['lista']][] = $f;

    $ahora = db_ahora();
    $escritas = 0;

    db()->beginTransaction();
    try {
        foreach ($porLista as $lista => $suyas) {
            db_consulta('DELETE FROM precios_mayorista WHERE lista = ?', [$lista]);
            foreach ($suyas as $f) {
                db_consulta(
                    'INSERT INTO precios_mayorista (lista, codigo, desde, precio, actualizado)
                     VALUES (?, ?, ?, ?, ?)',
                    [$lista, $f['codigo'], (int)$f['desde'], (int)$f['precio'], $ahora]);
                $escritas++;
            }
        }
        db()->commit();
    } catch (Throwable $e) {
        db()->rollBack();
        return ['ok' => false, 'error' => 'No se pudo guardar: ' . $e->getMessage()];
    }

    return ['ok' => true, 'escritas' => $escritas, 'listas' => array_keys($porLista)];
}
