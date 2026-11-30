// Tablero de gestión social. Combina los registros de la aplicación con las cifras
// reportadas en el Informe de Gestión (informe.json). En los meses con informe se usan
// las cifras reportadas; en los demás se calculan con los registros de la aplicación.
(async () => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const nf = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const nombreMes = (m) => `${MESES[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
  const mesCorto = (m) => MESES[+m.slice(5, 7) - 1].slice(0, 3);
  const fecha = (f) => `${+f.slice(8, 10)} ${mesCorto(f)}`;
  const suma = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);
  const leer = (url) => fetch(url, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });

  let informe, datos;
  try {
    [informe, datos] = await Promise.all([leer('informe.json'), leer('datos.json')]);
  } catch (e) {
    $('#take').textContent = 'No fue posible cargar los datos. Recargue la página.';
    return;
  }

  const meses = () => [...new Set([...Object.keys(informe.meses), ...datos.registros.map((r) => r.f.slice(0, 7)), ...Object.keys(datos.recipientes || {})])].sort().reverse();
  const st = { mes: Object.keys(informe.meses).sort().pop(), tab: 'resumen' };
  const delMes = (m) => datos.registros.filter((r) => r.f.slice(0, 7) === m);

  // Indicadores de un mes, venga la cifra del informe o de la aplicación.
  const miniaturas = async (rutas) => {
    const directas = rutas.filter((u) => /^(https:|data:|fotos_informe\/)/.test(u));
    const deApp = rutas.filter((u) => !directas.includes(u));
    if (!deApp.length || !window.AMALFI_SOCIAL_API) return directas;
    try {
      const q = '?api=call&fn=getPhotoThumbs&args=' + encodeURIComponent(JSON.stringify([deApp, 800]));
      const r = await fetch(window.AMALFI_SOCIAL_API + q, { credentials: 'omit' }).then((x) => x.json());
      return directas.concat(deApp.map((u) => r.data && r.data[u]).filter(Boolean));
    } catch (e) { return directas; }
  };
  const indicadores = (m) => {
    const inf = informe.meses[m];
    if (inf) {
      return {
        fuente: 'Cifras del ' + inf.fuente + '.',
        metas: inf.metas,
        personas: inf.personas,
        plastico: inf.plasticoKg,
      };
    }
    const filas = delMes(m);
    const metas = datos.tipos.map((t) => ({ actividad: t.nombre, meta: t.meta || null, ejecutado: filas.filter((r) => r.linea === t.linea && r.idTipo === t.id).length }))
      .concat(['visita', 'reunion'].map((l) => ({ actividad: l === 'visita' ? 'Visitas puerta a puerta' : 'Reuniones con la comunidad', meta: null, ejecutado: filas.filter((r) => r.linea === l).length })));
    const porActividad = new Map();
    filas.forEach((r) => {
      const p = porActividad.get(r.actividad) || { actividad: r.actividad, personas: 0, intervenciones: 0 };
      p.personas += r.personas; p.intervenciones += 1;
      if (r.adultos != null || r.ninos != null) { p.adultos = (p.adultos || 0) + (r.adultos || 0); p.jovenes = (p.jovenes || 0) + (r.ninos || 0); }
      porActividad.set(r.actividad, p);
    });
    return { fuente: 'Cifras calculadas con los registros de la aplicación.', metas, personas: [...porActividad.values()], plastico: suma(filas, (r) => r.kg) };
  };

  const totalPersonas = (p) => (p.personas != null ? p.personas : (p.adultos || 0) + (p.jovenes || 0));
  // Cifras del informe y, para los meses siguientes, entregas registradas en la aplicación.
  const recipientesPorMes = () => ({ ...(datos.recipientes || {}), ...informe.recipientesPorMes });
  const personasMes = () => {
    const o = { ...informe.personasPorMes };
    datos.registros.forEach((r) => { const m = r.f.slice(0, 7); if (!(m in informe.personasPorMes)) o[m] = (o[m] || 0) + r.personas; });
    return o;
  };
  const kgMes = () => {
    const o = {};
    datos.registros.forEach((r) => { if (r.kg) o[r.f.slice(0, 7)] = (o[r.f.slice(0, 7)] || 0) + r.kg; });
    Object.entries(informe.meses).forEach(([m, v]) => { o[m] = v.plasticoKg; });
    return o;
  };
  const pct = (x) => (x.meta ? Math.round((x.ejecutado / x.meta) * 100) : null);

  const kpis = (id, items) => {
    const box = $(id); box.replaceChildren();
    items.forEach(([l, v, s]) => { const c = el('div', 'lx-card lx-kpi'); c.append(el('small', '', l), el('strong', '', v), el('span', '', s || '')); box.appendChild(c); });
  };
  const barras = (id, filas, clase, vacio) => {
    const box = $(id); box.replaceChildren();
    if (!filas.length) { box.appendChild(el('p', 'lx-empty', vacio || 'Sin datos en este mes.')); return; }
    const max = Math.max(...filas.map((f) => f.v), 1);
    filas.forEach((f) => {
      const row = el('div', 'sg-fila'), pista = el('div', 'sg-pista'), b = el('i', 'sg-barra ' + (clase || ''));
      b.style.width = (f.v / max) * 100 + '%';
      pista.appendChild(b);
      row.append(el('span', '', f.n), pista, el('b', '', f.t != null ? f.t : nf.format(f.v)));
      box.appendChild(row);
    });
  };
  const columnas = (id, serie, vacio) => {
    const box = $(id); box.replaceChildren();
    const claves = Object.keys(serie).sort();
    if (!claves.length) { box.appendChild(el('p', 'lx-empty', vacio || 'Sin datos.')); return; }
    const max = Math.max(...claves.map((k) => serie[k]), 1), cont = el('div', 'sg-cols');
    claves.forEach((k) => {
      const c = el('div', 'sg-col' + (k === st.mes ? ' sel' : '')), i = el('i');
      i.style.height = (serie[k] / max) * 78 + '%';
      c.title = `${nombreMes(k)}: ${nf.format(serie[k])}`;
      c.append(el('b', '', nf.format(serie[k])), i, el('span', '', mesCorto(k)));
      cont.appendChild(c);
    });
    box.appendChild(cont);
  };
  const tabla = (id, cols, filas) => {
    const t = $(id); t.replaceChildren();
    const th = el('thead'), tr = el('tr'), tb = el('tbody');
    cols.forEach((c) => tr.appendChild(el('th', c.l ? 'l' : '', c.h)));
    th.appendChild(tr);
    filas.forEach((r) => { const f = el('tr'); cols.forEach((c) => f.appendChild(el('td', (c.l ? 'l ' : '') + (c.wrap ? 'wrap' : ''), c.f(r)))); tb.appendChild(f); });
    if (!filas.length) { const f = el('tr'), td = el('td', 'l', 'Sin registros en este mes.'); td.colSpan = cols.length; f.appendChild(td); tb.appendChild(f); }
    t.append(th, tb);
  };

  const dibujar = () => {
    const m = st.mes, ind = indicadores(m), filas = delMes(m);
    const conMeta = ind.metas.filter((x) => x.meta);
    const cumplidas = conMeta.filter((x) => x.ejecutado >= x.meta).length;
    const programadas = suma(conMeta, (x) => x.meta), hechas = suma(conMeta, (x) => x.ejecutado);
    const personas = suma(ind.personas, totalPersonas);
    const intervenciones = suma(ind.personas, (p) => p.intervenciones);
    const hayEdades = ind.personas.some((p) => p.adultos != null);
    const adultos = suma(ind.personas, (p) => p.adultos), jovenes = suma(ind.personas, (p) => p.jovenes);
    const anio = m.slice(0, 4);
    const hastaMes = (serie) => suma(Object.keys(serie).filter((k) => k.startsWith(anio) && k <= m), (k) => serie[k]);
    const acumulado = hastaMes(personasMes()), recipientes = hastaMes(recipientesPorMes());
    const reci = recipientesPorMes()[m];
    const ejecucion = programadas ? Math.round((hechas / programadas) * 100) + ' %' : '—';

    $('#take').textContent = `${nombreMes(m).replace(/^./, (c) => c.toUpperCase())}: ${nf.format(personas)} personas intervenidas en ${nf.format(intervenciones)} intervenciones y ${nf.format(ind.plastico)} kg de material recolectado.`;
    $('#f-fuente').textContent = ind.fuente;

    kpis('#kpis', [
      ['Personas intervenidas', nf.format(personas), 'en el mes'],
      ['Acumulado del año', nf.format(acumulado), `personas, enero a ${MESES[+m.slice(5) - 1]}`],
      ['Intervenciones', nf.format(intervenciones), 'realizadas en el mes'],
      ['Metas cumplidas', conMeta.length ? `${cumplidas} de ${conMeta.length}` : '—', 'actividades con meta programada'],
      ['Ejecución frente a lo programado', ejecucion, programadas ? `${nf.format(hechas)} ejecutadas de ${nf.format(programadas)}` : 'sin metas en el mes'],
      ['Material recolectado', nf.format(ind.plastico) + ' kg', 'plástico rígido y jornadas'],
      ['Recipientes entregados', nf.format(recipientes), `en ${anio}`],
    ]);

    const filasMeta = conMeta.map((x) => ({ n: x.actividad, v: pct(x), t: pct(x) + ' %' }));
    barras('#res-metas', filasMeta, '', 'Sin metas programadas en este mes.');
    barras('#g-metas', filasMeta, '', 'Sin metas programadas en este mes.');
    columnas('#res-personas', personasMes());
    columnas('#g-per-mes', personasMes());

    kpis('#kpis-metas', [
      ['Actividades programadas', nf.format(programadas), 'meta del mes'],
      ['Actividades ejecutadas', nf.format(suma(ind.metas, (x) => x.ejecutado)), 'incluye las no programadas'],
      ['Metas cumplidas', conMeta.length ? `${cumplidas} de ${conMeta.length}` : '—', '100 % o más'],
      ['Ejecución', ejecucion, 'sobre lo programado'],
    ]);
    tabla('#tb-metas', [
      { h: 'Actividad', l: 1, wrap: 1, f: (x) => x.actividad },
      { h: 'Meta', f: (x) => (x.meta ? nf.format(x.meta) : '—') },
      { h: 'Ejecutado', f: (x) => nf.format(x.ejecutado) },
      { h: 'Cumplimiento', f: (x) => (x.meta ? pct(x) + ' %' : '—') },
    ], ind.metas);

    kpis('#kpis-personas', [
      ['Total del mes', nf.format(personas), 'personas'],
      ['Personas adultas', hayEdades ? nf.format(adultos) : '—', 'capacitadas'],
      ['Niños y jóvenes', hayEdades ? nf.format(jovenes) : '—', 'capacitados'],
      ['Promedio por intervención', intervenciones ? nf.format(personas / intervenciones) : '—', 'personas'],
    ]);
    barras('#g-per-act', ind.personas.filter((p) => totalPersonas(p) > 0).sort((a, b) => totalPersonas(b) - totalPersonas(a)).map((p) => ({ n: p.actividad, v: totalPersonas(p) })), 'teal');
    tabla('#tb-personas', [
      { h: 'Actividad', l: 1, wrap: 1, f: (p) => p.actividad },
      ...(hayEdades ? [{ h: 'Adultos', f: (p) => nf.format(p.adultos || 0) }, { h: 'Niños y jóvenes', f: (p) => nf.format(p.jovenes || 0) }] : []),
      { h: 'Total', f: (p) => nf.format(totalPersonas(p)) },
      { h: 'Intervenciones', f: (p) => nf.format(p.intervenciones) },
    ], ind.personas);

    kpis('#kpis-apro', [
      ['Material recolectado', nf.format(ind.plastico) + ' kg', 'en el mes'],
      ['Recipientes del mes', reci != null ? nf.format(reci) : '—', 'entregados'],
      ['Recipientes del año', nf.format(recipientes), anio],
    ]);
    columnas('#g-reci', recipientesPorMes());
    columnas('#g-kg', kgMes());

    const linea = (id) => filas.filter((r) => r.linea === id);
    kpis('#kpis-app', [
      ['Capacitaciones', nf.format(linea('capacitacion').length), 'registros'],
      ['Jornadas', nf.format(linea('jornada').length), 'registros'],
      ['Visitas puerta a puerta', nf.format(linea('visita').length), 'registros'],
      ['Reuniones', nf.format(linea('reunion').length), 'registros'],
      ['Seguimientos', nf.format(linea('seguimiento').length), 'registros'],
      ['Hombres y mujeres', `${nf.format(suma(filas, (r) => r.hombres))} / ${nf.format(suma(filas, (r) => r.mujeres))}`, 'en capacitaciones'],
    ]);
    tabla('#tb-app', [
      { h: 'Fecha', l: 1, f: (r) => fecha(r.f) },
      { h: 'Línea', l: 1, f: (r) => r.svc },
      { h: 'Actividad', l: 1, wrap: 1, f: (r) => r.actividad },
      { h: 'Lugar', l: 1, wrap: 1, f: (r) => r.lugar },
      { h: 'Personas', f: (r) => (r.personas ? nf.format(r.personas) : '—') },
      { h: 'Desarrollo / hallazgos', l: 1, wrap: 1, f: (r) => r.detalle },
    ], filas);

    pintarGaleria(m, filas);
  };

  const pintarGaleria = async (m, filas) => {
    const grupos = informe.meses[m]
      ? informe.meses[m].fichas.map((f) => ({ rutas: f.fotos, cap: f.nombre }))
      : filas.map((r) => ({ rutas: r.fotos, cap: `${r.actividad} · ${fecha(r.f)}` }));
    const listas = await Promise.all(grupos.map(async (g) => (await miniaturas(g.rutas)).map((u) => ({ u, cap: g.cap }))));
    if (m !== st.mes) return;
    const gal = $('#gal'); gal.replaceChildren();
    const fotos = listas.flat();
    if (!fotos.length) gal.appendChild(el('p', 'lx-empty', 'Las fotografías de las actividades se muestran aquí a medida que se registran en la aplicación.'));
    fotos.forEach((f) => {
      const b = el('button', 'lx-ph'), img = el('img'); b.type = 'button'; img.src = f.u; img.alt = f.cap; img.loading = 'lazy';
      b.append(img, el('span', '', f.cap));
      b.addEventListener('click', () => { $('#lb-img').src = f.u; $('#lb-img').alt = f.cap; $('#lb-cap').textContent = f.cap; $('#lb').hidden = false; });
      gal.appendChild(b);
    });
  };

  const TABS = [['resumen', 'Resumen'], ['metas', 'Cumplimiento de metas'], ['personas', 'Personas intervenidas'], ['aprovechamiento', 'Aprovechamiento y recipientes'], ['registro', 'Registro de actividades'], ['fotos', 'Fotos']];
  const abrir = (t) => {
    st.tab = t;
    document.querySelectorAll('.lx-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    document.querySelectorAll('.lx-page').forEach((p) => { p.hidden = p.dataset.page !== t; });
  };
  TABS.forEach(([id, n]) => {
    const b = el('button', 'lx-tab', n); b.type = 'button'; b.dataset.tab = id; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => abrir(id));
    $('#tabs').appendChild(b);
  });
  const llenarMeses = () => {
    $('#f-mes').replaceChildren(...meses().map((m) => new Option(nombreMes(m), m)));
    $('#f-mes').value = st.mes;
  };
  $('#f-mes').addEventListener('change', (e) => { st.mes = e.target.value; dibujar(); });
  $('#lb-x').addEventListener('click', () => { $('#lb').hidden = true; });

  $('#btn-informe').addEventListener('click', async (e) => {
    const b = e.currentTarget, texto = b.textContent;
    b.disabled = true; b.textContent = 'Preparando informe…';
    try {
      const r = await window.InformeSocial.generar(st.mes, informe, datos, miniaturas);
      const a = el('a'); a.href = URL.createObjectURL(r.blob); a.download = r.nombre;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (err) {
      alert('No fue posible generar el informe. ' + err.message);
    } finally {
      b.disabled = false; b.textContent = texto;
    }
  });

  llenarMeses(); abrir('resumen'); dibujar();

  // Registros en línea: se activan al publicar el servidor de datos.
  if (window.AMALFI_SOCIAL_API) {
    const traer = async () => {
      try {
        const r = await fetch(window.AMALFI_SOCIAL_API + '?api=call&fn=getSocialData&args=%5B%5D', { credentials: 'omit' }).then((x) => x.json());
        if (r.ok && r.data) { datos = r.data; llenarMeses(); dibujar(); }
      } catch (e) { console.warn('No se pudo actualizar', e); }
    };
    traer(); setInterval(() => { if (document.visibilityState === 'visible') traer(); }, 5 * 60 * 1000);
  }
})();
