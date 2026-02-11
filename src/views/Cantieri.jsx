import React, { useState, useRef } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';


export default function Cantieri({
    clienti = [],
    articoli = [],
    setArticoli,
    cantieri = [],
    setCantieri,
    filtroCliente,
    setFiltroCliente,
    refreshData // <--- DEVE ESSERE QUI
}) {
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
    const eliminaCantiere = async (id) => {
        const cantiereDaEliminare = cantieri.find(c => c.id === id);
        const conferma = window.confirm(`⚠️ ATTENZIONE: Sei sicuro di voler eliminare definitivamente il cantiere "${cantiereDaEliminare.nome}"? Questa azione non si può annullare.`);

        if (conferma) {
            try {
                // 1. Chiamata al server per eliminare dal DB
                const response = await fetch(`http://localhost:5000/api/cantieri/${id}`, {
                    method: 'DELETE',
                });

                if (response.ok) {
                    // 2. Se il server risponde OK, aggiorniamo l'interfaccia
                    const nuoviCantieri = cantieri.filter(c => c.id !== id);
                    setCantieri(nuoviCantieri);
                    setSelectedCantiere(null);
                    setIsEditModalOpen(false);
                    alert("Cantiere rimosso con successo dal database.");
                } else {
                    alert("Errore durante l'eliminazione sul server.");
                }
            } catch (err) {
                console.error("Errore di rete:", err);
                alert("Impossibile contattare il server.");
            }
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
    const salvaCantiere = async (e) => {
        e.preventDefault();

        // Troviamo l'oggetto cliente completo per estrarre sia ID che Nome
        const clienteSelezionato = clienti.find(cl => cl.nome === e.target.cliente.value);

        const nuovo = {
            nome: e.target.nome.value,
            cliente_id: clienteSelezionato ? clienteSelezionato.id : null, // ID numerico per il DB
            cliente_nome: e.target.cliente.value, // Nome per l'interfaccia
            indirizzo: e.target.indirizzo.value
        };

        try {
            const res = await fetch('http://localhost:5000/api/cantieri', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(nuovo)
            });

            if (res.ok) {
                await refreshData(); // <--- Ricarica la lista immediatamente
                setIsModalOpen(false);
                e.target.reset();
                alert("Cantiere creato con successo!");
            }
        } catch (err) {
            console.error("Errore salvataggio cantiere", err);
        }
    };
    const cancellaFoto = async (fotoId) => {
        if (!window.confirm("Eliminare definitivamente questa foto?")) return;
        try {
            const res = await fetch(`http://localhost:5000/api/foto/${fotoId}`, { method: 'DELETE' });
            if (res.ok) {
                const result = await refreshData();
                if (result) {
                    setSelectedCantiere(result.cantieri.find(c => c.id === selectedCantiere.id));
                }
            }
        } catch (err) {
            console.error(err);
        }
    };

   

    const aggiornaProgresso = async (id, nuovoValore) => {
        const valoreNum = parseInt(nuovoValore);

        // 1. Aggiornamento Ottimistico (interfaccia subito fluida)
        setCantieri(prev => prev.map(c => c.id === id ? { ...c, progresso: valoreNum } : c));
        if (selectedCantiere?.id === id) {
            setSelectedCantiere(prev => ({ ...prev, progresso: valoreNum }));
        }

        // 2. Aggiornamento nel Database
        try {
            await fetch(`http://localhost:5000/api/cantieri/${id}/progresso`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ progresso: valoreNum })
            });
            // Non serve refreshData() qui se l'aggiornamento locale è andato a buon fine,
            // così evitiamo fastidiosi "salti" visivi mentre si trascina lo slider.
        } catch (err) {
            console.error("Errore aggiornamento progresso DB:", err);
        }
    };

    const scaricaMateriale = async (cantiereId) => {
        const qta = parseFloat(scaricoQuantita);
        const articolo = articoli.find(a => a.id === parseInt(scaricoArticoloId));

        if (!articolo || qta > articolo.quantita) return alert("Errore disponibilità!");

        const payload = {
            cantiere_id: cantiereId,
            articolo_id: articolo.id,
            nome_articolo: articolo.nome,
            quantita: qta,
            um: articolo.um
        };

        try {
            // 1. Registra lo scarico nel cantiere
            await fetch('http://localhost:5000/api/cantieri/materiali', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            // 2. Aggiorna la quantità nel magazzino (DB)
            await fetch(`http://localhost:5000/api/articoli/${articolo.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...articolo,
                    quantita: Number(articolo.quantita) - Number(qta)
                })
            });
            // 3. REFRESH DEI DATI
            const result = await refreshData();

            if (result && result.cantieri) {
                // Trova la versione aggiornata del cantiere selezionato
                const cantiereAggiornato = result.cantieri.find(c => c.id === cantiereId);
                if (cantiereAggiornato) {
                    setSelectedCantiere(cantiereAggiornato);
                }
            }
            // 4. Reset degli input
            setScaricoQuantita("");
            setScaricoArticoloId("");


        } catch (err) {
            console.error("Errore durante lo scarico:", err);
            alert("Errore nel salvataggio.");
        }
    };

    const aggiungiFoto = async (e) => {
        const files = Array.from(e.target.files);
        if (!files.length) return;

        for (const file of files) {
            const formData = new FormData();
            formData.append('foto', file); // 'foto' deve coincidere con upload.single('foto') nel backend

            try {
                const res = await fetch(`http://localhost:5000/api/cantieri/${selectedCantiere.id}/foto`, {
                    method: 'POST',
                    body: formData // Nota: con FormData non serve l'header Content-Type
                });

                if (res.ok) {
                    // Aggiorniamo i dati per vedere subito la foto caricata
                    const result = await refreshData();
                    if (result && result.cantieri) {
                        const aggiornato = result.cantieri.find(c => c.id === selectedCantiere.id);
                        setSelectedCantiere(aggiornato);
                    }
                }
            } catch (err) {
                console.error("Errore caricamento foto:", err);
            }
        }
    };
    // --- FUNZIONE PER RIPORTARE IL MATERIALE IN MAGAZZINO ---
    const ripristinaScorta = async (materialeId, nomeArticolo, qtaDaRestituire) => {
        if (!window.confirm(`Vuoi riportare ${qtaDaRestituire} unità di "${nomeArticolo}" in magazzino?`)) return;

        const articoloOriginale = articoli.find(a => a.nome === nomeArticolo);

        try {
            const resDelete = await fetch(`http://localhost:5000/api/cantieri/materiali/${materialeId}`, {
                method: 'DELETE'
            });

            if (resDelete.ok && articoloOriginale) {
                // --- CORREZIONE QUI: Usiamo Number() per evitare l'effetto stringa ---
                const quantitaAttuale = Number(articoloOriginale.quantita);
                const quantitaDaAggiungere = Number(qtaDaRestituire);
                const nuovaQuantitaTotale = quantitaAttuale + quantitaDaAggiungere;

                await fetch(`http://localhost:5000/api/articoli/${articoloOriginale.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        ...articoloOriginale,
                        quantita: nuovaQuantitaTotale // Inviamo il numero corretto
                    })
                });
            }

            const result = await refreshData();

            if (result && result.cantieri) {
                const cantiereAggiornato = result.cantieri.find(c => c.id === selectedCantiere.id);
                if (cantiereAggiornato) {
                    setSelectedCantiere(cantiereAggiornato);
                }
            }



        } catch (err) {
            console.error("Errore:", err);
        }
    };
    const cantieriFiltrati = (cantieri || []).filter(c => {
        const passaRicerca = c.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
            c.cliente.toLowerCase().includes(searchTerm.toLowerCase());
        const passaFiltroCliente = filtroCliente ? c.cliente === filtroCliente : true;
        return passaRicerca && passaFiltroCliente;
    });

    const generaPDF = async () => {
        if (!selectedCantiere) return;
        const doc = new jsPDF();
        const margin = 14;
        const pageWidth = doc.internal.pageSize.getWidth();

        // --- Intestazione ---
        doc.setFontSize(20);
        doc.setTextColor(33, 150, 243);
        doc.text(`Rapporto Cantiere: ${selectedCantiere.nome}`, margin, 20);

        doc.setFontSize(11);
        doc.setTextColor(100);
        doc.text(`Cliente: ${selectedCantiere.cliente}`, margin, 35);
        doc.text(`Indirizzo: ${selectedCantiere.indirizzo || 'N/D'}`, margin, 42);
        doc.text(`Avanzamento: ${selectedCantiere.progresso}%`, margin, 49);

        // --- Tabella Materiali ---
        const righeTabella = (selectedCantiere.materiali || []).map(m => [
            m.data, m.nome, `${m.quantita} ${m.um}`
        ]);

        autoTable(doc, {
            startY: 60,
            head: [["Data", "Articolo", "Quantità"]],
            body: righeTabella,
            headStyles: { fillColor: [33, 150, 243] },
            margin: { left: margin, right: margin }
        });

        // --- Sezione Foto con Griglia ---
        if (selectedCantiere.foto && selectedCantiere.foto.length > 0) {
            let yPos = doc.lastAutoTable.finalY + 20;

            // Controllo se c'è spazio per il titolo della galleria
            if (yPos > 260) { doc.addPage(); yPos = 20; }

            doc.setFontSize(14);
            doc.setTextColor(0);
            doc.text("Galleria Fotografica:", margin, yPos);
            yPos += 10;

            const imgWidth = 58;  // Larghezza immagine
            const imgHeight = 45; // Altezza immagine
            const gap = 5;        // Spazio tra le foto

            for (let i = 0; i < selectedCantiere.foto.length; i++) {
                try {
                    const imgData = await getBase64ImageFromURL(selectedCantiere.foto[i].url);

                    // Calcolo colonna (0, 1, o 2) e posizione X
                    const col = i % 3;
                    const xPos = margin + (col * (imgWidth + gap));

                    // Se iniziamo una nuova riga (non la prima) e lo spazio scarseggia, nuova pagina
                    if (col === 0 && i !== 0) {
                        yPos += imgHeight + gap;
                        if (yPos + imgHeight > 280) {
                            doc.addPage();
                            yPos = 20;
                        }
                    }

                    doc.addImage(imgData, "JPEG", xPos, yPos, imgWidth, imgHeight);
                } catch (e) {
                    console.error("Errore caricamento immagine", e);
                }
            }
        }

        doc.save(`Rapporto_${selectedCantiere.nome.replace(/\s+/g, '_')}.pdf`);
    };
    const getBase64ImageFromURL = (url) => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.setAttribute("crossOrigin", "anonymous");
            img.onload = () => {
                const canvas = document.createElement("canvas");
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0);
                const dataURL = canvas.toDataURL("image/jpeg");
                resolve(dataURL);
            };
            img.onerror = (error) => reject(error);
            img.src = url;
        });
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
                {filtroCliente && (
                    <div style={{ background: '#fff3e0', padding: '5px 15px', borderRadius: '20px', border: '1px solid #ffe0b2', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9rem' }}>
                        <span>Stai vedendo i cantieri di: <strong>{filtroCliente}</strong></span>
                        <button onClick={() => setFiltroCliente(null)} style={{ border: 'none', background: '#ff9800', color: 'white', borderRadius: '50%', width: '20px', height: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
                    </div>
                )}
                <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                    <div className="search-box" style={{ position: 'relative' }}>
                        <input type="text" placeholder="Cerca cantiere o cliente..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} style={{ padding: '8px 35px 8px 12px', borderRadius: '20px', border: '1px solid #ccc', width: '250px' }} />
                        <span style={{ position: 'absolute', right: '12px', top: '8px' }}>🔍</span>
                    </div>
                    <button className="btn-primary" onClick={() => setIsModalOpen(true)}>+ Nuovo Cantiere</button>
                </div>
            </header>

            <div className="cantieri-grid" style={{ display: 'grid', gridTemplateColumns: '350px 1fr', gap: '20px' }}>
                {/* LISTA CANTIERI (SINISTRA) */}
                <aside className="table-container">
                    <h3>Lista Cantieri ({cantieriFiltrati.length})</h3>
                    <div className="list-scroll" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                        {cantieriFiltrati.map(c => (
                            <div key={c.id} onClick={() => setSelectedCantiere(c)} className={`cantiere-item ${selectedCantiere?.id === c.id ? 'active' : ''}`} style={{ padding: '15px', borderBottom: '1px solid #eee', cursor: 'pointer' }}>
                                <strong>{c.nome}</strong>
                                <small style={{ display: 'block' }}>{c.cliente}</small>
                                <div className="progress-bar-mini" style={{ height: '4px', background: '#eee', marginTop: '8px' }}>
                                    <div style={{ width: `${c.progresso}%`, height: '100%', background: '#2196f3' }}></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </aside>

                {/* DETTAGLIO CANTIERE (DESTRA) */}
                <main className="table-container">
                    {selectedCantiere ? (
                        <div className="detail-view">
                            <div className="detail-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div>
                                    <h2>{selectedCantiere.nome}</h2>
                                    <div style={{ marginBottom: '10px', display: 'flex', gap: '10px' }}>
                                        <button className="btn-secondary" onClick={() => apriModifica(selectedCantiere)}>✏️ Modifica</button>
                                        <button className="btn-secondary" onClick={generaPDF} style={{ backgroundColor: '#4caf50', color: 'white' }}>📄 PDF</button>
                                        <button className="btn-secondary delete-btn" onClick={() => eliminaCantiere(selectedCantiere.id)} style={{ color: 'red' }}>🗑️ Elimina</button>
                                    </div>
                                    <p>👤 <strong>Cliente:</strong> {selectedCantiere.cliente}</p>
                                    <p>📍 <strong>Indirizzo:</strong> {selectedCantiere.indirizzo || 'Non specificato'}</p>
                                </div>
                            </div>

                            <hr style={{ margin: '20px 0' }} />

                            {/* --- NUOVA SEZIONE: AVANZAMENTO + GRAFICO --- */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '25px' }}>
                                {/* Box Progresso */}
                                <div style={{ background: '#f8f9fa', padding: '15px', borderRadius: '10px', border: '1px solid #e0e0e0' }}>
                                    <label style={{ display: 'block', marginBottom: '10px', fontWeight: 'bold' }}>Stato Avanzamento: {selectedCantiere.progresso}%</label>
                                    <input
                                        type="range"
                                        min="0"
                                        max="100"
                                        value={selectedCantiere.progresso}
                                        // Aggiorna solo la vista mentre trascini
                                        onChange={(e) => {
                                            const val = parseInt(e.target.value);
                                            setSelectedCantiere({ ...selectedCantiere, progresso: val });
                                        }}
                                        // Salva nel DB solo quando rilasci il mouse
                                        onMouseUp={(e) => aggiornaProgresso(selectedCantiere.id, e.target.value)}
                                        style={{ width: '100%', cursor: 'pointer' }}
                                    />
                                    <div style={{ height: '12px', background: '#e0e0e0', borderRadius: '6px', marginTop: '10px', overflow: 'hidden' }}>
                                        <div style={{ width: `${selectedCantiere.progresso}%`, height: '100%', background: '#4caf50', transition: 'width 0.3s' }}></div>
                                    </div>
                                </div>

                                {/* Box Grafico Categorie */}
                                <div style={{ background: '#fff', padding: '15px', borderRadius: '10px', border: '1px solid #e0e0e0', textAlign: 'center' }}>
                                    <h4 style={{ fontSize: '0.85rem', color: '#555', marginBottom: '10px', textTransform: 'uppercase' }}>Materiali per Categoria</h4>
                                    {datiGrafico.length > 0 ? (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
                                            {datiGrafico.map((item) => (
                                                <div key={item.name} style={{ padding: '5px 12px', borderRadius: '20px', background: '#e3f2fd', fontSize: '0.8rem', border: '1px solid #2196f3', color: '#0d47a1' }}>
                                                    <strong>{item.name}</strong>: {item.value}
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p style={{ color: '#aaa', fontSize: '0.8rem', fontStyle: 'italic' }}>Nessun dato disponibile</p>
                                    )}
                                </div>
                            </div>

                            {/* GALLERY FOTO */}
                            <div className="foto-section">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <h3>📸 Foto</h3>
                                    <button className="btn-secondary" onClick={() => fileInputRef.current.click()}>+ Aggiungi</button>
                                </div>
                                <input type="file" multiple hidden ref={fileInputRef} onChange={aggiungiFoto} />
                                {/* GALLERY FOTO AGGIORNATA */}
                                <div className="gallery" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '10px', marginTop: '10px' }}>
                                    {selectedCantiere.foto?.map((f) => (
                                        <div key={f.id} className="file-card relative">
                                            {/* Usiamo f.url perché ora f è un oggetto {id, url} */}
                                            <img
                                                src={f.url}
                                                className="file-preview-img"
                                                style={{ width: '100%', height: '80px', objectFit: 'cover', borderRadius: '5px' }}
                                                alt="Anteprima"
                                            />
                                            <div className="file-actions-overlay">
                                                <button
                                                    className="btn-file-action"
                                                    onClick={() => window.open(f.url, '_blank')}
                                                    title="Ingrandisci foto"
                                                >
                                                    🔍
                                                </button>
                                                {/* Passiamo f.id alla funzione cancellaFoto */}
                                                <button className="btn-file-action delete" onClick={() => cancellaFoto(f.id)}>✕</button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* SEZIONE MATERIALI */}
                            <div className="scarico-box info-panel" style={{ background: '#fcfcfc', padding: '20px', borderRadius: '10px', border: '1px solid #eee' }}>
                                <h3>📦 Registro Materiali</h3>
                                <div className="input-group-inline" style={{ marginBottom: '20px' }}>
                                    <select value={scaricoArticoloId} onChange={(e) => setScaricoArticoloId(e.target.value)}>
                                        <option value="">Seleziona Articolo...</option>
                                        {articoli.map(a => <option key={a.id} value={a.id}>{a.nome} (Disp: {a.quantita})</option>)}
                                    </select>
                                    <input type="number" placeholder="Q.tà" value={scaricoQuantita} onChange={(e) => setScaricoQuantita(e.target.value)} style={{ width: '80px' }} />
                                    <button className="btn-primary" onClick={() => scaricaMateriale(selectedCantiere.id)}>Registra Scarico</button>
                                </div>

                                <ul style={{ listStyle: 'none', padding: 0 }}>
                                    {selectedCantiere.materiali?.map(m => (
                                        <li key={m.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px', background: 'white', border: '1px solid #eee', borderRadius: '6px', marginBottom: '8px' }}>
                                            <span><strong>{m.data}</strong>: {m.nome} - {m.quantita} {m.um}</span>
                                            <button onClick={() => ripristinaScorta(m.id, m.nome, m.quantita)} style={{ color: '#1976d2', border: 'none', background: '#e3f2fd', cursor: 'pointer', borderRadius: '4px', padding: '2px 10px' }}>🔄 Ripristina</button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    ) : (
                        <div className="empty-state" style={{ textAlign: 'center', padding: '50px', color: '#999' }}>
                            <div style={{ fontSize: '3rem' }}>🏗️</div>
                            <p>Seleziona un cantiere dalla lista per visualizzare i dettagli</p>
                        </div>
                    )}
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
                                <select name="cliente" required defaultValue="">
                                    <option value="" disabled>Scegli un cliente...</option>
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