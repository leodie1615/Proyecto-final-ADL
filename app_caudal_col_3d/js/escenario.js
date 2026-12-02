/* Panel «Escenario»: cambia la lluvia, la ETP o la temperatura de los últimos días y mira qué caudal estimaría el LSTM.
   Habla con servidor_escenarios.py (http://127.0.0.1:8765). Si el servidor no está encendido, el resto de la app sigue igual. */
(function () {
    // servida por servidor_escenarios.py (mismo origen) o abierta con doble clic / Live Server (API en el puerto 8765)
    const URL_API = location.port === "8765" ? "" : "http://127.0.0.1:8765";
    const panel = document.getElementById("escenario"); if (!panel) return;
    const $e = s => panel.querySelector(s);
    const MODOS = [["", "No cambiar"], ["valor", "Escribir un valor"], ["suma", "Subir o bajar (+/−)"], ["factor", "Multiplicar (×)"]];
    const App = window.CaudalApp, estado = App.estado, css = App.css, fmt = App.fmt;
    let api = null, grafE = null;

    const estadoTxt = (t, ok) => { const el = $e("#escEstado"); el.textContent = t; el.className = "esc-estado " + (ok ? "ok" : "off"); };

    function armarFormulario(vars) {
        $e("#escVars").innerHTML = Object.entries(vars).map(([k, nombre]) => `
            <div class="esc-var"><label for="esc_m_${k}">${nombre}</label>
              <select id="esc_m_${k}" data-v="${k}">${MODOS.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select>
              <input type="number" step="any" id="esc_n_${k}" disabled aria-label="Valor de ${nombre}"></div>`).join("");
        panel.querySelectorAll("select[data-v]").forEach(sel => sel.addEventListener("change", () => {
            const n = $e("#esc_n_" + sel.dataset.v); n.disabled = !sel.value; n.placeholder = {valor: "valor diario", suma: "ej. +2 o −3", factor: "ej. 1,5 = 50 % más"}[sel.value] || "";
            if (sel.value && n.value === "") n.value = sel.value === "factor" ? 1.5 : sel.value === "suma" ? 2 : "";
            if (sel.value === "valor") { n.value = ""; n.focus(); }
        }));
    }

    function refrescarDisponibilidad() {
        const btn = $e("#escEstimar"), id = estado.cuenca;
        if (!api) { btn.disabled = true; return; }
        const sirve = api.cuencas.includes(id);
        btn.disabled = !sirve;
        $e("#escAviso").hidden = sirve;
        $e("#escAviso").textContent = sirve ? "" : "El escenario no está disponible para esta cuenca: el servidor no tiene su clima (ERA5-Land) cargado.";
    }

    async function conectar() {
        try {
            const r = await fetch(URL_API + "/estado"); api = await r.json();
            armarFormulario(api.variables);
            estadoTxt("Servidor conectado · modelos del equipo con ERA5-Land", true);
            $e("#escCuerpo").hidden = false; $e("#escAyuda").hidden = true;
        } catch (e) {
            api = null; estadoTxt("Servidor apagado", false);
            $e("#escCuerpo").hidden = true; $e("#escAyuda").hidden = false;
        }
        refrescarDisponibilidad();
    }

    async function estimar() {
        const s = App.serie, id = estado.cuenca;
        const t = App.diaMarcado != null ? App.diaMarcado : App.diaActual;
        if (!s || t == null) { $e("#escMsg").textContent = "Elige primero un día en el calendario."; return; }
        const cambios = {};
        for (const sel of panel.querySelectorAll("select[data-v]")) {
            if (!sel.value) continue;
            const v = parseFloat($e("#esc_n_" + sel.dataset.v).value);
            if (!isFinite(v)) { $e("#escMsg").textContent = "Falta el valor de una variable."; return; }
            cambios[sel.dataset.v] = { [sel.value]: v };
        }
        if (!Object.keys(cambios).length) { $e("#escMsg").textContent = "Cambia al menos una variable."; return; }
        $e("#escMsg").textContent = "Calculando…"; $e("#escEstimar").disabled = true;
        try {
            const r = await fetch(URL_API + "/estimar", { method: "POST", body: JSON.stringify({
                id, fecha: new Date(t).toISOString().slice(0, 10), dias: +$e("#escDias").value, cambios }) });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error || "Error del servidor");
            $e("#escMsg").textContent = ""; pintar(d, s.area);
        } catch (e) { $e("#escMsg").textContent = e.message === "Failed to fetch" ? "No se pudo hablar con el servidor." : e.message; }
        refrescarDisponibilidad();
    }

    function pintar(d, area) {
        const u = estado.unidad === "m3s" ? "m³/s" : "mm/día", cv = v => v == null ? null : estado.unidad === "m3s" ? v * area / 86.4 : v;
        const ult = a => a[a.length - 1], base = cv(ult(d.base)), esc = cv(ult(d.escenario)), obs = cv(ult(d.observado));
        const dif = esc - base, pct = base > 0 ? 100 * dif / base : null;
        $e("#escRes").hidden = false;
        $e("#escResumen").innerHTML = `
            <div class="cal-dato"><small>Observado ${d.fechas.at(-1)}</small><b>${obs == null ? "sin dato" : fmt(obs, 2) + " " + u}</b></div>
            <div class="cal-dato lstm"><small>LSTM, clima real</small><b>${fmt(base, 2)} ${u}</b></div>
            <div class="cal-dato esc"><small>LSTM, tu escenario</small><b>${fmt(esc, 2)} ${u}</b></div>
            <div class="cal-dato"><small>Cambio por el escenario</small><b>${dif >= 0 ? "+" : "−"}${fmt(Math.abs(dif), 2)} ${u}${pct == null ? "" : ` · ${pct >= 0 ? "+" : "−"}${fmt(Math.abs(pct), 0)} %`}</b></div>`;
        if (!grafE) grafE = echarts.init($e("#escGraf"));
        const serie = (nombre, a, color, estilo = "solid") => ({ name: nombre, type: "line", data: a.map(cv), showSymbol: d.fechas.length < 12, symbolSize: 6,
            lineStyle: { width: 2.3, color, type: estilo }, itemStyle: { color } });
        grafE.setOption({
            animationDuration: 300, textStyle: { color: css("--gris") },
            grid: { left: 52, right: 14, top: 34, bottom: 28 },
            legend: { top: 0, left: 0, textStyle: { color: css("--tinta"), fontSize: 11.5 }, itemWidth: 16 },
            tooltip: { trigger: "axis", valueFormatter: v => v == null ? "—" : fmt(v, 2) + " " + u },
            xAxis: { type: "category", data: d.fechas.map(f => f.slice(5)), axisLabel: { color: css("--gris") }, axisLine: { lineStyle: { color: css("--borde-fuerte") } } },
            yAxis: { type: "value", name: u, nameTextStyle: { color: css("--gris") }, axisLabel: { color: css("--gris") }, splitLine: { lineStyle: { color: css("--borde") } } },
            series: [serie("Observado", d.observado, css("--obs")), serie("LSTM, clima real", d.base, css("--est")),
                     serie("LSTM, tu escenario", d.escenario, css("--s2"), "dashed")],
        }, true);
        grafE.resize();
        const cambiadas = Object.keys(d.forzantes_base).filter(k => d.forzantes_base[k].some((v, i) => v !== d.forzantes_escenario[k][i]));
        $e("#escNota").textContent = `Se cambió ${cambiadas.map(k => api.variables[k].split(" (")[0].toLowerCase()).join(", ")} en los últimos ${d.fechas.length} día(s) hasta el ${d.fechas.at(-1)}; los 365 días anteriores siguen siendo los observados. Modelo usado: ${d.modelo}. Sirve para ver la dirección y la sensibilidad del caudal ante el cambio; no es un pronóstico.`;
    }

    function limpiar() {       // deja el panel como al abrir: sin cambios, 7 días, sin resultado
        panel.querySelectorAll("select[data-v]").forEach(sel => { sel.value = ""; });
        panel.querySelectorAll("input[id^=esc_n_]").forEach(n => { n.value = ""; n.disabled = true; n.placeholder = ""; });
        $e("#escDias").value = "7";
        $e("#escMsg").textContent = ""; $e("#escRes").hidden = true;
    }
    $e("#escLimpiar").addEventListener("click", limpiar);
    $e("#escEstimar").addEventListener("click", estimar);
    $e("#escReintentar").addEventListener("click", conectar);
    window.addEventListener("resize", () => grafE && grafE.resize());
    window.refrescarEscenario = refrescarDisponibilidad;
    conectar();
})();
