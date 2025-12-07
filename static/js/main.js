// Variables globales
let skuData = [];  
let currentTableData = []; // Almacenar datos de la tabla actual
let currentFullTableData = []; // Almacenar todos los datos de la tabla
let modoLoteAutomatico = false; // Por defecto MANUAL
let loteCache = new Map(); // Cache para autocompletado de lotes
let currentRemito = ''; // Almacenar el remito actual
let columnasVisibles = {
    bloqueo: false
};

// LISTA DE OBSERVACIONES PREDEFINIDAS CON ID Y DESCRIPCIÓN
const OBSERVACIONES_PREDEFINIDAS_CALIDAD = [
    { id: "01", descripcion: "Calidad" },
    { id: "02", descripcion: "Chapadur" },
    { id: "03", descripcion: "Codificado" },
    { id: "04", descripcion: "Defectos en el packaging (bultos rotos/podridos/pinchados)" },
    { id: "05", descripcion: "Envases sin clasificar (Botellas o Cajones)" },
    { id: "06", descripcion: "Errores de despacho" },
    { id: "07", descripcion: "Estructura de la carga" },
    { id: "08", descripcion: "Faltante de producto" },
    { id: "09", descripcion: "Frescura" },
    { id: "10", descripcion: "Insumos / Materias Primas" },
    { id: "11", descripcion: "Packaging deformado por la temperatura" },
    { id: "12", descripcion: "Paleta con hongos" },
    { id: "13", descripcion: "Paleta no acreditable" },
    { id: "14", descripcion: "Paleta no conforme efp packaging" },
    { id: "15", descripcion: "Paletas con problemas de conformación" },
    { id: "16", descripcion: "Problemas de enlonado" },
    { id: "17", descripcion: "Problemas de precintado" },
    { id: "18", descripcion: "Tiempo de viaje" },
    { id: "19", descripcion: "Transporte" }
];

// FUNCIÓN PARA OBTENER DIAS_BLOQUEO CON VALOR POR DEFECTO
function obtenerDiasBloqueo(sku) {
    if (!sku) return "20.1";
    
    if (sku.dias_bloqueo && sku.dias_bloqueo !== "SIN" && sku.dias_bloqueo !== "0") {
        return sku.dias_bloqueo;
    }
    
    return "20.1";
}

async function jsonLoad() {
   try {
       const response = await fetch('https://cdn.jsdelivr.net/gh/cargoaidev/reception/sku/sku.json');
       skuData = await response.json();
       console.log('SKU Data cargado:', skuData.length, 'SKUs');
       
       inicializarToggle();
   } catch (error) {
       console.error('Error al cargar el JSON:', error);
       inicializarToggle();
   }
}

function inicializarToggle() {
    const toggle = document.getElementById('loteToggle');
    const status = document.getElementById('toggleStatus');
    
    toggle.checked = false;
    modoLoteAutomatico = false;
    actualizarEstadoToggle();
    
    toggle.addEventListener('change', function() {
        modoLoteAutomatico = this.checked;
        actualizarEstadoToggle();
        
        if (currentTableData.length > 0) {
            regenerarTablaConDatosActuales();
        }
    });
}

function actualizarEstadoToggle() {
    const status = document.getElementById('toggleStatus');
    
    if (modoLoteAutomatico) {
        status.textContent = 'Automático';
        status.style.color = '#2e7d32';
    } else {
        status.textContent = 'Manual';
        status.style.color = '#1565c0';
    }
}

// FUNCIÓN PARA CREAR TOOLTIP DE INFORMACIÓN DEL SKU
function crearTooltipSku(sku, vencimiento, event) {
    const tooltipsAnteriores = document.querySelectorAll('.sku-tooltip');
    tooltipsAnteriores.forEach(tooltip => tooltip.remove());
    
    if (!sku) return;
    
    const tooltip = document.createElement('div');
    tooltip.className = 'sku-tooltip';
    
    const diasBloqueo = obtenerDiasBloqueo(sku);
    const fechaBloqueo = calcularFechaBloqueo(vencimiento, diasBloqueo);
    
    tooltip.innerHTML = `
        <div class="tooltip-header">📋 Información del SKU</div>
        <div class="tooltip-content">
            <div class="tooltip-row"><strong>Vida Útil:</strong> ${sku.vida_util || 'N/A'} días</div>
            <div class="tooltip-row"><strong>Días Bloqueo:</strong> ${diasBloqueo} días</div>
            <div class="tooltip-row"><strong>Fecha Bloqueo:</strong> ${fechaBloqueo}</div>
        </div>
    `;
    
    tooltip.style.position = 'fixed';
    tooltip.style.left = (event.clientX + 10) + 'px';
    tooltip.style.top = (event.clientY + 10) + 'px';
    tooltip.style.zIndex = '10000';
    
    document.body.appendChild(tooltip);
    
    setTimeout(() => {
        if (tooltip.parentNode) {
            tooltip.remove();
        }
    }, 3000);
}

// FUNCIÓN PARA MOSTRAR DISPLAY LIST DE OBSERVACIONES
function mostrarDisplayListObservaciones(button, index) {
    const listasAnteriores = document.querySelectorAll('.observaciones-display-list');
    listasAnteriores.forEach(lista => lista.remove());
    
    const container = button.parentNode;
    const lista = document.createElement('div');
    lista.className = 'observaciones-display-list';
    lista.setAttribute('data-index', index);
    
    lista.innerHTML = `
        <div class="display-list-header">Seleccione Observación:</div>
        <div class="display-list-content">
            ${OBSERVACIONES_PREDEFINIDAS_CALIDAD.map(obs => `
                <div class="display-list-item" data-id="${obs.id}" data-desc="${obs.descripcion}">
                    <div class="obs-line">
                        <span class="obs-id">${obs.id}</span>
                        <span class="obs-desc">${obs.descripcion}</span>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
    
    const rect = button.getBoundingClientRect();
    
    lista.style.position = 'absolute';
    lista.style.left = '0';
    lista.style.top = '100%';
    lista.style.zIndex = '1000';
    lista.style.width = '500px';
    
    container.style.position = 'relative';
    container.appendChild(lista);
    
    lista.querySelectorAll('.display-list-item').forEach(item => {
        item.addEventListener('click', function() {
            const obsId = this.getAttribute('data-id');
            const obsDesc = this.getAttribute('data-desc');
            
            if (currentFullTableData[index]) {
                currentFullTableData[index].observacionesCalidadId = obsId;
                currentFullTableData[index].observacionesCalidad = obsDesc;
            }
            
            const dropdownObservaciones = container.querySelector('.calidad-observaciones-dropdown');
            if (dropdownObservaciones) {
                const options = dropdownObservaciones.options;
                for (let i = 0; i < options.length; i++) {
                    if (options[i].value === obsDesc) {
                        dropdownObservaciones.selectedIndex = i;
                        break;
                    }
                }
            }
            
            lista.remove();
            regenerarTablaConDatosActuales();
        });
    });
    
    setTimeout(() => {
        const cerrarLista = function(e) {
            if (!container.contains(e.target)) {
                lista.remove();
                document.removeEventListener('click', cerrarLista);
            }
        };
        document.addEventListener('click', cerrarLista);
    }, 100);
}

// FUNCIÓN PARA PARSEAR FECHA CON HORA
function parsearFechaConHora(fechaStr) {
    if (!fechaStr) return null;
    
    if (fechaStr.includes(' ')) {
        const [fechaPart, horaPart] = fechaStr.split(' ');
        const [year, month, day] = fechaPart.split('-');
        return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    }
    
    if (fechaStr.includes('/')) {
        const [day, month, year] = fechaStr.split('/');
        return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    }
    
    if (fechaStr.includes('-')) {
        const [year, month, day] = fechaStr.split('-');
        return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    }
    
    const fecha = new Date(fechaStr);
    return isNaN(fecha.getTime()) ? null : fecha;
}

// FUNCIÓN PARA FORMATEAR FECHA CON 2 DÍGITOS SIEMPRE
function formatearFechaDDMMAAAA(fecha) {
    if (!fecha || isNaN(fecha.getTime())) return '';
    
    const dia = String(fecha.getDate()).padStart(2, '0');
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const año = fecha.getFullYear();
    
    return `${dia}/${mes}/${año}`;
}

function calcularLote(fechaVencimiento, vidaUtil) {
    try {
        if (!vidaUtil || vidaUtil === "SIN" || vidaUtil === "0" || isNaN(parseInt(vidaUtil))) {
            return "";
        }
        
        const vidaUtilDias = parseInt(vidaUtil);
        const fechaVenc = parsearFechaConHora(fechaVencimiento);
        
        if (!fechaVenc || isNaN(fechaVenc.getTime())) {
            return "";
        }
        
        const fechaFabricacion = new Date(fechaVenc);
        fechaFabricacion.setDate(fechaFabricacion.getDate() - vidaUtilDias);
        
        const añoFabricacion = fechaFabricacion.getFullYear();
        const fechaReferencia = new Date(añoFabricacion, 0, 1);
        
        const diferenciaMs = fechaFabricacion - fechaReferencia;
        const diferenciaDias = Math.floor(diferenciaMs / (1000 * 60 * 60 * 24));
        
        const lote = (diferenciaDias + 1).toString().padStart(3, '0');
        
        if (lote === "000" || diferenciaDias < 0 || diferenciaDias > 365) {
            return "";
        }
        
        return lote;
        
    } catch (error) {
        console.error('Error calculando lote:', error);
        return "";
    }
}

// FUNCIÓN PARA CALCULAR FECHA DE BLOQUEO
function calcularFechaBloqueo(fechaVencimiento, diasBloqueo) {
    try {
        if (!diasBloqueo || diasBloqueo === "SIN" || diasBloqueo === "0" || diasBloqueo === 0 || diasBloqueo === "") {
            return "N/A";
        }
        
        let dias;
        if (typeof diasBloqueo === 'string') {
            const diasString = diasBloqueo.replace(',', '.').trim();
            dias = parseFloat(diasString);
        } else {
            dias = parseFloat(diasBloqueo);
        }
        
        if (isNaN(dias) || dias <= 0) {
            return "N/A";
        }
        
        if (!fechaVencimiento) {
            return "N/A";
        }
        
        const fechaVenc = parsearFechaConHora(fechaVencimiento);
        
        if (!fechaVenc || isNaN(fechaVenc.getTime())) {
            return "N/A";
        }
        
        const fechaBloqueo = new Date(fechaVenc);
        
        const diasEnteros = Math.floor(dias);
        const fraccionDias = dias - diasEnteros;
        
        fechaBloqueo.setDate(fechaBloqueo.getDate() - diasEnteros);
        
        if (fraccionDias > 0) {
            const milisegundosFraccion = fraccionDias * 24 * 60 * 60 * 1000;
            fechaBloqueo.setTime(fechaBloqueo.getTime() - milisegundosFraccion);
        }
        
        if (isNaN(fechaBloqueo.getTime())) {
            return "N/A";
        }
        
        return formatearFechaDDMMAAAA(fechaBloqueo);
        
    } catch (error) {
        console.error('Error calculando fecha de bloqueo:', error);
        return "N/A";
    }
}

// FUNCIÓN PARA OBTENER SUGERENCIAS DE LOTE
function obtenerSugerenciasLote(sku, vencimiento, valorActual) {
    const sugerencias = [];
    
    const claveCache = `${sku}-${vencimiento}`;
    if (loteCache.has(claveCache)) {
        const loteCacheado = loteCache.get(claveCache);
        if (loteCacheado && !sugerencias.includes(loteCacheado)) {
            sugerencias.push(loteCacheado);
        }
    }
    
    currentFullTableData.forEach(item => {
        if (item.codigo === sku && item.vencimiento === vencimiento && item.loteManual && item.loteManual !== valorActual) {
            if (!sugerencias.includes(item.loteManual)) {
                sugerencias.push(item.loteManual);
            }
        }
    });
    
    return sugerencias;
}

// FUNCIÓN PARA MOSTRAR SUGERENCIAS
function mostrarSugerencias(input, sku, vencimiento) {
    const sugerenciasAnteriores = input.parentNode.querySelector('.lote-suggestions');
    if (sugerenciasAnteriores) {
        sugerenciasAnteriores.remove();
    }
    
    const valorActual = input.value.toUpperCase();
    const sugerencias = obtenerSugerenciasLote(sku, vencimiento, valorActual);
    
    if (sugerencias.length === 0) return;
    
    const sugerenciasDiv = document.createElement('div');
    sugerenciasDiv.className = 'lote-suggestions';
    sugerenciasDiv.style.width = input.offsetWidth + 'px';
    sugerenciasDiv.style.top = (input.offsetHeight + 2) + 'px';
    sugerenciasDiv.style.left = '0px';
    
    sugerencias.forEach(sugerencia => {
        const div = document.createElement('div');
        div.className = 'lote-suggestion';
        div.textContent = sugerencia;
        div.onclick = function() {
            input.value = sugerencia;
            actualizarLoteManual(input);
            sugerenciasDiv.remove();
        };
        sugerenciasDiv.appendChild(div);
    });
    
    input.parentNode.appendChild(sugerenciasDiv);
    
    setTimeout(() => {
        const cerrarSugerencias = function(e) {
            if (!input.parentNode.contains(e.target)) {
                sugerenciasDiv.remove();
                document.removeEventListener('click', cerrarSugerencias);
            }
        };
        document.addEventListener('click', cerrarSugerencias);
    }, 100);
}

// FUNCIÓN PARA MOSTRAR TOOLTIP DE CONTROL DE CALIDAD
function mostrarTooltipCalidad(button) {
    const tooltipsAnteriores = document.querySelectorAll('.calidad-tooltip');
    tooltipsAnteriores.forEach(tooltip => tooltip.remove());
    
    const tooltip = document.createElement('div');
    tooltip.className = 'calidad-tooltip';
    tooltip.innerHTML = 'RECUERDA COLOCAR ETIQUETA<br><span class="etiqueta-segregacion">"A SEGREGACIÓN"</span>';
    
    const rect = button.getBoundingClientRect();
    tooltip.style.position = 'absolute';
    tooltip.style.left = (rect.right + window.scrollX + 10) + 'px';
    tooltip.style.top = (rect.top + window.scrollY - 10) + 'px';
    
    document.body.appendChild(tooltip);
    
    setTimeout(() => {
        if (tooltip.parentNode) {
            tooltip.remove();
        }
    }, 3000);
}

// FUNCIÓN PARA TOGGLE CALIDAD
function toggleCalidad(button, index) {
    const container = button.parentNode;
    const dropdownObservaciones = container.querySelector('.calidad-observaciones-dropdown');
    const fila = button.closest('tr');
    
    if (button.classList.contains('no-ok')) {
        button.classList.remove('no-ok');
        button.textContent = 'OK';
        button.style.backgroundColor = '#4CAF50';
        if (dropdownObservaciones) {
            dropdownObservaciones.classList.remove('visible');
            dropdownObservaciones.value = '';
        }
        
        if (fila) {
            fila.classList.remove('fila-no-ok');
            fila.classList.add('fila-ok');
        }
        container.classList.remove('no-ok');
        
        if (currentFullTableData[index]) {
            currentFullTableData[index].calidad = 'OK';
            currentFullTableData[index].observacionesCalidad = '';
            currentFullTableData[index].observacionesCalidadId = '';
        }
    } else {
        button.classList.add('no-ok');
        button.textContent = 'NO OK';
        button.style.backgroundColor = '#f44336';
        if (dropdownObservaciones) {
            dropdownObservaciones.classList.add('visible');
        }
        
        if (fila) {
            fila.classList.add('fila-no-ok');
            fila.classList.remove('fila-ok');
        }
        container.classList.add('no-ok');
        
        setTimeout(() => {
            mostrarDisplayListObservaciones(button, index);
        }, 10);
        
        mostrarTooltipCalidad(button);
        
        if (currentFullTableData[index]) {
            currentFullTableData[index].calidad = 'NO OK';
        }
    }
    
    regenerarTablaConDatosActuales();
}

// FUNCIÓN PARA ACTUALIZAR OBSERVACIONES DE CALIDAD
function actualizarObservacionesCalidad(select, index) {
    if (currentFullTableData[index]) {
        const selectedValue = select.value;
        currentFullTableData[index].observacionesCalidad = selectedValue;
        
        const observacion = OBSERVACIONES_PREDEFINIDAS_CALIDAD.find(obs => obs.descripcion === selectedValue);
        if (observacion) {
            currentFullTableData[index].observacionesCalidadId = observacion.id;
        } else {
            currentFullTableData[index].observacionesCalidadId = '';
        }
        
        regenerarTablaConDatosActuales();
    }
}

// FUNCIÓN PARA REGENERAR TABLA CON DATOS ACTUALES
function regenerarTablaConDatosActuales() {
    const excelDataContainer = document.getElementById('excel_data');
    
    if (excelDataContainer.innerHTML !== '') {
        generarTablaDesdeDatos();
    }
}

// FUNCIÓN PARA TOGGLE COLUMNAS
function toggleColumna(columna) {
    columnasVisibles[columna] = !columnasVisibles[columna];
    actualizarVisibilidadColumnas();
}

// FUNCIÓN PARA ACTUALIZAR VISIBILIDAD DE COLUMNAS
function actualizarVisibilidadColumnas() {
    const tabla = document.querySelector('.section-table');
    if (!tabla) return;
    
    const indicesColumnas = {
        'bloqueo': 15
    };
    
    Object.keys(indicesColumnas).forEach(col => {
        const index = indicesColumnas[col];
        const celdas = tabla.querySelectorAll(`th:nth-child(${index}), td:nth-child(${index})`);
        celdas.forEach(celda => {
            celda.style.display = columnasVisibles[col] ? 'table-cell' : 'none';
        });
    });
    
    const btnBloqueo = document.getElementById('toggleBloqueo');
    if (btnBloqueo) {
        btnBloqueo.textContent = columnasVisibles.bloqueo ? 
            '🔓 Ocultar Bloqueo' : '🔒 Mostrar Bloqueo';
    }
}

// FUNCIÓN PARA GENERAR LA TABLA DESDE LOS DATOS ACTUALES
function generarTablaDesdeDatos() {
    let table_output = '<table class="section-table">';
    table_output += '<thead class="table-head"><tr id="table-head"><th>CODIGO</th><th>DESCRIPCION</th><th>LPN</th><th>FECHA DE VENC.</th><th>LOTE</th><th>ITEM</th><th>ALERGENO</th><th>ROT</th><th>APIL</th><th>ESTIBA SUGERIDA</th><th>FECHA ESTIBA</th><th>UBIC. ACTUAL</th><th>CALIDAD</th><th>ETIQUETA</th><th>FECHA BLOQUEO</th></tr></thead>';
    table_output += '<tbody>';

    currentFullTableData.forEach((fullData, index) => {
        const labelData = currentTableData[index];
        const calidadEstado = fullData.calidad || 'OK';
        const observacionesCalidadValue = fullData.observacionesCalidad || '';
        const observacionesCalidadId = fullData.observacionesCalidadId || '';
        const esNoOk = calidadEstado === 'NO OK';
        
        const sku = skuData.find(skuItem => {
            return String(skuItem.sku).trim().toLowerCase() === String(fullData.codigo).trim().toLowerCase();
        });
        
        const loteReal = modoLoteAutomatico ? fullData.loteAuto : fullData.loteManual;
        
        const tooltipInfo = sku ? ` onmouseover="crearTooltipSku(${JSON.stringify(sku).replace(/"/g, '&quot;')}, '${fullData.vencimiento}', event)"` : '';
        
        table_output += `<tr class="${esNoOk ? 'fila-no-ok' : 'fila-ok'}">`;
        
        table_output += '<td' + tooltipInfo + '>' + fullData.codigo + '</td>';
        
        let descripcionContent = fullData.descripcion;
        if (observacionesCalidadValue) {
            descripcionContent = `
                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%;">
                    <div>${fullData.descripcion}</div>
                    <div class="observacion-descripcion">(${observacionesCalidadId} - ${observacionesCalidadValue})</div>
                </div>
            `;
        }
        
        table_output += '<td style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 200px;" title="' + fullData.descripcion + (observacionesCalidadValue ? ' - Observación: ' + observacionesCalidadValue : '') + '">' + descripcionContent + '</td>';
        
        table_output += '<td>' + fullData.lpn + '</td>';
        
        let fechaVencimientoDisplay = fullData.vencimiento;
        if (fechaVencimientoDisplay && fechaVencimientoDisplay.includes(' ')) {
            fechaVencimientoDisplay = fechaVencimientoDisplay.split(' ')[0];
            const [year, month, day] = fechaVencimientoDisplay.split('-');
            fechaVencimientoDisplay = `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
        }
        table_output += '<td>' + fechaVencimientoDisplay + '</td>';

        if (modoLoteAutomatico) {
            table_output += '<td>' + (fullData.loteAuto || '') + '</td>';
        } else {
            table_output += '<td class="lote-input-container">';
            table_output += '<input type="text" class="lote-input" value="' + (fullData.loteManual || '') + '" ';
            table_output += 'data-index="' + index + '" ';
            table_output += 'data-sku="' + fullData.codigo + '" ';
            table_output += 'data-vencimiento="' + fullData.vencimiento + '" ';
            table_output += 'oninput="actualizarLoteManual(this)" ';
            table_output += 'onfocus="mostrarSugerencias(this, \'' + fullData.codigo + '\', \'' + fullData.vencimiento + '\')" ';
            table_output += 'placeholder="Ingrese lote"';
            table_output += 'maxlength="12"';
            table_output += '/>';
            table_output += '</td>';
        }

        table_output += '<td>' + fullData.item + '</td>';

        if (sku) {
            table_output += '<td>' + (sku.alergeno || "No especificado") + '</td>';
        } else {
            table_output += '<td>Sin datos</td>';
        }
        
        if (sku) {
            table_output += '<td>' + (sku.rotacion || "No especificado") + '</td>';
        } else {
            table_output += '<td>Sin datos</td>';
        }
        
        if (sku) {
            table_output += '<td>' + (sku.apilabilidad || "No especificado") + '</td>';
        } else {
            table_output += '<td>Sin datos</td>';
        }

        if (esNoOk) {
            table_output += '<td class="sector-analisis">';
            table_output += '<span class="sector-analisis-linea">SECTOR</span>';
            table_output += '<span class="sector-analisis-linea">ANÁLISIS</span>';
            table_output += '</td>';
        } else {
            if (sku) {
                table_output += '<td>' + (sku.estiba || "No especificada") + '</td>';
            } else {
                table_output += '<td>Sin datos</td>';
            }
        }

        table_output += '<td>  </td>';
        table_output += '<td>  </td>';
        
        table_output += '<td class="calidad-container ' + (esNoOk ? 'no-ok' : '') + '">';
        table_output += '<button class="btn-calidad ' + (esNoOk ? 'no-ok' : '') + '" ';
        table_output += 'onclick="toggleCalidad(this, ' + index + ')">';
        table_output += calidadEstado;
        table_output += '</button>';
        
        table_output += '<select class="calidad-observaciones-dropdown ' + (esNoOk ? 'visible' : '') + '" ';
        table_output += 'onchange="actualizarObservacionesCalidad(this, ' + index + ')" ';
        table_output += '>';
        table_output += '<option value="">Seleccione observación</option>';
        OBSERVACIONES_PREDEFINIDAS_CALIDAD.forEach(obs => {
            const selected = observacionesCalidadValue === obs.descripcion ? 'selected' : '';
            table_output += `<option value="${obs.descripcion}" ${selected}>${obs.id} - ${obs.descripcion}</option>`;
        });
        table_output += '</select>';
        table_output += '</td>';
        
        table_output += `<td><button onclick="printLabel(${index})" class="btn-label">🏷️ Imprimir</button></td>`;
        
        let fechaBloqueo = "N/A";
        if (sku && fullData.vencimiento) {
            const diasBloqueo = obtenerDiasBloqueo(sku);
            fechaBloqueo = calcularFechaBloqueo(fullData.vencimiento, diasBloqueo);
        }
        table_output += '<td class="columna-bloqueo">' + fechaBloqueo + '</td>';
        
        table_output += '</tr>';
    });

    table_output += '</tbody>';
    table_output += '<tfoot class="table-foot"><tr><td colspan="15">Operario (Apellido y Firma): ______________________________________________</td></tr><tr><td colspan="15">Coordinador (Apellido y Firma):  ______________________________________________</td></tr></tfoot>';
    table_output += '</table>';

    document.getElementById('excel_data').innerHTML = table_output;
    
    setTimeout(() => {
        actualizarVisibilidadColumnas();
    }, 100);
}

// FUNCIÓN PARA GENERAR DATOS DEL QR
function generateQRData(labelData, index) {
    const fullData = currentFullTableData[index];
    const fechaVencimientoFormateada = formatearFechaVencimiento(labelData.vencimiento);
    
    // Crear objeto con datos esenciales
    const qrData = {
        sku: labelData.sku  || '',                // SKU
        //desc: labelData.descripcion.substring(0, 30),  // Descripción (cortada)
        lpn: labelData.lpn  || '',                // LPN
        venc: fechaVencimientoFormateada  || '',   // Vencimiento (DD/MM/AAAA)
        lote: labelData.lote || '',        // Lote
        //rot: labelData.rotacion,           // Rotación
        //api: labelData.apilabilidad,       // Apilabilidad
        //sug: labelData.estiba,             // Estiba sugerida
        //bloq: labelData.fechaBloqueo || '', // Fecha bloqueo
        rem: currentRemito || '' ,            // Remito
        frec: labelData.fechaRecepcion,   // Fecha recepción (DD/MM/AAAA)
        //hrec: labelData.horaRecepcion,    // Hora recepción (HH:MM)
        //cal: fullData ? fullData.calidad : 'OK', // Calidad (comentado para simplificar)
        //obs: fullData ? fullData.observacionesCalidad || '' : '' // Observación
    };
    
    //return JSON.stringify(qrData);
    const compactString = `${qrData.sku}|${qrData.lpn}|${qrData.venc}|${qrData.lote}|${qrData.rem} |${qrData.frec}`;
    
    return compactString;
}

// Función generateQRURL
function generateQRURL(qrDataString) {
    // Limpiar y comprimir string para QR de alta densidad
    const ultraCompactData = qrDataString
        .toUpperCase()                      // Convertir todo a mayúsculas
        .replace(/\s+/g, '')                // Eliminar espacios
        .replace(/[^A-Z0-9\|\/\-:]/g, '');  // Mantener solo caracteres válidos
    
    const encodedData = encodeURIComponent(ultraCompactData);
    
    // PARÁMETROS PARA LECTURA A 10 METROS:
    return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodedData}&format=png&margin=0&ecc=H&qzone=1`;
}

// FUNCIÓN PARA FORMATEAR FECHA DD/MM/AAAA
function formatearFechaVencimiento(fechaStr) {
    if (!fechaStr) return '';
    
    if (fechaStr.includes(' ')) {
        const [fechaPart] = fechaStr.split(' ');
        const [year, month, day] = fechaPart.split('-');
        return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
    }
    
    if (fechaStr.includes('-')) {
        const [year, month, day] = fechaStr.split('-');
        return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
    }
    
    return fechaStr;
}

// FUNCIÓN PARA IMPRIMIR ETIQUETA INDIVIDUAL ZEBRA 10x15cm - CORREGIDA
function createAndPrintLabelZebraCorregida(labelData) {
    const printWindow = window.open('', '_blank', 'width=650,height=450');
    
    // Formatear fecha de vencimiento correctamente
    const fechaVencimientoFormateada = formatearFechaVencimiento(labelData.vencimiento);
    
    // Obtener el índice de los datos
    const index = currentTableData.findIndex(item => item.lpn === labelData.lpn && item.sku === labelData.sku);
    
    // Generar datos del QR OPTIMIZADOS PARA DISTANCIA
    const qrDataString = generateQRData(labelData, index);
    
    // Generar URL del QR CON PARÁMETROS PARA 10 METROS
    const qrURL = generateQRURL(qrDataString);
    
    // El resto del HTML de la etiqueta PERMANECE EXACTAMENTE IGUAL
    const labelHTML = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>Etiqueta ${labelData.lpn}</title>
        <style>
            @media print {
                @page {
                    margin: 0 !important;
                    padding: 0 !important;
                    size: 150mm 100mm !important;
                }
                body {
                    margin: 0 !important;
                    padding: 0 !important;
                    width: 150mm !important;
                    height: 100mm !important;
                    font-family: 'Arial Black', 'Arial', sans-serif;
                    background: #ffffff;
                    overflow: hidden;
                }
                .label-container {
                    width: 150mm !important;
                    height: 100mm !important;
                    padding: 2mm !important;
                    box-sizing: border-box;
                    display: flex;
                    gap: 1mm;
                }
            }
            
            body {
                margin: 0;
                padding: 0;
                width: 150mm;
                height: 100mm;
                font-family: 'Arial Black', 'Arial', sans-serif;
                background: #ffffff;
                display: flex;
                justify-content: center;
                align-items: center;
                overflow: hidden;
            }
            
            .label-container {
                width: 150mm;
                height: 100mm;
                padding: 2mm;
                box-sizing: border-box;
                display: flex;
                gap: 1mm;
            }
            
            /* COLUMNA IZQUIERDA */
            .columna-izquierda {
                flex: 1;
                display: flex;
                flex-direction: column;
                gap: 0.5mm;
            }
            
            .dato-item {
                display: flex;
                flex-direction: column;
                margin-bottom: 0.3mm;
            }
            
            .dato-label {
                font-size: 9pt;
                font-weight: bold;
                color: #000000;
                margin-bottom: 0.2mm;
                text-transform: uppercase;
            }
            
            .sku-value, .bloqueo-value {
                font-size: 40pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
                height: 13mm;
                display: flex;
                align-items: center;
            }
            
            .vencimiento-value {
                font-size: 40pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
                height: 13mm;
                display: flex;
                align-items: center;
            }
            
            .bloqueo-value {
                font-size: 30pt !important; /* Bajada 2 puntos */
            }
            
            .descripcion-value {
                font-size: 13pt !important; /* Subida 2 puntos */
                font-weight: 900;
                color: #000000;
                line-height: 1.1;
                text-transform: uppercase;
                height: 8mm;
                overflow: hidden;
                text-overflow: ellipsis;
                display: -webkit-box;
                -webkit-line-clamp: 2;
                -webkit-box-orient: vertical;
            }
            
            .lpn-value, .lote-value {
                font-size: 20pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
                height: 7mm;
                display: flex;
                align-items: center;
            }
            
            /* COLUMNA DERECHA */
            .columna-derecha {
                width: 55mm;
                display: flex;
                flex-direction: column;
                gap: 0.5mm;
            }
            
            .qr-container {
                width: 50mm;
                height: 50mm;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                margin-bottom: 1mm;
            }
            
            .qr-code {
                width: 50mm !important;
                height: 50mm !important;
                image-rendering: crisp-edges;
                image-rendering: pixelated;
                /* MEJORA PARA LECTURA A DISTANCIA */
                filter: contrast(1.2) brightness(0.95);
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
            }
            
            .datos-container {
                flex: 1;
                display: flex;
                flex-direction: column;
                justify-content: flex-start;
                gap: 0.2mm;
                margin-top: 2mm;              
                
            }
            
            .fila-doble {
                display: flex;
                justify-content: space-between;
                margin-bottom: 0.2mm;
            }
            
            .mitad {
                width: 48%;
            }
            
            .dato-adicional {
                display: flex;
                flex-direction: column;
                margin-bottom: 0.2mm;
            }
            
            .dato-adicional-label {
                font-size: 8pt;
                font-weight: bold;
                color: #000000;
                margin-bottom: 0.1mm;
                text-transform: uppercase;
            }
            
            .dato-adicional-value {
                font-size: 10pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
            }
            
            .recepcion-container {
                display: flex;
                flex-direction: column;
                margin-top: 0.3mm;
            }
            
            .recepcion-fecha, .recepcion-hora {
                font-size: 11pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
            }
        </style>
    </head>
    <body>
        <div class="label-container">
            <!-- COLUMNA IZQUIERDA -->
            <div class="columna-izquierda">
                <div class="dato-item">
                    <div class="dato-label">SKU</div>
                    <div class="sku-value">${labelData.sku}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">DESCRIPCIÓN</div>
                    <div class="descripcion-value">${labelData.descripcion.substring(0, 50)}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">FECHA VENCIMIENTO</div>
                    <div class="vencimiento-value">${fechaVencimientoFormateada}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">FECHA BLOQUEO</div>
                    <div class="bloqueo-value">${labelData.fechaBloqueo || 'N/A'}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">LPN</div>
                    <div class="lpn-value">${labelData.lpn}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">LOTE</div>
                    <div class="lote-value">${labelData.lote || ''}</div>
                </div>
            </div>
            
            <!-- COLUMNA DERECHA -->
            <div class="columna-derecha">
                <div class="qr-container">
                    <img class="qr-code" src="${qrURL}" alt="QR" 
                         onload="console.log('QR HD cargado correctamente')"
                         onerror="this.onerror=null; this.src='https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrDataString)}&format=png&margin=0&ecc=H&qzone=1'" />
                </div>
                
                <div class="datos-container">
                    <div class="fila-doble">
                        <div class="mitad">
                            <div class="dato-adicional-label">ROT.</div>
                            <div class="dato-adicional-value">${labelData.rotacion}</div>
                        </div>
                        <div class="mitad">
                            <div class="dato-adicional-label">API.</div>
                            <div class="dato-adicional-value">${labelData.apilabilidad}</div>
                        </div>
                    </div>
                    
                    <div class="dato-adicional">
                        <div class="dato-adicional-label">BULTOS/PALLET</div>
                        <div class="dato-adicional-value">${labelData.cantidadRecibida || ''}</div>
                    </div>
                    
                    <div class="dato-adicional">
                        <div class="dato-adicional-label">ESTIBA SUGERIDA</div>
                        <div class="dato-adicional-value">${labelData.estiba}</div>
                    </div>
                    
                    <div class="dato-adicional">
                        <div class="dato-adicional-label">REMITO</div>
                        <div class="dato-adicional-value">${labelData.remito}</div>
                    </div>
                    
                    <div class="recepcion-container">
                        <div class="dato-adicional-label">RECEPCIÓN</div>
                        <div class="recepcion-fecha">${labelData.fechaRecepcion} ${labelData.horaRecepcion}</div>                       
                    </div>
                </div>
            </div>
        </div>
        
        <script>
            window.onload = function() {
                // Verificar que el QR se cargue
                const qrImg = document.querySelector('.qr-code');
                let qrLoaded = false;
                
                qrImg.onload = function() {
                    qrLoaded = true;
                    console.log('QR HD cargado exitosamente para lectura a 10m');
                    startPrint();
                };
                
                qrImg.onerror = function() {
                    console.log('QR HD falló, usando fallback...');
                    // Intentar con datos más simples si falla
                    const simpleData = JSON.stringify({
                        sku: "${labelData.sku}",
                        lpn: "${labelData.lpn}",
                        vencimiento: "${fechaVencimientoFormateada}",
                        lote: "${labelData.lote || ''}",
                        remito: "${labelData.remito}"
                    });
                    qrImg.src = "https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=" + encodeURIComponent(simpleData) + "&format=png&margin=0&ecc=H&qzone=1";
                };
                
                // Tiempo de espera máximo
                setTimeout(function() {
                    if (!qrLoaded) {
                        console.log('Tiempo de espera agotado, imprimiendo de todos modos...');
                        startPrint();
                    }
                }, 2000);
                
                function startPrint() {
                    setTimeout(function() {
                        window.print();
                        setTimeout(function() {
                            window.close();
                        }, 500);
                    }, 300);
                }
            };
        </script>
    </body>
    </html>
    `;
    
    printWindow.document.write(labelHTML);
    printWindow.document.close();
}
// FUNCIÓN PARA IMPRIMIR TODAS LAS ETIQUETAS CORREGIDAS - SIN CONTADOR
function createAndPrintAllLabelsZebraCorregida(allLabelsData) {
    const printWindow = window.open('', '_blank', 'width=650,height=800');
    
    let allLabelsHTML = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>Todas las Etiquetas - ${allLabelsData.length} unidades</title>
        <style>
            @media print {
                @page {
                    margin: 0 !important;
                    padding: 0 !important;
                    size: 150mm 100mm !important;
                }
                body {
                    margin: 0 !important;
                    padding: 0 !important;
                    font-family: 'Arial Black', 'Arial', sans-serif;
                    background: #ffffff;
                }
                .label-container {
                    width: 150mm !important;
                    height: 100mm !important;
                    padding: 2mm !important;
                    box-sizing: border-box;
                    display: flex;
                    gap: 1mm;
                    page-break-after: always;
                    margin: 0 !important;
                }
            }
            
            body {
                margin: 0;
                padding: 0;
                font-family: 'Arial Black', 'Arial', sans-serif;
                background: #ffffff;
            }
            
            .label-container {
                width: 150mm;
                height: 100mm;
                padding: 2mm;
                box-sizing: border-box;
                display: flex;
                gap: 1mm;
                margin: 10px;
            }
            
            /* COLUMNA IZQUIERDA */
            .columna-izquierda {
                flex: 1;
                display: flex;
                flex-direction: column;
                gap: 0.5mm;
            }
            
            .dato-item {
                display: flex;
                flex-direction: column;
                margin-bottom: 0.3mm;
            }
            
            .dato-label {
                font-size: 9pt;
                font-weight: bold;
                color: #000000;
                margin-bottom: 0.2mm;
                text-transform: uppercase;
            }
            
            .sku-value, .bloqueo-value {
                font-size: 40pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
                height: 13mm;
                display: flex;
                align-items: center;
            }
            
            .vencimiento-value {
                font-size: 40pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
                height: 13mm;
                display: flex;
                align-items: center;
            }
            
            .bloqueo-value {
                font-size: 30pt !important;
            }
            
            .descripcion-value {
                font-size: 13pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1.1;
                text-transform: uppercase;
                height: 8mm;
                overflow: hidden;
                text-overflow: ellipsis;
                display: -webkit-box;
                -webkit-line-clamp: 2;
                -webkit-box-orient: vertical;
            }
            
            .lpn-value, .lote-value {
                font-size: 20pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
                height: 7mm;
                display: flex;
                align-items: center;
            }
            
            /* COLUMNA DERECHA */
            .columna-derecha {
                width: 55mm;
                display: flex;
                flex-direction: column;
                gap: 0.5mm;
            }
            
            .qr-container {
                width: 50mm;
                height: 50mm;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                margin-bottom: 1mm;
            }
            
            .qr-code {
                width: 50mm !important;
                height: 50mm !important;
                image-rendering: crisp-edges;
                image-rendering: pixelated;
                /* MEJORA PARA LECTURA A DISTANCIA */
                filter: contrast(1.2) brightness(0.95);
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
            }
            
            .datos-container {
                flex: 1;
                display: flex;
                flex-direction: column;
                justify-content: flex-start;
                gap: 0.2mm;                
                margin-top: 2mm;
            }
            
            .fila-doble {
                display: flex;
                justify-content: space-between;
                margin-bottom: 0.2mm;
            }
            
            .mitad {
                width: 48%;
            }
            
            .dato-adicional {
                display: flex;
                flex-direction: column;
                margin-bottom: 0.2mm;
            }
            
            .dato-adicional-label {
                font-size: 6pt;
                font-weight: bold;
                color: #000000;
                margin-bottom: 0.1mm;
                text-transform: uppercase;
            }
            
            .dato-adicional-value {
                font-size: 10pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
            }
            
            .recepcion-container {
                display: flex;
                flex-direction: column;
                margin-top: 0.3mm;
            }
            
            .recepcion-fecha, .recepcion-hora {
                font-size: 11pt !important;
                font-weight: 900;
                color: #000000;
                line-height: 1;
                text-transform: uppercase;
            }
        </style>
    </head>
    <body>
    `;
    
    allLabelsData.forEach((labelData, index) => {
        const fechaVencimientoFormateada = formatearFechaVencimiento(labelData.vencimiento);
        
        // Obtener el índice real de los datos
        const dataIndex = currentTableData.findIndex(item => item.lpn === labelData.lpn && item.sku === labelData.sku);
        
        // Generar datos del QR OPTIMIZADOS
        const qrDataString = generateQRData(labelData, dataIndex);
        const qrURL = generateQRURL(qrDataString);
        
        allLabelsHTML += `
        <div class="label-container">
            <!-- COLUMNA IZQUIERDA -->
            <div class="columna-izquierda">
                <div class="dato-item">
                    <div class="dato-label">SKU</div>
                    <div class="sku-value">${labelData.sku}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">DESCRIPCIÓN</div>
                    <div class="descripcion-value">${labelData.descripcion.substring(0, 50)}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">FECHA VENCIMIENTO</div>
                    <div class="vencimiento-value">${fechaVencimientoFormateada}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">FECHA BLOQUEO</div>
                    <div class="bloqueo-value">${labelData.fechaBloqueo || 'N/A'}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">LPN</div>
                    <div class="lpn-value">${labelData.lpn}</div>
                </div>
                
                <div class="dato-item">
                    <div class="dato-label">LOTE</div>
                    <div class="lote-value">${labelData.lote || ''}</div>
                </div>
            </div>
            
            <!-- COLUMNA DERECHA -->
            <div class="columna-derecha">
                <div class="qr-container">
                    <img class="qr-code" src="${qrURL}" alt="QR"
                         onload="console.log('QR HD ${index + 1} cargado')"
                         onerror="this.onerror=null; this.src='https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrDataString)}&format=png&margin=0&ecc=H&qzone=1'" />
                </div>
                
                <div class="datos-container">
                    <div class="fila-doble">
                        <div class="mitad">
                            <div class="dato-adicional-label">ROT.</div>
                            <div class="dato-adicional-value">${labelData.rotacion}</div>
                        </div>
                        <div class="mitad">
                            <div class="dato-adicional-label">API.</div>
                            <div class="dato-adicional-value">${labelData.apilabilidad}</div>
                        </div>
                    </div>
                    
                    <div class="dato-adicional">
                        <div class="dato-adicional-label">BULTOS/PALLET</div>
                        <div class="dato-adicional-value">${labelData.cantidadRecibida || ''}</div>
                    </div>
                    
                    <div class="dato-adicional">
                        <div class="dato-adicional-label">ESTIBA SUGERIDA</div>
                        <div class="dato-adicional-value">${labelData.estiba}</div>
                    </div>
                    
                    <div class="dato-adicional">
                        <div class="dato-adicional-label">REMITO</div>
                        <div class="dato-adicional-value">${labelData.remito}</div>
                    </div>
                    
                    <div class="recepcion-container">
                        <div class="dato-adicional-label">RECEPCIÓN</div>
                        <div class="recepcion-fecha">${labelData.fechaRecepcion}</div>
                        <div class="recepcion-hora">${labelData.horaRecepcion}</div>
                    </div>
                </div>
            </div>
        </div>
        `;
    });
    
    allLabelsHTML += `
        <script>
            window.onload = function() {
                let images = document.querySelectorAll('img');
                let loaded = 0;
                let total = images.length;
                
                if (total === 0) {
                    printAll();
                    return;
                }
                
                images.forEach(img => {
                    if (img.complete) {
                        loaded++;
                        checkAllLoaded();
                    } else {
                        img.onload = function() {
                            loaded++;
                            checkAllLoaded();
                        };
                        img.onerror = function() {
                            loaded++;
                            checkAllLoaded();
                        };
                    }
                });
                
                function checkAllLoaded() {
                    console.log('Imágenes QR HD cargadas: ' + loaded + '/' + total);
                    if (loaded === total) {
                        printAll();
                    }
                }
                
                // Tiempo de espera máximo
                setTimeout(function() {
                    if (loaded < total) {
                        console.log('Tiempo de espera agotado, imprimiendo con ' + loaded + '/' + total + ' imágenes');
                        printAll();
                    }
                }, 3000);
                
                function printAll() {
                    setTimeout(function() {
                        window.print();
                        setTimeout(function() {
                            window.close();
                        }, 1000);
                    }, 500);
                }
            };
        </script>
    </body>
    </html>
    `;
    
    printWindow.document.write(allLabelsHTML);
    printWindow.document.close();
}

// FUNCIÓN PARA IMPRIMIR ETIQUETA INDIVIDUAL
function printLabel(index) {
    if (currentTableData.length === 0) {
        alert('No hay datos cargados');
        return;
    }
    
    const labelData = currentTableData[index];
    const fullData = currentFullTableData[index];
    
    const loteParaEtiqueta = modoLoteAutomatico ? fullData.loteAuto : fullData.loteManual;
    labelData.lote = loteParaEtiqueta || '';
    
    // Exportar JSON con los datos originales ANTES de imprimir
    //exportarJSONEtiquetasImpresion(labelData, index);
    
    createAndPrintLabelZebraCorregida(labelData);
}

// FUNCIÓN PARA IMPRIMIR TODAS LAS ETIQUETAS
function printAllLabels() {
    if (currentTableData.length === 0) {
        alert('No hay datos cargados');
        return;
    }
    
    const count = currentTableData.length;
    if (confirm(`¿Imprimir ${count} etiquetas? Se abrirá UNA ventana de impresión.`)) {
        currentTableData.forEach((labelData, index) => {
            const fullData = currentFullTableData[index];
            labelData.lote = modoLoteAutomatico ? fullData.loteAuto : fullData.loteManual;
        });
        
        // Exportar JSON con todos los datos de etiquetas
        //portarJSONEtiquetasImpresionCompleto();
        
        createAndPrintAllLabelsZebraCorregida(currentTableData);
    }
}

// FUNCIÓN PARA EXPORTAR JSON DE ETIQUETAS AL IMPRIMIR
function exportarJSONEtiquetasImpresion(labelData, index) {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const fecha = `${year}${month}${day}`;

    const fullData = currentFullTableData[index];
    
    const exportData = {
        remito: currentRemito,
        fechaExportacion: now.toISOString(),
        modoLote: modoLoteAutomatico ? 'automatico' : 'manual',
        datosEtiqueta: {
            sku: labelData.sku,
            descripcion: labelData.descripcion,
            lpn: labelData.lpn,
            vencimiento: labelData.vencimiento,
            vencimientoFormateado: formatearFechaVencimiento(labelData.vencimiento),
            lote: labelData.lote,
            rotacion: labelData.rotacion,
            apilabilidad: labelData.apilabilidad,
            estiba: labelData.estiba,
            fechaBloqueo: labelData.fechaBloqueo,
            remito: labelData.remito,
            fechaRecepcion: labelData.fechaRecepcion,
            horaRecepcion: labelData.horaRecepcion,
            cantidadRecibida: labelData.cantidadRecibida || '', // Agregado
            calidad: fullData ? fullData.calidad : 'OK',
            observacionesCalidad: fullData ? fullData.observacionesCalidad : '',
            observacionesCalidadId: fullData ? fullData.observacionesCalidadId : '',
            loteAuto: fullData ? fullData.loteAuto : '',
            loteManual: fullData ? fullData.loteManual : ''
        }
    };

    // Crear nombre de archivo único con timestamp
    const timestamp = now.getTime();
    const fileName = `${fecha}+${currentRemito}_${labelData.sku}_${labelData.lpn}_${timestamp}.json`;

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    console.log(`JSON de etiqueta impresa exportado: ${fileName}`, exportData);
}

// FUNCIÓN PARA EXPORTAR JSON COMPLETO DE ETIQUETAS AL IMPRIMIR TODAS
function exportarJSONEtiquetasImpresionCompleto() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const fecha = `${year}${month}${day}`;

    const fileName = `${fecha}+${currentRemito}_todas_etiquetas.json`;

    const exportData = {
        remito: currentRemito,
        fechaExportacion: now.toISOString(),
        modoLote: modoLoteAutomatico ? 'automatico' : 'manual',
        totalEtiquetas: currentTableData.length,
        etiquetas: currentTableData.map((labelData, index) => {
            const fullData = currentFullTableData[index];
            return {
                sku: labelData.sku,
                descripcion: labelData.descripcion,
                lpn: labelData.lpn,
                vencimiento: labelData.vencimiento,
                vencimientoFormateado: formatearFechaVencimiento(labelData.vencimiento),
                lote: labelData.lote,
                rotacion: labelData.rotacion,
                apilabilidad: labelData.apilabilidad,
                estiba: labelData.estiba,
                fechaBloqueo: labelData.fechaBloqueo,
                remito: labelData.remito,
                fechaRecepcion: labelData.fechaRecepcion,
                horaRecepcion: labelData.horaRecepcion,
                cantidadRecibida: labelData.cantidadRecibida || '', // Agregado
                calidad: fullData ? fullData.calidad : 'OK',
                observacionesCalidad: fullData ? fullData.observacionesCalidad : '',
                observacionesCalidadId: fullData ? fullData.observacionesCalidadId : '',
                loteAuto: fullData ? fullData.loteAuto : '',
                loteManual: fullData ? fullData.loteManual : ''
            };
        })
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    console.log(`JSON de todas las etiquetas exportado: ${fileName}`, exportData);
}

// FUNCIÓN PARA EXPORTAR JSON DE ETIQUETAS (BOTÓN MANUAL)
function exportarJSONEtiquetas() {
    if (currentTableData.length === 0) {
        alert('No hay datos de etiquetas para exportar');
        return;
    }

    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const fecha = `${year}${month}${day}`;

    const fileName = `${fecha}+${currentRemito}_etiquetas_completo.json`;

    const exportData = {
        remito: currentRemito,
        fechaExportacion: now.toISOString(),
        modoLote: modoLoteAutomatico ? 'automatico' : 'manual',
        totalEtiquetas: currentTableData.length,
        etiquetas: currentTableData.map((labelData, index) => {
            const fullData = currentFullTableData[index];
            return {
                sku: labelData.sku,
                descripcion: labelData.descripcion,
                lpn: labelData.lpn,
                vencimiento: labelData.vencimiento,
                vencimientoFormateado: formatearFechaVencimiento(labelData.vencimiento),
                lote: labelData.lote,
                rotacion: labelData.rotacion,
                apilabilidad: labelData.apilabilidad,
                estiba: labelData.estiba,
                fechaBloqueo: labelData.fechaBloqueo,
                remito: labelData.remito,
                fechaRecepcion: labelData.fechaRecepcion,
                horaRecepcion: labelData.horaRecepcion,
                cantidadRecibida: labelData.cantidadRecibida || '', // Agregado
                calidad: fullData ? fullData.calidad : 'OK',
                observacionesCalidad: fullData ? fullData.observacionesCalidad : '',
                observacionesCalidadId: fullData ? fullData.observacionesCalidadId : '',
                loteAuto: fullData ? fullData.loteAuto : '',
                loteManual: fullData ? fullData.loteManual : ''
            };
        })
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    console.log(`JSON de etiquetas exportado: ${fileName}`, exportData);
}

// FUNCIÓN PARA EXPORTAR JSON (EXISTENTE - MANTENER)
function exportarJSON() {
    if (currentFullTableData.length === 0) {
        alert('No hay datos para exportar');
        return;
    }

    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const fecha = `${year}${month}${day}`;

    const fileName = `${fecha}+${currentRemito}.json`;

    const exportData = {
        remito: currentRemito,
        fechaExportacion: now.toISOString(),
        modoLote: modoLoteAutomatico ? 'automatico' : 'manual',
        datos: currentFullTableData.map(item => ({
            codigo: item.codigo,
            descripcion: item.descripcion,
            lpn: item.lpn,
            vencimiento: item.vencimiento,
            vencimientoFormateado: formatearFechaVencimiento(item.vencimiento),
            lote: modoLoteAutomatico ? item.loteAuto : item.loteManual,
            loteAuto: item.loteAuto,
            loteManual: item.loteManual,
            item: item.item,
            alergeno: item.alergeno,
            rotacion: item.rotacion,
            apilabilidad: item.apilabilidad,
            estiba: item.estiba,
            fechaBloqueo: item.fechaBloqueo,
            cantidadRecibida: item.cantidadRecibida || '', // Agregado
            fechaEstiba: item.fechaEstiba,
            ubicActual: item.ubicActual,
            calidad: item.calidad,
            observacionesCalidad: item.observacionesCalidad,
            observacionesCalidadId: item.observacionesCalidadId
        }))
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    console.log(`JSON exportado: ${fileName}`, exportData);
}

// FUNCIÓN PARA EXPORTAR JSON E IMPRIMIR
function exportarYImprimir() {
    if (currentFullTableData.length === 0) {
        alert('No hay datos para imprimir');
        return;
    }
    
    exportarJSON();
    
    setTimeout(() => {
        window.print();
    }, 500);
}

// FUNCIÓN PARA AGREGAR BOTÓN DE EXPORTAR ETIQUETAS
function agregarBotonExportarEtiquetas() {
    const botonesContainer = document.querySelector('.btn-container');
    if (botonesContainer && !document.getElementById('btnExportarEtiquetas')) {
        const botonEtiquetas = document.createElement('button');
        botonEtiquetas.id = 'btnExportarEtiquetas';
        botonEtiquetas.className = 'btn-exportar';
        botonEtiquetas.innerHTML = '📦 Exportar JSON Etiquetas';
        botonEtiquetas.onclick = exportarJSONEtiquetas;
        botonesContainer.appendChild(botonEtiquetas);
    }
}

// FUNCIÓN PARA ACTUALIZAR LOTE MANUAL
function actualizarLoteManual(input) {
    const index = parseInt(input.getAttribute('data-index'));
    const valor = input.value.toUpperCase();
    const sku = input.getAttribute('data-sku');
    const vencimiento = input.getAttribute('data-vencimiento');
    
    if (currentFullTableData[index]) {
        currentFullTableData[index].loteManual = valor;
        
        if (valor) {
            const claveCache = `${sku}-${vencimiento}`;
            loteCache.set(claveCache, valor);
        }
    }
    
    if (valor.length > 0) {
        mostrarSugerencias(input, sku, vencimiento);
    }
}

const excel_file = document.getElementById('excel_file');

excel_file.addEventListener('change', (event) => {
   if (!['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'].includes(event.target.files[0].type)) {
      document.getElementById('excel_data').innerHTML = '<div class="alert alert-danger">Only .xlsx or .xls file format are allowed</div>';
      excel_file.value = '';
      return false;
   }

   var reader = new FileReader();

   reader.readAsArrayBuffer(event.target.files[0]);

   reader.onload = function (event) {
      var data = new Uint8Array(reader.result);
      var work_book = XLSX.read(data, { type: 'array' });
      var sheet_name = work_book.SheetNames;
      
      var sheet_data = XLSX.utils.sheet_to_json(work_book.Sheets[sheet_name[0]], { 
          header: 1, 
          raw: true,
          defval: ''
      });

      if (sheet_data.length > 0) {
         var remito = document.getElementById('remito');
         var hora = document.getElementById('hora');
         var hora_actual = new Date();
         currentRemito = sheet_data[2][3];
         remito.innerHTML = "REMITO:  " + currentRemito;
         hora.innerHTML = "FECHA:  " + hora_actual.getDate() + "/" + (hora_actual.getMonth() + 1) + "/" + hora_actual.getFullYear() + " ,       HORA: " + String(hora_actual.getHours()).padStart(2, '0') + ":" + String(hora_actual.getMinutes()).padStart(2, '0') + ":" + String(hora_actual.getSeconds()).padStart(2, '0');

         loteCache.clear();
         currentTableData = [];
         currentFullTableData = [];

         var itemCountMap = new Map();

         for (var row = 2; row < sheet_data.length; row++) {
            if (!sheet_data[row][10]) continue;

            const item = sheet_data[row][10];
            
            if (!itemCountMap.has(item)) {
                itemCountMap.set(item, 1);
            } else {
                itemCountMap.set(item, itemCountMap.get(item) + 1);
            }
            
            const itemNum = itemCountMap.get(item);

            const sku = skuData.find(skuItem => {
                return String(skuItem.sku).trim().toLowerCase() === String(item).trim().toLowerCase();
            });
            
            let fechaVencimiento = sheet_data[row][14];
            
            if (typeof fechaVencimiento === 'number') {
                const fecha = XLSX.SSF.parse_date_code(fechaVencimiento);
                fechaVencimiento = `${fecha.y}-${String(fecha.m).padStart(2, '0')}-${String(fecha.d).padStart(2, '0')}`;
            }

            let loteAuto = "";
            if (sku && sku.vida_util && sku.vida_util !== "SIN") {
                loteAuto = calcularLote(fechaVencimiento, sku.vida_util);
            }

            let fechaBloqueo = "N/A";
            if (sku && fechaVencimiento) {
                const diasBloqueo = obtenerDiasBloqueo(sku);
                fechaBloqueo = calcularFechaBloqueo(fechaVencimiento, diasBloqueo);
            }

            // Agregar Cantidad Recibida (columna S, índice 18)
            const cantidadRecibida = sheet_data[row][18] || '';

            const labelData = {
                sku: sheet_data[row][10] || '',
                descripcion: sheet_data[row][11] || '',
                lpn: sheet_data[row][4] || '',
                vencimiento: fechaVencimiento || '',
                lote: '',
                rotacion: sku ? (sku.rotacion || 'N/A') : 'N/A',
                apilabilidad: sku ? (sku.apilabilidad || 'N/A') : 'N/A',
                estiba: sku ? (sku.estiba || 'N/A') : 'N/A',
                fechaBloqueo: fechaBloqueo,
                remito: currentRemito,
                fechaRecepcion: hora_actual.getDate() + "/" + (hora_actual.getMonth() + 1) + "/" + hora_actual.getFullYear(),
                horaRecepcion: String(hora_actual.getHours()).padStart(2, '0') + ":" + String(hora_actual.getMinutes()).padStart(2, '0'),
                cantidadRecibida: cantidadRecibida // Agregado
            };
            currentTableData.push(labelData);

            const fullData = {
                codigo: sheet_data[row][10] || '',
                descripcion: sheet_data[row][11] || '',
                lpn: sheet_data[row][4] || '',
                vencimiento: fechaVencimiento || '',
                loteAuto: loteAuto,
                loteManual: '',
                item: itemNum.toString().padStart(2, '0'),
                alergeno: sku ? (sku.alergeno || 'N/A') : 'N/A',
                rotacion: sku ? (sku.rotacion || 'N/A') : 'N/A',
                apilabilidad: sku ? (sku.apilabilidad || 'N/A') : 'N/A',
                estiba: sku ? (sku.estiba || 'N/A') : 'N/A',
                fechaBloqueo: fechaBloqueo,
                cantidadRecibida: cantidadRecibida, // Agregado
                fechaEstiba: " ",
                ubicActual: " ",
                calidad: "OK",
                observacionesCalidad: "",
                observacionesCalidadId: ""
            };
            currentFullTableData.push(fullData);
         }

         generarTablaDesdeDatos();
      }

      excel_file.value = '';
   }
});

// Agregar estilos CSS al documento
const styleSheet = document.createElement('style');
styleSheet.textContent = `
.sku-tooltip {
    background: white;
    border: 2px solid #333;
    border-radius: 8px;
    padding: 12px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    font-family: Arial, sans-serif;
    font-size: 14px;
    max-width: 300px;
    z-index: 10000;
}

.tooltip-header {
    font-weight: bold;
    font-size: 16px;
    margin-bottom: 8px;
    color: #2c3e50;
    border-bottom: 1px solid #eee;
    padding-bottom: 4px;
}

.tooltip-content {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.tooltip-row {
    display: flex;
    justify-content: space-between;
    padding: 2px 0;
}

.tooltip-row strong {
    color: #2c3e50;
    min-width: 100px;
}

.fila-ok:hover, .fila-no-ok:hover {
    background-color: #f0f8ff !important;
    cursor: pointer;
}

.observaciones-display-list {
    background: white;
    border: 2px solid #333;
    border-radius: 8px;
    max-height: 400px;
    overflow-y: auto;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    font-family: Arial, sans-serif;
    font-size: 14px;
    width: 500px;
    z-index: 1000;
}

.display-list-header {
    background: #2c3e50;
    color: white;
    padding: 12px;
    font-weight: bold;
    font-size: 16px;
    text-align: center;
    border-radius: 6px 6px 0 0;
    position: sticky;
    top: 0;
}

.display-list-content {
    max-height: 350px;
    overflow-y: auto;
}

.display-list-item {
    padding: 10px 12px;
    border-bottom: 1px solid #eee;
    cursor: pointer;
    transition: background-color 0.2s;
}

.display-list-item:hover {
    background-color: #f8f9fa;
}

.display-list-item:last-child {
    border-bottom: none;
}

.obs-line {
    display: flex;
    align-items: flex-start;
    gap: 10px;
}

.obs-id {
    font-weight: bold;
    color: #e74c3c;
    min-width: 70px;
    font-size: 13px;
    background: #ffeaa7;
    padding: 2px 6px;
    border-radius: 4px;
    text-align: center;
    flex-shrink: 0;
}

.obs-desc {
    color: #2c3e50;
    flex: 1;
    font-size: 13px;
    line-height: 1.4;
    text-align: left;
}

.calidad-tooltip {
    position: absolute;
    background: #d32f2f !important;
    color: white !important;
    padding: 12px 16px !important;
    border-radius: 8px !important;
    font-size: 1.1em !important;
    z-index: 1000;
    max-width: 220px !important;
    text-align: center;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3) !important;
    white-space: normal !important;
    pointer-events: none;
    font-weight: bold !important;
    line-height: 1.4 !important;
    border: 2px solid #b71c1c !important;
}

.calidad-tooltip::after {
    content: '';
    position: absolute;
    left: -5px;
    top: 50%;
    transform: translateY(-50%);
    border-width: 8px 8px 8px 0 !important;
    border-style: solid;
    border-color: transparent #d32f2f transparent transparent !important;
}

.etiqueta-segregacion {
    background-color: #ffeb3b !important;
    color: #d32f2f !important;
    font-weight: bold;
    font-size: 1em !important;
    padding: 4px 8px !important;
    border-radius: 4px !important;
    margin-top: 4px !important;
    text-transform: uppercase;
    border: 1px solid #ffc107;
    display: inline-block;
}

/* Estilos para botones */
.btn-exportar {
    background-color: #2196F3;
    color: white;
    border: none;
    padding: 10px 15px;
    border-radius: 5px;
    cursor: pointer;
    font-size: 14px;
    font-weight: bold;
    margin: 5px;
    transition: background-color 0.3s;
}

.btn-exportar:hover {
    background-color: #0b7dda;
}
`;

document.head.appendChild(styleSheet);

// Inicializar
window.onload = function() {
    jsonLoad();
    setTimeout(agregarBotonExportarEtiquetas, 1000);
};