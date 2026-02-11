import { useState } from 'react';
import { TrashIcon, EditIcon, SortIcon } from '../components/Icons';

export default function Magazzino({ articoli, setArticoli, refreshData }) {


    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formArticolo, setFormArticolo] = useState({ nome: '', categoria: '', quantita: 0, um: 'pz', sogliaMinima: 5, prezzo_unitario: 0 });
    // --- STATO PER L'ORDINAMENTO ---
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

    const articoliFiltrati = articoli.filter(a =>
        a.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
        a.categoria.toLowerCase().includes(searchTerm.toLowerCase())
    );
    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const articoliOrdinati = [...articoliFiltrati].sort((a, b) => {
        if (!sortConfig.key) return 0;

        let aValue = a[sortConfig.key];
        let bValue = b[sortConfig.key];

        // Gestione stringhe (case insensitive)
        if (typeof aValue === 'string') {
            aValue = aValue.toLowerCase();
            bValue = bValue.toLowerCase();
        }
        // Gestione numeri (per quantità e prezzo)
        else {
            aValue = Number(aValue);
            bValue = Number(bValue);
        }

        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
    });

    const salvaArticolo = async (e) => {
        e.preventDefault();

        const url = editingId
            ? `http://localhost:5000/api/articoli/${editingId}`
            : 'http://localhost:5000/api/articoli';

        const method = editingId ? 'PUT' : 'POST';

        // COSTRUZIONE DATI PULITA
        const datiDaInviare = {
            nome: formArticolo.nome,
            categoria: formArticolo.categoria,
            quantita: Number(formArticolo.quantita),
            um: formArticolo.um,
            prezzo_unitario: Number(formArticolo.prezzo), // Mappiamo per il DB
            soglia_minima: Number(formArticolo.sogliaMinima) // Mappiamo per il DB
        };

        try {
            const response = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(datiDaInviare),
            });

            if (response.ok) {
                await refreshData();
                chiudiModale();
            }
        } catch (err) {
            console.error("Errore salvataggio:", err);
        }
    };
    const handleElimina = async (id) => {
        if (window.confirm("Eliminare definitivamente l'articolo dal database?")) {
            try {
                const response = await fetch(`http://localhost:5000/api/articoli/${id}`, {
                    method: 'DELETE',
                });

                if (response.ok) {
                    refreshData(); // Aggiorna la lista dopo l'eliminazione
                } else {
                    alert("Errore nell'eliminazione: l'articolo potrebbe essere collegato a dei cantieri.");
                }
            } catch (err) {
                console.error("Errore:", err);
            }
        }
    };
    const chiudiModale = () => {
        setIsModalOpen(false);
        setEditingId(null);
        setFormArticolo({
            nome: '',
            categoria: '',
            quantita: 0,
            um: 'pz',
            sogliaMinima: 5, // Torna al valore di default
            prezzo: 0
        });
    };
    const getStatoScorta = (q, min) => {
        // Se min è undefined, usiamo un default di 5 per evitare bug
        const soglia = min !== undefined ? min : 5;

        if (Number(q) <= 0) return { label: 'Esaurito', class: 'red' };
        if (Number(q) <= Number(soglia)) return { label: 'Scorta Bassa', class: 'yellow' };
        return { label: 'Disponibile', class: 'green' };
    };

    return (
        <div className="magazzino-view">
            <header className="top-bar">
                <h1>📦 Magazzino Materiali</h1>
                <button className="btn-primary" onClick={() => setIsModalOpen(true)}>+ Aggiungi Articolo</button>
            </header>

            <section className="search-section">
                <input
                    type="text"
                    placeholder="Cerca materiale o categoria..."
                    className="search-input"
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </section>

            <section className="table-container">
                <table>
                    <thead>
                        <tr>
                            <th onClick={() => handleSort('nome')} className="sortable-th">
                                Materiale <SortIcon column="nome" sortConfig={sortConfig} />
                            </th>
                            <th onClick={() => handleSort('categoria')} className="sortable-th">
                                Categoria <SortIcon column="categoria" sortConfig={sortConfig} />
                            </th>
                            <th onClick={() => handleSort('quantita')} className="sortable-th">
                                Quantità <SortIcon column="quantita" sortConfig={sortConfig} />
                            </th>
                            <th>Stato</th>
                            <th onClick={() => handleSort('prezzo')} className="sortable-th">
                                Prezzo Un. <SortIcon column="prezzo" sortConfig={sortConfig} />
                            </th>
                            <th style={{ textAlign: 'right' }}>Azioni</th>
                        </tr>
                    </thead>
                    <tbody>
                        {articoliOrdinati.map(a => {

                            const sogliaEffettiva = a.soglia_minima !== undefined ? a.soglia_minima : a.sogliaMinima;
                            const stato = getStatoScorta(a.quantita, sogliaEffettiva);
                            return (
                                <tr key={a.id}>
                                    <td><strong>{a.nome}</strong></td>
                                    <td><span className="tag-categoria">{a.categoria}</span></td>
                                    <td>{a.quantita} {a.um}</td>
                                    <td>
                                        <span className={`badge ${stato.class}`}>{stato.label}</span>
                                    </td>
                                    <td>€ {a.prezzo_unitario ? Number(a.prezzo_unitario).toFixed(2) : Number(a.prezzo || 0).toFixed(2)}</td>
                                    <td style={{ textAlign: 'right' }}>
                                        <button className="btn-icon" onClick={() => {
                                            setEditingId(a.id);
                                            setFormArticolo({
                                                ...a,
                                                // Se dal DB arriva prezzo_unitario lo mettiamo in prezzo, altrimenti lasciamo quello che c'è
                                                prezzo: a.prezzo_unitario !== undefined ? a.prezzo_unitario : a.prezzo,
                                                sogliaMinima: a.soglia_minima !== undefined ? a.soglia_minima : a.sogliaMinima
                                            });
                                            setIsModalOpen(true);
                                        }}>
                                            <EditIcon size={18} color="#1976d2" />
                                        </button>
                                        <button className="btn-icon" onClick={() => handleElimina(a.id)}>
                                            <TrashIcon size={18} color="#d32f2f" />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </section>

            {isModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h2>{editingId ? 'Modifica Articolo' : 'Nuovo Articolo'}</h2>
                        <form onSubmit={salvaArticolo}>
                            <div className="form-group">
                                <label>Nome Materiale</label>
                                <input required value={formArticolo.nome} onChange={e => setFormArticolo({ ...formArticolo, nome: e.target.value })} />
                            </div>
                            <div className="grid-2-col">
                                <div className="form-group">
                                    <label>Categoria</label>
                                    <input required value={formArticolo.categoria} onChange={e => setFormArticolo({ ...formArticolo, categoria: e.target.value })} placeholder="es. Idraulica" />
                                </div>
                                <div className="form-group">
                                    <label>Prezzo Unitario (€)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={formArticolo.prezzo || ''} // Usiamo || '' per evitare errori se undefined
                                        onChange={e => setFormArticolo({ ...formArticolo, prezzo: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="grid-2-col">
                                <div className="form-group">
                                    <label>Quantità Attuale</label>
                                    <input type="number" required value={formArticolo.quantita} onChange={e => setFormArticolo({ ...formArticolo, quantita: e.target.value })} />
                                </div>
                                <div className="form-group">
                                    <label>Soglia Minima (Alert)</label>
                                    <input
                                        type="number"
                                        required
                                        value={formArticolo.sogliaMinima || ''}
                                        onChange={e => setFormArticolo({ ...formArticolo, sogliaMinima: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="modal-actions">
                                <button type="button" className="btn-secondary" onClick={chiudiModale}>Annulla</button>
                                <button type="submit" className="btn-primary">Salva nel Magazzino</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}