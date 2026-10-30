/* ==========================================================================
   VITALICA — pages/trabaja.js  ·  TRABAJÁ CON NOSOTROS
   --------------------------------------------------------------------------
   Manda el formulario a api/postulaciones.php y muestra la respuesta.

   POR QUÉ VA POR FETCH Y NO CON UN ENVÍO COMÚN
   Un envío común recarga la página. Si el archivo pesa de más o falta un
   campo, la persona vuelve a una pantalla en blanco y tiene que escribir
   todo otra vez --y volver a buscar el CV en el teléfono, que es la parte
   más molesta. Así el formulario se queda donde está y solo cambia el
   renglón de abajo.

   EL TAMAÑO SE MIRA ACÁ TAMBIÉN
   No para confiar en esta comprobación --el servidor la vuelve a hacer, y
   esa es la que cuenta-- sino para no hacerle subir 20 MB por una conexión
   de datos a alguien que igual va a recibir un error. El servidor manda la
   respuesta; el navegador evita el viaje.

   NO SE DESHABILITA EL BOTÓN SIN AVISAR
   Mientras sube, el botón dice "Enviando…" y queda inerte. Un botón que no
   cambia invita a tocarlo tres veces, y eso serían tres postulaciones.
   ========================================================================== */
(function () {
  var form = document.getElementById('form-postulacion');
  if (!form) return;

  var boton    = form.querySelector('[data-enviar]');
  var salida   = form.querySelector('[data-resultado]');
  var entradaCv= form.querySelector('#t-cv');
  var nombreCv = form.querySelector('[data-cv-nombre]');

  /* Arranca con nuestro tope y el servidor lo corrige. En un hosting
     compartido el proveedor puede topear más abajo --en la máquina de prueba
     eran 2 MB-- y entonces la etiqueta "hasta 5 MB" sería mentira. Si la
     consulta falla no pasa nada: se queda con 5 y el servidor rechaza con el
     número correcto. */
  var MAX_BYTES = 5 * 1024 * 1024;
  var EXTENSIONES = ['pdf', 'doc', 'docx'];

  var etiquetaCv = form.querySelector('label[for="t-cv"]');
  fetch('api/postulaciones.php', { cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d || !d.topeBytes) return;
      MAX_BYTES = d.topeBytes;
      if (etiquetaCv) etiquetaCv.textContent = 'Tu CV (PDF, DOC o DOCX · hasta ' + d.tope + ')';
    })
    .catch(function () { /* se queda con el tope de arriba */ });

  function decir(texto, clase) {
    salida.textContent = texto;
    salida.style.color = clase === 'mal'  ? 'var(--color-error, #A3342F)'
                       : clase === 'bien' ? 'var(--color-exito, #1F7A4C)'
                       : '';
  }

  function pesoLegible(bytes) {
    return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
  }

  /* Confirmar lo que eligió. En el teléfono el selector de archivos no deja
     rastro, y sin esto la persona no sabe si adjuntó el CV o una foto. */
  if (entradaCv && nombreCv) {
    entradaCv.addEventListener('change', function () {
      var f = entradaCv.files && entradaCv.files[0];
      if (!f) { nombreCv.textContent = ''; return; }
      nombreCv.textContent = f.name + ' · ' + pesoLegible(f.size);
    });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();

    var f = entradaCv && entradaCv.files && entradaCv.files[0];
    if (f) {
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      if (EXTENSIONES.indexOf(ext) === -1) {
        decir('El CV tiene que ser PDF, DOC o DOCX.', 'mal');
        entradaCv.focus();
        return;
      }
      if (f.size > MAX_BYTES) {
        decir('El archivo pesa ' + pesoLegible(f.size) + ' y el tope son 5 MB. ' +
              'Probá con un PDF más liviano.', 'mal');
        entradaCv.focus();
        return;
      }
    }

    /* Los obligatorios, antes de molestar al servidor. El required del HTML
       no alcanza porque el formulario es novalidate: queríamos los mensajes
       en el mismo lugar y en el mismo idioma, no los del navegador. */
    var faltan = ['nombre', 'apellido', 'email', 'telefono'].filter(function (n) {
      return !String(form.elements[n].value || '').trim();
    });
    if (faltan.length) {
      decir('Faltan el nombre, el apellido, el correo o el teléfono.', 'mal');
      form.elements[faltan[0]].focus();
      return;
    }

    var textoOriginal = boton.textContent;
    boton.disabled = true;
    boton.textContent = 'Enviando…';
    decir('', '');

    fetch('api/postulaciones.php', {
      method: 'POST',
      body: new FormData(form),
      credentials: 'same-origin',
      cache: 'no-store'
    })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (d) {
        if (d && d.ok) {
          /* El formulario se reemplaza por el agradecimiento: dejarlo vacío
             y listo para usar invita a mandar otra vez la misma postulación. */
          form.innerHTML =
            '<p class="eyebrow">Listo</p>' +
            '<h3 style="margin:var(--space-2) 0 var(--space-3)">Recibimos tu postulación</h3>' +
            '<p>' + (d.mensaje || 'Gracias. Si tu perfil encaja con una búsqueda, te escribimos.') + '</p>' +
            '<p class="campo__ayuda" style="margin-top:var(--space-4)">' +
              'Si querés agregar algo, escribinos a ' +
              '<a href="mailto:seleccion@vitalica.com.py">seleccion@vitalica.com.py</a>.' +
            '</p>';
          form.scrollIntoView({ behavior: 'smooth', block: 'center' });
          /* Acá NO se dispara el píxel de Meta, aunque en el checkout sí.
             Los eventos que manda el sitio son de venta --Lead, AddToCart--
             y sirven para armar audiencias de publicidad. Meter a alguien que
             mandó un CV en una audiencia de anuncios es usar un dato que nos
             dio para otra cosa. */
          return;
        }
        decir((d && d.mensaje) || 'No pudimos enviar tu postulación. Probá de nuevo en un rato.', 'mal');
        boton.disabled = false;
        boton.textContent = textoOriginal;
      })
      .catch(function () {
        /* Sin internet o el servidor no contesta. Se le da una salida que no
           dependa de esta página. */
        decir('No pudimos conectarnos. Revisá tu conexión, o escribinos a ' +
              'seleccion@vitalica.com.py.', 'mal');
        boton.disabled = false;
        boton.textContent = textoOriginal;
      });
  });
})();
