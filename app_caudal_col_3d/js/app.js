/* Caudal-COL · lógica de la app.
 * Datos: window.CAUDAL_DATOS (data/cuencas.js) y data/series/<id>.js, que se cargan bajo demanda.
 * Todo funciona abriendo index.html con doble clic (sin servidor). */
(() => {
"use strict";

const D = window.CAUDAL_DATOS;
const FICHAS = D.fichas;
const SIM = window.CAUDAL_SIM_META || null;   // modelo exportado por exportar_predicciones.py (data/lstm/)
const REGIONES = {          // orden fijo: color sigue a la región, nunca al rango
    "Magdalena-Cauca": { nombre: "Magdalena-Cauca", slot: "--s1" },
    "Caribbean": { nombre: "Caribe", slot: "--s2" },
    "Orinoco": { nombre: "Orinoco", slot: "--s3" },
    "Pacific": { nombre: "Pacífico", slot: "--s4" },
    "Amazon": { nombre: "Amazonas", slot: "--s5" },
};
const BANDERAS = {
    f_q_gt_p: "Sale más agua por el río de la que llueve (escorrentía mayor que 1)",
    f_regime_mismatch: "La época de caudal alto no coincide con la época de lluvias",
    f_flatline: "El caudal se queda plano, con el mismo valor, mucho tiempo",
    f_nested_inconsistent: "Cuenca dentro de otra y los caudales no cuadran entre sí",
    f_delineation: "El límite o el área de la cuenca está mal trazado",
    f_twin_mismatch: "Dos estaciones casi iguales con datos que no coinciden",
};
const PERIODOS = {
    train: ["1981-01-01", "2010-12-31"], validation: ["2011-01-01", "2015-12-31"],
    test: ["2016-01-01", "2022-12-31"], todo: ["1981-01-01", "2022-12-31"],
};
const NOMBRE_PERIODO = { train: "entrenamiento 1981–2010", validation: "validación 2011–2015", test: "prueba 2016–2022", todo: "todo el registro" };
const HUMO = { nse: 0.461, kge: 0.476, rmse: 1.794 };   // prueba de humo 10/11/2026 (notebook de modelado)
const DIA = 86400000;
const COLOMBIA = [[-79.2, -2.0], [-67.2, 11.9]];   // caja de las 248 cuencas

const conservadas = Object.values(FICHAS).filter(f => f.kept);
const estado = { region: "todas", cuenca: null, modelo: SIM ? "lstm" : "base", periodo: "test", unidad: "m3s", color: "region",
                 fondo: "satelite", tresD: true, exag: 1.8, descartadas: false, modeloTop: null, tipo: "todas" };
const series = {};
const esperando = {};
const sims = {}, esperandoSim = {}, simsNV = {}, esperandoNV = {};   // NV = modelos de cuenca no vista (ONNX)
let diaMarcado = null;        // día elegido en el calendario (ms UTC), o null
const simVale = id => (NO_AFORADAS.has(id) ? !!window.CAUDAL_NV_META : !!SIM);   // aforadas: modelo final · no aforadas: ONNX de cuenca no vista
const nombreSimDe = id => NO_AFORADAS.has(id) ? "LSTM con ERA5-Land · cuenca no vista" : SIM.nombre;
const campoModelo = () => estado.modelo === "lstm" && simVale(estado.cuenca) && (!series[estado.cuenca] || series[estado.cuenca].sim) ? "sim" : "base";   // sin serie del modelo en esta cuenca → línea base
const nombreModelo = () => campoModelo() === "sim" ? "LSTM" : "línea base";

// ---------------------------------------------------------------- utilidades
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const fmt = (v, d = 2) => v == null || !isFinite(v) ? "—" : v.toLocaleString("es-CO", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtEntero = v => v.toLocaleString("es-CO");
const nombreRegion = r => REGIONES[r]?.nombre ?? r;
const colorRegion = r => css(REGIONES[r]?.slot ?? "--gris");
const mediana = a => { const s = a.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); if (!s.length) return null;
    const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const NO_AFORADAS = new Set(window.TIPO_CUENCA?.noaforadas ?? []);
const tipoDe = id => NO_AFORADAS.has(id) ? "noaforadas" : "aforadas";
const enTipo = f => estado.tipo === "todas" || (estado.tipo === "noaforadas") === NO_AFORADAS.has(f.id);   // todas (al abrir) · aforadas: las que el modelo conoce · no aforadas: las 95 que nunca vio
const tipoComp = () => estado.tipo === "todas" ? "aforadas" : estado.tipo;   // la comparación detallada de modelos necesita un tipo
const metaDe = tipo => window.TOP_MODELOS?.[tipo]?.meta ?? 0.7;   // meta de la propuesta: 0,70 aforadas · 0,50 no aforadas
const metaC = () => metaDe(tipoComp());
const NOMBRE_TIPO = { todas: "todas las cuencas", aforadas: "cuencas aforadas", noaforadas: "cuencas no aforadas" };
const etiquetaCuenca = f => `${f.id} · ${f.nombre ? f.nombre : f.depto.replace(/_/g, " ")}`;

function contar(el, hasta, decimales = 2, sufijo = "") {
    if (hasta == null || !isFinite(hasta)) { el.textContent = "—"; return; }
    const desde = parseFloat(el.dataset.ultimo ?? 0) || 0, t0 = performance.now(), dur = 900;
    el.dataset.ultimo = hasta;
    const paso = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        el.textContent = fmt(desde + (hasta - desde) * e, decimales) + sufijo; if (k < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
}

// ---------------------------------------------------------------- series bajo demanda
window.CaudalCOL = {
    serie(s) { series[s.id] = prepararSerie(s); esperando[s.id]?.forEach(r => r(series[s.id])); delete esperando[s.id]; },
    rios(r) { rios[r.id] = prepararRios(r); esperandoRios[r.id]?.forEach(f => f(rios[r.id])); delete esperandoRios[r.id]; },
    sim(r) { sims[r.id] = r; esperandoSim[r.id]?.forEach(f => f(r)); delete esperandoSim[r.id]; },
    simNV(r) { simsNV[r.id] = r; esperandoNV[r.id]?.forEach(f => f(r)); delete esperandoNV[r.id]; },
};
const rios = {}, esperandoRios = {};

// Ríos de la cuenca: caminos ya orientados aguas abajo (preparar_rios.py). Se mide cada camino
// en km para mover las partículas a lo largo del cauce.
function prepararRios(r) {
    const caminos = r.caminos.map(c => {
        const cum = [0];
        for (let i = 1; i < c.c.length; i++) {
            const [x0, y0] = c.c[i - 1], [x1, y1] = c.c[i], k = Math.cos((y0 + y1) / 2 * Math.PI / 180);
            cum.push(cum[i - 1] + Math.hypot((x1 - x0) * 111.32 * k, (y1 - y0) * 110.57));
        }
        return { c: c.c, w: Math.sqrt(c.a / Math.max(1, r.amax)), cum, L: cum.at(-1) };
    });
    const geo = { type: "FeatureCollection", features: caminos.map(c => ({ type: "Feature", properties: { w: c.w },
        geometry: { type: "LineString", coordinates: c.c } })) };
    return { id: r.id, caminos, geo, largo: caminos.reduce((s, c) => s + c.L, 0) };
}
function cargarRios(id) {
    if (rios[id]) return Promise.resolve(rios[id]);
    return new Promise(res => {
        (esperandoRios[id] ??= []).push(res);
        if (esperandoRios[id].length > 1) return;
        const sc = document.createElement("script");
        sc.src = `data/rios/${id}.js`;
        sc.onerror = () => { esperandoRios[id]?.forEach(f => f(null)); delete esperandoRios[id]; };
        document.head.appendChild(sc);
    });
}

function prepararSerie(s) {
    const t0 = Date.parse(s.inicio + "T00:00:00Z"), n = s.q.length;
    const fechas = new Array(n), base = new Array(n), q = new Array(n), p = new Array(n);
    for (let i = 0; i < n; i++) {
        const t = t0 + i * DIA; fechas[i] = t;
        const d = new Date(t), doy = Math.min(365, Math.floor((t - Date.UTC(d.getUTCFullYear(), 0, 1)) / DIA) + 1);
        q[i] = s.q[i] == null ? null : s.q[i] / 1000;
        p[i] = s.p[i] == null ? null : s.p[i] / 10;
        base[i] = s.clim[doy - 1] / 1000;
    }
    return { id: s.id, area: s.area, fechas, q, p, base };
}

function cargarSerieBase(id) {
    if (series[id]) return Promise.resolve(series[id]);
    return new Promise((res, rej) => {
        (esperando[id] ??= []).push(res);
        if (esperando[id].length > 1) return;
        const sc = document.createElement("script");
        sc.src = `data/series/${id}.js`; sc.onerror = () => rej(new Error("No se pudo cargar la serie " + id));
        document.head.appendChild(sc);
    });
}

// Simulación del modelo (mm/día), alineada con las fechas de la serie observada. null = sin estimación ese día.
function alinearSim(r, s) {
    if (!r) return null;
    const t0 = Date.parse(r.inicio + "T00:00:00Z");
    return s.fechas.map(t => { const k = Math.round((t - t0) / DIA); const v = k >= 0 && k < r.q.length ? r.q[k] : null; return v == null ? null : v / 1000; });
}
function cargarSimNV(id, s) {
    if (simsNV[id]) return Promise.resolve(alinearSim(simsNV[id], s));
    return new Promise(res => {
        (esperandoNV[id] ??= []).push(r => res(alinearSim(r, s)));
        if (esperandoNV[id].length > 1) return;
        const sc = document.createElement("script");
        sc.src = `data/lstm_nv/${id}.js`;
        sc.onerror = () => { esperandoNV[id]?.forEach(f => f(null)); delete esperandoNV[id]; };
        document.head.appendChild(sc);
    });
}
function cargarSim(id, s) {
    if (NO_AFORADAS.has(id)) return cargarSimNV(id, s);
    if (sims[id]) return Promise.resolve(alinearSim(sims[id], s));
    return new Promise(res => {
        (esperandoSim[id] ??= []).push(r => res(alinearSim(r, s)));
        if (esperandoSim[id].length > 1) return;
        const sc = document.createElement("script");
        sc.src = `data/lstm/${id}.js`;
        sc.onerror = () => { esperandoSim[id]?.forEach(f => f(null)); delete esperandoSim[id]; };
        document.head.appendChild(sc);
    });
}
async function cargarSerie(id) {
    const s = await cargarSerieBase(id);
    if (simVale(id) && s.sim === undefined) s.sim = await cargarSim(id, s);
    return s;
}

function metricas(s, periodo, umbral, campo = "base") {
    const [a, b] = PERIODOS[periodo].map(f => Date.parse(f + "T00:00:00Z"));
    const est = s[campo], o = [], m = [];
    if (!est) return { n: 0 };
    for (let i = 0; i < s.fechas.length; i++) {
        if (s.fechas[i] < a || s.fechas[i] > b || s.q[i] == null || est[i] == null) continue;
        o.push(s.q[i]); m.push(est[i]);
    }
    const n = o.length; if (n < 30) return { n };
    const mo = o.reduce((x, y) => x + y) / n, mm = m.reduce((x, y) => x + y) / n;
    let sse = 0, sso = 0, ssm = 0, cov = 0, abs = 0, altos = 0, aciertos = 0;
    for (let i = 0; i < n; i++) {
        const e = m[i] - o[i]; sse += e * e; abs += Math.abs(e);
        sso += (o[i] - mo) ** 2; ssm += (m[i] - mm) ** 2; cov += (o[i] - mo) * (m[i] - mm);
        if (o[i] > umbral) { altos++; if (m[i] > umbral) aciertos++; }
    }
    const so = Math.sqrt(sso / n), sm = Math.sqrt(ssm / n), r = sm > 0 && so > 0 ? cov / n / (so * sm) : 0;
    return { n, nse: sso > 0 ? 1 - sse / sso : null,
        kge: so > 0 && mo > 0 ? 1 - Math.sqrt((r - 1) ** 2 + (sm / so - 1) ** 2 + (mm / mo - 1) ** 2) : null,
        rmse: Math.sqrt(sse / n), mae: abs / n, recall: altos ? aciertos / altos : null, altos };
}

// ---------------------------------------------------------------- filtros
function llenarRegiones() {
    const sel = $("#selRegion");
    Object.entries(REGIONES).forEach(([k, v]) => {
        const n = conservadas.filter(f => f.region === k).length;
        sel.insertAdjacentHTML("beforeend", `<option value="${k}">${v.nombre} (${n})</option>`);
    });
}
function llenarCuencas() {
    const sel = $("#selCuenca");
    const lista = conservadas.filter(f => (estado.region === "todas" || f.region === estado.region) && enTipo(f))
        .sort((a, b) => a.region.localeCompare(b.region) || a.depto.localeCompare(b.depto) || a.id.localeCompare(b.id));
    sel.innerHTML = `<option value="">— Elige una cuenca de la lista (${lista.length}) —</option>`;
    let grupo = null, og;
    for (const f of lista) {
        if (f.region !== grupo) { grupo = f.region; og = document.createElement("optgroup"); og.label = nombreRegion(grupo); sel.appendChild(og); }
        og.insertAdjacentHTML("beforeend", `<option value="${f.id}">${etiquetaCuenca(f)} · ${fmtEntero(Math.round(f.area))} km²</option>`);
    }
    if (!lista.some(f => f.id === estado.cuenca)) estado.cuenca = null;
    sel.value = estado.cuenca ?? "";
    $("#sinCuencaTipo").textContent = `${estado.tipo === "todas" ? "todas las cuencas, aforadas y no aforadas" : "las " + NOMBRE_TIPO[estado.tipo]} (${conservadas.filter(f => enTipo(f) && (estado.region === "todas" || f.region === estado.region)).length})`;
}

// ---------------------------------------------------------------- mapa
let mapa, mapaListo = false, eventosMapa = false, pulso = 0;

const TERRARIUM = ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"];   // relieve libre (Mapzen / AWS)
function esOscuro() {
    return document.documentElement.dataset.theme === "dark" ||
        (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
}
function estiloBase() {
    const oscuro = esOscuro();
    const esri = s => [`https://server.arcgisonline.com/ArcGIS/rest/services/${s}/MapServer/tile/{z}/{y}/{x}`];
    const fondos = {
        satelite: { tiles: esri("World_Imagery"), attribution: "Imagen: Esri, Maxar, Earthstar Geographics" },
        topo: { tiles: esri("World_Topo_Map"), attribution: "Esri, HERE, Garmin, USGS" },
        claro: { tiles: esri(`Canvas/World_${oscuro ? "Dark_Gray_Base" : "Light_Gray_Base"}`), attribution: "Esri, HERE, Garmin, © OpenStreetMap" },
    };
    const fb = fondos[estado.fondo];
    const estilo = {
        version: 8,
        sources: {
            base: { type: "raster", tileSize: 256, maxzoom: 18, tiles: fb.tiles, attribution: fb.attribution },
            terreno: { type: "raster-dem", encoding: "terrarium", tileSize: 256, maxzoom: 14, tiles: TERRARIUM, attribution: "Relieve: Mapzen / AWS" },
            sombra: { type: "raster-dem", encoding: "terrarium", tileSize: 256, maxzoom: 14, tiles: TERRARIUM },
        },
        layers: [{ id: "fondo", type: "background", paint: { "background-color": css("--superficie-2") } },
                 { id: "base", type: "raster", source: "base", paint: { "raster-opacity": estado.fondo === "satelite" ? 1 : .92 } },
                 { id: "sombreado", type: "hillshade", source: "sombra",
                   paint: { "hillshade-exaggeration": estado.fondo === "satelite" ? .25 : .45, "hillshade-shadow-color": "#1b2a3a", "hillshade-highlight-color": "#fffbe6" } }],
        sky: oscuro
            ? { "sky-color": "#0d1626", "horizon-color": "#26324a", "fog-color": "#1a1a1c", "sky-horizon-blend": .6, "horizon-fog-blend": .6, "fog-ground-blend": .7 }
            : { "sky-color": "#8cc3f5", "horizon-color": "#e9f2fb", "fog-color": "#f5f7fa", "sky-horizon-blend": .6, "horizon-fog-blend": .6, "fog-ground-blend": .7 },
    };
    if (estado.tresD) estilo.terrain = { source: "terreno", exaggeration: estado.exag };
    return estilo;
}

function geoConDatos() {
    const feats = D.geo.features.filter(f => FICHAS[f.properties.id].kept).map(f => {
        const fi = FICHAS[f.properties.id];
        return { ...f, properties: { id: fi.id, region: fi.region, nse: fi.base?.nse ?? -99 } };
    });
    return { type: "FeatureCollection", features: feats };
}
// Los 4 modelos (2 de aforadas y 2 de no aforadas) en el selector. Solo traen métricas medianas: sus series diarias
// necesitan los pesos y la base ERA5-Land del equipo, que aún no están aquí; el hidrograma sigue con el modelo que sí tiene serie.
function llenarModelos() {
    const T = window.TOP_MODELOS, sel = $("#selModelo"), g = T?.[estado.tipo];
    sel.disabled = false;
    let html = "";
    if (g) {
        const pref = estado.tipo === "aforadas" ? "a" : "n";
        html += `<option value="top:${pref}0">★ Mejor modelo · ${g.modelos[0].nombre} · NSE ${fmt(g.modelos[0].nse, 3)}</option>
            <optgroup label="Los 2 mejores por NSE · ${g.titulo.toLowerCase()}">${g.modelos.map((m, i) =>
                `<option value="top:${pref}${i}x">${i + 1}. ${m.nombre}${m.nota ? ` (${m.nota})` : ""} · NSE ${fmt(m.nse, 3)}</option>`).join("")}</optgroup>`;
    }
    if (!g && T?.general) html = `<option value="top:g">★ Mejor modelo general · ${T.general.nombre}</option>`;   // todas las cuencas: el único que está entre los 2 mejores de ambos tipos
    sel.innerHTML = html;
    sel.value = sel.options[0].value;
    estado.modeloTop = sel.value.startsWith("top:") ? sel.value : null;
    estado.modelo = SIM ? "lstm" : "base";
    pintarModeloInfo();
    if (serieActual) actualizarSerie(true);
}
function pintarModeloInfo() {
    const el = $("#modeloInfo"), v = estado.modeloTop, T = window.TOP_MODELOS;
    if (!v || !T) { el.hidden = true; return; }
    if (v === "top:g") {
        const G = T.general, a = T.aforadas.modelos.find(x => x.nombre === G.nombre), n = T.noaforadas.modelos.find(x => x.nombre === G.nombre);
        el.hidden = false;
        el.innerHTML = `<b>${G.nombre}</b><small>${G.nota}</small>
            <div class="mi-cifras"><span>NSE aforadas <b>${fmt(a.nse, 3)}</b></span><span>NSE no aforadas <b>${fmt(n.nse, 3)}</b></span></div>
            <p>Es el único modelo que está entre los 2 mejores en ambos tipos de cuenca. Si eliges aforada o no aforada, el selector cambia al mejor de ese tipo.</p>`;
        return;
    }
    const g = v[4] === "a" ? T.aforadas : T.noaforadas, m = g.modelos[parseInt(v.slice(5), 10)], final = SIM && !/humo/.test(SIM.corrida);
    const n = x => x == null ? "—" : fmt(x, x < 10 && x === m.rmse ? 2 : 3);
    el.hidden = false;
    el.innerHTML = `<b>${m.nombre}</b><small>${m.nota} · ${g.titulo.toLowerCase()} · ${g.protocolo}</small>
        <div class="mi-cifras"><span>NSE <b>${fmt(m.nse, 3)}</b></span><span>KGE <b>${m.kge == null ? "—" : fmt(m.kge, 3)}</b></span><span>RMSE <b>${m.rmse == null ? "—" : fmt(m.rmse, 2) + " mm/día"}</b></span></div>
        <p>Medianas entre cuencas, del repositorio del equipo. ${final && v === "top:a0" ? "En el hidrograma de una cuenca aforada se dibuja la estimación diaria de este modelo (2016–2022, días con caudal medido)." : final && v === "top:a1" ? "Este modelo no tiene serie diaria en la app: el hidrograma muestra el modelo final (LSTM + LightGBM)." : "La serie diaria de este modelo aún no está en la app: el hidrograma de una cuenca no aforada muestra la línea base."}</p>`;
}
function geoDescartadas() {   // las cuencas que el control de calidad descartó (no tienen modelo ni serie)
    return { type: "FeatureCollection", features: D.geo.features.filter(f => !FICHAS[f.properties.id].kept)
        .map(f => ({ ...f, properties: { id: f.properties.id } })) };
}
function geoPuntos() {
    return { type: "FeatureCollection", features: conservadas.filter(f => f.pt).map(f => ({
        type: "Feature", properties: { id: f.id, region: f.region }, geometry: { type: "Point", coordinates: f.pt } })) };
}

function colorRelleno() {
    if (estado.color === "nse") {
        return ["case", ["<", ["get", "nse"], -50], css("--borde-fuerte"),
            ["interpolate", ["linear"], ["get", "nse"], -0.5, "#d4e3f7", 0, "#9cc1ee", 0.35, "#5b97e0", 0.7, "#2a6fc4", 1, "#123f7a"]];
    }
    const e = ["match", ["get", "region"]];
    Object.keys(REGIONES).forEach(r => e.push(r, colorRegion(r)));
    e.push(css("--gris")); return e;
}

function pintarLeyenda() {
    const el = $("#leyendaMapa");
    if (estado.color === "nse") {
        el.innerHTML = `<div class="rampa"><span>NSE −0,5</span><span class="barra-color" style="background:linear-gradient(90deg,#d4e3f7,#9cc1ee,#5b97e0,#2a6fc4,#123f7a)"></span><span>1,0</span></div>
            <span><i style="background:${css("--borde-fuerte")}"></i>Sin datos de prueba</span>`;
    } else {
        el.innerHTML = Object.entries(REGIONES).map(([k, v]) => `<span><i style="background:${colorRegion(k)}"></i>${v.nombre}</span>`).join("") +
            `<span style="margin-left:auto">Clic en una cuenca para verla</span>`;
    }
}

function crearMapa() {
    mapa = new maplibregl.Map({ container: "mapa", style: estiloBase(), bounds: COLOMBIA, fitBoundsOptions: { padding: 12 }, minZoom: 3.5, maxZoom: 15,
        maxPitch: 85, attributionControl: { compact: true }, cooperativeGestures: false });
    mapa.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    ["mousedown", "touchstart", "wheel"].forEach(ev => mapa.on(ev, detenerOrbita));
    mapa.once("style.load", agregarCapas);
}

function agregarCapas() {
    mapa.addSource("cuencas", { type: "geojson", data: geoConDatos(), promoteId: "id" });
    mapa.addSource("puntos", { type: "geojson", data: geoPuntos(), promoteId: "id" });
    mapa.addLayer({ id: "relleno", type: "fill", source: "cuencas", filter: filtroMapa(),
        paint: { "fill-color": colorRelleno(), "fill-opacity": opacidadRelleno() } });
    mapa.addSource("descartadas", { type: "geojson", data: geoDescartadas(), promoteId: "id" });
    const visDesc = estado.descartadas ? "visible" : "none";
    mapa.addLayer({ id: "desc-relleno", type: "fill", source: "descartadas", layout: { visibility: visDesc },
        paint: { "fill-color": css("--gris"), "fill-opacity": .28 } });
    mapa.addLayer({ id: "desc-borde", type: "line", source: "descartadas", layout: { visibility: visDesc },
        paint: { "line-color": css("--gris"), "line-width": 1, "line-dasharray": [2, 2] } });
    mapa.addLayer({ id: "sel-agua", type: "fill", source: "cuencas", filter: ["==", ["get", "id"], ""],
        paint: { "fill-color": colorDia ?? css("--s1"), "fill-opacity": .22 } });
    const vacio = { type: "FeatureCollection", features: [] };
    mapa.addSource("rios", { type: "geojson", data: rioActual?.geo ?? vacio, lineMetrics: true });
    mapa.addSource("particulas", { type: "geojson", data: vacio });
    mapa.addLayer({ id: "rio-brillo", type: "line", source: "rios", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-opacity": .35, "line-blur": 3, "line-width": anchoRio(3) } });
    mapa.addLayer({ id: "rio", type: "line", source: "rios", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": colorRio(), "line-width": anchoRio(0) } });
    mapa.addLayer({ id: "particulas", type: "circle", source: "particulas",
        paint: { "circle-radius": ["+", 1.3, ["*", 2.6, ["get", "w"]]], "circle-color": "#f2fbff", "circle-blur": .35,
                 "circle-opacity": ["get", "o"], "circle-pitch-alignment": "map" } });
    mapa.addLayer({ id: "borde", type: "line", source: "cuencas", filter: filtroMapa(), paint: { "line-color": css("--superficie"), "line-width": .6 } });
    mapa.addLayer({ id: "sel-halo", type: "line", source: "cuencas", filter: ["==", ["get", "id"], ""],
        paint: { "line-color": css("--amarillo"), "line-width": 8, "line-opacity": .6, "line-blur": 2 } });
    mapa.addLayer({ id: "sel", type: "line", source: "cuencas", filter: ["==", ["get", "id"], ""],
        paint: { "line-color": css("--negro"), "line-width": 2.4 } });
    mapa.addLayer({ id: "estaciones", type: "circle", source: "puntos", filter: filtroMapa(),
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 2, 9, 5], "circle-color": css("--negro"),
                 "circle-stroke-color": css("--superficie"), "circle-stroke-width": 1, "circle-opacity": .75 } });
    mapaListo = true;
    if (diaActual != null) { ultimoDia = null; pintarDia(diaActual); }
    aplicarFiltroRegion(false);
    marcarSeleccion(false);
    if (eventosMapa) return;
    eventosMapa = true;

    let hoverId = null;
    const tip = $("#tipMapa");
    mapa.on("mousemove", "relleno", e => {
        const f = e.features[0]; if (!f) return;
        if (hoverId !== null) mapa.setFeatureState({ source: "cuencas", id: hoverId }, { hover: false });
        hoverId = f.id; mapa.setFeatureState({ source: "cuencas", id: hoverId }, { hover: true });
        mapa.getCanvas().style.cursor = "pointer";
        const fi = FICHAS[f.properties.id];
        tip.innerHTML = `<b>${etiquetaCuenca(fi)}</b><br>${nombreRegion(fi.region)} · ${fmtEntero(Math.round(fi.area))} km²<br>` +
            (fi.base ? `NSE línea base (prueba): <b>${fmt(fi.base.nse)}</b>` : "Sin datos en 2016–2022");
        tip.hidden = false; tip.style.left = e.originalEvent.clientX + 14 + "px"; tip.style.top = e.originalEvent.clientY + 14 + "px";
    });
    mapa.on("mouseleave", "relleno", () => {
        if (hoverId !== null) mapa.setFeatureState({ source: "cuencas", id: hoverId }, { hover: false });
        hoverId = null; tip.hidden = true; mapa.getCanvas().style.cursor = "";
    });
    mapa.on("click", "relleno", e => {
        const id = e.features[0]?.properties.id; if (!id) return;
        if (estado.region !== "todas" && FICHAS[id].region !== estado.region) { estado.region = "todas"; $("#selRegion").value = "todas"; llenarCuencas(); }
        seleccionar(id, true);
    });
    mapa.on("click", "desc-relleno", e => {      // una cuenca descartada: dice cuál es y por qué no está en el modelo
        const f = FICHAS[e.features[0]?.properties.id]; if (!f) return;
        const p = $("#descInfo");
        p.innerHTML = `<b>${f.id} · ${f.nombre ?? "—"}</b> (${f.depto.replace(/_/g, " ")}, ${nombreRegion(f.region)}) · ${fmtEntero(Math.round(f.area))} km².<br>
            Descartada por el control de calidad${f.flags.length ? ` (${f.flags.join(", ")})` : ""}: no entra al modelo ni tiene serie en la app.`;
        p.hidden = false;
    });
    mapa.on("mouseenter", "desc-relleno", () => { mapa.getCanvas().style.cursor = "help"; });
    mapa.on("mouseleave", "desc-relleno", () => { mapa.getCanvas().style.cursor = ""; });
    marcarSeleccion(true);
    animarPulso();
}

function animarPulso() {
    pulso += 0.05;
    if (mapaListo && mapa.getLayer("sel-halo")) mapa.setPaintProperty("sel-halo", "line-width", 7 + Math.sin(pulso) * 4);
    requestAnimationFrame(animarPulso);
}

function limites(id) {
    const f = D.geo.features.find(g => g.properties.id === id); if (!f) return null;
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    const recorrer = c => typeof c[0] === "number" ? (x0 = Math.min(x0, c[0]), x1 = Math.max(x1, c[0]), y0 = Math.min(y0, c[1]), y1 = Math.max(y1, c[1])) : c.forEach(recorrer);
    recorrer(f.geometry.coordinates);
    return [[x0, y0], [x1, y1]];
}

function filtroMapa() {
    const partes = [["in", ["get", "id"], ["literal", conservadas.filter(enTipo).map(f => f.id)]]];
    if (estado.region !== "todas") partes.push(["==", ["get", "region"], estado.region]);
    return ["all", ...partes];
}
function aplicarFiltroRegion(volar = true) {
    if (!mapaListo) return;
    ["relleno", "borde", "estaciones"].forEach(c => mapa.setFilter(c, filtroMapa()));
    if (!volar) return;
    if (estado.region === "todas") { mapa.fitBounds(COLOMBIA, { padding: 12, duration: 1200 }); return; }
    let b = null;
    conservadas.filter(f => f.region === estado.region && enTipo(f)).forEach(f => { const l = limites(f.id); if (!l) return;
        b = b ? [[Math.min(b[0][0], l[0][0]), Math.min(b[0][1], l[0][1])], [Math.max(b[1][0], l[1][0]), Math.max(b[1][1], l[1][1])]] : l; });
    if (b) mapa.fitBounds(b, { padding: 30, duration: 1300 });
}

function opacidadRelleno() {
    const sel = estado.cuenca ?? "";
    return ["case", ["==", ["get", "id"], sel], 0, ["boolean", ["feature-state", "hover"], false], .7, estado.fondo === "satelite" ? .22 : .32];
}
function marcarSeleccion(volar) {
    if (!mapaListo) return;
    const f = ["==", ["get", "id"], estado.cuenca ?? ""];
    mapa.setFilter("sel", f); mapa.setFilter("sel-halo", f); mapa.setFilter("sel-agua", f);
    mapa.setPaintProperty("relleno", "fill-opacity", opacidadRelleno());
    const l = limites(estado.cuenca);
    if (!volar || !l) return;
    detenerOrbita();
    const der = mapa.getContainer().clientWidth > 700 ? 270 : 40;
    mapa.fitBounds(l, { padding: { top: 70, bottom: 50, left: 50, right: der }, maxZoom: 12.5, duration: 2400, essential: true,
        pitch: estado.tresD ? 58 : 0, bearing: estado.tresD ? -18 : 0, curve: 1.5 });
}

// ---------------------------------------------------------------- órbita de la cámara
let orbita = null, esperaOrbita = null;
function detenerOrbita() {
    clearTimeout(esperaOrbita);
    if (!orbita) return;
    cancelAnimationFrame(orbita); orbita = null;
    const b = $("#btnOrbita"); b.classList.remove("activo"); b.querySelector("span").textContent = "Orbitar";
}
function alternarOrbita() {
    if (orbita) { detenerOrbita(); return; }
    const b = $("#btnOrbita"); b.classList.add("activo"); b.querySelector("span").textContent = "Detener";
    const girar = () => { mapa.setBearing(mapa.getBearing() + .12); orbita = requestAnimationFrame(girar); };
    if (estado.tresD && mapa.getPitch() < 40) {
        mapa.easeTo({ pitch: 60, duration: 900 });
        orbita = -1;                                   // reservado mientras sube la cámara
        esperaOrbita = setTimeout(() => { if (orbita) orbita = requestAnimationFrame(girar); }, 950);
    } else orbita = requestAnimationFrame(girar);
}

// ---------------------------------------------------------------- caudal del día: color de la cuenca según el caudal del día
const CLASES = [   // percentil del caudal observado de la propia cuenca (todo su registro)
    { hasta: 10, nombre: "Muy bajo", color: "#d4e3f7" },
    { hasta: 25, nombre: "Bajo", color: "#9cc1ee" },
    { hasta: 75, nombre: "Normal", color: "#5b97e0" },
    { hasta: 95, nombre: "Alto", color: "#2a6fc4" },
    { hasta: 101, nombre: "Muy alto", color: "#123f7a" },
];
let ultimoDia = null, diaActual = null, colorDia = null;
function percentil(s, v) {
    const o = s.ordenada ??= s.q.filter(x => x != null).sort((a, b) => a - b);
    let lo = 0, hi = o.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (o[m] <= v) lo = m + 1; else hi = m; }
    return 100 * lo / o.length;
}
function pintarDia(t) {
    const s = serieActual; if (!s) return;
    const i = Math.round((t - s.fechas[0]) / DIA);
    if (i < 0 || i >= s.fechas.length || i === ultimoDia) return;
    ultimoDia = i; diaActual = s.fechas[i];
    const q = s.q[i], f = FICHAS[estado.cuenca];
    const pc = q == null ? null : percentil(s, q);
    const k = pc == null ? -1 : CLASES.findIndex(c => pc < c.hasta);
    colorDia = k < 0 ? css("--borde-fuerte") : CLASES[k].color;
    fuerza = pc == null ? .15 : pc / 100; conDato = q != null;
    if (mapaListo && mapa.getLayer("sel-agua")) {
        mapa.setPaintProperty("sel-agua", "fill-color", colorDia);
        mapa.setPaintProperty("rio", "line-color", colorRio());
        mapa.setPaintProperty("rio", "line-width", anchoRio(0));
        mapa.setPaintProperty("rio-brillo", "line-width", anchoRio(3));
    }
    $("#gemelo").hidden = false;
    $("#gemFecha").textContent = new Date(s.fechas[i]).toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    $("#gemQ").textContent = q == null ? "sin dato" : fmt(convertir(q, s.area), 2);
    $("#gemU").textContent = q == null ? "" : estado.unidad === "m3s" ? "m³/s" : "mm/día";
    $("#gemColor").style.background = colorDia;
    $("#gemEstado").textContent = q == null ? "Sin medición ese día" : `${CLASES[k].nombre} · percentil ${Math.round(pc)}`;
    $("#gemEscala").innerHTML = CLASES.map((c, j) => `<span title="${c.nombre}" class="${j === k ? "actual" : ""}" style="background:${c.color}"></span>`).join("");
    const p = s.p[i], est = s[campoModelo()]?.[i];
    $("#gemNota").textContent = `Lluvia ese día: ${p == null ? "—" : fmt(p, 1) + " mm"}` +
        (est == null ? "" : ` · estimado (${nombreModelo()}): ${fmt(convertir(est, s.area), 2)} ${estado.unidad === "m3s" ? "m³/s" : "mm/día"}`) +
        (q != null && f && q > f.umbral_mm ? " · por encima del umbral de creciente" : "");
    pintarCalendario(i);
}

// ---------------------------------------------------------------- calendario: un día, observado frente a estimado
const iso = t => new Date(t).toISOString().slice(0, 10);
function visibilidad(id, t) {
    if (!SIM) return null;
    if (NO_AFORADAS.has(id)) return { tipo: "neutro", texto: "El modelo nunca vio esta cuenca en ningún año: es una estimación de cuenca no aforada, una prueba honesta en cualquier día." };
    const [a, b] = SIM.entrenamiento.map(d => Date.parse(d + "T00:00:00Z"));
    const vista = SIM.cuencas_entrenadas.includes(id), enTrain = t >= a && t <= b;
    if (vista && enTrain) return { tipo: "alerta", texto: "El modelo se entrenó con esta cuenca y con este día: la estimación no es una prueba honesta, solo muestra qué tanto ajustó." };
    if (vista) return { tipo: "neutro", texto: "Cuenca de entrenamiento, pero un día que el modelo no vio: es una prueba temporal." };
    return { tipo: "neutro", texto: `El modelo nunca vio esta cuenca (${enTrain ? "ni en ese período" : "y el día es posterior al entrenamiento"}): se evalúa como una cuenca no aforada.` };
}
function pintarCalendario(i) {
    const s = serieActual, f = FICHAS[estado.cuenca]; if (!s || !f) return;
    const t = s.fechas[i], inp = $("#fechaDia");
    inp.min = iso(s.fechas[0]); inp.max = iso(s.fechas.at(-1));
    if (document.activeElement !== inp) inp.value = iso(t);
    const u = estado.unidad === "m3s" ? "m³/s" : "mm/día";
    const v = x => x == null ? `<b class="sin">sin dato</b>` : `<b>${fmt(convertir(x, s.area), 2)} <small style="display:inline;text-transform:none;letter-spacing:0">${u}</small></b>`;
    const o = s.q[i], b = s.base[i], l = s.sim?.[i] ?? null;
    let html = `<div class="cal-dato"><small>Observado</small>${v(o)}</div>`;
    if (SIM) {
        html += `<div class="cal-dato lstm"><small>${nombreSimDe(estado.cuenca).split(" · ")[0]}</small>${l == null ? `<b class="sin">sin estimación</b>` : v(l)}</div>`;
    }
    html += `<div class="cal-dato"><small>Línea base</small>${v(b)}</div>`;
    const est = SIM ? l : b;
    if (o != null && est != null) {
        const e = convertir(est, s.area) - convertir(o, s.area), pct = o > 0 ? 100 * (est - o) / o : null;
        html += `<div class="cal-dato"><small>Error ${SIM ? "del modelo" : "de la línea base"}</small><b>${e >= 0 ? "+" : "−"}${fmt(Math.abs(e), 2)} <small style="display:inline;text-transform:none;letter-spacing:0">${u}${pct == null ? "" : ` · ${pct >= 0 ? "+" : "−"}${fmt(Math.abs(pct), 0)} %`}</small></b></div>`;
    }
    const vis = visibilidad(f.id, t);
    if (SIM && l == null) html += `<p class="cal-aviso neutro">El modelo no estima este día: ${t < Date.parse(SIM.primera_prediccion + "T00:00:00Z") ? `necesita 365 días de clima previo (primera estimación: ${SIM.primera_prediccion})` : "faltan datos de clima en la ventana de 365 días"}.</p>`;
    else if (vis) html += `<p class="cal-aviso ${vis.tipo}">${vis.texto}</p>`;
    $("#diaResumen").innerHTML = html;
}
function irADia(t) {
    const s = serieActual; if (!s) return;
    detenerPlay();
    t = Math.max(s.fechas[0], Math.min(s.fechas.at(-1), Math.round(t / DIA) * DIA));
    diaMarcado = t;
    pintarSerie(s, FICHAS[estado.cuenca], false);
    const medio = 182 * DIA;
    graf.dispatchAction({ type: "dataZoom", startValue: t - medio, endValue: t + medio });
    ultimoDia = null; pintarDia(t);
}

// ---------------------------------------------------------------- ficha y KPI
function pintarRegistro(f) {
    const anios = ((Date.parse(f.fin) - Date.parse(f.inicio)) / DIA / 365.25).toFixed(0);
    $("#registro").innerHTML = `
        <dt>Días faltantes</dt><dd>${fmtEntero(f.faltantes)} (${fmt(100 - f.pct_ok, 1)} %)</dd>
        <dt>Período de registro</dt><dd>${f.inicio.slice(0, 4)}–${f.fin.slice(0, 4)} · ${anios} años</dd>
        <dt>Elevación de la estación</dt><dd>${f.elev == null ? "—" : fmtEntero(f.elev) + " m s. n. m."}</dd>
        <dt>Área de la cuenca</dt><dd>${fmtEntero(Math.round(f.area))} km²</dd>
        <dt>Picos y congelados anulados</dt><dd>${f.spike} · ${f.frozen}</dd>
        <dt>Coeficiente de escorrentía</dt><dd>${fmt(f.runoff, 2)}</dd>`;
    const ico = {
        bien: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
        alerta: '<svg viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
        grave: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6m0-6 6 6"/></svg>',
    };
    let tipo, titulo, texto;
    if (f.dias_test === 0) { tipo = "grave"; titulo = "Sin datos de prueba";
        texto = `El registro termina en ${f.fin.slice(0, 4)}. Esta cuenca solo sirve para entrenar; no se puede medir el modelo en 2016–2022.`; }
    else if (f.dias_test < 730 || f.pct_ok < 90) { tipo = "alerta"; titulo = "Confianza media";
        texto = f.dias_test < 730 ? `Solo ${fmtEntero(f.dias_test)} días con caudal en 2016–2022: las métricas de prueba son poco estables.`
            : `Le falta el ${fmt(100 - f.pct_ok, 1)} % de los días. Las métricas pueden variar según qué días falten.`; }
    else { tipo = "bien"; titulo = "Confianza alta";
        texto = `Registro completo en el ${fmt(f.pct_ok, 1)} % de los días y ${fmtEntero(f.dias_test)} días para evaluar en prueba.`; }
    const av = $("#aviso"); av.className = "aviso " + tipo;
    av.innerHTML = `${ico[tipo]}<div><b>Aviso de confianza · ${titulo}</b><p>${texto}</p></div>`;
}

function pintarKPI(m, mBase = null) {
    const poner = (id, v, meta, pct) => {
        const card = $(id), b = card.querySelector("[data-valor]");
        b.classList.remove("pendiente");
        contar(b, v, 2);
        const barra = card.querySelector(".barra i");
        barra.style.width = v == null || !isFinite(v) ? "0%" : Math.max(0, Math.min(100, pct(v))) + "%";
        if (meta != null) {
            const m2 = card.querySelector(".meta");
            const ok = v != null && v >= meta;
            m2.innerHTML = `meta ≥ ${fmt(meta)} ${v == null ? "" : `<span class="estado ${ok ? "bien" : "grave"}">${ok ? "✓ cumple" : "✕ no cumple"}</span>`}`;
        }
    };
    if (!m || m.n < 30) {
        ["#kpiNSE", "#kpiKGE", "#kpiRecall"].forEach(id => { const b = $(id + " [data-valor]"); b.textContent = "Sin datos"; b.classList.add("pendiente"); $(id + " .barra i").style.width = "0%";
            const f = FICHAS[estado.cuenca], per = NOMBRE_PERIODO[estado.periodo];
            $(id + " .meta").textContent = f && f.dias_test === 0 && estado.periodo === "test"
                ? `Esta cuenca no tiene caudal medido en 2016–2022: su registro termina en ${f.fin.slice(0, 4)}. Cambia el período a «Todo el registro».`
                : `Esta cuenca no tiene suficientes días con caudal medido en el período de ${per}. Prueba otro período.`; });
    } else {
        const meta = metaDe(tipoDe(estado.cuenca));
        poner("#kpiNSE", m.nse, meta, v => (v + 1) / 2 * 100);
        poner("#kpiKGE", m.kge, meta, v => (v + 1) / 2 * 100);
        poner("#kpiRecall", m.recall, null, v => v * 100);
        $("#kpiRecall .meta").textContent = m.altos ? `${fmtEntero(m.altos)} días sobre el percentil 95` : "no hubo crecientes en el período";
    }
    const mej = $("#kpiMejora [data-valor]"), barraM = $("#kpiMejora .barra i");
    if (m && mBase && m.n >= 30 && mBase.n >= 30 && m.nse != null && mBase.nse != null) {
        const d = m.nse - mBase.nse;
        mej.classList.remove("pendiente"); mej.dataset.ultimo = 0;
        mej.textContent = (d >= 0 ? "+" : "−") + fmt(Math.abs(d));
        barraM.style.width = Math.max(0, Math.min(100, 50 + d * 50)) + "%";
        $("#kpiMejora .meta").textContent = `NSE ${fmt(m.nse)} frente a ${fmt(mBase.nse)} de la línea base`;
    } else {
        mej.textContent = campoModelo() === "base" ? "Referencia" : "—"; mej.classList.add("pendiente"); barraM.style.width = "0%";
        $("#kpiMejora .meta").textContent = campoModelo() === "base"
            ? "la línea base es el punto de comparación; elige el modelo LSTM para ver su ganancia"
            : "sin días suficientes en este período para comparar";
    }
}

// ---------------------------------------------------------------- hidrograma
let graf, serieActual = null;

function convertir(v, area) { return v == null ? null : estado.unidad === "m3s" ? v * area / 86.4 : v; }

function pintarSerie(s, f, animar = true) {
    const datosObs = [], datosBase = [], datosP = [], campo = campoModelo(), conSim = campo === "sim" && !!s.sim;
    for (let i = 0; i < s.fechas.length; i++) {
        datosObs.push([s.fechas[i], convertir(s.q[i], s.area)]);
        datosBase.push([s.fechas[i], convertir(conSim ? s.sim[i] : s.base[i], s.area)]);
        datosP.push([s.fechas[i], s.p[i]]);
    }
    const datosLB = conSim ? s.fechas.map((t, i) => [t, convertir(s.base[i], s.area)]) : [];
    const nom = conSim ? "LSTM" : "línea base";
    const umbral = convertir(f.umbral_mm, s.area), u = estado.unidad === "m3s" ? "m³/s" : "mm/día";
    const [a, b] = PERIODOS[estado.periodo];
    const ini = Math.max(Date.parse(a), s.fechas[0]), fin = Math.min(Date.parse(b), s.fechas[s.fechas.length - 1]);
    const tinta = css("--tinta"), gris = css("--gris"), borde = css("--borde");
    const fechaLarga = t => new Date(t).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

    graf.setOption({
        animation: animar, animationDuration: 1400, animationEasing: "cubicOut",
        textStyle: { fontFamily: "Geist, sans-serif", color: gris },
        grid: [{ left: 72, right: 20, top: 8, height: "17%" }, { left: 72, right: 20, top: "27%", bottom: 64 }],
        axisPointer: { link: [{ xAxisIndex: "all" }], lineStyle: { color: gris, type: "dashed" } },
        tooltip: {
            trigger: "axis", backgroundColor: css("--superficie"), borderColor: borde, textStyle: { color: tinta, fontSize: 12 },
            formatter: ps => {
                const t = ps[0].value[0], get = n => ps.find(p => p.seriesName === n)?.value[1];
                const o = get("Observado"), e = get("Estimado"), p = get("Lluvia"), lb = get("Línea base");
                return `<b>${fechaLarga(t)}</b><br>Observado: <b>${o == null ? "sin dato" : fmt(o, 2) + " " + u}</b><br>` +
                    `Estimado (${nom}): <b>${e == null ? "sin estimación" : fmt(e, 2) + " " + u}</b><br>` +
                    (conSim ? `Línea base: ${lb == null ? "—" : fmt(lb, 2) + " " + u}<br>` : "") +
                    `Lluvia: ${p == null ? "—" : fmt(p, 1) + " mm"}`;
            },
        },
        xAxis: [
            { type: "time", gridIndex: 0, axisLabel: { show: false }, axisTick: { show: false }, axisLine: { show: false }, splitLine: { show: false } },
            { type: "time", gridIndex: 1, axisLine: { lineStyle: { color: borde } }, axisLabel: { color: gris }, splitLine: { show: false },
              name: "Fecha", nameLocation: "middle", nameGap: 28, nameTextStyle: { color: gris } },
        ],
        yAxis: [
            { type: "value", gridIndex: 0, inverse: true, 
              splitNumber: 2, axisLabel: { color: gris, fontSize: 10 }, splitLine: { lineStyle: { color: borde } } },
            { type: "value", gridIndex: 1, name: `Caudal (${u})`, nameLocation: "middle", nameGap: 48, nameTextStyle: { color: gris },
              axisLabel: { color: gris }, splitLine: { lineStyle: { color: borde } } },
        ],
        dataZoom: [
            { type: "inside", xAxisIndex: [0, 1], startValue: ini, endValue: fin },
            { type: "slider", xAxisIndex: [0, 1], startValue: ini, endValue: fin, height: 22, bottom: 8, borderColor: borde,
              fillerColor: "rgba(42,120,214,.12)", handleStyle: { color: css("--superficie"), borderColor: gris },
              dataBackground: { lineStyle: { color: gris, opacity: .5 }, areaStyle: { color: gris, opacity: .08 } },
              textStyle: { color: gris }, labelFormatter: v => new Date(v).getUTCFullYear() },
        ],
        series: [
            { name: "Lluvia", type: "bar", xAxisIndex: 0, yAxisIndex: 0, data: datosP, itemStyle: { color: css("--lluvia") }, barMaxWidth: 3, large: true },
            { name: "Observado", type: "line", xAxisIndex: 1, yAxisIndex: 1, data: datosObs, showSymbol: false,
              lineStyle: { color: css("--obs"), width: 1.4 }, itemStyle: { color: css("--obs") }, connectNulls: false,
              markLine: { symbol: "none", silent: true, lineStyle: { color: css("--umbral"), type: "dotted", width: 1.5 },
                  label: { formatter: "umbral de creciente (p95)", position: "insideStartTop", color: gris, fontSize: 11 },
                  data: [{ yAxis: umbral },
                      ...(diaMarcado == null ? [] : [{ xAxis: diaMarcado, lineStyle: { color: css("--negro"), type: "solid", width: 1.5 },
                          label: { formatter: fechaLarga(diaMarcado), position: "insideEndTop", color: tinta, fontSize: 11 } }])] } },
            ...(conSim ? [{ name: "Línea base", type: "line", xAxisIndex: 1, yAxisIndex: 1, data: datosLB, showSymbol: false,
              lineStyle: { color: css("--umbral"), width: 1, opacity: .7 }, itemStyle: { color: css("--umbral") } }] : []),
            { name: "Estimado", type: "line", xAxisIndex: 1, yAxisIndex: 1, data: datosBase, showSymbol: false, connectNulls: false,
              lineStyle: { color: css("--est"), width: 1.6, type: conSim ? "solid" : [6, 4] }, itemStyle: { color: css("--est") } },
        ],
    }, true);
}

async function actualizarSerie(animar = true) {
    const f = FICHAS[estado.cuenca]; if (!f) return;
    $("#tituloSerie").textContent = `Caudal medio diario · cuenca ${etiquetaCuenca(f)}`;
    $("#subSerie").textContent = `${nombreRegion(f.region)} · ${fmtEntero(Math.round(f.area))} km² · métricas del período de ${NOMBRE_PERIODO[estado.periodo]}`;
    pintarRegistro(f);
    $("#cargandoSerie").hidden = !!series[f.id] ? true : false;
    const s = await cargarSerie(f.id);
    $("#cargandoSerie").hidden = true;
    if (estado.cuenca !== f.id) return;
    serieActual = s; ultimoDia = null;
    const campo = campoModelo();
    $("#nombreEst").textContent = campo === "sim" ? `Estimado · ${nombreSimDe(estado.cuenca)}` : (SIM && estado.modelo === "lstm" ? "Estimado · línea base (el modelo no tiene estimación diaria para esta cuenca)" : "Estimado · línea base");
    $("#legLB").hidden = campo !== "sim";
    pintarKPI(metricas(s, estado.periodo, f.umbral_mm, campo), campo === "sim" ? metricas(s, estado.periodo, f.umbral_mm, "base") : null);
    pintarSerie(s, f, animar);
    if (diaMarcado != null) { irADia(diaMarcado); return; }       // se conserva el día elegido al cambiar de cuenca o de modelo
    const fin = Math.min(Date.parse(PERIODOS[estado.periodo][1]), s.fechas.at(-1));
    let j = Math.round((fin - s.fechas[0]) / DIA);
    while (j > 0 && s.q[j] == null) j--;                        // último día con medición
    pintarDia(s.fechas[j]);
}

function deseleccionar() {       // vuelve a la vista general: sin cuenca elegida
    detenerPlay(); detenerOrbita();
    estado.cuenca = null; serieActual = null; diaMarcado = null; diaActual = null; ultimoDia = null;
    $("#selCuenca").value = ""; $("#gemelo").hidden = true;
    document.body.classList.add("sin-cuenca");
    rioActual = null; sembrarParticulas();
    if (mapaListo) { mapa.getSource("rios")?.setData({ type: "FeatureCollection", features: [] }); marcarSeleccion(false); }
    window.refrescarEscenario?.();
}
// Cambia entre cuencas aforadas y no aforadas: lista, mapa, modelos y la pestaña Comparar siguen al tipo elegido
function setTipo(t) {
    estado.tipo = t;
    $$("#segTipoComp button").forEach(b => b.classList.toggle("activo", b.dataset.t === t));
    $("#selTipo").value = t;
    const previa = estado.cuenca;
    llenarCuencas();
    if (previa && !estado.cuenca) deseleccionar();
    aplicarFiltroRegion(true);
    llenarModelos();
    $("#compTipoNota").textContent = `${NOMBRE_TIPO[t]}: ${conservadas.filter(enTipo).length} de ${conservadas.length}`;
    if ($("#vista-comparar").classList.contains("activa")) vistaComparar();
}
function seleccionar(id, volar = true) {
    document.body.classList.remove("sin-cuenca");
    requestAnimationFrame(() => { graf?.resize(); });
    estado.cuenca = id; $("#selCuenca").value = id;
    detenerPlay();
    marcarSeleccion(volar);
    actualizarSerie(true);
    mostrarRios(id);
    window.refrescarEscenario?.();
}

// ---------------------------------------------------------------- ríos animados
// Grosor, color y velocidad de las partículas siguen el caudal del día (percentil de la propia cuenca).
let rioActual = null, particulas = [], fuerza = .5, conDato = true, relojRio = null, tPrevio = 0, tPintado = 0;
function anchoRio(extra) {   // grosor según tamaño del río (w) y caudal del día (fuerza)
    const k = .5 + 2.2 * fuerza;
    return ["interpolate", ["linear"], ["zoom"],
        7, ["+", extra * .6, ["*", ["+", .4, ["*", 2.2 * k, ["get", "w"]]], 1]],
        11, ["+", extra, ["*", ["+", 1, ["*", 5 * k, ["get", "w"]]], 1]]];
}
function colorRio() { return conDato ? (colorDia ?? "#5b97e0") : "#9aa3ad"; }
async function mostrarRios(id) {
    const r = await cargarRios(id);
    if (estado.cuenca !== id) return;
    rioActual = r;
    if (mapaListo) mapa.getSource("rios")?.setData(r?.geo ?? { type: "FeatureCollection", features: [] });
    sembrarParticulas();
}
function sembrarParticulas() {
    particulas = [];
    if (!rioActual) return;
    const total = Math.min(2200, Math.max(300, rioActual.largo / 1.2));       // una cada ~1 km, con tope
    const porKm = total / rioActual.largo;
    rioActual.caminos.forEach((c, i) => {
        const n = Math.max(1, Math.round(c.L * porKm * (.4 + 1.2 * c.w)));
        for (let k = 0; k < n; k++) particulas.push({ i, s: Math.random() * c.L, v: .75 + Math.random() * .5 });
    });
    if (!relojRio) { tPrevio = performance.now(); relojRio = requestAnimationFrame(moverParticulas); }
}
function posicion(c, s) {
    let lo = 1, hi = c.cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (c.cum[m] < s) lo = m + 1; else hi = m; }
    const a = c.c[lo - 1], b = c.c[lo], d = c.cum[lo] - c.cum[lo - 1], f = d > 0 ? (s - c.cum[lo - 1]) / d : 0;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}
function moverParticulas(t) {
    relojRio = requestAnimationFrame(moverParticulas);
    const dt = Math.min(.1, (t - tPrevio) / 1000); tPrevio = t;
    if (!rioActual || !mapaListo || document.hidden) return;
    // velocidad en km/s de pantalla: proporcional al largo del río principal, más rápida con más caudal
    const base = Math.max(...rioActual.caminos.map(c => c.L)) / 25;
    const vel = base * (conDato ? .15 + 2.4 * fuerza * fuerza : .05);
    const feats = new Array(particulas.length);
    particulas.forEach((p, k) => {
        const c = rioActual.caminos[p.i];
        p.s += vel * p.v * (.45 + .9 * c.w) * dt;
        if (p.s > c.L) p.s -= c.L;
        const r = p.s / c.L;                          // se desvanecen al entrar y al salir del tramo
        const o = (conDato ? .95 : .35) * Math.min(1, r * 6, (1 - r) * 6);
        feats[k] = { type: "Feature", properties: { w: c.w, o }, geometry: { type: "Point", coordinates: posicion(c, p.s) } };
    });
    if (t - tPintado < 30) return;                    // ~30 cuadros por segundo
    tPintado = t;
    mapa.getSource("particulas")?.setData({ type: "FeatureCollection", features: feats });
}

// ---------------------------------------------------------------- reproducir: ventana de 1 año que recorre el período
let reloj = null;
function detenerPlay() { if (reloj) { cancelAnimationFrame(reloj); reloj = null; } const b = $("#btnPlay"); b.classList.remove("activo"); b.querySelector("span").textContent = "Reproducir"; }
function play() {
    if (reloj) { detenerPlay(); return; }
    if (!serieActual) return;
    const [a, b] = PERIODOS[estado.periodo].map(Date.parse);
    const ini = Math.max(a, serieActual.fechas[0]), fin = Math.min(b, serieActual.fechas.at(-1));
    const ventana = 365 * DIA, total = Math.max(1, fin - ini - ventana), dur = Math.min(20000, Math.max(6000, total / DIA * 4));
    const t0 = performance.now(), btn = $("#btnPlay");
    btn.classList.add("activo"); btn.querySelector("span").textContent = "Pausar";
    const paso = t => {
        const k = Math.min(1, (t - t0) / dur), x = ini + total * k;
        graf.dispatchAction({ type: "dataZoom", startValue: x, endValue: x + ventana });
        pintarDia(x + ventana);
        if (k < 1) reloj = requestAnimationFrame(paso); else detenerPlay();
    };
    reloj = requestAnimationFrame(paso);
}

function descargarCSV() {
    const s = serieActual, f = FICHAS[estado.cuenca]; if (!s) return;
    const conSim = !!s.sim;
    const filas = ["fecha,lluvia_mm,caudal_obs_m3s,caudal_obs_mm_dia,linea_base_m3s,linea_base_mm_dia," +
        (conSim ? "lstm_m3s,lstm_mm_dia," : "") + "periodo"];
    const per = t => t <= Date.parse("2010-12-31") ? "entrenamiento" : t <= Date.parse("2015-12-31") ? "validacion" : "prueba";
    for (let i = 0; i < s.fechas.length; i++) {
        const q = s.q[i], b = s.base[i], l = conSim ? s.sim[i] : null;
        filas.push([new Date(s.fechas[i]).toISOString().slice(0, 10), s.p[i] ?? "", q == null ? "" : (q * s.area / 86.4).toFixed(3), q ?? "",
            (b * s.area / 86.4).toFixed(3), b.toFixed(3),
            ...(conSim ? [l == null ? "" : (l * s.area / 86.4).toFixed(3), l == null ? "" : l.toFixed(3)] : []), per(s.fechas[i])].join(","));
    }
    const url = URL.createObjectURL(new Blob([filas.join("\n")], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `caudal_col_${f.id}.csv` });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------------------------------------------------------------- comparar modelos
let grafCDF, grafReg;
// Los 4 mejores modelos por NSE, uno para cuencas aforadas y otro para no aforadas (data/top_modelos.js)
function pintarTop4() {
    const T = window.TOP_MODELOS; if (!T) { $("#topModelos").hidden = true; return; }
    const ESC = 0.8, pos = v => Math.max(0, Math.min(100, v / ESC * 100));
    const num = (v, u = "") => v == null ? "—" : fmt(v, u ? 2 : 3) + u;
    const bloque = g => `
        <div class="top4-col">
            <h4>${g.titulo}</h4>
            <p class="top4-sub">${g.sub}</p>
            <p class="top4-prot">${g.protocolo}</p>
            <ol class="top4-lista">${g.modelos.map((m, i) => `
                <li class="${i === 0 ? "primero" : ""}">
                    <span class="puesto">${i + 1}</span>
                    <div class="top4-cuerpo">
                        <div class="top4-nombre"><b>${m.nombre}</b><small>${m.nota}</small></div>
                        <div class="top4-pista" role="img" aria-label="NSE ${num(m.nse)} de una meta de ${fmt(g.meta, 2)}">
                            <i style="width:${pos(m.nse)}%"></i><u style="left:${pos(g.meta)}%" title="Meta ${fmt(g.meta, 2)}"></u>
                        </div>
                        <div class="top4-met"><span>NSE <b>${num(m.nse)}</b></span><span>KGE ${num(m.kge)}</span><span>RMSE ${num(m.rmse, " mm/día")}</span></div>
                    </div>
                </li>`).join("")}
            </ol>
            <p class="top4-ref">Referencia sin modelo · ${g.referencia.nombre}: NSE <b>${num(g.referencia.nse)}</b> · meta de la propuesta ${fmt(g.meta, 2)} (marca vertical)</p>
        </div>`;
    $("#topRejilla").innerHTML = bloque(T.aforadas) + bloque(T.noaforadas);
    $("#topFuente").textContent = "Fuente: " + T.fuente + ". Son resultados del equipo, no se recalculan en esta app. El RMSE aparece solo donde el repositorio lo trae.";
}

// Tabla comparativa del top 4 con métricas fáciles de explicar (data/top_modelos.js)
const METRICAS_DET = [
    { k: "nse", t: "NSE", mejor: "max", d: 3, def: "Qué tanto mejora al caudal promedio. 1 es perfecto; 0 es igual a predecir siempre el promedio; negativo es peor que eso." },
    { k: "kge", t: "KGE", mejor: "max", d: 3, def: "Una nota de 1 que junta tres cosas: si sube y baja a tiempo, si acierta el volumen y si acierta la variabilidad." },
    { k: "rmse", t: "RMSE", u: "mm/día", mejor: "min", d: 2, def: "Error típico, en las mismas unidades del caudal. Castiga más los errores grandes. Menos es mejor." },
    { k: "mae", t: "MAE", u: "mm/día", mejor: "min", d: 2, def: "Error absoluto promedio: cuántos mm/día se equivoca en un día cualquiera. Menos es mejor." },
    { k: "r", t: "r", mejor: "max", d: 2, def: "Correlación: si el modelo sube cuando el río sube y baja cuando baja, sin importar cuánto. 1 es perfecto." },
    { k: "beta", t: "β", mejor: "uno", d: 2, def: "Sesgo de volumen: agua simulada ÷ agua observada. 1 acierta el total; menor que 1 subestima; mayor que 1 sobrestima." },
    { k: "fhv", t: "FHV", u: "%", mejor: "cero", d: 0, def: "Error en las crecientes (el 2 % de los días de más caudal). Negativo significa que se queda corto en los picos." },
    { k: "ok5", t: "Cuencas con NSE ≥ 0,5", cuenta: true, mejor: "max", def: "Cuántas cuencas quedan bien modeladas (NSE de 0,5 o más)." },
    { k: "neg", t: "Cuencas con NSE < 0", cuenta: true, mejor: "min", def: "Cuántas cuencas quedan peor que predecir siempre el promedio. Menos es mejor." },
];
const APODO = { nse: "acierto general", kge: "nota global", rmse: "error típico", mae: "error promedio", r: "sigue la forma", beta: "volumen de agua", fhv: "crecientes", ok5: "bien modeladas", neg: "peor que el promedio" };
function pintarDetalle() {
    const T = window.TOP_MODELOS, tabla = $("#tablaDetalle"); if (!T) { $("#detalleModelos").hidden = true; return; }
    const g = T[tipoComp()], filas = [...g.modelos.map((m, i) => ({ ...m, i })), { ...g.referencia, ref: true }];
    const mejor = {};
    for (const M of METRICAS_DET) {
        const v = g.modelos.map(m => m[M.k]).filter(x => x != null); if (!v.length) continue;
        const dist = x => M.mejor === "uno" ? Math.abs(x - 1) : M.mejor === "cero" ? Math.abs(x) : M.mejor === "min" ? x : -x;
        mejor[M.k] = v.reduce((a, b) => dist(b) < dist(a) ? b : a);
    }
    const celda = (m, M) => {
        const x = m[M.k]; if (x == null) return `<td class="sin">—</td>`;
        const txt = M.cuenta ? `${x} <small>de ${g.n} · ${fmt(100 * x / g.n, 0)} %</small>` : `${fmt(x, M.d)}${M.u === "%" ? " %" : ""}`;
        return `<td class="${!m.ref && x === mejor[M.k] ? "mejor" : ""}">${txt}</td>`;
    };
    tabla.innerHTML = `<tr><th>Modelo</th>${METRICAS_DET.map(M => `<th data-tip="${M.def}" tabindex="0">${M.t} <i class="ayuda">?</i>${M.u && M.u !== "%" ? `<small>${M.u}</small>` : ""}<small>${APODO[M.k] ?? ""}</small></th>`).join("")}</tr>` +
        filas.map(m => `<tr class="${m.ref ? "fila-ref" : ""}"><td>${m.ref ? "" : `<span class="puesto mini">${m.i + 1}</span>`}${m.ref ? "Referencia sin modelo · " : ""}${m.nombre ?? ""}
            <small>${m.nota ?? "para comparar"}</small></td>${METRICAS_DET.map(M => celda(m, M)).join("")}</tr>`).join("");
    const faltan = g.modelos.some(m => m.mae == null);
    $("#notaDetalle").textContent = `${g.titulo} · ${g.protocolo}.` + (faltan ? " Los guiones son métricas que el repositorio del equipo no trae para esos modelos en cuencas aforadas; se completan con las corridas de la etapa 1." : "") +
        " Resultados del equipo, copiados de su repositorio.";
    graficasDetalle(g, filas);
    $("#glosarioMetricas").innerHTML = METRICAS_DET.map(M => `<div><dt>${M.t}</dt><dd>${M.def}</dd></div>`).join("");
}

// Cuatro gráficas estadísticas del top 4 (mismo tipo de cuenca que la tabla)
const grafDet = {};
function graficasDetalle(g, filas) {
    const gris = css("--gris"), borde = css("--borde"), tinta = css("--tinta");
    const nombres = filas.map(m => (m.ref ? "Ref · " : "") + (m.nombre ?? "").replace("LSTM + LightGBM, ambos con ERA5-Land", "LSTM+LightGBM (final)")
        .replace("Promedio LSTM + LightGBM", "Prom. LSTM+LightGBM").replace(" regional", "").replace("Climatología diaria de la cuenca", "Climatología").replace("IDW de 5 estaciones vecinas", "IDW 5 estaciones"));
    const base = {
        animationDuration: 600, textStyle: { fontFamily: "Geist, sans-serif", color: gris },
        grid: { left: 150, right: 28, top: 36, bottom: 24 },
        legend: { top: 0, left: 0, textStyle: { color: tinta, fontSize: 11.5 }, itemWidth: 14, itemHeight: 8 },
        yAxis: { type: "category", inverse: true, data: nombres, axisLabel: { color: tinta, fontSize: 11.5, width: 138, overflow: "truncate" }, axisLine: { lineStyle: { color: borde } }, axisTick: { show: false } },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
    };
    const eje = (extra = {}) => ({ type: "value", axisLabel: { color: gris }, splitLine: { lineStyle: { color: borde } }, ...extra });
    const barras = (nombre, k, color, d = 3, extra = {}) => ({ name: nombre, type: "bar", barMaxWidth: 14, itemStyle: { color, borderRadius: 3 },
        data: filas.map(m => m[k] == null ? null : m[k]), label: { show: true, position: "right", color: tinta, fontSize: 11, formatter: p => p.value == null ? "" : fmt(p.value, d) }, ...extra });
    const sinDatos = (id, txt) => { grafDet[id]?.dispose(); delete grafDet[id]; $("#" + id).innerHTML = `<p class="det-vacio">${txt}</p>`; };
    const poner = (id, opt) => {
        if (!grafDet[id]) { $("#" + id).innerHTML = ""; grafDet[id] = echarts.init($("#" + id)); }
        grafDet[id].clear(); grafDet[id].setOption(opt, true); grafDet[id].resize(); };

    // A. NSE y KGE (con la meta de NSE)
    poner("gDetNSE", { ...base, xAxis: eje({ min: -0.2, max: 0.8 }), series: [
        barras("NSE", "nse", css("--est"), 3, { markLine: { silent: true, symbol: "none", label: { show: false },
            lineStyle: { color: css("--umbral"), type: "dashed" }, data: [{ xAxis: g.meta }] } }),
        barras("KGE", "kge", css("--s3"), 3)] });

    // B. Reparto de cuencas por NSE (100 %)
    const n = g.n, parte = m => m.neg == null ? null : [m.neg, n - m.neg - m.ok5, m.ok5 - m.ok7, m.ok7];
    const cat = [["NSE < 0 (peor que el promedio)", css("--grave")], ["0 a 0,5", css("--s4")], ["0,5 a 0,7", css("--s1")], ["≥ 0,7", css("--bien")]];
    poner("gDetCuencas", { ...base, legend: { ...base.legend, data: cat.map(c => c[0]) }, grid: { ...base.grid, right: 14 },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, valueFormatter: v => v == null ? "—" : fmt(v, 0) + " %" },
        xAxis: eje({ max: 100, axisLabel: { color: gris, formatter: "{value} %" } }),
        series: cat.map(([nom, color], j) => ({ name: nom, type: "bar", stack: "t", barMaxWidth: 16, itemStyle: { color },
            data: filas.map(m => { const p = parte(m); return p ? +(100 * p[j] / n).toFixed(1) : null; }),
            label: { show: true, color: "#fff", fontSize: 10.5, formatter: p => p.value >= 7 ? Math.round(p.value) + " %" : "" } })) });

    // C. RMSE y MAE
    if (filas.filter(m => m.rmse != null).length < 2) sinDatos("gDetError", "Sin datos: el repositorio del equipo no trae el RMSE ni el MAE de estos modelos en cuencas aforadas. Se completan con las corridas de la etapa 1.");
    else poner("gDetError", { ...base, xAxis: eje(),
        series: [barras("RMSE", "rmse", css("--s2"), 2), barras("MAE", "mae", css("--s4"), 2)] });

    // D. β (volumen) y E. FHV (crecientes), cada una con su propio eje
    if (filas.filter(m => m.beta != null).length < 2) { sinDatos("gDetSesgo", "Sin datos: el repositorio no trae β de estos modelos en cuencas aforadas."); sinDatos("gDetFHV", "Sin datos: el repositorio no trae el FHV de estos modelos en cuencas aforadas."); }
    else {
        poner("gDetSesgo", { ...base, legend: { show: false }, grid: { ...base.grid, top: 14, right: 40 }, xAxis: eje({ min: 0, max: 1.4 }),
            series: [{ ...barras("β (volumen)", "beta", css("--est"), 2), markLine: { silent: true, symbol: "none", label: { show: false },
                lineStyle: { color: css("--umbral"), type: "dashed" }, data: [{ xAxis: 1 }] } }] });
        poner("gDetFHV", { ...base, legend: { show: false }, grid: { ...base.grid, top: 14, right: 40 },
            tooltip: { ...base.tooltip, valueFormatter: v => v == null ? "—" : fmt(v, 0) + " %" },
            xAxis: eje({ min: -40, max: 0, axisLabel: { color: gris, formatter: "{value} %" } }),
            series: [barras("FHV", "fhv", css("--s5"), 0)] });
    }
}

function vistaComparar() {
    pintarTop4(); pintarDetalle();
    const tg = window.TOP_MODELOS?.[tipoComp()], enTip = conservadas.filter(enTipo);
    $("#subResumen").textContent = `Medianas entre ${NOMBRE_TIPO[estado.tipo]} (${enTip.length}). Las metas son las comprometidas en la propuesta.`;
    const conBase = conservadas.filter(f => f.base && enTipo(f));
    const nse = conBase.map(f => f.base.nse), kge = conBase.map(f => f.base.kge);
    // métricas del modelo exportado (prueba 2016–2022), por cuenca, calculadas por exportar_predicciones.py
    const msim = SIM ? Object.entries(SIM.metricas).filter(([id, m]) => enTipo({ id }) && !NO_AFORADAS.has(id) && m.test && m.test.nse != null).map(([id, m]) => ({ id, ...m.test })) : [];
    const mNSE = mediana(nse), mKGE = mediana(kge);
    $("#cifrasComparar").innerHTML = [
        ["Cuencas evaluadas en prueba", fmtEntero(conBase.length), `de ${enTip.length} ${NOMBRE_TIPO[estado.tipo]}; ${enTip.length - conBase.length} sin datos suficientes en 2016–2022`],
        ["NSE mediano · línea base", fmt(mNSE), `meta del LSTM: ${fmt(metaC())}`],
        ["KGE mediano · línea base", fmt(mKGE), `meta del LSTM: ${fmt(metaC())}`],
        [`Cuencas con NSE ≥ ${fmt(metaC())}`, fmtEntero(nse.filter(v => v >= metaC()).length), "con la línea base"],
        ...(msim.length ? [[`NSE mediano · ${SIM.nombre.split(" · ")[0]}`, fmt(mediana(msim.map(x => x.nse))),
            `prueba 2016–2022 · ${msim.length} cuencas · ${/humo/.test(SIM.corrida) ? "modelo provisional" : "modelo final"}`]] : []),
    ].map(([a, b, c]) => `<div class="cifra"><small>${a}</small><b>${b}</b><span>${c}</span></div>`).join("");

    const fila = (titulo, sub, g) => `<tr><td>${titulo}<small>${sub}</small></td><td>${fmt(mediana(g.map(x => x.nse)))}</td>
            <td>${fmt(mediana(g.map(x => x.kge)))}</td><td>${fmt(mediana(g.map(x => x.rmse)))}<small>mm/día</small></td></tr>`;
    const idsSim = new Set(msim.map(x => x.id)), baseComun = msim.length ? conBase.filter(f => idsSim.has(f.id)) : conBase;
    const entr = msim.filter(x => SIM?.cuencas_entrenadas.includes(x.id)), nuevas = msim.filter(x => !SIM?.cuencas_entrenadas.includes(x.id));
    $("#tablaModelos").innerHTML = `
        <tr><th>Modelo</th><th>NSE</th><th>KGE</th><th>RMSE</th></tr>
        <tr><td>Línea base<small>climatología diaria · prueba 2016–2022 · ${baseComun.length} cuencas${msim.length ? " (las mismas del modelo)" : ""}</small></td>
            <td>${fmt(mediana(baseComun.map(f => f.base.nse)))}</td><td>${fmt(mediana(baseComun.map(f => f.base.kge)))}</td>
            <td>${fmt(mediana(baseComun.map(f => f.base.rmse)))}<small>mm/día</small></td></tr>
        ${msim.length ? fila(SIM.nombre, `prueba 2016–2022 · ${msim.length} cuencas aforadas`, msim) : ""}
        ${entr.length ? fila("Solo cuencas de entrenamiento", `prueba temporal · ${entr.length} cuencas que el modelo sí vio`, entr) : ""}
        ${nuevas.length ? fila("Solo cuencas no vistas", `${nuevas.length} cuencas que el modelo nunca vio (como no aforadas)`, nuevas) : ""}
        ${(!SIM || /humo/.test(SIM.corrida)) && tg ? (m => `<tr><td>${m.nombre}<small>mejor modelo del equipo · ${tg.n} ${NOMBRE_TIPO[tipoComp()]} · ya entrenado; aún sin serie diaria en la app</small></td>
            <td>${fmt(m.nse)}</td><td>${fmt(m.kge)}</td><td>${m.rmse == null ? "—" : fmt(m.rmse) + "<small>mm/día</small>"}</td></tr>`)(tg.modelos[0]) : ""}
        <tr class="meta-fila"><td>Meta comprometida</td><td>≥ ${fmt(metaC())}</td><td>≥ ${fmt(metaC())}</td><td>—</td></tr>`;

    // CDF del NSE de la línea base
    const ord = [...nse].sort((a, b) => a - b), cdf = ord.map((v, i) => [Math.max(-1, v), (i + 1) / ord.length]);
    const ordS = msim.map(x => x.nse).sort((a, b) => a - b), cdfS = ordS.map((v, i) => [Math.max(-1, v), (i + 1) / ordS.length]);
    grafCDF ??= echarts.init($("#grafCDF"));
    const gris = css("--gris"), borde = css("--borde");
    grafCDF.setOption({
        animationDuration: 1500, textStyle: { fontFamily: "Geist, sans-serif", color: gris },
        grid: { left: 52, right: 24, top: msim.length ? 40 : 20, bottom: 44 },
        tooltip: { trigger: "axis", backgroundColor: css("--superficie"), borderColor: borde, textStyle: { color: css("--tinta") },
            formatter: p => `NSE ≤ ${fmt(p[0].value[0])}: <b>${fmt(p[0].value[1] * 100, 0)} %</b> de las cuencas` },
        xAxis: { type: "value", min: -1, max: 1, name: "NSE (valores menores que −1 se muestran en −1)", nameLocation: "middle", nameGap: 28,
            axisLabel: { color: gris, formatter: v => fmt(v, 1) }, splitLine: { lineStyle: { color: borde } } },
        yAxis: { type: "value", min: 0, max: 1, axisLabel: { color: gris, formatter: v => v * 100 + " %" }, splitLine: { lineStyle: { color: borde } } },
        legend: msim.length ? { top: 0, left: 56, textStyle: { color: gris }, data: ["Línea base", SIM.nombre.split(" · ")[0]] } : undefined,
        series: [...(msim.length ? [{ name: SIM.nombre.split(" · ")[0], type: "line", step: "end", data: cdfS, showSymbol: false,
            lineStyle: { color: css("--obs"), width: 2 } }] : []),
            { name: "Línea base", type: "line", step: "end", data: cdf, showSymbol: false, lineStyle: { color: css("--est"), width: 2 },
            areaStyle: { color: css("--est"), opacity: .08 },
            markLine: { symbol: "none", silent: true, lineStyle: { color: css("--negro"), type: "dashed" },
                label: { formatter: "meta " + fmt(metaC()), color: css("--tinta") }, data: [{ xAxis: metaC() }] } }],
    }, true);

    // NSE por región: puntos con mediana
    grafReg ??= echarts.init($("#grafRegiones"));
    const regs = Object.keys(REGIONES);
    const puntos = regs.map((r, i) => conBase.filter(f => f.region === r).map((f, j) => ({
        value: [Math.max(-1, f.base.nse), i + (((j * 37) % 100) / 100 - 0.5) * 0.5], id: f.id })));
    grafReg.setOption({
        animationDuration: 1200, animationDelay: i => i * 6, textStyle: { fontFamily: "Geist, sans-serif", color: gris },
        grid: { left: 150, right: 30, top: 0, bottom: 44 },
        tooltip: { backgroundColor: css("--superficie"), borderColor: borde, textStyle: { color: css("--tinta") },
            formatter: p => p.seriesType === "scatter" ? `<b>${etiquetaCuenca(FICHAS[p.data.id])}</b><br>NSE línea base: ${fmt(FICHAS[p.data.id].base.nse)}<br><i>clic para abrirla en el mapa</i>`
                : `${p.name}: mediana ${fmt(p.value[0])}` },
        xAxis: { type: "value", min: -1, max: 1, name: "NSE línea base (prueba)", nameLocation: "middle", nameGap: 28,
            axisLabel: { color: gris, formatter: v => fmt(v, 1) }, splitLine: { lineStyle: { color: borde } } },
        yAxis: { type: "value", min: -1, max: regs.length, interval: 1, inverse: true,
            axisLabel: { color: css("--tinta"), formatter: v => Number.isInteger(v) && regs[v] ? `${nombreRegion(regs[v])} (${puntos[v].length})` : "" },
            splitLine: { show: false }, axisLine: { show: false }, axisTick: { show: false } },
        series: [
            ...regs.map((r, i) => ({ name: nombreRegion(r), type: "scatter", data: puntos[i], symbolSize: 9,
                itemStyle: { color: colorRegion(r), opacity: .8, borderColor: css("--superficie"), borderWidth: 1.5 } })),
            { type: "custom", name: "Mediana", silent: true, data: regs.map((r, i) => [mediana(puntos[i].map(p => p.value[0])), i]),
              renderItem: (params, api) => { const c = api.coord([api.value(0), api.value(1)]);
                  return { type: "line", shape: { x1: c[0], y1: c[1] - 16, x2: c[0], y2: c[1] + 16 }, style: { stroke: css("--negro"), lineWidth: 3 } }; } },
            { type: "line", silent: true, data: [], markLine: { symbol: "none", lineStyle: { color: css("--negro"), type: "dashed" },
                label: { formatter: "meta " + fmt(metaC()), color: css("--tinta") }, data: [{ xAxis: metaC() }] } },
        ],
    }, true);
    grafReg.off("click");
    grafReg.on("click", p => { if (p.data?.id) { irA("mapa"); estado.region = "todas"; $("#selRegion").value = "todas"; llenarCuencas(); seleccionar(p.data.id, true); } });
}

// ---------------------------------------------------------------- calidad de datos
let grafKept, grafOk, grafCob;
function vistaCalidad() {
    const todas = Object.values(FICHAS), desc = todas.filter(f => !f.kept);
    const dias = conservadas.reduce((s, f) => s + f.dias, 0), falt = conservadas.reduce((s, f) => s + f.faltantes, 0);
    $("#cifrasCalidad").innerHTML = [
        ["Cuencas en CAMELS-COL", fmtEntero(todas.length), "estaciones del IDEAM"],
        ["Conservadas", fmtEntero(conservadas.length), `${fmt(100 * conservadas.length / todas.length, 0)} % del total`],
        ["Descartadas", fmtEntero(desc.length), "por inconsistencias físicas"],
        ["Días con caudal válido", fmt(100 * (1 - falt / dias), 1) + " %", `${fmtEntero(dias)} días en las conservadas`],
    ].map(([a, b, c]) => `<div class="cifra"><small>${a}</small><b>${b}</b><span>${c}</span></div>`).join("");

    const gris = css("--gris"), borde = css("--borde"), regs = Object.keys(REGIONES);
    const tt = { backgroundColor: css("--superficie"), borderColor: borde, textStyle: { color: css("--tinta") } };
    grafKept ??= echarts.init($("#grafRegionKept"));
    grafKept.setOption({
        animationDuration: 1200, textStyle: { fontFamily: "Geist, sans-serif", color: gris },
        legend: { top: 0, left: 0, textStyle: { color: css("--tinta") }, itemWidth: 12, itemHeight: 12 },
        grid: { left: 120, right: 40, top: 34, bottom: 24 }, tooltip: { ...tt, trigger: "axis", axisPointer: { type: "shadow" } },
        xAxis: { type: "value", axisLabel: { color: gris }, splitLine: { lineStyle: { color: borde } } },
        yAxis: { type: "category", data: regs.map(nombreRegion), inverse: true, axisLabel: { color: css("--tinta") }, axisTick: { show: false }, axisLine: { show: false } },
        series: [
            { name: "Conservadas", type: "bar", stack: "t", barWidth: 22, data: regs.map(r => todas.filter(f => f.region === r && f.kept).length),
              itemStyle: { color: css("--s1"), borderColor: css("--superficie"), borderWidth: 2 }, label: { show: true, color: "#fff", fontWeight: 600 } },
            { name: "Descartadas", type: "bar", stack: "t", data: regs.map(r => todas.filter(f => f.region === r && !f.kept).length),
              itemStyle: { color: css("--borde-fuerte"), borderRadius: [0, 4, 4, 0], borderColor: css("--superficie"), borderWidth: 2 },
              label: { show: true, color: css("--tinta") } },
        ],
    }, true);

    const cuenta = {};
    desc.forEach(f => f.flags.forEach(b => cuenta[b] = (cuenta[b] ?? 0) + 1));
    const maxB = Math.max(...Object.values(cuenta));
    $("#banderas").innerHTML = Object.entries(cuenta).sort((a, b) => b[1] - a[1]).map(([b, n]) =>
        `<div class="bandera"><code>${b}</code><span class="n">${n}</span><div class="pista-b"><i data-w="${100 * n / maxB}"></i></div><p>${BANDERAS[b] ?? ""}</p></div>`).join("");
    requestAnimationFrame(() => setTimeout(() => $$("#banderas .pista-b i").forEach(i => i.style.width = i.dataset.w + "%"), 60));

    // histograma de % ok
    grafOk ??= echarts.init($("#grafPctOk"));
    const bins = []; for (let x = 78; x < 100; x += 2) bins.push([x, conservadas.filter(f => f.pct_ok >= x && f.pct_ok < x + 2).length]);
    grafOk.setOption({
        animationDuration: 1200, textStyle: { fontFamily: "Geist, sans-serif", color: gris },
        grid: { left: 44, right: 16, top: 16, bottom: 44 }, tooltip: { ...tt, formatter: p => `${p.value[0]}–${p.value[0] + 2} %: <b>${p.value[1]}</b> cuencas` },
        xAxis: { type: "value", min: 78, max: 100, name: "% de días con caudal válido", nameLocation: "middle", nameGap: 28, axisLabel: { color: gris }, splitLine: { show: false } },
        yAxis: { type: "value", name: "cuencas", axisLabel: { color: gris }, splitLine: { lineStyle: { color: borde } } },
        series: [{ type: "custom", data: bins, renderItem: (p, api) => {
            const a = api.coord([api.value(0), api.value(1)]), b = api.coord([api.value(0) + 2, 0]);
            return { type: "rect", shape: { x: a[0] + 1, y: a[1], width: b[0] - a[0] - 2, height: b[1] - a[1], r: [4, 4, 0, 0] }, style: { fill: css("--s1") } }; } }],
    }, true);

    // cobertura en el tiempo por cuenca
    grafCob ??= echarts.init($("#grafCobertura"));
    const orden = [...conservadas].sort((a, b) => regs.indexOf(a.region) - regs.indexOf(b.region) || a.inicio.localeCompare(b.inicio) || b.fin.localeCompare(a.fin));
    grafCob.setOption({
        animationDuration: 1600, animationDelay: i => i * 4, textStyle: { fontFamily: "Geist, sans-serif", color: gris },
        grid: { left: 16, right: 16, top: 10, bottom: 44 },
        tooltip: { ...tt, formatter: p => `<b>${etiquetaCuenca(FICHAS[p.data.id])}</b><br>${new Date(p.data.value[1]).getUTCFullYear()}–${new Date(p.data.value[2]).getUTCFullYear()}` },
        xAxis: { type: "time", min: "1981-01-01", max: "2022-12-31", axisLabel: { color: gris }, splitLine: { show: false } },
        yAxis: { type: "value", min: -1, max: orden.length, show: false, inverse: true },
        series: [{ type: "custom", data: orden.map((f, i) => ({ value: [i, Date.parse(f.inicio), Date.parse(f.fin)], id: f.id, region: f.region })),
            renderItem: (p, api) => { const a = api.coord([api.value(1), api.value(0)]), b = api.coord([api.value(2), api.value(0)]);
                return { type: "line", shape: { x1: a[0], y1: a[1], x2: b[0], y2: b[1] },
                    style: { stroke: colorRegion(orden[p.dataIndex].region), lineWidth: 1 } }; },
            markArea: { silent: true, itemStyle: { color: css("--negro"), opacity: .05 }, label: { color: gris, position: "insideTop" },
                data: [[{ xAxis: "2016-01-01", name: "prueba" }, { xAxis: "2022-12-31" }]] } }],
    }, true);
}

// ---------------------------------------------------------------- acerca: celdas LSTM animadas
function vistaAcerca() {
    const g = $("#diagrama .celdas"); if (g.childElementCount) return;
    const NS = "http://www.w3.org/2000/svg";
    for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) {
        const r = document.createElementNS(NS, "rect");
        r.setAttribute("x", i * 15); r.setAttribute("y", j * 15); r.setAttribute("width", 11); r.setAttribute("height", 11); r.setAttribute("rx", 2.5);
        r.setAttribute("class", "celda");
        r.animate([{ opacity: .15 }, { opacity: 1 }, { opacity: .15 }], { duration: 1800, delay: i * 90 + j * 40, iterations: Infinity });
        g.appendChild(r);
    }
}

// ---------------------------------------------------------------- navegación y tema
const vistas = { mapa: () => { mapa?.resize(); graf?.resize(); }, comparar: vistaComparar, calidad: vistaCalidad, acerca: vistaAcerca };
function irA(v) {
    $$(".pestanas button").forEach(b => b.classList.toggle("activa", b.dataset.vista === v));
    $$(".vista").forEach(s => s.classList.toggle("activa", s.id === "vista-" + v));
    requestAnimationFrame(() => { vistas[v]?.(); [grafCDF, grafReg, grafKept, grafOk, grafCob].forEach(c => c?.resize()); });
    history.replaceState(null, "", "#" + v);
}

function cambiarTema() {
    const r = document.documentElement;
    const oscuroAhora = r.dataset.theme === "dark" || (!r.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
    r.dataset.theme = oscuroAhora ? "light" : "dark";
    try { localStorage.setItem("caudal-col-tema", r.dataset.theme); } catch (e) { /* sin almacenamiento */ }
    repintarTodo();
}
function repintarTodo() {
    if (mapaListo) {
        mapa.setStyle(estiloBase()); mapaListo = false;
        mapa.once("style.load", () => { agregarCapas(); });
    }
    pintarLeyenda();
    if (serieActual) pintarSerie(serieActual, FICHAS[estado.cuenca], false);
    const activa = $(".vista.activa").id.replace("vista-", "");
    if (activa !== "mapa") vistas[activa]();
}

// ---------------------------------------------------------------- inicio
function iniciar() {
    try { const t = localStorage.getItem("caudal-col-tema"); if (t) document.documentElement.dataset.theme = t; } catch (e) { /* nada */ }
    llenarRegiones();
    estado.cuenca = null;                // se arranca con todas las regiones y sin cuenca elegida
    document.body.classList.add("sin-cuenca");
    llenarCuencas();
    pintarLeyenda();

    graf = echarts.init($("#grafSerie"));
    graf.on("updateAxisPointer", e => { const a = e.axesInfo?.find(x => x.axisDim === "x"); if (a && !reloj) pintarDia(a.value); });
    crearMapa();

    $("#selRegion").addEventListener("change", e => { estado.region = e.target.value; const previa = estado.cuenca; llenarCuencas(); if (previa && !estado.cuenca) deseleccionar(); aplicarFiltroRegion(true);
        if (estado.cuenca) setTimeout(() => seleccionar(estado.cuenca, estado.region === "todas"), estado.region === "todas" ? 0 : 1400); });
    $("#selCuenca").addEventListener("change", e => e.target.value ? seleccionar(e.target.value, true) : deseleccionar());
    llenarModelos();
    $$("#segTipoComp button").forEach(b => b.addEventListener("click", () => setTipo(b.dataset.t)));
    $("#selTipo").addEventListener("change", e => setTipo(e.target.value));
    $("#compTipoNota").textContent = `${NOMBRE_TIPO[estado.tipo]}: ${conservadas.filter(enTipo).length} de ${conservadas.length}`;
    const mover = d => { const s = serieActual; if (!s) return; irADia((diaMarcado ?? diaActual ?? s.fechas.at(-1)) + d * DIA); };
    $("#fechaDia").addEventListener("change", e => { if (e.target.value) irADia(Date.parse(e.target.value + "T00:00:00Z")); });
    $("#btnDiaAnt").addEventListener("click", () => mover(-1));
    $("#btnDiaSig").addEventListener("click", () => mover(1));
    $("#btnDiaFin").addEventListener("click", () => {
        const s = serieActual; if (!s) return;
        const fin = Math.min(Date.parse(PERIODOS[estado.periodo][1]), s.fechas.at(-1));
        let j = Math.round((fin - s.fechas[0]) / DIA); while (j > 0 && s.q[j] == null) j--;
        irADia(s.fechas[j]);
    });
    $("#selPeriodo").addEventListener("change", e => { estado.periodo = e.target.value; diaMarcado = null; detenerPlay(); actualizarSerie(false);
        $("#subSerie").textContent = $("#subSerie").textContent.replace(/período de .*/, "período de " + NOMBRE_PERIODO[estado.periodo]); });
    $("#selModelo").addEventListener("change", e => {
        const v = e.target.value;
        if (v.startsWith("top:")) { estado.modeloTop = v; estado.modelo = SIM ? "lstm" : "base"; }   // sin series propias: el hidrograma sigue con lo que hay
        else { estado.modeloTop = null; estado.modelo = v; }
        pintarModeloInfo(); actualizarSerie(true);
    });
    $$("#segUnidad button").forEach(b => b.addEventListener("click", () => {
        $$("#segUnidad button").forEach(x => x.classList.toggle("activo", x === b)); estado.unidad = b.dataset.u;
        if (serieActual) pintarSerie(serieActual, FICHAS[estado.cuenca], false);
        if (diaActual != null) { ultimoDia = null; pintarDia(diaActual); } }));
    $$("#segColor button").forEach(b => b.addEventListener("click", () => {
        $$("#segColor button").forEach(x => x.classList.toggle("activo", x === b)); estado.color = b.dataset.c;
        if (mapaListo) mapa.setPaintProperty("relleno", "fill-color", colorRelleno()); pintarLeyenda(); }));
    $("#btnPlay").addEventListener("click", play);
    $("#btnOrbita").addEventListener("click", alternarOrbita);
    $$("#segFondo button").forEach(b => b.addEventListener("click", () => {
        $$("#segFondo button").forEach(x => x.classList.toggle("activo", x === b)); estado.fondo = b.dataset.f; repintarTodo(); }));
    $("#chkDesc").addEventListener("change", e => {
        estado.descartadas = e.target.checked; if (!estado.descartadas) $("#descInfo").hidden = true;
        if (mapaListo) ["desc-relleno", "desc-borde"].forEach(l => mapa.setLayoutProperty(l, "visibility", estado.descartadas ? "visible" : "none"));
    });
    $("#chk3d").addEventListener("change", e => {
        estado.tresD = e.target.checked; $("#rngExag").disabled = !estado.tresD;
        if (!mapaListo) return;
        mapa.setTerrain(estado.tresD ? { source: "terreno", exaggeration: estado.exag } : null);
        if (!estado.tresD) detenerOrbita();
        mapa.easeTo({ pitch: estado.tresD ? 58 : 0, bearing: estado.tresD ? mapa.getBearing() : 0, duration: 1000 });
    });
    $("#rngExag").addEventListener("input", e => {
        estado.exag = +e.target.value; $("#outExag").textContent = fmt(estado.exag, 1) + "×";
        if (mapaListo && estado.tresD) mapa.setTerrain({ source: "terreno", exaggeration: estado.exag });
    });
    $("#btnCSV").addEventListener("click", descargarCSV);
    $("#btnTema").addEventListener("click", cambiarTema);
    $$("[data-vista]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); irA(b.dataset.vista); }));
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (!document.documentElement.dataset.theme) repintarTodo(); });
    addEventListener("resize", () => [...Object.values(grafDet), graf, grafCDF, grafReg, grafKept, grafOk, grafCob].forEach(c => c?.resize()));

    const inicial = location.hash.slice(1);
    if (vistas[inicial] && inicial !== "mapa") irA(inicial);
    setTimeout(() => { const c = $("#carga"); c.classList.add("fuera"); setTimeout(() => c.remove(), 700); }, 450);
}

// Lo que necesitan los módulos aparte (js/escenario.js); app.js va dentro de una función y no comparte sus variables.
window.CaudalApp = { estado, css, fmt, seleccionar, irADia,
    get serie() { return serieActual; }, get diaMarcado() { return diaMarcado; }, get diaActual() { return diaActual; } };

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();

// Globo de ayuda: aparece al pasar el cursor, al enfocar o al tocar cualquier «?» o elemento con data-tip
(function () {
    const globo = document.createElement("div"); globo.className = "globo-ayuda"; globo.hidden = true; document.body.appendChild(globo);
    document.querySelectorAll(".ayuda[title]").forEach(i => { i.dataset.tip = i.title; i.removeAttribute("title"); i.tabIndex = 0; });
    const dueno = el => el.closest("[data-tip]");
    const mostrar = el => {
        globo.textContent = el.dataset.tip; globo.hidden = false;
        const r = el.getBoundingClientRect(), w = globo.offsetWidth, h = globo.offsetHeight;
        globo.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
        globo.style.top = (r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8) + "px";
    };
    const ocultar = () => { globo.hidden = true; };
    document.addEventListener("mouseover", e => { const d = dueno(e.target); d ? mostrar(d) : ocultar(); });
    document.addEventListener("focusin", e => { const d = dueno(e.target); d ? mostrar(d) : ocultar(); });
    document.addEventListener("focusout", ocultar);
    document.addEventListener("click", e => { const d = dueno(e.target); d ? mostrar(d) : ocultar(); });
    addEventListener("scroll", ocultar, true);
})();
})();
