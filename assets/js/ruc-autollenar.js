/* ==========================================================================
   VITALICA — ruc-autollenar.js  ·  ESCRIBE EL RUC Y SE COMPLETA SOLO
   --------------------------------------------------------------------------
   Cuando alguien termina de escribir un RUC de empresa, se le pregunta a
   api/ruc.php si ya es cliente. Si lo es, se completan los campos que estén
   vacíos y se le avisa con qué razón social lo reconocimos.

   Está en un archivo aparte porque lo usan dos formularios —el registro de
   cuenta y el checkout sin cuenta— y la lógica tiene que ser la misma en los
   dos. Dos copias de esto es una copia que algún día se arregla sola y la otra
   no.

   LO QUE NO HACE, A PROPÓSITO
   ---------------------------
   · No pisa nada que la persona haya escrito. Si ya puso su ciudad, esa queda.
     Entre adivinar bien y borrarle lo que escribió, lo segundo es peor.
   · No consulta con cédula. Ni siquiera manda el pedido: el servidor tampoco
     tiene cédulas cargadas, pero no hace falta llegar hasta allá.
   · No consulta mientras escribe. Espera a que el RUC esté completo y después
     medio segundo más, así escribir ocho dígitos es UNA consulta y no ocho.
   · No muestra errores. Si el servidor no contesta, o se llegó al tope, el
     formulario queda como estaba y la persona escribe sus datos. Nunca puede
     ser peor que no tener esto.

   El servidor tiene tope por IP y anota cada consulta. Ver api/ruc.php.
   ========================================================================== */

(function () {
  'use strict';

  /* Las dos formas que el servidor sabe buscar: RUC con guión y verificador, o
     cédula pelada. Un unipersonal tiene RUC igual a su cédula más el
     verificador, así que las dos llevan a la misma ficha. */
  var FORMA_RUC = /^\d{5,10}-\d$/;
  var FORMA_CI  = /^\d{5,10}$/;

  var ESPERA = 500;   // ms después de la última tecla

  /* Una razón social no se parte en nombre y apellido. "SERPICO S.R.L." con
     Nombre=SERPICO y Apellido=S.R.L. se ve mal y es incorrecto; el nombre de
     una persona sí se parte, y de hecho el checkout ya lo hace así con los
     datos de la cuenta.
     La lista es la de las formas societarias paraguayas tal como aparecen
     cargadas en Odoo, que no siempre usan los puntos. */
  var SENIAS_EMPRESA = /\b(S\.?\s?A\.?|S\.?R\.?L\.?|E\.?A\.?S\.?|SOCIEDAD|COOPERATIVA|COOP|LTDA|LIMITADA|S\.?\s?A\.?\s?E\.?C\.?A\.?|EMPRESA|INDUSTRIAL|COMERCIAL|FABRICA|AGROPEC)\b/i;

  function esEmpresa(nombre) {
    return SENIAS_EMPRESA.test(String(nombre || ''));
  }

  function texto(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /**
   * @param {Object} o
   *   o.selTipo    select de CI/RUC. Puede faltar: en el formulario de cuenta
   *                mayorista el campo es RUC y no hay nada que elegir.
   *   o.inpDoc     input del número
   *   o.destinos   { ciudad: <input>, direccion: <input>, nombre: <input> }
   *                Cualquiera puede faltar: se completa lo que exista.
   *   o.dondeAvisar  elemento después del cual se inserta el aviso
   */
  function conectar(o) {
    if (!o || !o.inpDoc || typeof fetch !== 'function') return;

    var destinos = o.destinos || {};
    var temporiz = null;
    var ultimo   = '';     // el último RUC consultado, para no repetir
    var aviso    = null;

    function quitarAviso() {
      if (aviso && aviso.parentNode) aviso.parentNode.removeChild(aviso);
      aviso = null;
    }

    function mostrarAviso(razonSocial, especial) {
      quitarAviso();
      var ancla = o.dondeAvisar || o.inpDoc;
      aviso = document.createElement('p');
      aviso.className = 'campo__ayuda campo__ayuda--ok';
      aviso.setAttribute('role', 'status');
      aviso.style.color = 'var(--verde, #2E7D5B)';
      /* Sin el punto si la razón social ya termina en uno: "SERPICO S.R.L.."
         con dos puntos se ve a un metro de distancia. */
      var nombre = String(razonSocial || '').trim();
      var cierre = /[.!?]$/.test(nombre) ? '' : '.';
      var html = 'Te reconocimos: <strong>' + texto(nombre) + '</strong>' + cierre +
                 ' Revisá que los datos estén bien.';

      /* PRECIO ESPECIAL: SE AVISA, NO SE MUESTRA  ·  19/10/2026
         --------------------------------------------------------------------
         El servidor manda un sí o un no, nunca el precio ni el nombre de la
         lista, porque en este momento quien escribe el RUC es un desconocido
         y ese número está impreso en todas las facturas de la empresa.

         Lo que sí se puede hacer es decírselo y llevarlo a donde el precio se
         le puede mostrar: su cuenta. Ahí ya demostró quién es. */
      if (especial) {
        html += '<br><strong>Tenés precio especial acordado con Vitalica.</strong> ' +
                '<a href="cuenta.html">Entrá a tu cuenta</a> y lo ves aplicado en todo el sitio.';
      }
      aviso.innerHTML = html;
      if (ancla.parentNode) ancla.parentNode.insertBefore(aviso, ancla.nextSibling);
    }

    /* Solo rellena lo vacío. Y dispara 'input' porque algunos formularios
       escuchan ese evento para habilitar el botón de enviar: un campo lleno
       por código que no avisa es un campo que el formulario sigue creyendo
       vacío. */
    function poner(campo, valor) {
      if (!campo || !valor) return false;
      if (String(campo.value || '').trim() !== '') return false;
      campo.value = valor;
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }

    function consultar(ruc) {
      fetch('api/ruc.php?ruc=' + encodeURIComponent(ruc), { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d || !d.ok || !d.hay) {
            quitarAviso();
            if (typeof o.alReconocer === 'function') {
              try { o.alReconocer({ nombre: '', especial: false }); } catch (e) {}
            }
            return;
          }

          /* El nombre, que es lo primero que la persona espera ver. Si hay un
             campo de apellido aparte —el checkout y el registro los tienen—
             se parte, salvo que sea una empresa: ahí entra entero en el
             primero y el apellido queda para el contacto. */
          if (destinos.apellido && !esEmpresa(d.nombre)) {
            var entero = String(d.nombre || '').trim();
            var corte  = entero.indexOf(' ');
            poner(destinos.nombre,   corte === -1 ? entero : entero.slice(0, corte));
            poner(destinos.apellido, corte === -1 ? ''     : entero.slice(corte + 1).trim());
          } else {
            poner(destinos.nombre, d.nombre);
          }

          poner(destinos.ciudad,    d.ciudad);
          poner(destinos.direccion, d.direccion);

          mostrarAviso(d.nombre, !!d.especial);

          /* Y SE AVISA AFUERA  ·  21/10/2026
             ------------------------------------------------------------
             El checkout necesita enterarse de que este documento tiene
             precio acordado, porque si hay un cupon puesto lo tiene que
             sacar. Antes no habia forma: este archivo pintaba su aviso y
             nadie mas se enteraba, asi que la pantalla terminaba diciendo
             "tenes precio especial" y "cupon aplicado: 10% menos" a la vez.

             Es un gancho opcional: quien no lo pasa, sigue funcionando
             igual que siempre. */
          if (typeof o.alReconocer === 'function') {
            try { o.alReconocer({ nombre: d.nombre, especial: !!d.especial }); }
            catch (e) { /* que un error del gancho no rompa el autollenado */ }
          }
        })
        .catch(function () { /* sin red: el formulario queda como estaba */ });
    }

    function revisar() {
      var valor = String(o.inpDoc.value || '').replace(/[^0-9\-]/g, '');

      /* Vale con cualquiera de las dos. Da igual qué haya elegido en el
         selector: si escribió algo con forma de documento, se consulta. Alguien
         que tiene RUC y elige "Cédula" por costumbre encuentra sus datos
         igual. */
      if (!FORMA_RUC.test(valor) && !FORMA_CI.test(valor)) {
        ultimo = ''; quitarAviso(); return;
      }
      if (valor === ultimo) return;        // ya lo preguntamos

      ultimo = valor;
      consultar(valor);
    }

    function alEscribir() {
      if (temporiz) clearTimeout(temporiz);
      temporiz = setTimeout(revisar, ESPERA);
    }

    o.inpDoc.addEventListener('input', alEscribir);
    o.inpDoc.addEventListener('blur', revisar);    // pegó el RUC y se fue: no esperamos
    if (o.selTipo) {
      o.selTipo.addEventListener('change', function () { ultimo = ''; revisar(); });
    }

    // Por si el campo ya venía con un RUC cargado al dibujarse el formulario.
    revisar();
  }

  window.VitalicaRuc = { conectar: conectar };
})();
