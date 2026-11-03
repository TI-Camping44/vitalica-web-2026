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

  /* La marca con la que un campo dice "esto lo llené yo, no la persona".
     Va acá arriba y no adentro, porque cuidar() la usa al arrancar, antes
     de que se ejecute el cuerpo de la función. */
  var MARCA = 'vitalicaAutollenado';

  /* Una razón social no se parte en nombre y apellido. "SERPICO S.R.L." con
     Nombre=SERPICO y Apellido=S.R.L. se ve mal y es incorrecto; el nombre de
     una persona sí se parte, y de hecho el checkout ya lo hace así con los
     datos de la cuenta.
     La lista es la de las formas societarias paraguayas tal como aparecen
     cargadas en Odoo, que no siempre usan los puntos. */
  var SENIAS_EMPRESA = /\b(S\.?\s?A\.?|S\.?R\.?L\.?|E\.?A\.?S\.?|SOCIEDAD|COOPERATIVA|COOP|LTDA|LIMITADA|S\.?\s?A\.?\s?E\.?C\.?A\.?|EMPRESA|INDUSTRIAL|COMERCIAL|FABRICA|AGROPEC)\b/i;


  /* DÓNDE TERMINA EL NOMBRE Y EMPIEZA EL APELLIDO  ·  29/10/2026
     ------------------------------------------------------------------------
     Odoo guarda el nombre entero en un solo campo y acá hay dos. Antes se
     cortaba en el PRIMER espacio, y con eso "Facundo Gabriel Colman Vera"
     quedaba como Nombre "Facundo" y Apellido "Gabriel Colman Vera". Está mal:
     Gabriel es su segundo nombre, no parte del apellido.

     La regla que corresponde acá: EN PARAGUAY CASI TODOS LLEVAN DOS
     APELLIDOS --el del padre y el de la madre-- así que los dos últimos
     pedazos son el apellido y lo de adelante es el nombre.

       Facundo Gabriel Colman Vera  ->  "Facundo Gabriel" / "Colman Vera"
       Juan Perez Gonzalez          ->  "Juan"            / "Perez Gonzalez"
       Juan Perez                   ->  "Juan"            / "Perez"

     DE TRES PEDAZOS NO SE PUEDE ESTAR SEGURO: "Maria Jose Gonzalez" puede
     ser (Maria Jose)(Gonzalez) o (Maria)(Jose Gonzalez). Se elige la segunda
     porque dos apellidos es lo habitual en Paraguay, pero es una apuesta.
     Por eso importa lo otro que se arregló el mismo día: si la persona lo
     corrige a mano, su corrección queda y no se vuelve a pisar. */
  function partirNombre(entero) {
    var entrada = String(entero || '').trim();

    /* SI VIENE CON COMA, NO HAY NADA QUE ADIVINAR  ·  30/10/2026
       ----------------------------------------------------------------------
       El padrón de la DNIT escribe a las personas como "APELLIDO, NOMBRE":

         CAÑETE GONZALEZ, JUANA DEL CARMEN  ->  "Juana del Carmen" / "Cañete González"

       El 89% de los 896 mil registros viene así. Esa coma es exactamente el
       dato que a la regla de abajo le falta, y la vuelve innecesaria: donde
       hay coma no se apuesta, se lee.

       Ojo con el orden: a la izquierda va el APELLIDO y a la derecha el
       nombre, al revés de como se escribe al hablar. Invertirlo acá le pone
       el apellido en el campo del nombre a ocho de cada diez personas. */
    var coma = entrada.indexOf(',');
    if (coma > 0) {
      var apellido = entrada.slice(0, coma).trim();
      var nombre   = entrada.slice(coma + 1).trim();
      if (apellido !== '' && nombre !== '') return [nombre, apellido];
    }

    var p = entrada.split(/\s+/).filter(Boolean);
    if (p.length === 0) return ['', ''];
    if (p.length === 1) return [p[0], ''];
    if (p.length === 2) return [p[0], p[1]];
    return [p.slice(0, p.length - 2).join(' '), p.slice(-2).join(' ')];
  }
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

    /* Cada destino queda vigilado desde el arranque: si la persona lo edita
       a mano, deja de considerarse nuestro. Ver poner() más abajo. */
    for (var k in destinos) {
      if (Object.prototype.hasOwnProperty.call(destinos, k)) cuidar(destinos[k]);
    }

    function quitarAviso() {
      if (aviso && aviso.parentNode) aviso.parentNode.removeChild(aviso);
      aviso = null;
    }

    function mostrarAviso(razonSocial, especial, fuente) {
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

      /* "TE RECONOCIMOS" SOLO SI DE VERDAD LO CONOCEMOS  ·  30/10/2026
         --------------------------------------------------------------------
         Desde hoy el nombre puede venir de dos lugares: de la ficha del
         cliente en Odoo, o del padrón público de la DNIT. Decirle "te
         reconocimos" a alguien que nunca nos compró es mentira, y además
         queda raro: la persona sabe que es la primera vez que entra y que la
         web la salude por su nombre asusta más de lo que ayuda.

         Entonces se dice de dónde salió el dato. Al cliente se lo reconoce;
         al que todavía no lo es se le explica, y de paso se entiende por qué
         aparecieron su nombre y no su dirección. */
      var html = fuente === 'dnit'
        ? 'Según la DNIT, ese RUC figura a nombre de <strong>' + texto(nombre) + '</strong>' +
          cierre + ' Completá el resto de los datos.'
        : 'Te reconocimos: <strong>' + texto(nombre) + '</strong>' + cierre +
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

    /* Solo rellena lo vacío... Y LO QUE LLENÓ ÉL MISMO  ·  29/10/2026
       ------------------------------------------------------------------
       "No pisar lo que la persona escribió" es la regla correcta, pero así
       sola no distinguía lo que escribió la persona de lo que había puesto
       este mismo código un segundo antes. Y eso mezclaba dos fichas:

         se escribe el RUC 80142159  -> Nombre = "VITALICA EAS"
         se corrige a 4696950        -> Nombre no se pisa, Apellido sí
         queda "VITALICA EAS" + "Gabriel Colman Vera"

       Dos personas en una misma ficha, camino a una factura. Corregir un
       número mal tipeado no es raro: es lo más normal del mundo.

       Ahora cada campo que se llena solo queda marcado. Un campo marcado se
       puede volver a escribir; uno que tocó la persona, nunca. Y si la
       persona edita a mano un campo que habíamos llenado, la marca se cae:
       a partir de ahí es suyo.

       Se dispara 'input' porque algunos formularios escuchan ese evento para
       habilitar el botón de enviar: un campo lleno por código que no avisa
       es un campo que el formulario sigue creyendo vacío. */
    function poner(campo, valor) {
      if (!campo) return false;
      var lleno = String(campo.value || '').trim() !== '';
      if (lleno && campo.dataset[MARCA] !== '1') return false;   // lo escribió la persona

      /* UN VALOR VACÍO BORRA, NO SE IGNORA. Antes un valor vacío salía por
         la puerta de atrás y el campo se quedaba con el dato del documento
         ANTERIOR. Así es como "VITALICA EAS" terminaba con el apellido de
         Facundo: la ficha de la empresa no trae apellido, y el que estaba
         no se iba. Si la ficha nueva no tiene ese dato, lo correcto es que
         el campo quede vacío, no que mienta. */
      var v = String(valor == null ? '' : valor);
      if (v === '' && !lleno) return false;    // ya estaba vacío, nada que hacer

      campo.value = v;
      if (v === '') delete campo.dataset[MARCA];
      else campo.dataset[MARCA] = '1';
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }

    /* Si la persona corrige a mano algo que habíamos puesto, deja de ser
       nuestro y no se vuelve a tocar. Se engancha una sola vez por campo. */
    function cuidar(campo) {
      if (!campo || campo.dataset[MARCA + 'Vigilado'] === '1') return;
      campo.dataset[MARCA + 'Vigilado'] = '1';
      campo.addEventListener('input', function (ev) {
        if (!ev.isTrusted) return;          // el evento que disparamos nosotros no cuenta
        delete campo.dataset[MARCA];
      });
    }

    function consultar(ruc) {
      fetch('api/ruc.php?ruc=' + encodeURIComponent(ruc), { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d || !d.ok || !d.hay) {
            quitarAviso();
            if (typeof o.alReconocer === 'function') {
              try { o.alReconocer({ nombre: '', especial: false, dv: '', ruc: '' }); } catch (e) {}
            }
            return;
          }

          /* El nombre, que es lo primero que la persona espera ver. Si hay un
             campo de apellido aparte —el checkout y el registro los tienen—
             se parte, salvo que sea una empresa: ahí entra entero en el
             primero y el apellido queda para el contacto. */
          if (destinos.apellido && !esEmpresa(d.nombre)) {
            var partido = partirNombre(d.nombre);
            poner(destinos.nombre,   partido[0]);
            poner(destinos.apellido, partido[1]);
          } else {
            /* Una razón social entra entera en el primer campo. El apellido
               se vacía: si quedara el del documento anterior, la ficha sería
               de dos personas distintas. */
            poner(destinos.nombre, d.nombre);
            poner(destinos.apellido, '');
          }

          poner(destinos.ciudad,    d.ciudad);
          poner(destinos.direccion, d.direccion);

          mostrarAviso(d.nombre, !!d.especial, d.fuente);

          /* Y SE AVISA AFUERA  ·  21/10/2026
             ------------------------------------------------------------
             El checkout necesita enterarse de que este documento tiene
             precio acordado, porque si hay un cupon puesto lo tiene que
             sacar. Antes no habia forma: este archivo pintaba su aviso y
             nadie mas se enteraba, asi que la pantalla terminaba diciendo
             "tenes precio especial" y "cupon aplicado: 10% menos" a la vez.

             Es un gancho opcional: quien no lo pasa, sigue funcionando
             igual que siempre. */
          /* EL DÍGITO VERIFICADOR TAMBIÉN VIAJA  ·  03/11/2026
             ------------------------------------------------------------
             api/ruc.php devuelve 'dv' desde siempre --sale del padrón de la
             DNIT, que es la autoridad-- y hasta hoy nadie lo usaba: el
             checkout calculaba el suyo.

             Calcular está bien como respaldo, pero el padrón SABE. Y hay un
             caso que la cuenta sola no puede resolver: una cédula de siete
             dígitos escrita con su verificador pegado da ocho dígitos,
             idéntica a una base legítima de ocho. El padrón lo desempata. */
          if (typeof o.alReconocer === 'function') {
            try {
              o.alReconocer({
                nombre:   d.nombre,
                especial: !!d.especial,
                dv:       d.dv  != null ? String(d.dv)  : '',
                ruc:      d.ruc != null ? String(d.ruc) : ''
              });
            }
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
        /* BORRAR EL DOCUMENTO BORRA LO QUE TRAJO  ·  29/10/2026
           Facundo vació el campo y el nombre se quedó. Y tiene razón en que
           está mal: esos datos no los escribió él, vinieron de ese documento.
           Sin el documento no hay de dónde salgan, y un nombre sin documento
           que lo respalde es peor que un campo vacío.

           Solo se borra lo que llenamos nosotros: lo que escribió la persona
           no se toca ni acá ni en ningún lado (ver poner()). */
        ultimo = ''; quitarAviso();
        for (var d in destinos) {
          if (Object.prototype.hasOwnProperty.call(destinos, d)) poner(destinos[d], '');
        }
        return;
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
