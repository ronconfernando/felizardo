Chart.register(ChartDataLabels);

const body = document.body;
const form = document.getElementById('finance-form');
const tabela = document.getElementById('finance-table').querySelector('tbody');
const salarioLista = document.getElementById('salario-lista');
const saldoTotalEl = document.getElementById('saldoTotal');
const totalDespesasEl = document.getElementById('totalDespesas');
const valorTotalEl = document.getElementById('valorTotal');
const filterTipo = document.getElementById('filterTipo');
const filterMes = document.getElementById('filterMes');

const modalHistorico = document.getElementById('modal-historico');
const btnHistorico = document.getElementById('btn-historico');
const btnFecharModal = document.getElementById('btn-fechar-modal');
const btnLimparDados = document.getElementById('btn-limpar-dados');
const listaHistorico = document.getElementById('lista-historico');
const btnSalvar = document.getElementById('btn-salvar');

const metaForm = document.getElementById('meta-form');
const metaDescricaoInput = document.getElementById('meta-descricao');
const metasLista = document.getElementById('metas-lista');

const themeToggle = document.getElementById('theme-toggle');

let db; // Variável global para o banco de dados

// Botão para alternar modo claro/escuro
themeToggle.addEventListener('click', () => {
    body.classList.toggle('dark');
    // Salva a preferência do tema
    const isDark = body.classList.contains('dark');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    // A lógica de troca de ícone já está no CSS, não precisamos mudar o textContent aqui.
    // Se removermos a lógica do CSS, a linha abaixo seria necessária:
    // themeToggle.textContent = isDark ? '☀️' : '🌙';
});

function habilitarInterface() {
    // Seleciona todos os elementos que devem ser habilitados
    const elementos = document.querySelectorAll('#finance-form input, #finance-form select, #finance-form button, #meta-form input, #meta-form button, #btn-salvar');
    elementos.forEach(el => el.disabled = false);
    console.log("Interface habilitada.");
}

function desabilitarInterface(mensagem = "Erro ao carregar.") {
    const elementos = document.querySelectorAll('#finance-form input, #finance-form select, #finance-form button, #meta-form input, #meta-form button, #btn-salvar');
    elementos.forEach(el => el.disabled = true);
    metasLista.innerHTML = `<p style="color: #f44336;">${mensagem}</p>`;
    console.error(mensagem);
}

async function inicializarDB() {
    try {
        const SQL = await initSqlJs({
            locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.2/${file}`
        });

        // Carrega o banco de dados do localStorage, se existir
        const data = localStorage.getItem('db');
        
        if (data) {
            const Uints = data.split(',').map(Number);
            db = new SQL.Database(Uints);
        } else {
            db = new SQL.Database();
        }

        // Garante que as tabelas existam, seja em um banco novo ou carregado
        db.run("CREATE TABLE IF NOT EXISTS registros (id INTEGER PRIMARY KEY, descricao TEXT, valor REAL, tipo TEXT, data TEXT);");
        db.run("CREATE TABLE IF NOT EXISTS metas (id INTEGER PRIMARY KEY, descricao TEXT, status TEXT DEFAULT 'pendente');");

        habilitarInterface();
        atualizar();
    } catch (err) {
        desabilitarInterface("Falha ao inicializar o banco de dados.");
    }
}

function salvarDB() {
    if (db) {
        const data = db.export();
        localStorage.setItem('db', data);
        console.log("Banco de dados salvo no localStorage.");
    }
}

function criarSnapshot() {
    if (!db) return;

    let historico = JSON.parse(localStorage.getItem('db_history')) || [];
    const data = db.export();

    // Adiciona o novo snapshot no início do array
    historico.unshift({
        timestamp: new Date().toISOString(),
        data: Array.from(data) // Converte Uint8Array para um array normal para serialização JSON
    });

    // Limita o histórico aos últimos 20 snapshots para não sobrecarregar o localStorage
    if (historico.length > 20) historico.pop();

    localStorage.setItem('db_history', JSON.stringify(historico));
    console.log("Snapshot criado.");
}

function parseISODate(dateString){const parts = dateString.split('-');return new Date(parts[0], parts[1]-1, parts[2]);}

function getRegistrosFromDB() {
    if (!db) return [];
    const tipoFiltro = filterTipo.value;
    const mesFiltro = filterMes.value;

    let query = "SELECT * FROM registros";
    let conditions = [];
    if (tipoFiltro) conditions.push(`tipo = '${tipoFiltro}'`);
    // O filtro de mês precisa ser feito no JS pois o SQLite não tem funções de data complexas por padrão

    if (conditions.length > 0) {
        query += " WHERE " + conditions.join(' AND ');
    }
    const res = db.exec(query);
    if (res.length === 0) return [];
    return res[0].values.map(row => ({id: row[0], descricao: row[1], valor: row[2], tipo: row[3], data: row[4]}));
}

// Contagem animada
function animarNumero(element, valorFinal){
    let valorAtual = parseFloat(element.textContent.replace(',','.')) || 0;
    const passo = (valorFinal - valorAtual)/30;
    let contador = 0;
    const interval = setInterval(()=>{
        contador++;
        element.textContent=(valorAtual + passo*contador).toFixed(2);
        if(contador>=30) clearInterval(interval);
    },15);
}

function atualizar(){
    tabela.innerHTML='';
    salarioLista.innerHTML='';
    let saldoTotal=0,totalDespesas=0;
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const mesFiltro = filterMes.value;

    let registros = getRegistrosFromDB();

    registros.forEach(item=>{
        const dataItem = parseISODate(item.data);
        // Filtro de mês aplicado aqui
        if(mesFiltro && dataItem.getMonth()!=mesFiltro) return;
        const tr=document.createElement('tr');
        const valor=parseFloat(item.valor);
        if(item.tipo==="salario"||item.tipo==="recebimento"){saldoTotal+=valor;}
        else{totalDespesas+=valor;}
        const dataFormatada=dataItem.toLocaleDateString('pt-BR');
        const classeTipo=(item.tipo==="salario")?"salario-tipo":item.tipo;
        tr.innerHTML=`
            <td>${dataFormatada}</td>
            <td>R$ ${valor.toFixed(2)}</td>
            <td class="tipo ${classeTipo}">${item.tipo.toUpperCase()}</td>
            <td>${item.descricao}</td>
            <td><button class="btn-delete" onclick="remover(${item.id})">Excluir</button></td>
        `;
        tabela.appendChild(tr);
    });

    // Card salários dinâmicos
    registros.filter(r=>r.tipo==="salario").forEach(s=>{
        const p = document.createElement('p');
        const dataFormatada=parseISODate(s.data).toLocaleDateString('pt-BR');
        p.textContent=`${dataFormatada}: R$ ${parseFloat(s.valor).toFixed(2)}`;
        salarioLista.appendChild(p);
    });

    animarNumero(saldoTotalEl,saldoTotal);
    animarNumero(totalDespesasEl,totalDespesas);
    animarNumero(valorTotalEl,saldoTotal - totalDespesas);
    atualizarGrafico();
    renderizarMetas();
}

form.addEventListener('submit',function(e){
    e.preventDefault();
    if (!db) return;

    const data = document.getElementById('data').value;
    const valor = parseFloat(document.getElementById('valor').value);
    const tipo = document.getElementById('tipo').value;
    const descricao = document.getElementById('descricao').value;
    
    db.run("INSERT INTO registros (descricao, valor, tipo, data) VALUES (?, ?, ?, ?)", [descricao, valor, tipo, data]);

    form.reset();
    salvarDB();
    atualizar();
});

metaForm.addEventListener('submit', function(e) {
    e.preventDefault();
    if (!db) return;

    const descricao = metaDescricaoInput.value;
    if (!descricao) return;

    db.run("INSERT INTO metas (descricao) VALUES (?)", [descricao]);
    metaForm.reset();
    renderizarMetas();
    salvarDB(); // Salva o DB após adicionar uma meta
});

function remover(id){
    if (!db || !confirm("Tem certeza que deseja excluir este registro?")) return;
    db.run("DELETE FROM registros WHERE id = ?", [id]);
    salvarDB();
    atualizar();
}

function salvarManualmente() {
    salvarDB();
    criarSnapshot();
    // Feedback visual para o usuário
    btnSalvar.textContent = 'Salvo!';
    setTimeout(() => {
        btnSalvar.textContent = 'Salvar';
    }, 1500);
}

// Listener para o botão de salvar manual
btnSalvar.addEventListener('click', salvarManualmente);

// Listener para o atalho de teclado (Ctrl+B)
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 'b') {
        e.preventDefault(); // Previne a ação padrão do navegador (ex: negrito)
        salvarManualmente();
    }
});

filterTipo.addEventListener('change',atualizar);
filterMes.addEventListener('change',atualizar);

let chart=null;
function atualizarGrafico(){
    const categorias={};
    let registros = getRegistrosFromDB();

    registros.forEach(item=>{categorias[item.tipo]=(categorias[item.tipo]||0)+parseFloat(item.valor);});
    const labels=Object.keys(categorias);
    const dataValues=Object.values(categorias);
    const colorMap={'salario':'#2e7d32','recebimento':'#2e7d32','despesa':'#c62828','lazer':'#ff5722','cartao':'#9c27b0','alimentacao':'#ff9800','transporte':'#00bcd4','investimento':'#607d8b'};
    const backgroundColors=labels.map(l=>colorMap[l]||'#cccccc');
    
    const ctx=document.getElementById('grafico').getContext('2d');
    if(chart) chart.destroy();

    const isDark = body.classList.contains('dark');
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)';
    const textColor = isDark ? '#f3f4f6' : '#2c3e50';

    chart=new Chart(ctx,{
        type:'doughnut', // Revertido para gráfico de círculo
        data:{labels:labels.map(l=>l.charAt(0).toUpperCase()+l.slice(1)),datasets:[{data:dataValues,backgroundColor:backgroundColors, borderColor: isDark ? '#1f2937' : '#fff', borderWidth: 2}]},
        options:{
            responsive: true,
            maintainAspectRatio: false,
            plugins:{
                legend: {
                    position:'bottom',
                    labels: { color: textColor, font: {size: 13, weight: '500'} }
                },
                title:{display:true,text:'Distribuição de Valores por Tipo',font:{size:16,weight:'600'}, color: textColor},
                datalabels:{
                    display:true,
                    formatter:(value,context)=>{
                        const total=context.chart.data.datasets[0].data.reduce((a,b)=>a+b,0);
                        if(total===0) return '0%';
                        return (value/total*100).toFixed(1)+'%';
                    },
                    color:'#ffffff',
                    font:{weight:'bold',size:14}
                }
            }
        }
    });
}

// Lógica das Metas
function renderizarMetas() {
    if (!db) return;
    metasLista.innerHTML = '';
    const res = db.exec("SELECT * FROM metas");
    if (res.length === 0) return;

    res[0].values.forEach(row => {
        const [id, descricao, status] = row;
        const metaItem = document.createElement('div');
        metaItem.className = 'meta-item';

        let statusIcon = '';
        if (status === 'sucesso') statusIcon = '✅';
        if (status === 'falha') statusIcon = '❌';

        metaItem.innerHTML = `
            <p>${descricao}</p>
            <div class="meta-acoes">
                <button title="Sucesso" onclick="atualizarStatusMeta(${id}, 'sucesso')">✅</button>
                <button title="Falhou" onclick="atualizarStatusMeta(${id}, 'falha')">❌</button>
                <button title="Remover" onclick="removerMeta(${id})">🗑️</button>
            </div>
        `;
        // Adiciona o ícone de status no início, se houver
        if(statusIcon) metaItem.insertAdjacentHTML('afterbegin', `<span style="font-size: 1.2rem; margin-right: 10px;">${statusIcon}</span>`);

        metasLista.appendChild(metaItem);
    });
}

function atualizarStatusMeta(id, novoStatus) {
    if (!db) return;
    db.run("UPDATE metas SET status = ? WHERE id = ?", [novoStatus, id]);
    renderizarMetas();
    salvarDB();
}

function removerMeta(id) {
    if (!db || !confirm("Tem certeza que deseja excluir esta meta?")) return;
    db.run("DELETE FROM metas WHERE id = ?", [id]);
    renderizarMetas();
    salvarDB();
}


// Lógica do Histórico
function abrirHistorico() {
    const historico = JSON.parse(localStorage.getItem('db_history')) || [];
    listaHistorico.innerHTML = '';

    if (historico.length === 0) {
        listaHistorico.innerHTML = '<p>Nenhum histórico encontrado.</p>';
    } else {
        historico.forEach((snapshot, index) => {
            const item = document.createElement('div');
            item.className = 'historico-item';
            const dataFormatada = new Date(snapshot.timestamp).toLocaleString('pt-BR');
            item.innerHTML = `
                <span>${dataFormatada}</span>
                <div class="acoes">
                    <button class="btn-restaurar" onclick="restaurarSnapshot(${index})">Restaurar</button>
                    <button class="btn-excluir-hist" onclick="excluirSnapshot(${index})">Excluir</button>
                </div>
            `;
            listaHistorico.appendChild(item);
        });
    }
    modalHistorico.showModal();
}

function restaurarSnapshot(index) {
    if (!confirm("Isso substituirá todos os dados atuais. Deseja continuar?")) return;
    const historico = JSON.parse(localStorage.getItem('db_history'));
    const snapshot = historico[index];
    localStorage.setItem('db', snapshot.data); // Salva a versão restaurada como a principal
    location.reload(); // Recarrega a página para aplicar a restauração
}

function excluirSnapshot(index) {
    if (!confirm("Tem certeza que deseja excluir este ponto do histórico?")) return;
    let historico = JSON.parse(localStorage.getItem('db_history'));
    historico.splice(index, 1); // Remove o item do array
    localStorage.setItem('db_history', JSON.stringify(historico));
    abrirHistorico(); // Reabre a modal para atualizar a lista
}

btnHistorico.addEventListener('click', abrirHistorico);
btnFecharModal.addEventListener('click', () => modalHistorico.close());

// Lógica para Limpar todos os dados
function limparTodosOsDados() {
    if (confirm("ATENÇÃO!\n\nTem certeza que deseja apagar TODOS os dados salvos (registros, metas e histórico)?\n\nEsta ação não pode ser desfeita.")) {
        // Limpa todo o armazenamento local do site
        localStorage.removeItem('db');
        localStorage.removeItem('db_history');
        // Recarrega a página para começar do zero
        location.reload();
    }
}
btnLimparDados.addEventListener('click', limparTodosOsDados);

// Carregar tema salvo
const savedTheme = localStorage.getItem('theme');
if (savedTheme === 'dark') {
    body.classList.add('dark');
    // O CSS já cuida da troca do ícone, não é necessário JS para isso.
}

inicializarDB();