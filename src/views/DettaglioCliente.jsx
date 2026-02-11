import React, { useState, useEffect } from 'react';
import { formatValuta, getBadgeFatturaStyle } from '../utils/formattatori';
export default function DettaglioCliente({ cliente, onBack }) {
    const [lavori, setLavori] = useState([]);
    const [loading, setLoading] = useState(true);
    const [expandedRow, setExpandedRow] = useState(null);
    const oggi = new Date().toISOString().split('T')[0];
    const [fatture, setFatture] = useState([]);
    const [expandedFatturaId, setExpandedFatturaId] = useState(null);
    const getBadgeStyle = (stato) => {
        switch (stato) {
            case 'PAGATO':
                return { backgroundColor: '#d4edda', color: '#155724', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold' };
            case 'NON PAGATO':
            case 'NON_PAGATO':
                return { backgroundColor: '#f8d7da', color: '#721c24', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold' };
            default:
                return { backgroundColor: '#fff3cd', color: '#856404', padding: '4px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold' };
        }
    };
    // STATI MODALI
    const [modalLavoro, setModalLavoro] = useState({
        open: false,
        editId: null, // Se c'è un ID, siamo in modifica
        data: { descrizione: '', importo_preventivato: 0, data_inizio: '' }
    });

    const [modalAcconto, setModalAcconto] = useState({
        open: false,
        editId: null,
        lavoroId: null,
        data: { importo_versato: 0, note: '', data_pagamento: '', data_scadenza: '' }
    });
    // Calcoli per il riepilogo generale
    const totalePreventivato = lavori.reduce((acc, l) => acc + Number(l.importo_preventivato), 0);
    const totaleVersato = lavori.reduce((acc, l) => {
        const versamentiLavoro = l.versamenti.reduce((a, v) => a + Number(v.importo_versato), 0);
        return acc + versamentiLavoro;
    }, 0);
    const totaleSaldo = totalePreventivato - totaleVersato;

    // Contatori di stato
    const numLavori = lavori.length;
    const lavoriSaldati = lavori.filter(l => {
        const pagato = l.versamenti.reduce((a, v) => a + Number(v.importo_versato), 0);
        return pagato >= l.importo_preventivato && l.importo_preventivato > 0;
    }).length;
    const lavoriInAttesa = numLavori - lavoriSaldati;
    const [modalFattura, setModalFattura] = useState({
        open: false,
        data: {
            numero_fattura: '',
            data_emissione: new Date().toISOString().split('T')[0],
            tipo_fattura: 'FATTURA',
            stato_pagamento: 'NON PAGATO',
            note: '',
            righe: [
                { descrizione: '', quantita: 1, prezzo_unitario: 0, aliquota_iva: 22 }
            ]
        }
    });

    const fetchScheda = async () => {
        setLoading(true);
        try {
            // Chiamata parallela per ottimizzare i tempi di caricamento
            // const response = await fetch(`http://localhost:5000/api/clienti/${cliente.id}/scheda`);
            const [resLavori, resFatture] = await Promise.all([
                fetch(`http://localhost:5000/api/clienti/${cliente.id}/scheda`),
                fetch(`http://localhost:5000/api/fatture?cliente_id=${cliente.id}`)
            ]);

            if (resLavori.ok && resFatture.ok) {
                const datiLavori = await resLavori.json();
                const datiFatture = await resFatture.json();

                setLavori(datiLavori);
                setFatture(datiFatture);
            }
        } catch (err) {
            console.error("Errore nel caricamento dati:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchScheda(); }, [cliente.id]);

    const toggleRow = (id) => setExpandedRow(expandedRow === id ? null : id);

    // SALVATAGGIO NUOVO LAVORO
    const salvaLavoro = async (e) => {
        e.preventDefault();
        const isEdit = modalLavoro.editId !== null;
        const url = isEdit ? `http://localhost:5000/api/lavori/${modalLavoro.editId}` : 'http://localhost:5000/api/lavori';
        const method = isEdit ? 'PUT' : 'POST';

        try {
            const res = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...modalLavoro.data, cliente_id: cliente.id })
            });
            if (res.ok) {
                setModalLavoro({ open: false, editId: null, data: { descrizione: '', importo_preventivato: 0, data_inizio: oggi } });
                fetchScheda();
            }
        } catch (err) { alert("Errore nel salvataggio lavoro"); }
    };
    const eliminaLavoro = async (id) => {
        if (window.confirm("Sei sicuro di voler eliminare questo lavoro? Verranno eliminati anche tutti i versamenti collegati!")) {
            try {
                const res = await fetch(`http://localhost:5000/api/lavori/${id}`, {
                    method: 'DELETE'
                });
                if (res.ok) {
                    fetchScheda(); // Ricarica la tabella
                }
            } catch (err) {
                alert("Errore durante l'eliminazione");
            }
        }
    };
    // SALVATAGGIO NUOVO ACCONTO
    const salvaAcconto = async (e) => {
        e.preventDefault();
        const isEdit = modalAcconto.editId !== null;
        const url = isEdit ? `http://localhost:5000/api/pagamenti-lavori/${modalAcconto.editId}` : 'http://localhost:5000/api/pagamenti-lavori';
        const method = isEdit ? 'PUT' : 'POST';
        // 1. Trova il lavoro specifico a cui stiamo aggiungendo l'acconto
        const lavoroCorrente = lavori.find(l => l.id === modalAcconto.lavoroId);

        // 2. Calcola quanto è già stato versato
        const giàVersato = lavoroCorrente.versamenti.reduce((acc, v) => acc + Number(v.importo_versato), 0);

        // 3. Calcola il saldo rimanente
        const saldoRimanente = lavoroCorrente.importo_preventivato - giàVersato;

        // 4. Esegui il controllo
        if (Number(modalAcconto.data.importo_versato) > saldoRimanente) {
            alert(`Attenzione: l'importo inserito (${formatValuta(modalAcconto.data.importo_versato)}) supera il saldo rimanente (${formatValuta(saldoRimanente)})!`);
            return; // Blocca l'esecuzione ed evita l'invio al database
        }
        try {
            const res = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...modalAcconto.data, lavoro_id: modalAcconto.lavoroId })
            });
            if (res.ok) {
                setModalAcconto({ open: false, editId: null, lavoroId: null, data: { importo_versato: 0, note: '', data_pagamento: oggi, data_scadenza: oggi } });
                fetchScheda();
            }
        } catch (err) { alert("Errore salvataggio acconto"); }
    };
    const eliminaAcconto = async (id) => {
        if (window.confirm("Sei sicuro di voler eliminare questo acconto?")) {
            try {
                const res = await fetch(`http://localhost:5000/api/pagamenti-lavori/${id}`, {
                    method: 'DELETE'
                });
                if (res.ok) fetchScheda(); // Aggiorna i dati
            } catch (err) {
                alert("Errore nell'eliminazione dell'acconto");
            }
        }
    };
    const apriModificaLavoro = (lavoro) => {
        setModalLavoro({
            open: true,
            editId: lavoro.id,
            data: {
                descrizione: lavoro.descrizione || '',
                importo_preventivato: lavoro.importo_preventivato || 0,
                data_inizio: lavoro.data_inizio ? lavoro.data_inizio.split('T')[0] : ''
            }
        });
    };

    const apriModificaAcconto = (acconto, lavoroId) => {
        setModalAcconto({
            open: true,
            editId: acconto.id,
            lavoroId: lavoroId,
            data: {
                importo_versato: acconto.importo_versato,
                note: acconto.note,
                data_pagamento: acconto.data_pagamento ? acconto.data_pagamento.split('T')[0] : '',
                data_scadenza: acconto.data_scadenza ? acconto.data_scadenza.split('T')[0] : ''
            }
        });
    };
    const apriModaleModifica = (fattura) => {
        setModalFattura({
            open: true,
            data: {
                id: fattura.id, // Importante per l'UPDATE
                numero_fattura: fattura.numero_fattura,
                data_emissione: fattura.data_emissione.split('T')[0], // Formatta data per l'input date
                tipo_fattura: fattura.tipo_fattura,
                stato_pagamento: fattura.stato_pagamento,
                note: fattura.note || '',
                righe: fattura.righe.map(r => ({
                    descrizione: r.descrizione,
                    quantita: r.quantita,
                    prezzo_unitario: r.prezzo_unitario,
                    aliquota_iva: r.aliquota_iva
                }))
            }
        });
    };
    const salvaFatturaCompleta = async () => {
        try {
            const totali = calcolaTotali();
            console.log("Totali calcolati:", totali);

            // Controlliamo se stiamo modificando (esiste un ID) o creando
            const isModifica = !!modalFattura.data.id;
            const url = isModifica
                ? `http://localhost:5000/api/fatture/${modalFattura.data.id}`
                : 'http://localhost:5000/api/fatture';

            const method = isModifica ? 'PUT' : 'POST';

            const payload = {
                ...modalFattura.data,
                cliente_id: cliente.id,
                imponibile_totale: totali.imponibile,
                iva_totale: totali.iva,
                totale_lordo: totali.totale,
                righe: modalFattura.data.righe
            };

            console.log(`${method} verso ${url} con payload:`, payload);

            const response = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            // Gestione sicura del JSON
            let result;
            const text = await response.text();
            try {
                result = JSON.parse(text);
            } catch (e) {
                result = { error: text };
            }

            if (response.ok) {
                setModalFattura({ ...modalFattura, open: false });
                fetchScheda(); // Ricarica la lista fatture per vedere le modifiche
                alert(isModifica ? "Fattura aggiornata correttamente!" : "Fattura salvata correttamente!");
            } else {
                alert("Errore dal Server: " + (result.error || "Errore sconosciuto"));
            }
        } catch (err) {
            console.error("ERRORE DETTAGLIATO FRONTEND:", err);
            alert("Errore nel codice: " + err.message);
        }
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

    const aggiornaRiga = (index, campo, valore) => {
        const nuoveRighe = [...modalFattura.data.righe];
        nuoveRighe[index][campo] = valore;
        setModalFattura({
            ...modalFattura,
            data: { ...modalFattura.data, righe: nuoveRighe }
        });
    };

    // Calcolo totali automatici
    const calcolaTotali = () => {
        const righe = modalFattura.data.righe || [];
        const imponibile = righe.reduce((acc, r) => acc + (Number(r.quantita || 0) * Number(r.prezzo_unitario || 0)), 0);
        const iva = righe.reduce((acc, r) => acc + (Number(r.quantita || 0) * Number(r.prezzo_unitario || 0) * (Number(r.aliquota_iva || 0) / 100)), 0);
        const totale = imponibile + iva;
        return { imponibile, iva, totale };
    };
    const rimuoviRiga = (index) => {
        // Impediamo di rimuovere l'ultima riga rimasta
        if (modalFattura.data.righe.length > 1) {
            const nuoveRighe = modalFattura.data.righe.filter((_, i) => i !== index);
            setModalFattura({
                ...modalFattura,
                data: { ...modalFattura.data, righe: nuoveRighe }
            });
        } else {
            alert("La fattura deve avere almeno una riga.");
        }
    };
    if (loading) return <div className="p-4">Caricamento in corso...</div>;

    return (
        <div style={{ padding: '20px', fontFamily: 'sans-serif' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
                <button onClick={onBack} style={{ cursor: 'pointer' }}>⬅️ Torna Indietro</button>
                <h2 style={{ margin: 0 }}>Scheda Contabile: {cliente.nome}</h2>
                <button
                    onClick={() => setModalLavoro({
                        ...modalLavoro,
                        open: true,
                        editId: null, // Reset se era in modifica
                        data: {
                            descrizione: '',
                            importo_preventivato: 0,
                            data_inizio: oggi // <--- Imposta data corrente
                        }
                    })}
                    style={{ backgroundColor: '#1976d2', color: 'white', border: 'none', padding: '10px 15px', borderRadius: '5px' }}
                >
                    + Nuovo Lavoro
                </button>
            </header>
            {/* RIEPILOGO GENERALE */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '30px' }}>

                {/* Card Contabilità */}
                <div style={{ ...summaryCardStyle, borderLeftColor: '#1976d2' }}>
                    <span style={labelStyle}>Totale Preventivi</span>
                    <h3 style={valueStyle}>{formatValuta(totalePreventivato)}</h3>
                </div>

                <div style={{ ...summaryCardStyle, borderLeftColor: '#4caf50' }}>
                    <span style={labelStyle}>Totale Incassato</span>
                    <h3 style={{ ...valueStyle, color: '#4caf50' }}>{formatValuta(totaleVersato)}</h3>
                </div>

                <div style={{ ...summaryCardStyle, borderLeftColor: totaleSaldo > 0 ? '#d32f2f' : '#2e7d32' }}>
                    <span style={labelStyle}>Saldo Rimanente</span>
                    <h3 style={{ ...valueStyle, color: totaleSaldo > 0 ? '#d32f2f' : '#2e7d32' }}>
                        {formatValuta(totaleSaldo)}
                    </h3>
                </div>

                {/* Card Stato Lavori */}
                <div style={{ ...summaryCardStyle, borderLeftColor: '#ff9800', background: '#fffef0' }}>
                    <span style={labelStyle}>Stato Lavori</span>
                    <div style={{ marginTop: '5px' }}>
                        <div style={{ fontSize: '0.9rem', fontWeight: 'bold' }}>
                            📂 Totali: {numLavori}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#2e7d32' }}>
                            ✅ Saldati: {lavoriSaldati}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#d32f2f' }}>
                            ⏳ In attesa: {lavoriInAttesa}
                        </div>
                    </div>
                </div>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: 'white', boxShadow: '0 2px 10px rgba(0,0,0,0.1)' }}>
                <thead>
                    <tr style={{ background: '#f4f4f4', textAlign: 'left' }}>
                        <th style={{ padding: '15px', width: '30px' }}></th>
                        <th style={{ padding: '15px' }}>Descrizione Lavoro</th>
                        <th>Data Inizio</th>
                        <th>Preventivato</th>
                        <th>Tot. Versato</th>
                        <th>Saldo</th>
                        <th style={{ textAlign: 'right', paddingRight: '15px' }}>Azioni</th>
                    </tr>
                </thead>
                <tbody>
                    {lavori.map(lavoro => {
                        const totVersato = lavoro.versamenti.reduce((acc, v) => acc + Number(v.importo_versato), 0);
                        const saldo = lavoro.importo_preventivato - totVersato;
                        // Calcolo percentuale (evitiamo divisione per zero)
                        const percentuale = lavoro.importo_preventivato > 0
                            ? Math.min(Math.round((totVersato / lavoro.importo_preventivato) * 100), 100)
                            : 0;
                        // Colore dinamico della barra
                        const colorBarra = percentuale === 100 ? '#4caf50' : percentuale > 50 ? '#ff9800' : '#2196f3';
                        return (
                            <React.Fragment key={lavoro.id}>
                                <tr
                                    onClick={() => toggleRow(lavoro.id)}
                                    style={{
                                        borderBottom: '1px solid #eee',
                                        cursor: 'pointer',
                                        backgroundColor: expandedRow === lavoro.id ? '#f0f7ff' : 'transparent',
                                        transition: 'background 0.2s'
                                    }}
                                >
                                    <td style={{ padding: '15px' }}>{expandedRow === lavoro.id ? '▼' : '▶'}</td>
                                    <td style={{ fontWeight: 'bold' }}>{lavoro.descrizione}</td>
                                    <td style={{ fontSize: '0.9rem', color: '#666' }}>
                                        {lavoro.data_inizio ? new Date(lavoro.data_inizio).toLocaleDateString() : '-'}
                                    </td>
                                    <td>{formatValuta(lavoro.importo_preventivato)}</td>
                                    <td style={{ color: 'green' }}>{formatValuta(totVersato)}</td>
                                    <td style={{ width: '200px' }}>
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
                                                    transition: 'width 0.5s ease-in-out'
                                                }} />
                                            </div>
                                            <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#666', width: '35px' }}>
                                                {percentuale}%
                                            </span>
                                        </div>
                                        <small style={{ color: saldo > 0 ? '#d32f2f' : '#2e7d32', fontSize: '0.75rem' }}>
                                            {saldo > 0 ? `Mancano ${formatValuta(saldo)}` : 'Saldato! ✅'}
                                        </small>
                                    </td>

                                    <td style={{ textAlign: 'right', paddingRight: '15px' }}>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); apriModificaLavoro(lavoro); }}
                                            style={{
                                                backgroundColor: '#0288d1', // Un arancione più moderno o #0288d1 per il blu
                                                color: 'white',
                                                border: 'none',
                                                padding: '6px 10px',
                                                borderRadius: '4px',
                                                cursor: 'pointer',
                                                marginRight: '5px',
                                                fontSize: '14px'
                                            }}
                                            title="Modifica Lavoro"
                                        >
                                            ✏️
                                        </button>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setModalAcconto({
                                                    open: true,
                                                    editId: null,
                                                    lavoroId: lavoro.id,
                                                    data: { importo_versato: 0, note: '', data_pagamento: oggi, data_scadenza: oggi }
                                                });
                                            }}
                                            style={{
                                                backgroundColor: '#4caf50',
                                                color: 'white',
                                                border: 'none',
                                                padding: '6px 12px',
                                                borderRadius: '4px',
                                                cursor: 'pointer',
                                                fontWeight: 'bold'
                                            }}
                                        >
                                            + Acconto
                                        </button>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); eliminaLavoro(lavoro.id); }}
                                            style={{
                                                backgroundColor: '#d32f2f',
                                                color: 'white',
                                                border: 'none',
                                                padding: '6px 10px',
                                                borderRadius: '4px',
                                                cursor: 'pointer',
                                                fontSize: '14px'
                                            }}
                                            title="Elimina Lavoro"
                                        >
                                            🗑️
                                        </button>
                                    </td>
                                </tr>

                                {expandedRow === lavoro.id && (
                                    <tr>
                                        <td colSpan="6" style={{ background: '#f9f9f9', padding: '20px' }}>
                                            <div style={{ borderLeft: '4px solid #1976d2', paddingLeft: '20px' }}>
                                                <h4 style={{ margin: '0 0 10px 0' }}>Storico Versamenti</h4>
                                                {lavoro.versamenti.length > 0 ? (
                                                    <table style={{ width: '100%', fontSize: '0.9rem' }}>
                                                        <thead style={{ color: '#666' }}>
                                                            <tr>
                                                                <th>Data</th>
                                                                <th>Scadenza</th>
                                                                <th>Importo</th>
                                                                <th>Note</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {lavoro.versamenti.map(v => (
                                                                <tr key={v.id}>
                                                                    <td>{new Date(v.data_pagamento).toLocaleDateString()}</td>
                                                                    <td style={{ color: (v.data_scadenza && new Date(v.data_scadenza) < new Date() && !v.pagato) ? 'red' : 'inherit' }}>
                                                                        {v.data_scadenza ? new Date(v.data_scadenza).toLocaleDateString() : '-'}
                                                                    </td>
                                                                    <td style={{ fontWeight: 'bold' }}>{formatValuta(v.importo_versato)}</td>
                                                                    <td>{v.note || '-'}</td>
                                                                    <td style={{ textAlign: 'center', minWidth: '80px' }}>
                                                                        {/* TASTO EDIT ACCONTO */}
                                                                        <button
                                                                            onClick={() => apriModificaAcconto(v, lavoro.id)}
                                                                            style={{
                                                                                background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', marginRight: '8px'
                                                                            }}
                                                                            title="Modifica"
                                                                        >
                                                                            ✏️
                                                                        </button>
                                                                        {/* TASTO ELIMINA ACCONTO */}
                                                                        <button
                                                                            onClick={() => eliminaAcconto(v.id)}
                                                                            style={{
                                                                                background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px'
                                                                            }}
                                                                            title="Elimina"
                                                                        >
                                                                            🗑️
                                                                        </button>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                ) : <p style={{ color: '#888', fontStyle: 'italic' }}>Nessun versamento registrato</p>}
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </React.Fragment>
                        );
                    })}
                </tbody>
            </table>
            {/* SEZIONE FATTURE */}
            <div style={{ marginTop: '40px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                    <h3 style={{ margin: 0 }}>🧾 Fatture Associate</h3>
                    <button
                        onClick={() => setModalFattura({
                            open: true,
                            data: {
                                id: null, // Fondamentale per far capire a salvaFatturaCompleta che è un nuovo inserimento
                                numero_fattura: '',
                                data_emissione: new Date().toISOString().split('T')[0],
                                tipo_fattura: 'FATTURA',
                                stato_pagamento: 'NON PAGATO',
                                note: '',
                                righe: [{ descrizione: '', quantita: 1, prezzo_unitario: 0, aliquota_iva: 22 }]
                            }
                        })}
                        style={{
                            backgroundColor: '#c2185b',
                            color: 'white',
                            border: 'none',
                            padding: '10px 15px',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontWeight: 'bold'
                        }}
                    >
                        + Nuova Fattura
                    </button>
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: 'white', borderRadius: '8px', overflow: 'hidden' }}>
                    <thead>
                        <tr style={{ background: '#fce4ec', textAlign: 'left' }}>
                            <th style={{ padding: '12px' }}>N° Fattura</th>
                            <th>Data</th>
                            <th>Tipo</th>
                            <th>Stato</th>
                            <th>Totale Lordo</th>
                            <th style={{ textAlign: 'right', paddingRight: '12px' }}>Azioni</th>
                        </tr>
                    </thead>
                    <tbody>
                        {fatture.length > 0 ? fatture.map(f => (
                            <React.Fragment key={f.id}>
                                {/* RIGA PRINCIPALE */}
                                <tr
                                    onClick={() => setExpandedFatturaId(expandedFatturaId === f.id ? null : f.id)}
                                    style={{
                                        borderBottom: '1px solid #eee',
                                        cursor: 'pointer',
                                        backgroundColor: expandedFatturaId === f.id ? '#fdf2f5' : 'transparent',
                                        transition: 'background-color 0.2s'
                                    }}
                                >
                                    <td style={{ padding: '12px', fontWeight: 'bold' }}>{f.numero_fattura}</td>
                                    <td>{new Date(f.data_emissione).toLocaleDateString()}</td>
                                    <td><span style={getBadgeFatturaStyle(f.tipo_fattura)}>{f.tipo_fattura}</span></td>
                                    <td>
                                        <span style={getBadgeStyle(f.stato_pagamento)}>
                                            {f.stato_pagamento}
                                        </span>
                                    </td>
                                    <td style={{ fontWeight: 'bold' }}>{formatValuta(f.totale_lordo)}</td>
                                    <td style={{ textAlign: 'right', paddingRight: '12px' }}>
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
                                        <button
                                            onClick={(e) => { e.stopPropagation(); /* Qui andrà la funzione stampa */ }}
                                            style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                                        >
                                            🖨️
                                        </button>
                                    </td>
                                </tr>

                                {/* RIGA DETTAGLIO */}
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
                            <tr><td colSpan="6" style={{ padding: '40px', textAlign: 'center', color: '#888' }}>📭 Nessuna fattura emessa per questo cliente.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
            {/* MODALE NUOVO LAVORO */}
            {modalLavoro.open && (
                <div className="modal-overlay" style={modalStyles.overlay}>
                    <form onSubmit={salvaLavoro} style={modalStyles.content}>
                        <h3>➕ Nuovo Lavoro / Preventivo</h3>
                        <label>Data Inizio Lavoro</label>
                        <input
                            type="date"
                            style={modalStyles.input}
                            value={modalLavoro.data.data_inizio}
                            onChange={e => setModalLavoro({ ...modalLavoro, data: { ...modalLavoro.data, data_inizio: e.target.value } })}
                        />
                        <label>Descrizione</label>
                        <input
                            type="text"
                            required
                            style={modalStyles.input}
                            value={modalLavoro.data.descrizione} // AGGIUNTO
                            onChange={e => setModalLavoro({ ...modalLavoro, data: { ...modalLavoro.data, descrizione: e.target.value } })}
                        />
                        <label>Importo Preventivato (€)</label>
                        <input
                            type="number"
                            step="0.01"
                            required
                            style={modalStyles.input}
                            value={modalLavoro.data.importo_preventivato} // AGGIUNTO
                            onChange={e => setModalLavoro({ ...modalLavoro, data: { ...modalLavoro.data, importo_preventivato: e.target.value } })}
                        />
                        <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                            <button type="submit" style={modalStyles.btnSave}>Salva Lavoro</button>
                            <button type="button" onClick={() => setModalLavoro({
                                open: false,
                                editId: null,
                                data: { descrizione: '', importo_preventivato: 0, data_inizio: '' }
                            })}>
                                Annulla
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* MODALE NUOVO ACCONTO */}
            {modalAcconto.open && (
                <div className="modal-overlay" style={modalStyles.overlay}>
                    <form onSubmit={salvaAcconto} style={modalStyles.content}>
                        <h3>💰 Registra Acconto</h3>
                        <label>Data Versamento (se già pagato)</label>
                        <input
                            type="date"
                            style={modalStyles.input}
                            value={modalAcconto.data.data_pagamento}
                            onChange={e => setModalAcconto({ ...modalAcconto, data: { ...modalAcconto.data, data_pagamento: e.target.value } })}
                        />

                        <label>Data Scadenza (se da pagare)</label>
                        <input
                            type="date"
                            style={modalStyles.input}
                            value={modalAcconto.data.data_scadenza}
                            onChange={e => setModalAcconto({ ...modalAcconto, data: { ...modalAcconto.data, data_scadenza: e.target.value } })}
                        />
                        <label>Importo Versato (€)</label>
                        <input
                            type="number"
                            step="0.01"
                            required
                            style={modalStyles.input}
                            value={modalAcconto.data.importo_versato} // AGGIUNTO
                            onChange={e => setModalAcconto({ ...modalAcconto, data: { ...modalAcconto.data, importo_versato: e.target.value } })}
                        />
                        <label>Note (Metodo, Rif. Fattura, ecc.)</label>
                        <input
                            type="text"
                            style={modalStyles.input}
                            value={modalAcconto.data.note} // AGGIUNTO
                            onChange={e => setModalAcconto({ ...modalAcconto, data: { ...modalAcconto.data, note: e.target.value } })}
                        />
                        <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                            <button type="submit" style={modalStyles.btnSave}>Conferma Versamento</button>

                            <button type="button" onClick={() => setModalAcconto({
                                open: false,
                                editId: null,
                                data: { importo_versato: 0, note: '', data_pagamento: '', data_scadenza: '' }
                            })}>
                                Annulla
                            </button>
                        </div>
                    </form>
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

const modalStyles = {
    overlay: { position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 },
    content: { background: 'white', padding: '25px', borderRadius: '10px', width: '400px', display: 'flex', flexDirection: 'column' },
    input: { padding: '10px', marginBottom: '15px', borderRadius: '5px', border: '1px solid #ccc' },
    btnSave: { padding: '10px', background: '#1976d2', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', flex: 1 },
    btnCancel: { padding: '10px', background: '#eee', border: 'none', borderRadius: '5px', cursor: 'pointer', flex: 1 }
};
const summaryCardStyle = {
    background: 'white',
    padding: '15px 20px',
    borderRadius: '8px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
    borderLeft: '5px solid #1976d2',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center'
};

const labelStyle = { fontSize: '0.85rem', color: '#666', fontWeight: '500', textTransform: 'uppercase' };
const valueStyle = { margin: '5px 0 0 0', fontSize: '1.4rem', color: '#1976d2' };