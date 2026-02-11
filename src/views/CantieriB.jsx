import React, { useState, useRef } from 'react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';


export default function Cantieri({ clienti = [], articoli = [], setArticoli, cantieri = [], setCantieri, filtroCliente, setFiltroCliente }) {
    const [selectedCantiere, setSelectedCantiere] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false); // Stato per il modale modifica
    const fileInputRef = useRef(null);
    const [searchTerm, setSearchTerm] = useState("");
    // Stato per il form di modifica
    const [editForm, setEditForm] = useState({ id: null, nome: '', cliente: '', indirizzo: '' });

    // Stati per scarico materiali
    const [scaricoArticoloId, setScaricoArticoloId] = useState("");
    const [scaricoQuantita, setScaricoQuantita] = useState("");

    // --- FUNZIONE ELIMINA CANTIERE ---
    const eliminaCantiere = (id) => {
        const cantiereDaEliminare = cantieri.find(c => c.id === id);
        const conferma = window.confirm(`⚠️ ATTENZIONE: Sei sicuro di voler eliminare definitivamente il cantiere "${cantiereDaEliminare.nome}"? Questa azione non si può annullare.`);

        if (conferma) {
            const nuoviCantieri = cantieri.filter(c => c.id !== id);
            setCantieri(nuoviCantieri);
            setSelectedCantiere(null); // Deseleziona dopo l'eliminazione
            setIsEditModalOpen(false); // Chiudi il modale se era aperto
            alert("Cantiere rimosso con successo.");
        }
    };
    // --- APRI MODALE MODIFICA ---
    const apriModifica = (cantiere) => {
        setEditForm({
            id: cantiere.id,
            nome: cantiere.nome,
            cliente: cantiere.cliente,
            indirizzo: cantiere.indirizzo || ''
        });
        setIsEditModalOpen(true);
    };

    // --- SALVA MODIFICA ---
    const salvaModifica = (e) => {
        e.preventDefault();
        const aggiornati = cantieri.map(c =>
            c.id === editForm.id ? { ...c, ...editForm } : c
        );
        setCantieri(aggiornati);

        // Aggiorna anche la vista dettaglio se il cantiere è quello selezionato
        if (selectedCantiere?.id === editForm.id) {
            setSelectedCantiere({ ...selectedCantiere, ...editForm });
        }

        setIsEditModalOpen(false);
    };

    // --- FUNZIONI ESISTENTI (Salva, Foto, Scarico...) ---
    const salvaCantiere = (e) => {
        e.preventDefault();
        const nuovo = {
            id: Date.now(),
            nome: e.target.nome.value,
            cliente: e.target.cliente.value,
            indirizzo: e.target.indirizzo.value,
            progresso: 0,
            foto: [],
            materiali: []
        };
        setCantieri([...cantieri, nuovo]);
        setIsModalOpen(false);
        e.target.reset();
    };

    const cancellaFoto = (fotoUrl) => {
        if (!window.confirm("Vuoi eliminare questa foto?")) return;
        const nuoviCantieri = cantieri.map(c => c.id === selectedCantiere.id ? { ...c, foto: c.foto.filter(f => f !== fotoUrl) } : c);
        setCantieri(nuoviCantieri);
        setSelectedCantiere({ ...selectedCantiere, foto: selectedCantiere.foto.filter(f => f !== fotoUrl) });
    };

    const downloadFoto = (url) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = `foto-${Date.now()}.jpg`;
        link.click();
    };

    const aggiornaProgresso = (id, nuovoValore) => {
        const valoreNum = parseInt(nuovoValore);
        setCantieri(cantieri.map(c => c.id === id ? { ...c, progresso: valoreNum } : c));
        if (selectedCantiere?.id === id) {
            setSelectedCantiere({ ...selectedCantiere, progresso: valoreNum });
        }
    };

   const scaricaMateriale = (cantiereId) => {
        const qta = parseFloat(scaricoQuantita);
        if (!scaricoArticoloId || isNaN(qta) || qta <= 0) return alert("Inserisci una quantità valida!");

        const articolo = articoli.find(a => a.id === parseInt(scaricoArticoloId));
        if (!articolo) return alert("Articolo non trovato!");
        if (articolo.quantita < qta) return alert("Disponibilità in magazzino insufficiente!");

        // Aggiorna Magazzino
        setArticoli(articoli.map(a => 
            a.id === articolo.id ? { ...a, quantita: a.quantita - qta } : a
        ));

        // Registra nel Cantiere
        const record = { 
            id: Date.now(), 
            nome: articolo.nome, 
            quantita: qta, 
            um: articolo.um || 'pz', 
            data: new Date().toLocaleDateString() 
        };

        const aggiornati = cantieri.map(c => 
            c.id === cantiereId ? { ...c, materiali: [...(c.materiali || []), record] } : c
        );

        setCantieri(aggiornati);
        if (selectedCantiere?.id === cantiereId) {
            setSelectedCantiere({ ...selectedCantiere, materiali: [...(selectedCantiere.materiali || []), record] });
        }

        setScaricoQuantita("");
        setScaricoArticoloId("");
    };

    const aggiungiFoto = (e) => {
        const files = Array.from(e.target.files);
        const nuoveFoto = files.map(file => URL.createObjectURL(file));
        const aggiornati = cantieri.map(c => 
            c.id === selectedCantiere.id ? { ...c, foto: [...(c.foto || []), ...nuoveFoto] } : c
        );
        setCantieri(aggiornati);
        setSelectedCantiere({ ...selectedCantiere, foto: [...(selectedCantiere.foto || []), ...nuoveFoto] });
    };
    // --- FUNZIONE PER RIPORTARE IL MATERIALE IN MAGAZZINO ---
    const ripristinaScorta = (materialeId, nomeArticolo, qtaDaRestituire) => {
        if (!window.confirm(`Vuoi riportare ${qtaDaRestituire} unità di "${nomeArticolo}" in magazzino?`)) return;

        setArticoli(prev => prev.map(a =>
            a.nome === nomeArticolo ? { ...a, quantita: a.quantita + qtaDaRestituire } : a
        ));

        const nuoviMateriali = selectedCantiere.materiali.filter(m => m.id !== materialeId);
        const nuoviCantieri = cantieri.map(c =>
            c.id === selectedCantiere.id ? { ...c, materiali: nuoviMateriali } : c
        );

        setCantieri(nuoviCantieri);
        setSelectedCantiere({ ...selectedCantiere, materiali: nuoviMateriali });
    };
    const cantieriFiltrati = (cantieri || []).filter(c => {
        const passaRicerca = c.nome.toLowerCase().includes(searchTerm.toLowerCase()) || 
                             c.cliente.toLowerCase().includes(searchTerm.toLowerCase());
        const passaFiltroCliente = filtroCliente ? c.cliente === filtroCliente : true;
        return passaRicerca && passaFiltroCliente;
    });
    
    const generaPDF = () => {
        if (!selectedCantiere) return;
        const doc = new jsPDF();
        doc.setFontSize(20);
        doc.setTextColor(33, 150, 243);
        doc.text(`Rapporto Cantiere: ${selectedCantiere.nome}`, 14, 20);
        
        doc.setFontSize(12);
        doc.setTextColor(0);
        doc.text(`Cliente: ${selectedCantiere.cliente}`, 14, 40);
        doc.text(`Indirizzo: ${selectedCantiere.indirizzo || 'N/D'}`, 14, 47);
        doc.text(`Avanzamento: ${selectedCantiere.progresso}%`, 14, 54);

        const righeTabella = (selectedCantiere.materiali || []).map(m => [
            m.data, m.nome, `${m.quantita} ${m.um}`
        ]);

        doc.autoTable({
            startY: 65,
            head: [["Data", "Articolo", "Quantità"]],
            body: righeTabella,
            headStyles: { fillColor: [33, 150, 243] }
        });

        doc.save(`Rapporto_${selectedCantiere.nome.replace(/\s+/g, '_')}.pdf`);
    };
// --- LOGICA PER IL GRAFICO DELLE CATEGORIE ---
const calcolaDatiGrafico = () => {
    if (!selectedCantiere || !selectedCantiere.materiali) return [];
    
    const categorieConteggio = {};
    selectedCantiere.materiali.forEach(m => {
        // Troviamo la categoria originale dal magazzino partendo dal nome
        const art = articoli.find(a => a.nome === m.nome);
        const cat = art ? art.categoria : "Altro";
        
        // Sommiamo le quantità (o il numero di utilizzi)
        categorieConteggio[cat] = (categorieConteggio[cat] || 0) + 1; 
    });

    return Object.entries(categorieConteggio).map(([name, value]) => ({ name, value }));
};

const datiGrafico = calcolaDatiGrafico();

    return (
        <div className="cantieri-container">
            <header className="top-bar">
                <h1>🏗️ Cantieri {filtroCliente ? `di ${filtroCliente}` : ''}</h1>
                {/* Aggiungi un tasto per rimuovere il filtro se attivo */}
                {filtroCliente && (
                    <div style={{ 
                        background: '#fff3e0', 
                        padding: '5px 15px', 
                        borderRadius: '20px', 
                        border: '1px solid #ffe0b2',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        fontSize: '0.9rem'
                    }}>
                        <span>Stai vedendo i cantieri di: <strong>{filtroCliente}</strong></span>
                        <button 
                            onClick={() => setFiltroCliente(null)}
                            style={{ 
                                border: 'none', 
                                background: '#ff9800', 
                                color: 'white', 
                                borderRadius: '50%', 
                                width: '20px', 
                                height: '20px', 
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                            }}
                        >✕</button>
                    </div>
                )}
                <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                    {/* BARRA DI RICERCA */}
                    <div className="search-box" style={{ position: 'relative' }}>
                        <input
                            type="text"
                            placeholder="Cerca cantiere o cliente..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            style={{
                                padding: '8px 35px 8px 12px',
                                borderRadius: '20px',
                                border: '1px solid #ccc',
                                width: '250px'
                            }}
                        />
                        <span style={{ position: 'absolute', right: '12px', top: '8px' }}>🔍</span>
                    </div>
                    <button className="btn-primary" onClick={() => setIsModalOpen(true)}>+ Nuovo Cantiere</button>
                </div>
            </header>

            <div className="cantieri-grid" style={{ display: 'grid', gridTemplateColumns: '350px 1fr', gap: '20px' }}>
                {/* LISTA CANTIERI */}
                <aside className="table-container">
                    <h3>Lista Cantieri ({cantieriFiltrati.length})</h3>
                    <div className="list-scroll" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                        {cantieriFiltrati.map(c => (
                            <div key={c.id} 
                                 onClick={() => setSelectedCantiere(c)}
                                 className={`cantiere-item ${selectedCantiere?.id === c.id ? 'active' : ''}`}
                                 style={{ padding: '15px', borderBottom: '1px solid #eee', cursor: 'pointer' }}>
                                <strong>{c.nome}</strong>
                                <small style={{ display: 'block' }}>{c.cliente}</small>
                                <div className="progress-bar-mini" style={{ height: '4px', background: '#eee', marginTop: '8px' }}>
                                    <div style={{ width: `${c.progresso}%`, height: '100%', background: '#2196f3' }}></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </aside>

                {/* DETTAGLIO CANTIERE */}
                <main className="table-container">
                    {selectedCantiere ? (
                        <div className="detail-view">
                            <div className="detail-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <div>
                                    <h2>{selectedCantiere.nome}</h2>
                                    <div style={{ marginBottom: '10px' }}>
                                        <button className="btn-secondary" onClick={() => apriModifica(selectedCantiere)}>✏️ Modifica</button>
                                        <button className="btn-secondary" onClick={generaPDF} style={{ marginLeft: '10px', backgroundColor: '#4caf50', color: 'white' }}>📄 Esporta PDF</button>
                                        <button className="btn-secondary delete-btn" onClick={() => eliminaCantiere(selectedCantiere.id)} style={{ marginLeft: '10px', color: 'red' }}>🗑️ Elimina</button>
                                    </div>
                                    <p>👤 Cliente: {selectedCantiere.cliente}</p>
                                    <p>📍 {selectedCantiere.indirizzo}</p>
                                </div>
                                <div className="progresso-control">
                                    <label>Avanzamento: <strong>{selectedCantiere.progresso}%</strong></label>
                                    <input type="range" min="0" max="100" value={selectedCantiere.progresso}
                                        onChange={(e) => aggiornaProgresso(selectedCantiere.id, parseInt(e.target.value))} />
                                </div>
                            </div>

                            <hr />

                            {/* GALLERY FOTO */}
                            <div className="foto-section">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <h3>📸 Foto</h3>
                                    <button className="btn-secondary" onClick={() => fileInputRef.current.click()}>+ Aggiungi</button>
                                </div>
                                <input type="file" multiple hidden ref={fileInputRef} onChange={aggiungiFoto} />
                                <div className="gallery" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '10px', marginTop: '10px' }}>
                                    {selectedCantiere.foto?.map((f, i) => (
                                        <div key={i} className="file-card relative">
                                            <img src={f} className="file-preview-img" style={{ width: '100%', height: '80px', objectFit: 'cover', borderRadius: '5px' }} />
                                            <div className="file-actions-overlay">
                                                <button className="btn-file-action" onClick={() => downloadFoto(f)}>📥</button>
                                                <button className="btn-file-action delete" onClick={() => cancellaFoto(f)}>✕</button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <hr />

                            {/* SCARICO MATERIALE */}
                            <div className="scarico-box info-panel">
                                <h3>📦 Materiali Utilizzati</h3>
                                <div className="input-group-inline">
                                    <select value={scaricoArticoloId} onChange={(e) => setScaricoArticoloId(e.target.value)}>
                                        <option value="">Articolo...</option>
                                        {articoli.map(a => <option key={a.id} value={a.id}>{a.nome} ({a.quantita})</option>)}
                                    </select>
                                    <input type="number" placeholder="Q.tà" value={scaricoQuantita} onChange={(e) => setScaricoQuantita(e.target.value)} style={{ width: '70px' }} />
                                    <button className="btn-primary" onClick={() => scaricaMateriale(selectedCantiere.id)}>Registra</button>
                                </div>

                                <ul className="materiali-list" style={{ fontSize: '0.85rem', marginTop: '15px', listStyle: 'none', padding: 0 }}>
                                    {selectedCantiere.materiali?.map(m => (
                                        <li key={m.id} style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            padding: '8px',
                                            borderBottom: '1px solid #eee',
                                            background: '#f9f9f9',
                                            marginBottom: '4px',
                                            borderRadius: '4px'
                                        }}>
                                            <span>
                                                <strong>{m.data}</strong>: {m.nome} ({m.quantita} {m.um})
                                            </span>
                                            <button
                                                onClick={() => ripristinaScorta(m.id, m.nome, m.quantita)}
                                                title="Riporta in magazzino"
                                                style={{
                                                    background: '#e3f2fd',
                                                    border: 'none',
                                                    color: '#1976d2',
                                                    cursor: 'pointer',
                                                    borderRadius: '4px',
                                                    padding: '2px 8px',
                                                    fontSize: '0.75rem'
                                                }}
                                            >
                                                🔄 Magazzino
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                                {(!selectedCantiere.materiali || selectedCantiere.materiali.length === 0) && (
                                    <p style={{ fontSize: '0.8rem', color: '#888', textAlign: 'center' }}>Nessun materiale registrato.</p>
                                )}
                            </div>
                        </div>
                    ) : <div className="empty-state">Seleziona un cantiere</div>}
                </main>
            </div>

            {/* MODALE NUOVO CANTIERE */}
            {isModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h2>Nuovo Cantiere</h2>
                        <form onSubmit={salvaCantiere}>
                            <div className="form-group"><label>Nome</label><input name="nome" required /></div>
                            <div className="form-group">
                                <label>Cliente</label>
                                <select name="cliente" required>
                                    {clienti.map(cl => <option key={cl.id} value={cl.nome}>{cl.nome}</option>)}
                                </select>
                            </div>
                            <div className="form-group"><label>Indirizzo</label><input name="indirizzo" /></div>
                            <div className="modal-actions">
                                <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>Annulla</button>
                                <button type="submit" className="btn-primary">Crea</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODALE MODIFICA CANTIERE */}
            {isEditModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h2>Modifica Cantiere</h2>
                        <form onSubmit={salvaModifica}>
                            <div className="form-group">
                                <label>Nome Cantiere</label>
                                <input
                                    type="text"
                                    value={editForm.nome}
                                    onChange={e => setEditForm({ ...editForm, nome: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Cliente</label>
                                <select
                                    value={editForm.cliente}
                                    onChange={e => setEditForm({ ...editForm, cliente: e.target.value })}
                                    required
                                >
                                    {clienti.map(cl => <option key={cl.id} value={cl.nome}>{cl.nome}</option>)}
                                </select>
                            </div>
                            <div className="form-group">
                                <label>Indirizzo</label>
                                <input
                                    type="text"
                                    value={editForm.indirizzo}
                                    onChange={e => setEditForm({ ...editForm, indirizzo: e.target.value })}
                                />
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="btn-secondary" onClick={() => setIsEditModalOpen(false)}>Annulla</button>
                                <button type="submit" className="btn-primary">Salva Modifiche</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}