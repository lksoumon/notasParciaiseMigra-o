// ==UserScript==
// @name         Notas Parciais e Justificativas SIGEDUCA
// @namespace    http://tampermonkey.net/
// @version      v2.2
// @description  Automação para lançamento de notas e justificativas no SIGEDUCA (UI em Cards e Nomes Dinâmicos)
// @author       Lucas Monteiro
// @match        http://sigeduca.seduc.mt.gov.br/ged/hwmlancaavaliacaonotahab.aspx?*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=gov.br
// @updateURL    https://github.com/lksoumon/notasParciaiseMigra-o/raw/refs/heads/main/notasParciais.user.js
// @downloadURL  https://github.com/lksoumon/notasParciaiseMigra-o/raw/refs/heads/main/notasParciais.user.js
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // ==========================================
    // 1. VARIÁVEIS GLOBAIS E ESTADOS
    // ==========================================
    var parcial = '6';
    var totalFaltas = 0;

    // Desativa o window.confirm padrão para evitar interrupções no loop
    var realConfirm = window.confirm;
    window.confirm = function() {
        return true;
    };

    // ==========================================
    // 2. CONFIGURAÇÃO DA INTERFACE (UI)
    // ==========================================
    function setupUI() {
        // Estilos CSS
        const style = document.createElement('style');
        style.type = 'text/css';
        style.innerHTML = `
            #sigeduca-panel {
                position: fixed; top: 20px; right: 20px; width: 300px;
                background-color: #f9fafb; border: 1px solid #d1d5db; border-radius: 8px;
                box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1); z-index: 9999;
                font-family: Arial, sans-serif; transition: all 0.3s ease;
            }
            .panel-header {
                background-color: #065195; color: white; padding: 12px 15px; font-weight: bold; font-size: 14px;
                text-align: center; cursor: pointer; display: flex; justify-content: space-between;
                border-radius: 8px 8px 0 0;
            }
            .panel-content {
                padding: 10px; display: block; max-height: 80vh; overflow-y: auto;
            }

            /* Estilos do Accordion (Cards Colapsados) */
            .card-section {
                background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 6px;
                margin-bottom: 10px; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,0.05);
            }
            .card-header {
                background-color: #f3f4f6; padding: 10px 12px; font-size: 13px; font-weight: bold;
                color: #374151; cursor: pointer; display: flex; justify-content: space-between; align-items: center;
                transition: background-color 0.2s;
            }
            .card-header:hover { background-color: #e5e7eb; }
            .card-body {
                padding: 12px; border-top: 1px solid #e5e7eb; display: none; /* Escondido por padrão */
            }

            .s-input {
                width: 100%; padding: 8px; margin-bottom: 10px; border: 1px solid #ccc;
                border-radius: 4px; box-sizing: border-box; font-size: 12px;
            }
            .button-like {
                display: inline-block; width: 100%; padding: 8px 12px; margin-bottom: 5px;
                background-color: #065195; color: #fff; font-weight: bold; font-size: 12px;
                border: 1px solid #065195; border-radius: 4px; cursor: pointer;
                text-align: center; text-decoration: none; box-sizing: border-box;
            }
            .button-like:hover { background-color: #0056b3; border-color: #0056b3; }
            .btn-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }

            /* Scrollbar fininha */
            .panel-content::-webkit-scrollbar { width: 6px; }
            .panel-content::-webkit-scrollbar-track { background: #f1f1f1; }
            .panel-content::-webkit-scrollbar-thumb { background: #c1c1c1; border-radius: 3px; }
            .panel-content::-webkit-scrollbar-thumb:hover { background: #a8a8a8; }

            @media print { #sigeduca-panel { display: none !important; } }
        `;
        document.head.appendChild(style);

        // Estrutura do Painel
        const panel = document.createElement('div');
        panel.id = 'sigeduca-panel';

        const header = document.createElement('div');
        header.className = 'panel-header';
        header.innerHTML = `<span>⚙️ SIGEDUCA Tools</span> <span id="panel-toggle">▼</span>`;

        const content = document.createElement('div');
        content.className = 'panel-content';
        content.id = 'panel-content';

        // Puxar bimestres e textos disponíveis da página
        const bimSelect = document.getElementById("vGEDMATDISCAVAREF");
        let bimOptions = [];

        if (bimSelect) {
            // Começa do 1 para pular o "Selecione..."
            for (let i = 1; i < bimSelect.options.length; i++) {
                bimOptions.push({
                    value: bimSelect.options[i].value,
                    text: bimSelect.options[i].innerText.trim() // Pega o texto bonitinho
                });
            }
        }

        // Seção 1: Notas Parciais
        let sectionNotas = `
            <div class="card-section">
                <div class="card-header"><span>✏️ Lançar Notas Parciais</span> <span class="card-icon">▼</span></div>
                <div class="card-body">
                    <input type="text" id="myInputField" class="s-input" value="6" placeholder="Nota Padrão...">
                    <div class="btn-grid" id="grid-notas"></div>
                </div>
            </div>`;

        // Seção 2: Justificativas (PCA)
        let sectionJustifica = `
            <div class="card-section">
                <div class="card-header"><span>⚖️ Justificar Faltas (PCA)</span> <span class="card-icon">▼</span></div>
                <div class="card-body">
                    <div class="btn-grid" id="grid-pca"></div>
                </div>
            </div>`;

        // Seção 3: Migração Manual
        let sectionManual = `
            <div class="card-section">
                <div class="card-header"><span>📋 Migrar Notas Manuais</span> <span class="card-icon">▼</span></div>
                <div class="card-body">
                    <input type="text" id="texto-notas" class="s-input" placeholder="Cole o JSON/Array aqui...">
                    <div class="btn-grid" id="grid-manual"></div>
                </div>
            </div>`;

        content.innerHTML = sectionNotas + sectionJustifica + sectionManual;
        panel.appendChild(header);
        panel.appendChild(content);
        document.body.appendChild(panel);

        // Lógica de Toggle Principal (Abrir/Fechar o Menu inteiro)
        header.onclick = () => {
            if (content.style.display === 'none') {
                content.style.display = 'block';
                document.getElementById('panel-toggle').innerText = '▼';
            } else {
                content.style.display = 'none';
                document.getElementById('panel-toggle').innerText = '▲';
            }
        };

        // Lógica dos Cards (Accordion)
        const cardHeaders = content.querySelectorAll('.card-header');
        cardHeaders.forEach(cardHeader => {
            cardHeader.addEventListener('click', function() {
                const body = this.nextElementSibling;
                const icon = this.querySelector('.card-icon');

                content.querySelectorAll('.card-body').forEach(b => {
                    if (b !== body) {
                        b.style.display = 'none';
                        b.previousElementSibling.querySelector('.card-icon').innerText = '▼';
                    }
                });

                if (body.style.display === 'block') {
                    body.style.display = 'none';
                    icon.innerText = '▼';
                } else {
                    body.style.display = 'block';
                    icon.innerText = '▲';
                }
            });
        });

        // Popular Botões Dinamicamente usando os TEXTOS
        const gridNotas = document.getElementById('grid-notas');
        const gridPCA = document.getElementById('grid-pca');
        const gridManual = document.getElementById('grid-manual');

        for (let i = 0; i < bimOptions.length; i++) {
            let v = bimOptions[i].value;
            let labelTexto = bimOptions[i].text; // Usa o texto capturado do dropdown

            // Botão Lançar Nota
            let btnLancar = createButton(`Lançar ${labelTexto}`, () => waitForNotificationHidden(v));
            gridNotas.appendChild(btnLancar);

            // Botão Justificar
            let btnJust = createButton(`Justificar ${labelTexto}`, () => {
                totalFaltas = 0;
                waitForNotificationHidden3(v);
            });
            gridPCA.appendChild(btnJust);

            // Botão Manual
            let btnMan = createButton(`Migrar ${labelTexto}`, () => notaManual(v));
            gridManual.appendChild(btnMan);
        }
    }

    function createButton(text, onClickHandler) {
        let btn = document.createElement("span");
        btn.innerHTML = text;
        btn.className = "button-like";
        btn.onclick = onClickHandler;
        return btn;
    }

    // ==========================================
    // 3. FUNÇÕES UTILITÁRIAS
    // ==========================================
    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function isNotificationHidden() {
        var notification = document.getElementById('gx_ajax_notification');
        if (notification) {
            return window.getComputedStyle(notification).getPropertyValue('display') === 'none';
        }
        return false;
    }

    function selectElement(id, valueToSelect) {
        let element = document.getElementById(id);
        if(element) element.value = valueToSelect;
    }

    function getSelectedValues(selectElement) {
        var selectedValues = [];
        if (!selectElement) return selectedValues;
        var options = selectElement.options;
        for (var i = 1; i < options.length; i++) {
            selectedValues.push(options[i].value);
        }
        return selectedValues;
    }

    function dropdownToObject(selectElement) {
        const options = selectElement.options;
        const result = {};
        for (let i = 0; i < options.length; i++) {
            const option = options[i];
            let text = option.innerText.replace(option.value + " - ", "");
            result[option.value] = text;
        }
        return result;
    }

    function stringToArray(string) {
        try {
            const str = string.replace(/'/g, '"');
            return JSON.parse(str);
        } catch(e) {
            console.error("Erro ao fazer parse da array de notas:", e);
            alert("Formato de array inválido no campo de notas manuais.");
            return {};
        }
    }

    function arrayToHtmlTable(dataArray) {
        var novaJanela = window.open('', '_blank');
        var tabelaHTML = '<html><head><title>Relatório de Execução</title><style>table{border-collapse: collapse; width: 100%; font-family: sans-serif;} th,td{border: 1px solid #ddd; padding: 8px;} th{background-color: #f2f2f2;}</style></head><body>';
        tabelaHTML += '<h2>Comunicação de Transferência de Aluno / Relatório</h2>';

        if (dataArray.length > 1) {
            tabelaHTML += '<table><thead><tr>';
            dataArray[0].forEach(coluna => tabelaHTML += '<th>' + coluna + '</th>');
            tabelaHTML += '</tr></thead><tbody>';

            for (var i = 1; i < dataArray.length; i++) {
                tabelaHTML += '<tr>';
                dataArray[i].forEach(valor => tabelaHTML += '<td>' + valor + '</td>');
                tabelaHTML += '</tr>';
            }
            tabelaHTML += '</tbody></table>';
            tabelaHTML += '<br><p>Data: ___/___/_____</p><p>Ass. Secretário Escolar: ___________________________________</p>';
        } else {
            tabelaHTML += '<p>Nenhum dado capturado durante a execução do script.</p>';
        }
        tabelaHTML += '</body></html>';
        novaJanela.document.write(tabelaHTML);
        novaJanela.document.close();
    }

    // ==========================================
    // 4. LÓGICA DE NEGÓCIO SIGEDUCA
    // ==========================================

    // Lançamento de Notas Parciais Padrão
    async function waitForNotificationHidden(bb) {
        const inputF = document.getElementById("myInputField");
        if(inputF) parcial = inputF.value;

        var output = [['Nome - cod','turma','disciplina','lançou nota?','bimestre']];
        let element = document.getElementById('vGEDMATDISCAVAREF');
        element.value = bb;
        element.onchange();

        await sleep(400);
        while (!isNotificationHidden()) await sleep(700);

        const eek = document.getElementById("vDISCIPLINAAREACOD");
        var selectedValues = getSelectedValues(eek);

        for (var i = 0; i < selectedValues.length; i++) {
            selectElement('vGEDMATDISCAVAREF', bb);
            selectElement('vDISCIPLINAAREACOD', selectedValues[i]);
            eek.onchange();

            await sleep(700);
            while (!isNotificationHidden()) await sleep(700);

            var precisa = 0;

            // Lógica Conceito (BAS)
            if(document.getElementById('W0135vGGEDCONSGL_0001') && document.getElementById('W0135vGGEDCONSGL_0001').value == "") {
                document.getElementById('W0135vGGEDCONSGL_0001').value = "BAS";
                precisa = 1;
                output.push([
                    document.getElementById('span_W0135vEGEDALUNOM_0001').textContent.trim(),
                    document.getElementById("span_vGERTURSAL").textContent.trim(),
                    eek.options[eek.selectedIndex].text, "Não", bb+"º bimestre"
                ]);
            }

            // Lógica Nota Numérica
            if(document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001')) {
                if(document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001').value == "0,00" && document.getElementById('span_W0135vTEMLANCAMENTO_0001').textContent.trim() != "Sim") {
                    document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001').value = parcial;
                    precisa = 1;
                    output.push([
                        document.getElementById('span_W0135vGRIDGEDALUCOD_0001').textContent.trim() + " - " + document.getElementById('span_W0135vGRIDGEDALUNOM_0001').textContent.trim(),
                        document.getElementById("span_vGERTURSAL").textContent.trim(),
                        eek.options[eek.selectedIndex].text, "Não", bb+"º bimestre"
                    ]);
                }
            }

            if (precisa == 1) {
                document.getElementsByClassName("btnConfirmar")[0].click();
                await sleep(500);
                while (!isNotificationHidden()) await sleep(1000);
            }
        }
        arrayToHtmlTable(output);
    }

    // Justificativas PCA
    async function waitForNotificationHidden3(bima) {
        var output = [['Nome - cod','turma','disciplina','lançou nota?','bimestre']];
        var bb = bima;

        let element = document.getElementById('vGEDMATDISCAVAREF');
        element.value = bb;
        await sleep(300);
        element.onchange();

        await sleep(400);
        while (!isNotificationHidden()) await sleep(700);

        const eek = document.getElementById("vDISCIPLINAAREACOD");
        var selectedValues = getSelectedValues(eek);

        for (var i = 0; i < selectedValues.length; i++) {
            selectElement('vGEDMATDISCAVAREF', bb);
            selectElement('vDISCIPLINAAREACOD', selectedValues[i]);
            eek.onchange();

            await sleep(700);
            while (!isNotificationHidden()) await sleep(700);

            var precisa = (document.getElementById("vDISCIPLINAAREACOD").value != 0) ? 1 : 0;
            let qtdeFaltas;
            let qtdeJust;

            if (precisa == 1) {
                // Modo Conceito
                if(document.getElementById('W0135vGGEDCONSGL_0001')){
                    qtdeFaltas = document.getElementById("W0135vGGEDMATDISCAVAQTDFLT_0001").value;
                    qtdeJust = document.getElementById("W0135vGGEDMATDISCAVAFLTJUSTIFICADAS_0001").value;
                    totalFaltas += parseInt(qtdeFaltas) || 0;

                    output.push([
                        document.getElementById('span_W0135vEGEDALUNOM_0001').textContent.trim(),
                        document.getElementById("span_vGERTURSAL").textContent.trim(),
                        eek.options[eek.selectedIndex].text, qtdeJust + " faltas", bb+"º bimestre"
                    ]);

                    if(qtdeJust != qtdeFaltas){
                        document.getElementById("W0135vGEDJUSDSC").value = "Compensação de Ausencia via Recomposição da Aprendizagem, conforme Portaria n 299/2025/GS/SEDUC/MT.";
                        document.getElementById("W0135vGGEDMATDISCAVAFLTJUSTIFICADAS_0001").value = parseInt(qtdeFaltas);
                        document.getElementsByClassName("btnConfirmar")[0].click();
                        await sleep(500);
                        while (!isNotificationHidden()) await sleep(1000);
                    }
                }

                // Modo Numérico
                if(document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001')){
                    qtdeFaltas = document.getElementById("W0135vGRIDGEDMATDISCAVAQTDFLT_0001").value;
                    qtdeJust = document.getElementById("W0135vGRIDGEDMATDISCAVAFLTJUST_0001").value;
                    totalFaltas += parseInt(qtdeFaltas) || 0;

                    output.push([
                        document.getElementById('span_W0135vGRIDGEDALUCOD_0001').textContent.trim() + " - " + document.getElementById('span_W0135vGRIDGEDALUNOM_0001').textContent.trim(),
                        document.getElementById("span_vGERTURSAL").textContent.trim(),
                        eek.options[eek.selectedIndex].text, qtdeFaltas + " faltas just", bb+"º bimestre"
                    ]);

                    if(qtdeJust != qtdeFaltas){
                        document.getElementById("W0135vGEDJUSDSC").value = "Compensação de Ausencia via Recomposição da Aprendizagem, conforme Portaria n 299/2025/GS/SEDUC/MT.";
                        document.getElementById("W0135vGRIDGEDMATDISCAVAFLTJUST_0001").value = parseInt(qtdeFaltas);
                        document.getElementsByClassName("btnConfirmar")[0].click();
                        await sleep(500);
                        while (!isNotificationHidden()) await sleep(1000);
                    }
                }
            }
        }

        output.push(["Total de faltas no bimestre:", "", "", totalFaltas + " faltas", ""]);
        arrayToHtmlTable(output);
    }

    // Migração de Notas Manuais
    function notaManual(b){
        var minhaString = document.getElementById('texto-notas').value;
        const minhaArray = stringToArray(minhaString);
        if(Object.keys(minhaArray).length > 0) {
            waitForNotificationHidden2(b, minhaArray);
        }
    }

    async function waitForNotificationHidden2(bb, arrayNotas) {
        var output = [['Nome - cod','turma','disciplina','lançou nota?','bimestre']];
        let element = document.getElementById('vGEDMATDISCAVAREF');
        element.value = bb;

        await sleep(300);
        element.onchange();

        await sleep(400);
        while (!isNotificationHidden()) await sleep(700);

        const eek = document.getElementById("vDISCIPLINAAREACOD");
        var selectedValues = getSelectedValues(eek);

        for (var i = 0; i < selectedValues.length; i++) {
            selectElement('vGEDMATDISCAVAREF', bb);
            selectElement('vDISCIPLINAAREACOD', selectedValues[i]);
            var mateDisc = dropdownToObject(document.getElementById('vDISCIPLINAAREACOD'));
            eek.onchange();

            await sleep(700);
            while (!isNotificationHidden()) await sleep(700);

            var precisa = 0;
            let notaAtual;

            if(mateDisc[selectedValues[i]]){
                let materiaAtual = mateDisc[selectedValues[i]];
                notaAtual = arrayNotas[materiaAtual];
                precisa = (notaAtual == undefined) ? 0 : 1;
            }

            if (precisa == 1){
                // Lógica Conceito
                if(document.getElementById('W0135vGGEDCONSGL_0001') && document.getElementById('W0135vGGEDCONSGL_0001').value == ""){
                    document.getElementById('W0135vGGEDCONSGL_0001').value = notaAtual;
                    output.push([
                        document.getElementById('span_W0135vEGEDALUNOM_0001').textContent.trim(),
                        document.getElementById("span_vGERTURSAL").textContent.trim(),
                        eek.options[eek.selectedIndex].text, "Não", bb+"º bimestre"
                    ]);
                }

                // Lógica Numérica
                if(document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001') && document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001').value == "0,00" && document.getElementById('span_W0135vTEMLANCAMENTO_0001').textContent.trim() != "Sim"){
                    if(notaAtual == "0,00") notaAtual = "0,25";
                    document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001').value = notaAtual;
                    output.push([
                        document.getElementById('span_W0135vGRIDGEDALUCOD_0001').textContent.trim() + " - " + document.getElementById('span_W0135vGRIDGEDALUNOM_0001').textContent.trim(),
                        document.getElementById("span_vGERTURSAL").textContent.trim(),
                        eek.options[eek.selectedIndex].text, "Não", bb+"º bimestre"
                    ]);
                }

                document.getElementsByClassName("btnConfirmar")[0].click();
                await sleep(500);
                while (!isNotificationHidden()) await sleep(1000);
            }
        }
        arrayToHtmlTable(output);
    }

    // ==========================================
    // 5. FUNÇÕES SECRETAS / TURMA INTEIRA
    // ==========================================
    async function waitForNotificationHidden4(bb) {
        var output = [['Nome - cod','turma','disciplina','lançou nota?','bimestre']];
        var totalFaltas = 0;
        let element = document.getElementById('vGEDMATDISCAVAREF');
        element.value = bb;
        await sleep(300);
        element.onchange();
        await sleep(400);
        while (!isNotificationHidden()) await sleep(700);

        const eek = document.getElementById("vDISCIPLINAAREACOD");
        var selectedValues = getSelectedValues(eek);

        for (var i = 0; i < selectedValues.length; i++) {
            selectElement('vGEDMATDISCAVAREF', bb);
            selectElement('vDISCIPLINAAREACOD', selectedValues[i]);
            eek.onchange();
            await sleep(700);
            while (!isNotificationHidden()) await sleep(700);

            var precisa = (document.getElementById("vDISCIPLINAAREACOD").value != 0) ? 1 : 0;
            if (precisa == 1) {
                let qtdeFaltas, qtdeJust;
                if(document.getElementById('W0135vGGEDCONSGL_0001')){
                    qtdeFaltas = document.getElementById("W0135vGGEDMATDISCAVAQTDFLT_0001").value;
                    qtdeJust = document.getElementById("W0135vGGEDMATDISCAVAFLTJUSTIFICADAS_0001").value;
                    totalFaltas += parseInt(qtdeFaltas);

                    if(document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001') && document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001').value == "0,00" && document.getElementById('span_W0135vTEMLANCAMENTO_0001').textContent.trim() != "Sim"){
                        document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001').value = "6";
                    }

                    if(qtdeJust != qtdeFaltas){
                        document.getElementById("W0135vGEDJUSDSC").value = "Compensação de Ausencia via Recomposição da Aprendizagem, conforme Portaria n 299/2025/GS/SEDUC/MT.";
                        document.getElementById("W0135vGGEDMATDISCAVAFLTJUSTIFICADAS_0001").value = parseInt(qtdeFaltas);
                        document.getElementsByClassName("btnConfirmar")[0].click();
                        await sleep(500);
                        while (!isNotificationHidden()) await sleep(1000);
                    }
                }

                if(document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001')){
                    qtdeFaltas = document.getElementById("W0135vGRIDGEDMATDISCAVAQTDFLT_0001").value;
                    qtdeJust = document.getElementById("W0135vGRIDGEDMATDISCAVAFLTJUST_0001").value;
                    totalFaltas += parseInt(qtdeFaltas);
                    let hitarConfirmar = 0;
                    let notaAntiga = parseFloat(document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001').value.replace(",", "."));

                    if(notaAntiga < 6) {
                        document.getElementById('W0135vGRIDGEDMATDISCAVANOTA_0001').value = "6";
                        document.getElementById("W0135vGEDJUSDSC").value = "Compensação de Ausencia via Recomposição da Aprendizagem, conforme Portaria n 299/2025/GS/SEDUC/MT.";
                        hitarConfirmar = 1;
                    }
                    if(qtdeJust != qtdeFaltas){
                        document.getElementById("W0135vGEDJUSDSC").value = "Compensação de Ausencia via Recomposição da Aprendizagem, conforme Portaria n 299/2025/GS/SEDUC/MT.";
                        document.getElementById("W0135vGRIDGEDMATDISCAVAFLTJUST_0001").value = parseInt(qtdeFaltas);
                        hitarConfirmar = 1;
                    }

                    if(hitarConfirmar == 1){
                        document.getElementsByClassName("btnConfirmar")[0].click();
                        await sleep(500);
                        while (!isNotificationHidden()) await sleep(1000);
                    }
                }
            }
        }
        output.push(["total de faltas no bimestre:", "", "", totalFaltas + " faltas", ""]);
        arrayToHtmlTable(output);
    }

    function doc_keyUp(e) {
        if (e.code === 'Digit1' && e.shiftKey) waitForNotificationHidden4(1);
        if (e.code === 'Digit2' && e.shiftKey) waitForNotificationHidden4(2);
        if (e.code === 'Digit3' && e.shiftKey) waitForNotificationHidden4(3);
        if (e.code === 'Digit4' && e.shiftKey) waitForNotificationHidden4(4);

        if (e.code === 'KeyC' && e.shiftKey) {
            var qtde = document.getElementById("W0135GriddetalhesContainerTbl").getElementsByTagName("tr").length;
            for (let i = 1; i < qtde; i++) {
                let iAluno = ("0000" + i).slice(-4);
                let notaElem = document.getElementById("W0135vGRIDGEDMATDISCAVANOTA_" + iAluno);
                let imgElem = document.getElementById("W0135vIMGINCLUIDOALTERADO_" + iAluno);

                if (notaElem && imgElem && notaElem.value == "0,00" && imgElem.src.includes("bola_branca.png")){
                    notaElem.value = "6,06";
                }
            }
            document.getElementsByClassName("btnConfirmar")[0].click();
        }

        if (e.code === 'KeyX' && e.shiftKey) {
            async function waitForNotificationHidden33() {
                var total = parseInt(document.getElementById("span_W0135vFCOUNTSDT").innerHTML);
                for (var i = 0; i < total; i++) {
                    let conceito_antigo = document.getElementById("W0135vGGEDCONSGL_0001").value;
                    if(conceito_antigo == "") document.getElementById("W0135vGGEDCONSGL_0001").value = "BAS";

                    document.getElementById("W0135vFPROXIMO").click();
                    await sleep(500);
                    while (!isNotificationHidden()) await sleep(1000);
                }
            }
            waitForNotificationHidden33();
        }
    }

    // Inicialização
    setTimeout(() => {
        setupUI();
        document.addEventListener('keyup', doc_keyUp, false);
    }, 1500); // Aguarda o DOM principal carregar

    // Base de Alunos Mantida Original
    var arrayAlunosJustificar = ['1991057'];
})();
