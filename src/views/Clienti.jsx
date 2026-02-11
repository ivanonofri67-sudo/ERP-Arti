
import React, { useState, useEffect } from 'react';
import { TrashIcon, EditIcon, SortIcon } from '../components/Icons';
import { formatValuta, getBadgeStyle, getBadgeFatturaStyle } from '../utils/formattatori';
// AGGIUNGIAMO LE PROPS: clienti, setClienti e setView (per navigare)
export default function Clienti({
    clienti,
    setClienti,
    setView,
    setFiltroCliente,
    refreshData,
    onSelezionaCliente
}) {



    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formCliente, setFormCliente] = useState({ nome: '', telefono: '', email: '', indirizzo: '' });
    const [expandedClienteId, setExpandedClienteId] = useState(null);
    const [expandedFatturaId, setExpandedFatturaId] = useState(null);
    const [sortConfig, setSortConfig] = useState({ key: 'nome', direction: 'asc' });
    const [modalFattura, setModalFattura] = useState({
        open: false,
        clienteId: null,
        data: {
            id: null,
            numero_fattura: '',
            data_emissione: new Date().toISOString().split('T')[0],
            tipo_fattura: 'FATTURA',
            note: '',
            righe: [{ descrizione: '', quantita: 1, prezzo_unitario: 0, aliquota_iva: 22 }]
        }
    });
    // --- NUOVO: Caricamento dal Server ---
    const fetchClienti = async () => {
        try {
            const response = await fetch('http://localhost:5000/api/clienti');
            const data = await response.json();
            console.log("Dati ricevuti:", data);
            setClienti(data);
        } catch (err) {
            console.error("Errore nel caricamento clienti:", err);
        }
    };
    useEffect(() => {
        fetchClienti();
    }, []);

    // --- LOGICA DI ORDINAMENTO ---
    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };
    // Logica di filtraggio (ora 'clienti' arriva dalle props)
    const clientiFiltrati = clienti.filter(c =>
        c.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.telefono.includes(searchTerm)
    );
    // 2. Ordinamento dei risultati filtrati
    const clientiOrdinati = [...clientiFiltrati].sort((a, b) => {
        if (!sortConfig.key) return 0;

        // Gestione valori nulli o undefined per evitare errori
        let aValue = (a[sortConfig.key] || "").toString().toLowerCase();
        let bValue = (b[sortConfig.key] || "").toString().toLowerCase();

        if (aValue < bValue) {
            return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (aValue > bValue) {
            return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
    });
    // --- AGGIORNATO: Salvataggio sul Database ---
    const salvaCliente = async (e) => {
        e.preventDefault();
        const url = editingId
            ? `http://localhost:5000/api/clienti/${editingId}` // Se facessi un UPDATE
            : 'http://localhost:5000/api/clienti';

        try {
            const response = await fetch(url, {
                method: editingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formCliente)
            });

            if (response.ok) {
                fetchClienti(); // Ricarica la lista dal DB
                setIsModalOpen(false);
                setEditingId(null);
                setFormCliente({ nome: '', telefono: '', email: '', indirizzo: '' });
            }
        } catch (err) {
            alert("Errore durante il salvataggio");
        }
    };
    // --- AGGIORNATO: Elimina dal Database ---
    const eliminaCliente = async (id) => {
        if (!confirm("Sei sicuro di voler eliminare questo cliente?")) return;
        try {
            await fetch(`http://localhost:5000/api/clienti/${id}`, { method: 'DELETE' });
            fetchClienti();
        } catch (err) {
            console.error("Errore eliminazione:", err);
        }
    };


    const apriModifica = (c) => {
        setEditingId(c.id);
        setFormCliente(c);
        setIsModalOpen(true);
    };
    // --- LOGICA DASHBOARD GENERALE ---



    const dashboardGenerale = (clienti || []).reduce((acc, cliente) => {
        // Usiamo i nomi delle colonne restituiti dalla query SQL
        acc.totalePreventivato += Number(cliente.totale_preventivato || 0);
        acc.totaleIncassato += Number(cliente.totale_incassato || 0);
        return acc;
    }, { totalePreventivato: 0, totaleIncassato: 0 });

    const totaleSaldoGlobale = dashboardGenerale.totalePreventivato - dashboardGenerale.totaleIncassato;

    const salvaFatturaCompleta = async () => {
    // 1. Calcoliamo i totali prima di inviare
    const { imponibile, iva, totale } = calcolaTotali();
    
    // 2. Prepariamo il corpo della richiesta
    const payload = {
        ...modalFattura.data,
        cliente_id: modalFattura.clienteId,
        imponibile_totale: imponibile,
        iva_totale: iva,
        totale_lordo: totale,
        // Se è una modifica manteniamo lo stato esistente, altrimenti 'NON PAGATO'
        stato_pagamento: modalFattura.data.stato_pagamento || 'NON PAGATO'
    };

    const isEdit = !!modalFattura.data.id;
    const url = isEdit 
        ? `http://localhost:5000/api/fatture/${modalFattura.data.id}` 
        : `http://localhost:5000/api/fatture`;

    try {
        const response = await fetch(url, {
            method: isEdit ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            setModalFattura({ ...modalFattura, open: false });
            fetchClienti(); // Ricarica la lista aggiornata
            alert(isEdit ? "Fattura aggiornata!" : "Fattura creata!");
        } else {
            const errorData = await response.json();
            alert("Errore: " + errorData.error);
        }
    } catch (err) {
        console.error("Errore invio dati:", err);
    }
};
    const apriModaleModifica = (f, clienteId) => {
        setModalFattura({
            open: true,
            clienteId: clienteId,
            data: {
                id: f.id,
                numero_fattura: f.numero_fattura,
                data_emissione: f.data_emissione.split('T')[0], // Pulisce la data per l'input date
                tipo_fattura: f.tipo_fattura,
                note: f.note || '',
                righe: f.righe || [] // Carica le righe esistenti!
            }
        });
    };
    const eliminaFattura = async (id, numero) => {
        if (window.confirm(`Sei sicuro di voler eliminare la fattura n° ${numero}?`)) {
            try {
                const response = await fetch(`http://localhost:5000/api/fatture/${id}`, {
                    method: 'DELETE'
                });

                if (response.ok) {
                    alert("Fattura eliminata con successo.");
                    fetchScheda(); // Ricarica la lista per aggiornare la tabella
                } else {
                    const errorData = await response.json();
                    alert("Errore durante l'eliminazione: " + errorData.error);
                }
            } catch (err) {
                console.error("Errore eliminazione:", err);
                alert("Errore di connessione al server.");
            }
        }
    };
    const aggiungiRiga = () => {
        setModalFattura({
            ...modalFattura,
            data: {
                ...modalFattura.data,
                righe: [...modalFattura.data.righe, { descrizione: '', quantita: 1, prezzo_unitario: 0, aliquota_iva: 22 }]
            }
        });
    };

    const rimuoviRiga = (index) => {
        const nuoveRighe = modalFattura.data.righe.filter((_, i) => i !== index);
        setModalFattura({ ...modalFattura, data: { ...modalFattura.data, righe: nuoveRighe } });
    };

    const aggiornaRiga = (index, campo, valore) => {
        const nuoveRighe = [...modalFattura.data.righe];
        nuoveRighe[index][campo] = valore;
        setModalFattura({ ...modalFattura, data: { ...modalFattura.data, righe: nuoveRighe } });
    };

    const calcolaTotali = () => {
        return modalFattura.data.righe.reduce((acc, r) => {
            const imp = Number(r.quantita) * Number(r.prezzo_unitario);
            const iva = imp * (Number(r.aliquota_iva) / 100);
            return {
                imponibile: acc.imponibile + imp,
                iva: acc.iva + iva,
                totale: acc.totale + imp + iva
            };
        }, { imponibile: 0, iva: 0, totale: 0 });
    };
    return (
        <div className="clienti-view">
            <header className="top-bar">
                <h1>👥 Clienti</h1>
                <button className="btn-primary" onClick={() => { setEditingId(null); setFormCliente({ nome: '', telefono: '', email: '', indirizzo: '' }); setIsModalOpen(true); }}>
                    + Nuovo Cliente
                </button>
            </header>
            {/* DASHBOARD COMMERCIALE GLOBALE */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '20px',
                marginBottom: '25px'
            }}>
                <div style={cardStyle}>
                    <span style={labelStyle}>Clienti in Anagrafica</span>
                    <h2 style={{ ...valueStyle, color: '#333' }}>{clienti.length}</h2>
                </div>

                <div style={{ ...cardStyle, borderLeft: '5px solid #1976d2' }}>
                    <span style={labelStyle}>Volume d'Affari Totale</span>
                    <h2 style={{ ...valueStyle, color: '#1976d2' }}>
                        {formatValuta(dashboardGenerale.totalePreventivato)}
                    </h2>
                </div>

                <div style={{ ...cardStyle, borderLeft: '5px solid #4caf50' }}>
                    <span style={labelStyle}>Totale Incassato</span>
                    <h2 style={{ ...valueStyle, color: '#4caf50' }}>
                        {formatValuta(dashboardGenerale.totaleIncassato)}
                    </h2>
                </div>

                <div style={{
                    ...cardStyle,
                    borderLeft: '5px solid',
                    borderColor: totaleSaldoGlobale > 0 ? '#d32f2f' : '#2e7d32',
                    background: totaleSaldoGlobale > 0 ? '#fff5f5' : '#fafffa'
                }}>
                    <span style={labelStyle}>Crediti da Riscuotere</span>
                    <h2 style={{
                        ...valueStyle,
                        color: totaleSaldoGlobale > 0 ? '#d32f2f' : '#2e7d32'
                    }}>
                        {formatValuta(totaleSaldoGlobale)}
                    </h2>
                </div>
            </div>
            <section className="search-section">
                <input
                    type="text"
                    placeholder="Cerca per nome o telefono..."
                    className="search-input"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </section>

            <section className="table-container" style={{ marginTop: '20px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: 'white', boxShadow: '0 2px 10px rgba(0,0,0,0.1)', borderRadius: '8px', overflow: 'hidden' }}>
                    <thead>
                        <tr style={{ background: '#f4f4f4', textAlign: 'left', color: '#555' }}>
                            <th style={{ padding: '15px', cursor: 'pointer' }} onClick={() => handleSort('nome')}>
                                Cliente <SortIcon column="nome" sortConfig={sortConfig} />
                            </th>
                            <th style={{ padding: '15px' }}>Contatti</th>
                            <th>Preventivato</th>
                            <th>Incassato</th>
                            <th>Saldo</th>
                            <th>Stato Pagamenti</th>
                            <th style={{ textAlign: 'right', paddingRight: '15px' }}>Azioni</th>
                        </tr>
                    </thead>
                    <tbody>
                        {clientiOrdinati.map(c => {
                            const isExpanded = expandedClienteId === c.id;
                            const totPreventivato = Number(c.totale_preventivato || 0);
                            const totIncassato = Number(c.totale_incassato || 0);
                            const saldo = totPreventivato - totIncassato;
                            const percentuale = totPreventivato > 0
                                ? Math.min(Math.round((totIncassato / totPreventivato) * 100), 100)
                                : 0;

                            // Colore dinamico per la barra
                            const colorBarra = percentuale === 100 ? '#4caf50' : percentuale > 50 ? '#ff9800' : '#2196f3';

                            return (
                                <React.Fragment key={c.id}>
                                    <tr
                                        onClick={() => setExpandedClienteId(isExpanded ? null : c.id)}
                                        style={{
                                            borderBottom: '1px solid #eee',
                                            cursor: 'pointer',
                                            backgroundColor: isExpanded ? '#f0f7ff' : 'transparent',
                                            borderBottom: isExpanded ? 'none' : '1px solid #eee', // Toglie il bordo se espanso
                                            cursor: 'pointer',
                                            backgroundColor: isExpanded ? '#f8fafd' : 'transparent',
                                            transition: 'all 0.2s ease'
                                        }}
                                        className="row-hover"
                                    >
                                        <td style={{ padding: '15px' }}>
                                            <span style={{ marginRight: '10px' }}>{isExpanded ? '▼' : '▶'}</span>
                                            <strong style={{ fontSize: '1.05rem', color: '#333' }}>{c.nome}</strong>
                                            <div style={{ fontSize: '0.8rem', color: '#777' }}>{c.indirizzo}</div>
                                        </td>
                                        <td style={{ padding: '15px' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', fontSize: '0.85rem' }}>
                                                <span>📞 {c.telefono}</span>
                                                <span style={{ color: '#1976d2' }}>✉️ {c.email}</span>
                                            </div>
                                        </td>
                                        <td style={{ fontWeight: '600' }}>{formatValuta(totPreventivato)}</td>
                                        <td style={{ color: '#2e7d32', fontWeight: '600' }}>{formatValuta(totIncassato)}</td>
                                        <td className={saldo > 0 ? "text-red-600 font-bold" : "text-gray-500"}>
                                            {formatValuta(saldo)}
                                        </td>
                                        <td style={{ width: '220px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <div style={{
                                                    flex: 1,
                                                    backgroundColor: '#e0e0e0',
                                                    borderRadius: '10px',
                                                    height: '8px',
                                                    overflow: 'hidden'
                                                }}>
                                                    <div style={{
                                                        width: `${percentuale}%`,
                                                        backgroundColor: colorBarra,
                                                        height: '100%',
                                                        transition: 'width 0.5s ease'
                                                    }} />
                                                </div>
                                                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', width: '35px' }}>{percentuale}%</span>
                                            </div>
                                            <small style={{ color: saldo > 0 ? '#d32f2f' : '#2e7d32', fontSize: '0.7rem', fontWeight: 'bold' }}>
                                                {saldo > 0 ? `Debito: ${formatValuta(saldo)}` : 'Saldato ✅'}
                                            </small>
                                        </td>
                                        <td style={{ textAlign: 'right', paddingRight: '15px' }}>
                                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '5px' }}>
                                                <button className="btn-icon-alt" onClick={() => onSelezionaCliente(c)} title="Scheda Contabile">📊</button>
                                                <button className="btn-icon-alt" onClick={() => { setFiltroCliente(c.nome); setView('cantieri'); }} title="Vedi Cantieri">🏗️</button>
                                                <button className="btn-icon-alt" onClick={() => apriModifica(c)} title="Modifica Anagrafica">✏️</button>
                                                <button className="btn-icon-alt" onClick={() => eliminaCliente(c.id)} title="Elimina">🗑️</button>
                                            </div>
                                        </td>
                                    </tr>
                                    {/* RIGA ESPANSA: DETTAGLIO FATTURE */}
                                    {isExpanded && (
                                        <tr>
                                            <td colSpan="7" style={{ padding: '0', backgroundColor: '#fcfcfc' }}>
                                                <div style={{
                                                    padding: '25px',
                                                    borderLeft: '4px solid #c2185b',
                                                    margin: '10px',
                                                    background: 'white',
                                                    borderRadius: '8px',
                                                    boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.05)'
                                                }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                                                        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#c2185b' }}>🧾 Fatture di {c.nome}</h3>
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setModalFattura({
                                                                    open: true, data: {
                                                                        id: null, // Fondamentale per far capire a salvaFatturaCompleta che è un nuovo inserimento
                                                                        numero_fattura: '',
                                                                        data_emissione: new Date().toISOString().split('T')[0],
                                                                        tipo_fattura: 'FATTURA',
                                                                        stato_pagamento: 'NON PAGATO',
                                                                        note: '',
                                                                        righe: [{ descrizione: '', quantita: 1, prezzo_unitario: 0, aliquota_iva: 22 }]
                                                                    }
                                                                });
                                                            }}
                                                            style={{ backgroundColor: '#c2185b', color: 'white', border: 'none', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer' }}
                                                        >
                                                            + Nuova Fattura
                                                        </button>
                                                    </div>

                                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                                                        <thead>
                                                            <tr style={{ background: '#fce4ec', textAlign: 'left' }}>
                                                                <th style={{ padding: '10px' }}>N° Fattura</th>
                                                                <th>Data</th>
                                                                <th>Tipo</th>
                                                                <th>Stato</th>
                                                                <th>Totale Lordo</th>
                                                                <th style={{ textAlign: 'right', paddingRight: '15px' }}>Azioni</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {c.fatture && c.fatture.length > 0 ? c.fatture.map(f => (
                                                                <React.Fragment key={f.id}>
                                                                    {/* RIGA SINGOLA FATTURA */}
                                                                    <tr
                                                                        onClick={() => setExpandedFatturaId(expandedFatturaId === f.id ? null : f.id)}
                                                                        style={{
                                                                            borderBottom: '1px solid #eee',
                                                                            cursor: 'pointer',
                                                                            backgroundColor: expandedFatturaId === f.id ? '#fff5f8' : 'transparent'
                                                                        }}
                                                                    >
                                                                        <td style={{ padding: '10px', fontWeight: 'bold' }}>{f.numero_fattura}</td>
                                                                        <td>{new Date(f.data_emissione).toLocaleDateString()}</td>
                                                                        <td><span style={getBadgeFatturaStyle(f.tipo_fattura)}>{f.tipo_fattura}</span></td>
                                                                        <td><span style={getBadgeStyle(f.stato_pagamento)}>{f.stato_pagamento}</span></td>
                                                                        <td style={{ fontWeight: 'bold' }}>{formatValuta(f.totale_lordo)}</td>
                                                                        <td style={{ textAlign: 'right', paddingRight: '15px' }}>
                                                                            <button style={{ background: 'none', border: 'none', cursor: 'pointer', marginRight: '10px' }}>
                                                                                {expandedFatturaId === f.id ? '▲' : '▼'}
                                                                            </button>
                                                                            <button
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    apriModaleModifica(f);
                                                                                }}
                                                                                style={{ background: 'none', border: 'none', cursor: 'pointer', marginRight: '5px' }}
                                                                                title="Modifica"
                                                                            >
                                                                                ✏️
                                                                            </button>
                                                                            <button
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    eliminaFattura(f.id, f.numero_fattura);
                                                                                }}
                                                                                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                                                                                title="Elimina"
                                                                            >
                                                                                🗑️
                                                                            </button>
                                                                        </td>
                                                                    </tr>

                                                                    {/* DETTAGLIO RIGHE DELLA FATTURA (Sotto-espansione) */}
                                                                    {expandedFatturaId === f.id && (
                                                                        <tr key={`detail-${f.id}`}>
                                                                            <td colSpan="6" style={{ padding: '0', backgroundColor: '#fafafa' }}>
                                                                                <div style={{ padding: '20px', borderLeft: '4px solid #c2185b', backgroundColor: '#f9f9f9' }}>
                                                                                    <h4 style={{ margin: '0 0 15px 0', color: '#c2185b', display: 'flex', alignItems: 'center' }}>
                                                                                        <span style={{ marginRight: '8px' }}>🔍</span> Dettaglio Documento
                                                                                    </h4>

                                                                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', backgroundColor: 'white', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                                                                        <thead>
                                                                                            <tr style={{ textAlign: 'left', background: '#f5f5f5', borderBottom: '2px solid #ddd' }}>
                                                                                                <th style={{ padding: '10px' }}>Descrizione</th>
                                                                                                <th style={{ width: '80px' }}>Q.tà</th>
                                                                                                <th style={{ width: '120px' }}>Prezzo Un.</th>
                                                                                                <th style={{ width: '80px' }}>IVA</th>
                                                                                                <th style={{ textAlign: 'right', paddingRight: '10px', width: '120px' }}>Totale</th>
                                                                                            </tr>
                                                                                        </thead>
                                                                                        <tbody>
                                                                                            {f.righe && f.righe.map((r, idx) => {
                                                                                                // Calcolo il totale della riga comprensivo di IVA per ogni articolo
                                                                                                const imponibileRiga = Number(r.quantita || 0) * Number(r.prezzo_unitario || 0);
                                                                                                const totaleRigaIvato = imponibileRiga * (1 + Number(r.aliquota_iva || 0) / 100);

                                                                                                return (
                                                                                                    <tr key={idx} style={{ borderBottom: '1px solid #eee' }}>
                                                                                                        <td style={{ padding: '10px' }}>{r.descrizione}</td>
                                                                                                        <td>{r.quantita}</td>
                                                                                                        <td>{formatValuta(r.prezzo_unitario)}</td>
                                                                                                        <td>{r.aliquota_iva}%</td>
                                                                                                        <td style={{ textAlign: 'right', paddingRight: '10px', fontWeight: '500' }}>
                                                                                                            {formatValuta(totaleRigaIvato)}
                                                                                                        </td>
                                                                                                    </tr>
                                                                                                );
                                                                                            })}
                                                                                        </tbody>
                                                                                        {/* FOOTER DELLA TABELLA INTERNA PER I TOTALI */}
                                                                                        <tfoot>
                                                                                            <tr>
                                                                                                <td colSpan="3" style={{ padding: '10px' }}>
                                                                                                    {f.note && (
                                                                                                        <div style={{ padding: '10px', background: '#fff9c4', borderRadius: '4px', border: '1px solid #fbc02d', fontSize: '12px' }}>
                                                                                                            <strong>Note:</strong> {f.note}
                                                                                                        </div>
                                                                                                    )}
                                                                                                </td>
                                                                                                <td colSpan="2" style={{ padding: '10px 0' }}>
                                                                                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', paddingRight: '10px', gap: '5px' }}>
                                                                                                        <div style={{ fontSize: '12px', color: '#666' }}>
                                                                                                            Imponibile: <strong>{formatValuta(f.imponibile_totale)}</strong>
                                                                                                        </div>
                                                                                                        <div style={{ fontSize: '12px', color: '#666' }}>
                                                                                                            IVA: <strong>{formatValuta(f.iva_totale)}</strong>
                                                                                                        </div>
                                                                                                        <div style={{ fontSize: '16px', color: '#c2185b', borderTop: '1px solid #ddd', paddingTop: '5px', marginTop: '5px' }}>
                                                                                                            Totale: <strong>{formatValuta(f.totale_lordo)}</strong>
                                                                                                        </div>
                                                                                                    </div>
                                                                                                </td>
                                                                                            </tr>
                                                                                        </tfoot>
                                                                                    </table>
                                                                                </div>
                                                                            </td>
                                                                        </tr>
                                                                    )}
                                                                </React.Fragment>
                                                            )) : (
                                                                <tr><td colSpan="6" style={{ padding: '20px', textAlign: 'center', color: '#999' }}>Nessuna fattura trovata.</td></tr>
                                                            )}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </section>

            {isModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h2>{editingId ? 'Modifica Cliente' : 'Nuovo Cliente'}</h2>
                        <form onSubmit={salvaCliente}>
                            <div className="form-group">
                                <label>Nome e Cognome</label>
                                <input
                                    required
                                    // Aggiunto || '' per evitare 'null' dal DB
                                    value={formCliente.nome || ''}
                                    onChange={e => setFormCliente({ ...formCliente, nome: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label>Telefono</label>
                                <input
                                    // Se non è obbligatorio nel DB, togli 'required' o lascialo se lo vuoi forzare
                                    value={formCliente.telefono || ''}
                                    onChange={e => setFormCliente({ ...formCliente, telefono: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label>Email</label>
                                <input
                                    type="email"
                                    value={formCliente.email || ''}
                                    onChange={e => setFormCliente({ ...formCliente, email: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label>Indirizzo Predefinito</label>
                                <input
                                    value={formCliente.indirizzo || ''}
                                    onChange={e => setFormCliente({ ...formCliente, indirizzo: e.target.value })}
                                />
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>Annulla</button>
                                <button type="submit" className="btn-primary">Salva Cliente</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {modalFattura.open && (
                <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', width: '90%', maxWidth: '900px', maxHeight: '90vh', overflowY: 'auto' }}>
                        <h3>{modalFattura.data.id ? 'Modifica Fattura' : 'Nuova Fattura Dettagliata'}</h3>

                        {/* Testata Fattura */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '15px', marginBottom: '20px' }}>
                            <input type="text" placeholder="N° Fattura" value={modalFattura.data.numero_fattura} onChange={e => setModalFattura({ ...modalFattura, data: { ...modalFattura.data, numero_fattura: e.target.value } })} />
                            <input type="date" value={modalFattura.data.data_emissione} onChange={e => setModalFattura({ ...modalFattura, data: { ...modalFattura.data, data_emissione: e.target.value } })} />
                            <select value={modalFattura.data.tipo_fattura} onChange={e => setModalFattura({ ...modalFattura, data: { ...modalFattura.data, tipo_fattura: e.target.value } })}>
                                <option value="FATTURA">Fattura</option>
                                <option value="PROFORMA">Proforma</option>
                                <option value="NOTA_CREDITO">Nota di Credito</option>
                            </select>
                        </div>

                        {/* Tabella Righe */}
                        <table style={{ width: '100%', marginBottom: '10px' }}>
                            <thead>
                                <tr>
                                    <th>Descrizione</th>
                                    <th width="80">Qtà</th>
                                    <th width="120">Prezzo Un.</th>
                                    <th width="80">IVA %</th>
                                    <th width="100">Totale</th>
                                    <th width="40"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {modalFattura.data.righe.map((r, i) => (
                                    <tr key={i}>
                                        <td><input style={{ width: '100%' }} value={r.descrizione} onChange={e => aggiornaRiga(i, 'descrizione', e.target.value)} /></td>
                                        <td><input type="number" style={{ width: '100%' }} value={r.quantita} onChange={e => aggiornaRiga(i, 'quantita', e.target.value)} /></td>
                                        <td><input type="number" style={{ width: '100%' }} value={r.prezzo_unitario} onChange={e => aggiornaRiga(i, 'prezzo_unitario', e.target.value)} /></td>
                                        <td><input type="number" style={{ width: '100%' }} value={r.aliquota_iva} onChange={e => aggiornaRiga(i, 'aliquota_iva', e.target.value)} /></td>
                                        <td style={{ textAlign: 'right' }}>{(r.quantita * r.prezzo_unitario * (1 + r.aliquota_iva / 100)).toFixed(2)}€</td>
                                        <td>
                                            <button
                                                onClick={() => rimuoviRiga(i)}
                                                style={{ background: 'none', border: 'none', color: '#c62828', cursor: 'pointer', fontSize: '1.2rem' }}
                                                title="Rimuovi riga"
                                            >
                                                &times;
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        <button onClick={aggiungiRiga}>+ Aggiungi Riga</button>

                        {/* Riepilogo Finali */}
                        <div style={{ marginTop: '20px', textAlign: 'right', borderTop: '2px solid #eee', paddingTop: '10px' }}>
                            <p>Imponibile: {calcolaTotali().imponibile.toFixed(2)}€</p>
                            <p>IVA: {calcolaTotali().iva.toFixed(2)}€</p>
                            <h3 style={{ color: '#c2185b' }}>Totale Lordo: {calcolaTotali().totale.toFixed(2)}€</h3>
                        </div>
                        <label style={{ display: 'block', marginTop: '15px' }}>
                            Note Interne / Note Fattura:
                            <textarea
                                style={{ width: '100%', height: '60px', marginTop: '5px', padding: '8px' }}
                                value={modalFattura.data.note}
                                onChange={e => setModalFattura({ ...modalFattura, data: { ...modalFattura.data, note: e.target.value } })}
                            />
                        </label>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
                            <button onClick={() => setModalFattura({ ...modalFattura, open: false })}>Annulla</button>
                            <button onClick={salvaFatturaCompleta} style={{ background: '#c2185b', color: 'white' }}>Salva Fattura</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
const cardStyle = {
    background: 'white',
    padding: '20px',
    borderRadius: '10px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center'
};

const labelStyle = {
    fontSize: '0.75rem',
    color: '#777',
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: '0.5px'
};

const valueStyle = {
    margin: '8px 0 0 0',
    fontSize: '1.6rem',
    fontWeight: '800'
};