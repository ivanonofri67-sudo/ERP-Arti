import React, { useState, useEffect } from 'react';

export default function Fatturazione() {
    const [clienti, setClienti] = useState([]);
    const oggi = new Date().toISOString().split('T')[0];

    const [nuovaFattura, setNuovaFattura] = useState({
        cliente_id: '',
        numero_fattura: '',
        data_emissione: oggi,
        tipo_fattura: 'VENDITA',
        stato_pagamento: 'NON PAGATO',
        note: '',
        righe: [{ descrizione: '', quantita: 1, prezzo_unitario: 0 }]
    });

    useEffect(() => {
        fetch('http://localhost:5000/api/clienti')
            .then(res => res.json())
            .then(data => setClienti(data));
    }, []);

    // --- LOGICA DI CALCOLO ---
    const calcolaValori = () => {
        const imponibile = nuovaFattura.righe.reduce((acc, r) => acc + (Number(r.quantita) * Number(r.prezzo_unitario)), 0);
        const iva = imponibile * 0.22;
        const totale = imponibile + iva;
        return {
            imponibile: imponibile.toFixed(2),
            iva: iva.toFixed(2),
            totale: totale.toFixed(2)
        };
    };

    const { imponibile, iva, totale } = calcolaValori();

    // --- AZIONI ---
    const aggiungiRiga = () => {
        setNuovaFattura({
            ...nuovaFattura,
            righe: [...nuovaFattura.righe, { descrizione: '', quantita: 1, prezzo_unitario: 0 }]
        });
    };

    const salvaFattura = async (e) => {
        e.preventDefault();
        
        // Prepariamo il payload rispettando i nomi delle colonne del tuo DB
        const payload = {
            cliente_id: nuovaFattura.cliente_id,
            numero_fattura: nuovaFattura.numero_fattura,
            data_emissione: nuovaFattura.data_emissione,
            tipo_fattura: nuovaFattura.tipo_fattura,
            stato_pagamento: nuovaFattura.stato_pagamento,
            imponibile_totale: imponibile,
            iva_total: iva,
            totale_lordo: totale,
            note: nuovaFattura.note,
            righe: nuovaFattura.righe // Utile se hai una tabella righe_fatture collegata
        };

        try {
            const res = await fetch('http://localhost:5000/api/fatture2', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                alert(`Fattura n° ${payload.numero_fattura} salvata con successo!`);
                // Opzionale: reset form o redirect
            }
        } catch (err) {
            alert("Errore durante il salvataggio");
        }
    };

    return (
        <div style={{ padding: '20px', maxWidth: '900px', margin: '0 auto', fontFamily: 'sans-serif' }}>
            <h1 style={{ borderBottom: '2px solid #1976d2', paddingBottom: '10px' }}>📄 Creazione Fattura</h1>
            
            <form onSubmit={salvaFattura} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                
                {/* INTESTAZIONE FATTURA */}
                <div style={gridStyle}>
                    <div className="form-group">
                        <label style={labelStyle}>Cliente</label>
                        <select 
                            style={inputStyle}
                            required 
                            value={nuovaFattura.cliente_id}
                            onChange={e => setNuovaFattura({...nuovaFattura, cliente_id: e.target.value})}
                        >
                            <option value="">-- Seleziona Cliente --</option>
                            {clienti.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                        </select>
                    </div>

                    <div className="form-group">
                        <label style={labelStyle}>Numero Fattura</label>
                        <input 
                            style={inputStyle}
                            type="text" 
                            placeholder="es. 01/2024" 
                            required 
                            value={nuovaFattura.numero_fattura}
                            onChange={e => setNuovaFattura({...nuovaFattura, numero_fattura: e.target.value})}
                        />
                    </div>

                    <div className="form-group">
                        <label style={labelStyle}>Data Emissione</label>
                        <input 
                            style={inputStyle}
                            type="date" 
                            value={nuovaFattura.data_emissione}
                            onChange={e => setNuovaFattura({...nuovaFattura, data_emissione: e.target.value})}
                        />
                    </div>
                </div>

                {/* RIGHE FATTURA */}
                <div style={{ background: '#f9f9f9', padding: '20px', borderRadius: '8px' }}>
                    <h3>Dettagli Prodotti/Servizi</h3>
                    {nuovaFattura.righe.map((riga, index) => (
                        <div key={index} style={{ display: 'flex', gap: '10px', marginBottom: '10px', alignItems: 'center' }}>
                            <input 
                                style={{ ...inputStyle, flex: 4 }}
                                placeholder="Descrizione lavoro o prodotto" 
                                value={riga.descrizione}
                                onChange={e => {
                                    const nuoveRighe = [...nuovaFattura.righe];
                                    nuoveRighe[index].descrizione = e.target.value;
                                    setNuovaFattura({...nuovaFattura, righe: nuoveRighe});
                                }}
                            />
                            <input 
                                style={{ ...inputStyle, flex: 1 }}
                                type="number" 
                                placeholder="Q.tà" 
                                value={riga.quantita}
                                onChange={e => {
                                    const nuoveRighe = [...nuovaFattura.righe];
                                    nuoveRighe[index].quantita = e.target.value;
                                    setNuovaFattura({...nuovaFattura, righe: nuoveRighe});
                                }}
                            />
                            <input 
                                style={{ ...inputStyle, flex: 1 }}
                                type="number" 
                                step="0.01"
                                placeholder="Prezzo cad." 
                                value={riga.prezzo_unitario}
                                onChange={e => {
                                    const nuoveRighe = [...nuovaFattura.righe];
                                    nuoveRighe[index].prezzo_unitario = e.target.value;
                                    setNuovaFattura({...nuovaFattura, righe: nuoveRighe});
                                }}
                            />
                        </div>
                    ))}
                    <button type="button" onClick={aggiungiRiga} style={btnSecondary}>+ Aggiungi Voce</button>
                </div>

                {/* NOTE E RIEPILOGO */}
                <div style={gridStyle}>
                    <div>
                        <label style={labelStyle}>Note Fattura</label>
                        <textarea 
                            style={{ ...inputStyle, height: '80px', width: '100%' }}
                            value={nuovaFattura.note}
                            onChange={e => setNuovaFattura({...nuovaFattura, note: e.target.value})}
                        />
                    </div>
                    <div style={{ background: '#e3f2fd', padding: '15px', borderRadius: '8px', textAlign: 'right' }}>
                        <p>Imponibile: <strong>€ {imponibile}</strong></p>
                        <p>IVA (22%): <strong>€ {iva}</strong></p>
                        <h2 style={{ color: '#1976d2', margin: 0 }}>Totale: € {totale}</h2>
                    </div>
                </div>

                <button type="submit" style={btnPrimary}>💾 Registra Fattura</button>
            </form>
        </div>
    );
}

// --- STILI ---
const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' };
const labelStyle = { display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '0.9rem' };
const inputStyle = { padding: '10px', borderRadius: '4px', border: '1px solid #ccc', width: '100%', boxSizing: 'border-box' };
const btnPrimary = { padding: '15px', background: '#1976d2', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontSize: '1rem', fontWeight: 'bold' };
const btnSecondary = { padding: '8px 12px', background: '#666', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' };