import { useState, useEffect } from 'react';
import { SortIcon, TrashIcon } from '../components/Icons';

export default function Dashboard({ articoli }) {
    const [clientiDb, setClientiDb] = useState([]);
    const [statistiche, setStatistiche] = useState({ totaleFatturato: 0, fattureMese: 0 });
    const [interventi, setInterventi] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formDati, setFormDati] = useState({
        cliente: '', lavoro: '', stato: 'In attesa',
        data: new Date().toISOString().split('T')[0]
    });
    useEffect(() => {
        // Carica Clienti
        fetch('http://localhost:5000/api/clienti')
            .then(res => res.json())
            .then(data => setClientiDb(data))
            .catch(err => console.error("Errore caricamento clienti:", err));

        // Qui in futuro caricheremo le statistiche fatture
        // fetch('http://localhost:5000/api/stats/fatture')...
        caricaInterventi();
    }, []);
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const articoliInEsaurimento = articoli?.filter(a => a.quantita <= a.sogliaMinima) || [];
    const oggi = new Date().toISOString().split('T')[0];

    const interventiUrgenti = interventi?.filter(item =>
        item.stato === 'In attesa' && item.data <= oggi
    ) || [];
    // Logica di filtraggio, salvataggio ed eliminazione (copia le funzioni che abbiamo scritto prima qui)
    const caricaInterventi = () => {
        fetch('http://localhost:5000/api/interventi')
            .then(res => res.json())
            .then(data => setInterventi(data)); // Usiamo lo stato passato da App.jsx o uno locale
    };

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };
    const eliminaIntervento = (id, cliente, e) => {
        // e.stopPropagation() è VITALE qui: impedisce che il click sul cestino
        // attivi anche il click sulla riga (che aprirebbe il dettaglio/alert)
        e.stopPropagation();

        const conferma = window.confirm(`Sei sicuro di voler eliminare l'intervento di ${cliente}?`);
        if (conferma) {
            setInterventi(interventi.filter(item => item.id !== id));
        }
    };
    // Funzione per aprire il modale in modalità modifica
    const preparaModifica = (item, e) => {
        e.stopPropagation();
        setEditingId(item.id);

        const dataFormattata = item.data ? new Date(item.data).toISOString().split('T')[0] : '';

        setFormDati({
            // Usiamo l'operatore || per sicurezza: se non c'è item.cliente_nome, prova item.cliente
            cliente: item.cliente_nome || item.cliente || '',
            lavoro: item.lavoro,
            stato: item.stato,
            data: dataFormattata
        });
        setIsModalOpen(true);
    };

    // Funzione per salvare (sia nuovo che modifica)

    const salvaIntervento = async (e) => {
    e.preventDefault();
    
    const clienteSelezionato = clientiDb.find(c => c.nome === formDati.cliente);

    const payload = {
        cliente_id: clienteSelezionato?.id,
        cliente_nome: formDati.cliente,
        lavoro: formDati.lavoro,
        stato: formDati.stato,
        data: formDati.data
    };

    try {
        if (editingId) {
            // MODIFICA (PUT)
            const res = await fetch(`http://localhost:5000/api/interventi/${editingId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) throw new Error("Errore durante la modifica");
        } else {
            // CREAZIONE (POST)
            const res = await fetch('http://localhost:5000/api/interventi', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) throw new Error("Errore durante il salvataggio");
        }

        // Se tutto è andato bene, rinfresca la lista dal DB e chiudi
        await caricaInterventi();
        chiudiEResettaModale();
        
    } catch (err) {
        alert("Si è verificato un errore: " + err.message);
    }
};
    // 1. Applichiamo prima il filtro
    const adminSearchTerm = searchTerm.toLowerCase();
    const interventiFiltrati = (interventi || []).filter(item => {
        const cliente = item.cliente_nome || item.cliente || ""; // Gestisce entrambi i nomi possibili
        const lavoro = item.lavoro || "";

        return cliente.toLowerCase().includes(adminSearchTerm) ||
            lavoro.toLowerCase().includes(adminSearchTerm);
    });
    // 2. Applichiamo l'ordinamento ai dati filtrati
    const interventiOrdinati = [...interventiFiltrati].sort((a, b) => {
        if (!sortConfig.key) return 0;

        // Prendiamo i valori proteggendoci dai null
        let aValue = (a[sortConfig.key] || "").toString().toLowerCase();
        let bValue = (b[sortConfig.key] || "").toString().toLowerCase();

        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
    });


    const chiudiEResettaModale = () => {
        setIsModalOpen(false);
        setEditingId(null);
        setFormDati({
            cliente: '',
            lavoro: '',
            stato: 'In attesa',
            data: new Date().toISOString().split('T')[0]
        });
    };

    return (
        <>
            <header className="top-bar">
                <h1>Dashboard Generale</h1>
                <div className="actions-gap">
                    <button className="btn-secondary" onClick={() => window.print()}>🖨️ Stampa</button>
                    <button className="btn-primary" onClick={() => {
                        setEditingId(null); // Sicurezza extra
                        chiudiEResettaModale(); // Pulisce
                        setIsModalOpen(true);   // Apre
                    }}>+ Nuovo</button>

                </div>
            </header>
            {/* --- SEZIONE STATISTICHE REALI --- */}
            <section className="grid-cards">
                <div className="card stats-card primary">
                    <h3>Anagrafica Clienti</h3>
                    <p className="big-number">{clientiDb.length}</p>
                    <p className="small-text">Clienti registrati nel DB</p>
                </div>

                <div className={`card ${articoliInEsaurimento.length > 0 ? 'alert-card' : ''}`}>
                    <h3>Stato Scorte</h3>
                    <p className={`big-number ${articoliInEsaurimento.length > 0 ? 'red-text' : 'green-text'}`}>
                        {articoliInEsaurimento.length > 0 ? articoliInEsaurimento.length : 'OK'}
                    </p>
                    <p className="small-text">{articoliInEsaurimento.length > 0 ? 'Articoli sotto soglia' : 'Magazzino in regola'}</p>
                </div>

                <div className="card economy-card">
                    <h3>Fatturato Mensile</h3>
                    <p className="big-number">€ 0,00</p>
                    <p className="small-text">In attesa di fatture...</p>
                </div>

                <div className={`card ${interventiUrgenti.length > 0 ? 'urgent-card' : ''}`}>
                    <h3>Scadenze Oggi</h3>
                    <p className="big-number">{interventiUrgenti.length}</p>
                    <p className="small-text">Lavori da gestire</p>
                </div>
            </section>
            <section className="search-section">
                <input
                    type="text"
                    placeholder="Cerca cliente o lavoro..."
                    className="search-input"
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </section>
            <section className="grid-cards">
                <div className="card">
                    <h3>Interventi Trovati</h3>
                    <p className="big-number">{interventiFiltrati.length}</p>
                </div>

                {/* NUOVA CARD MAGAZZINO */}
                <div className={`card ${articoliInEsaurimento.length > 0 ? 'alert-card' : ''}`}>
                    <h3>Stato Scorte</h3>
                    {articoliInEsaurimento.length > 0 ? (
                        <>
                            <p className="big-number red-text">{articoliInEsaurimento.length}</p>
                            <p className="small-text">Articoli da riordinare</p>
                        </>
                    ) : (
                        <>
                            <p className="big-number green-text">OK</p>
                            <p className="small-text">Tutte le scorte sono sufficienti</p>
                        </>
                    )}
                </div>
                <div className={`card ${interventiUrgenti.length > 0 ? 'urgent-card' : ''}`}>
                    <h3>Scadenze Odierne</h3>
                    <p className={`big-number ${interventiUrgenti.length > 0 ? 'red-text' : 'green-text'}`}>
                        {interventiUrgenti.length}
                    </p>
                    <p className="small-text">Lavori da iniziare oggi</p>
                </div>
                <div className="card weather-card">
                    <h3>Meteo Milano</h3>
                    <p>☀️ 18°C</p>
                </div>
            </section>
            <section className="table-container">
                <h3>Lista Interventi</h3>
                <table>
                    <thead>
                        <tr>
                            {/* --- TITOLI ORDINABILI CON ICONE --- */}
                            <th onClick={() => handleSort('cliente')} className="sortable-th">
                                Cliente <SortIcon column="cliente" sortConfig={sortConfig} />
                            </th>
                            <th onClick={() => handleSort('lavoro')} className="sortable-th">
                                Lavoro <SortIcon column="lavoro" sortConfig={sortConfig} />
                            </th>
                            <th onClick={() => handleSort('data')} className="sortable-th">
                                Data <SortIcon column="data" sortConfig={sortConfig} />
                            </th>
                            <th onClick={() => handleSort('stato')} className="sortable-th">
                                Stato <SortIcon column="stato" sortConfig={sortConfig} />
                            </th>
                            <th style={{ textAlign: 'right' }}>Azioni</th>
                        </tr>
                    </thead>
                    <tbody>
                        {interventiOrdinati.map((item) => (
                            <tr
                                key={item.id}
                                onClick={(e) => preparaModifica(item, e)}
                                className="clickable-row"
                            >
                                <td>{item.cliente_nome || item.cliente}</td>
                                <td>{item.lavoro}</td>
                                <td>{new Date(item.data).toLocaleDateString('it-IT')}</td>
                                <td>
                                    <span className={`badge ${item.stato === 'Completato' ? 'green' :
                                        item.stato === 'In corso' ? 'yellow' : 'gray'
                                        }`}>
                                        {item.stato}
                                    </span>
                                </td>
                                {/* Nuova cella per le azioni */}
                                <td style={{ textAlign: 'right' }}>
                                    <button
                                        className="btn-delete"
                                        onClick={(e) => eliminaIntervento(item.id, item.cliente, e)}
                                    >
                                        <TrashIcon size={18} color="#d32f2f" />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {interventiOrdinati.length === 0 && (
                    <p className="no-results">Nessun intervento trovato.</p>
                )}
            </section>
            {/* --- IL MODALE --- */}
            {isModalOpen && (
                <div className="modal-overlay" onClick={chiudiEResettaModale}>
                    <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                        <h2>{editingId ? 'Modifica Intervento' : 'Nuovo Intervento'}</h2>
                        <form onSubmit={salvaIntervento}>
                            <div className="form-group">
                                <label>Seleziona Cliente</label>
                                <select
                                    required
                                    value={formDati.cliente} // o formCantiere.nome
                                    onChange={(e) => setFormDati({ ...formDati, cliente: e.target.value })}
                                >
                                    <option value="">-- Scegli un cliente dalla rubrica --</option>
                                    {clientiDb.map(c => (
                                        <option key={c.id} value={c.nome}>
                                            {c.nome}
                                        </option>
                                    ))}
                                </select>
                                <small className="form-help">
                                    Non trovi il cliente? Aggiungilo prima nella sezione <strong>Clienti</strong>.
                                </small>
                            </div>
                            <div className="form-group">
                                <label>Descrizione Lavoro</label>
                                <textarea
                                    required
                                    value={formDati.lavoro}
                                    onChange={(e) => setFormDati({ ...formDati, lavoro: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label>Stato Lavoro</label>
                                <select
                                    value={formDati.stato}
                                    onChange={(e) => setFormDati({ ...formDati, stato: e.target.value })}
                                >
                                    <option value="In attesa">In attesa</option>
                                    <option value="In corso">In corso</option>
                                    <option value="Completato">Completato</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label>Data Intervento</label>
                                <input
                                    type="date"
                                    required
                                    value={formDati.data}
                                    onChange={(e) => setFormDati({ ...formDati, data: e.target.value })}
                                />
                            </div>
                            <div className="modal-actions">
                                {editingId && (
                                    <button
                                        type="button"
                                        className="btn-print-single"
                                        onClick={() => window.print()}
                                    >
                                        📄 Stampa Rapportino
                                    </button>
                                )}
                                <button type="button" className="btn-secondary" onClick={chiudiEResettaModale}>
                                    Annulla
                                </button>
                                <button type="submit" className="btn-primary">Salva Lavoro</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            <div className="print-only-rapportino">
                <h1>RAPPORTO D'INTERVENTO</h1>
                <div className="print-grid">
                    <p><strong>Cliente:</strong> {formDati.cliente}</p>
                    <p><strong>Data:</strong> {new Date().toLocaleDateString()}</p>
                    <p><strong>Descrizione Lavoro:</strong></p>
                    <div className="print-box">{formDati.lavoro}</div>
                    <p><strong>Stato:</strong> {formDati.stato}</p>
                </div>
                <div className="print-signature">
                    <div>Firma Artigiano</div>
                    <div>Firma Cliente</div>
                </div>
            </div>
        </>
    );
}