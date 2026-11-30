// Informe de gestión social del mes en Word, con el formato de la sección 4.5 del
// Informe de Gestión (plantilla_social.docx). El llenado de la plantilla es el mismo
// que usa la entrega mensual (INFORME_GESTION_AUTO/script/Motor.gs).
(() => {
  'use strict';
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const ABR = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sept', 'Oct', 'Nov', 'Dic'];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const nf = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
  const num = (v) => (v == null || v === '' ? '' : nf.format(v));
  const xml = (v) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Fichas de un mes sin informe: se arman con los registros de la aplicación. El objetivo y la
  // metodología son los textos del informe para la misma clase de actividad.
  const modelo = (r, base) => {
    const i = r.linea === 'seguimiento' ? '04' : r.idTipo === 'TC-05' ? '03' : r.idTipo === 'TJ-02' ? '12' : r.linea === 'visita' ? '01' : null;
    return (i && base.find((f) => f.num === i)) || {};
  };

  const armar = (mes, informe, datos) => {
    const anio = mes.slice(0, 4), m = +mes.slice(5, 7), nombre = MESES[m - 1];
    const inf = informe.meses[mes];
    const base = informe.meses['2026-09'] ? informe.meses['2026-09'].fichas : [];
    let fichas, personas;
    if (inf) {
      fichas = inf.fichas;
      personas = inf.personas.map((p) => ({ sector: p.actividad, adultos: p.adultos, ninos: p.jovenes, total: p.adultos + p.jovenes, n: p.intervenciones }));
    } else {
      const filas = datos.registros.filter((r) => r.f.slice(0, 7) === mes).sort((a, b) => a.f.localeCompare(b.f));
      fichas = filas.map((r, k) => {
        const t = modelo(r, base);
        return {
          num: String(k + 1).padStart(2, '0'), fecha: `${r.f.slice(8, 10)} de ${nombre} de ${anio}`, lugar: r.lugar, nombre: r.actividad,
          poblacion: r.personas ? num(r.personas) + ' personas' : '', metas: r.metas || '', objetivo: r.objetivo || t.objetivo || '', metodologia: r.metodologia || t.metodologia || '',
          desarrollo: r.desarrollo || r.detalle || '', materiales: r.materiales || '', observaciones: r.observaciones || '', fotos: r.fotos || [],
        };
      });
      personas = filas.map((r) => ({ sector: r.actividad, adultos: r.adultos == null ? null : r.adultos, ninos: r.ninos == null ? null : r.ninos, total: r.personas, n: 1 }));
    }
    const sumar = (k) => (!personas.length || personas.some((p) => p[k] == null) ? '' : num(personas.reduce((s, p) => s + p[k], 0)));
    const consolidado = (historico, deApp) => {
      const filas = []; let total = 0, completo = true;
      for (let i = 1; i <= m; i++) {
        const clave = `${anio}-${String(i).padStart(2, '0')}`;
        const v = clave in historico ? historico[clave] : deApp(clave);
        if (v == null) completo = false; else total += v;
        filas.push({ anio: i === 1 ? anio : '', mes: cap(MESES[i - 1]), cant: v == null ? '' : num(v) });
      }
      return { filas, total: completo ? num(total) : '' };
    };
    const per = consolidado(informe.personasPorMes, (k) => {
      const f = datos.registros.filter((r) => r.f.slice(0, 7) === k);
      return f.length ? f.reduce((s, r) => s + r.personas, 0) : null;
    });
    const rec = consolidado(informe.recipientesPorMes, (k) => ((datos.recipientes || {})[k] != null ? datos.recipientes[k] : null));
    return {
      simples: {
        mes: nombre, ANIO: anio, ABR: ABR[m - 1], PER_ADULTOS: sumar('adultos'), PER_NINOS: sumar('ninos'), PER_TOTAL: sumar('total'), PER_N: sumar('n'),
        CON_TOTAL: per.total, CON_TOTAL_TXT: per.total || '________', REC_TOTAL: rec.total, REC_TOTAL_TXT: rec.total || '________',
      },
      listas: {
        personas: personas.map((p, i) => ({ mes: i === 0 ? cap(nombre) : '', sector: p.sector, adultos: num(p.adultos), ninos: num(p.ninos), total: num(p.total), n: num(p.n) })),
        consolidado: per.filas,
        recipientes: rec.filas,
      },
      social: fichas,
      fotos: Object.fromEntries(fichas.map((f) => ['social_' + f.num, f.fotos || []])),
    };
  };

  const parrafoEn = (x, pos) => [Math.max(x.lastIndexOf('<w:p>', pos), x.lastIndexOf('<w:p ', pos)), x.indexOf('</w:p>', pos) + 6];

  const dibujo = (rid, id, cx, cy) => '<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0">' +
    `<wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Foto ${id}"/>` +
    '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="Foto ${id}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>` +
    '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>';

  const llenar = (x, d, imagenes) => {
    const i0 = x.indexOf('[[INICIO:social]]'), i1 = x.indexOf('[[FIN:social]]');
    if (i0 >= 0 && i1 > i0) {
      const a = parrafoEn(x, i0), b = parrafoEn(x, i1), bloque = x.slice(a[1], b[0]);
      const salto = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'; // cada ficha inicia en hoja nueva, como en el informe
      x = x.slice(0, a[0]) + d.social.map((f) => salto + bloque.replace(/\{\{social\.(\w+)\}\}/g, (_, k) => xml(f[k]))).join('') + salto + x.slice(b[1]);
    }
    x = x.replace(/<w:tr[ >](?:(?!<\/w:tr>)[\s\S])*<\/w:tr>/g, (tr) => {
      const k = tr.match(/\{\{(\w+)\.\w+\}\}/);
      if (!k || !d.listas[k[1]]) return tr;
      return d.listas[k[1]].map((item) => tr.replace(/\{\{\w+\.(\w+)\}\}/g, (_, c) => xml(item[c]))).join('');
    });
    x = x.replace(/\{\{(\w+)\}\}/g, (_, k) => xml(d.simples[k]));
    let id = 1000, m;
    const re = /\[\[FOTOS:(\w+)\]\]/;
    while ((m = re.exec(x))) {
      const lim = parrafoEn(x, m.index);
      const runs = (imagenes[m[1]] || []).map((im) => {
        const esc = Math.min(140 / im.ancho, 135 / im.alto);
        return dibujo(im.rid, ++id, Math.round(im.ancho * esc * 12700), Math.round(im.alto * esc * 12700));
      }).join('');
      const cuerpo = runs ? `<w:p><w:pPr><w:jc w:val="center"/></w:pPr>${runs}</w:p>` : '<w:p/>'.repeat(6);
      x = x.slice(0, lim[0]) + cuerpo + x.slice(lim[1]);
    }
    return x;
  };

  const generar = async (mes, informe, datos, resolverFotos) => {
    if (!window.JSZip) throw new Error('No cargó el componente de Word. Revise la conexión y recargue.');
    const d = armar(mes, informe, datos);
    const resp = await fetch('plantilla_social.docx', { cache: 'no-cache' });
    if (!resp.ok) throw new Error('No se encontró la plantilla del informe.');
    const zip = await window.JSZip.loadAsync(await resp.arrayBuffer());
    const imagenes = {}; const rels = []; let n = 0, sinFoto = 0;
    for (const [clave, rutas] of Object.entries(d.fotos)) {
      imagenes[clave] = [];
      const urls = resolverFotos ? await resolverFotos(rutas) : rutas;
      for (const url of urls) {
        try {
          const blob = await (await fetch(url)).blob();
          if (!/^image\//.test(blob.type)) throw new Error('no es imagen');
          const bmp = await createImageBitmap(blob);
          const ext = blob.type === 'image/png' ? 'png' : 'jpeg';
          const rid = 'rIdSocial' + (++n);
          zip.file(`word/media/social_${n}.${ext}`, await blob.arrayBuffer());
          rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/social_${n}.${ext}"/>`);
          imagenes[clave].push({ rid, ancho: bmp.width, alto: bmp.height });
        } catch (e) { sinFoto++; }
      }
    }
    const leer = (p) => zip.file(p).async('string');
    zip.file('word/document.xml', llenar(await leer('word/document.xml'), d, imagenes));
    zip.file('word/_rels/document.xml.rels', (await leer('word/_rels/document.xml.rels')).replace('</Relationships>', rels.join('') + '</Relationships>'));
    let tipos = await leer('[Content_Types].xml');
    for (const ext of ['jpeg', 'png']) {
      if (!tipos.includes(`Extension="${ext}"`)) tipos = tipos.replace('</Types>', `<Default Extension="${ext}" ContentType="image/${ext}"/></Types>`);
    }
    zip.file('[Content_Types].xml', tipos);
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    return { blob, nombre: `Informe de Gestion Social - ${cap(MESES[+mes.slice(5, 7) - 1])} ${mes.slice(0, 4)}.docx`, fichas: d.social.length, fotos: n, sinFoto };
  };

  window.InformeSocial = { armar, llenar, generar };
})();
