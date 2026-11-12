/* ==========================================================================
   VITALICA · Lo que el panel cambia de la ficha nueva     ·  12/11/2026
   --------------------------------------------------------------------------
   Aplica encima de data-fotos-ficha.js lo que se cargó desde el panel:
   qué productos tienen la ficha nueva prendida, sus fotos y las fotos de
   entrenamiento de cada categoría.

   POR QUÉ ES UN ARCHIVO APARTE Y NO VA ADENTRO DE data-fotos-ficha.js
   --------------------------------------------------------------------------
   Porque ese archivo lo escribe Martín a mano y lo vuelve a mandar entero
   cada vez que termina el boceto de un producto. Si los cambios del panel
   vivieran ahí adentro, la próxima versión que llegue por correo los borra
   sin que nadie se entere. Acá quedan a salvo: llega el archivo nuevo, se
   sube pisando el viejo, y lo del panel se sigue aplicando encima.

   EL ORDEN IMPORTA. Va DESPUÉS de data-fotos-ficha.js —que es quien crea
   las variables— y ANTES de producto-bpn.js, que es quien las lee para
   armar la página. Las tres líneas están en producto.html en ese orden.

   DOS CAPAS, COMO EN TODO EL RESTO DEL SITIO: primero lo publicado
   (VITALICA_OVERRIDES), después el borrador de quien está editando, que va
   encima. Así el panel muestra lo que todavía no publicó.

   SI ALGO LLEGA ROTO SE DEJA LO DE FÁBRICA. Una foto de más o de menos no
   justifica romper la página de un producto.
   ========================================================================== */
(function aplicarFotosDeFichaDelPanel() {
  'use strict';

  if (typeof VITALICA_FOTOS_FICHA === 'undefined') return;

  function texto(v) { return typeof v === 'string' ? v.trim() : ''; }

  /* Una lista de fotos sin los huecos. Se usa para beneficios e iconos:
     un campo vacío en el panel no tiene que pisar la foto que ya estaba. */
  function fotos(lista, viejas) {
    if (!Array.isArray(lista)) return viejas;
    var salida = (Array.isArray(viejas) ? viejas.slice() : []);
    for (var i = 0; i < lista.length; i++) {
      var v = texto(lista[i]);
      if (v) salida[i] = v;
    }
    return salida.filter(Boolean).length ? salida : viejas;
  }

  function aplicar(ov) {
    if (!ov || typeof ov !== 'object') return;

    /* --- Las fotos y los textos de cada producto --- */
    var ff = ov.fotosFicha;
    if (ff && typeof ff === 'object') {
      Object.keys(ff).forEach(function (id) {
        if (id === '_activos') return;          // la lista de prendidos va abajo
        var nuevo = ff[id];
        if (!nuevo || typeof nuevo !== 'object') return;

        var actual = VITALICA_FOTOS_FICHA[id] || {};
        var mezcla = {
          titulo:        texto(nuevo.titulo)      || actual.titulo,
          bandaTitulo:   texto(nuevo.bandaTitulo) || actual.bandaTitulo,
          beneficios:    fotos(nuevo.beneficios, actual.beneficios),
          bloque:        texto(nuevo.bloque)      || actual.bloque,
          invitacion:    texto(nuevo.invitacion)  || actual.invitacion,
          banda:         texto(nuevo.banda)       || actual.banda,
          iconos:        fotos(nuevo.iconos, actual.iconos)
        };
        /* bandaModo es el único que se puede querer VACIAR a propósito:
           pasar de "entera a la izquierda" a "recortada" es elegir el valor
           vacío, no es no haber tocado nada. */
        mezcla.bandaModo = typeof nuevo.bandaModo === 'string'
          ? texto(nuevo.bandaModo)
          : actual.bandaModo;
        if (actual.invitacionPos) mezcla.invitacionPos = actual.invitacionPos;

        VITALICA_FOTOS_FICHA[id] = mezcla;
      });

      /* --- Qué productos muestran la ficha nueva ---
         Si el panel mandó la lista, manda la lista: incluso vacía, porque
         apagar todos es una decisión válida. Lo que no se acepta es que no
         sea una lista, que sería un dato roto. */
      if (Array.isArray(ff._activos) && typeof VITALICA_FICHA_NUEVA !== 'undefined') {
        VITALICA_FICHA_NUEVA.length = 0;
        ff._activos.forEach(function (id) {
          if (texto(id)) VITALICA_FICHA_NUEVA.push(texto(id));
        });
      }
    }

    /* --- Las fotos de entrenamiento, por categoría --- */
    var fe = ov.fotosEntreno;
    if (fe && typeof fe === 'object' && typeof VITALICA_FOTOS_ENTRENO !== 'undefined') {
      Object.keys(fe).forEach(function (cat) {
        var lista = fe[cat];
        if (!Array.isArray(lista)) return;
        var limpia = [];
        lista.forEach(function (f) {
          var src = f && texto(f.src);
          if (src) limpia.push({ src: src, alt: (f && texto(f.alt)) || '' });
        });
        VITALICA_FOTOS_ENTRENO[cat] = limpia;
      });
    }
  }

  try { aplicar(window.VITALICA_OVERRIDES); } catch (e) {}

  var borrador = null;
  try { borrador = JSON.parse(localStorage.getItem('vitalica_overrides')); }
  catch (e) { borrador = null; }
  try { aplicar(borrador); } catch (e) {}
})();
